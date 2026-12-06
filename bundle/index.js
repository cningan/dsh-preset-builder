/**
 * Preset Studio Host half.
 *
 * The Host reads the current composition and the profile's user patch layer,
 * serves them to the Client workbench, and owns the writes that make a custom
 * preset an ordinary `@deepseek-ai/dsh-agent-preset` declaration in the marked
 * managed block of `cordis.patch.yml`.
 */
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import Schema from '@deepseek-ai/schemastery'
import {
  MAX_CONFIG_CHARS,
  MAX_INSTRUCTION,
  buildDraftPrompt,
  describeSchema,
  officialProviders,
  parseDraftResponse,
  redactConfig,
  restoreConfig,
  validateConfigValue,
} from './lib/config-draft.mjs'
import { evaluateExpression, resolvePluginConfig } from './lib/expressions.mjs'
import { addInactiveBundlePackages, addPresetOnlyPackages, buildInventory } from './lib/inventory.mjs'
import {
  AGENT_PRESET,
  ROW_PREFIX,
  blockRevision,
  buildBlock,
  cleanValue,
  extractBlock,
  findOrphanBlock,
  insertBeginMarker,
  locateBlock,
  parseBlock,
  replaceBlock,
  scanModule,
  validatePresets,
} from './lib/patch.mjs'
import { readBuiltInPreset, readRegistryDocument } from './lib/presets.mjs'
import { emitListItem, parseYaml } from './lib/yaml.mjs'

export const name = 'dsh-preset-builder'

export const inject = ['webServer']

export const Config = Schema.object({
  sidebarEntry: Schema.boolean().default(true)
    .description('在左侧栏显示「预设工坊」入口（Show the Preset Workshop entry in the left sidebar）'),
})

const PREFIX = '/plugins/preset-studio'
const BODY_LIMIT = 1024 * 1024
/** The four shipped presets; everything else is a custom preset. */
const OFFICIAL_PRESETS = new Set(['minimal', 'standard', 'ptc', 'cordis'])

export function apply(ctx, config) {
  ctx.inject(['webServer'], (scope) => {
    const server = scope.webServer
    scope.effect(() => server.register({
      kind: 'prefix',
      path: PREFIX,
      handler: (req, res) => dispatch(ctx, config, server, req, res),
    }), 'preset-studio: routes')
  })
}

async function dispatch(ctx, config, server, req, res) {
  let url
  try {
    url = new URL(req.url ?? '/', 'http://local')
  } catch {
    return sendJson(res, { ok: false, error: 'bad request target' }, 400)
  }
  const route = url.pathname.slice(PREFIX.length) || '/'
  try {
    if (req.method === 'GET' && route === '/state') {
      return sendJson(res, await buildState(ctx, config))
    }
    if (req.method === 'GET' && route === '/config') {
      return sendJson(res, {
        ok: true,
        config: { sidebarEntry: config?.sidebarEntry !== false },
        hmr: Boolean(ctx.get('hmr')?.reconcileProfile),
        profile: profileFacts(ctx),
      })
    }
    if (req.method === 'GET' && route === '/preset-source') {
      const id = url.searchParams.get('id') ?? ''
      return sendJson(res, await presetSource(ctx, id))
    }
    if (req.method === 'GET' && route === '/yaml') {
      const id = url.searchParams.get('id') ?? ''
      return sendJson(res, await presetYaml(ctx, id))
    }
    if (req.method === 'POST' && route === '/config-draft') {
      if (!sameOrigin(server, req)) return sendJson(res, 403, { ok: false, error: 'cross-origin request rejected' })
      return sendJson(res, await generateConfigDraft(ctx, await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/yaml-preview') {
      if (!sameOrigin(server, req)) return sendJson(res, 403, { ok: false, error: 'cross-origin request rejected' })
      return sendJson(res, yamlPreview(await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/verify') {
      if (!sameOrigin(server, req)) return sendJson(res, 403, { ok: false, error: 'cross-origin request rejected' })
      const body = await readJsonBody(req)
      const presets = body?.presets
      const invalid = validatePresets(presets)
      const problems = invalid.length > 0 ? invalid : await probePresets(ctx, presets)
      return sendJson(res, { ok: problems.length === 0, problems })
    }
    if (req.method === 'POST' && route === '/presets/delete') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      return sendJson(res, await deletePreset(ctx, await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/presets/adopt') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      return sendJson(res, await adoptPreset(ctx, await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/presets/lock') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      return sendJson(res, await lockPreset(ctx, await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/presets/repair-block') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      return sendJson(res, await repairBlock(ctx, await readJsonBody(req)))
    }
    if (req.method === 'POST' && route === '/save') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      const body = await readJsonBody(req)
      return sendJson(res, await savePresets(ctx, config, body))
    }
    return sendJson(res, { ok: false, error: 'not found' }, 404)
  } catch (error) {
    return sendJson(res, { ok: false, error: messageOf(error) }, 500)
  }
}

// ---------- natural-language config draft (issue #3) ----------

/** Package name -> exported Config schema; null means "this package has none". */
const schemaCache = new Map()

/**
 * Resolve a plugin module the way the Loader does: from the profile patch's
 * own directory, so the profile's node_modules wins.
 */
function resolveModuleUrl(name, patchPath) {
  const base = pathToFileURL(dirname(patchPath) + sep).href
  try {
    return import.meta.resolve(name, base)
  } catch {
    // Older runtimes, or an exports map with no require condition.
  }
  try {
    return pathToFileURL(createRequire(patchPath).resolve(name)).href
  } catch {
    return null
  }
}

/** The Config schema a mounted profile entry already resolved, if any. */
function schemaFromEntry(ctx, rowId, name) {
  const editor = ctx.get('configEditor')
  if (editor === undefined || typeof editor.configuration !== 'function') return null
  let rows = []
  try {
    rows = editor.configuration()
  } catch {
    return null
  }
  let byName = null
  for (const row of Array.isArray(rows) ? rows : []) {
    const options = row?.entry?.options ?? {}
    if (options.id !== rowId && options.name !== name) continue
    const config = row?.entry?.fiber?.runtime?.Config
    if (typeof config !== 'function' || typeof config.toJSON !== 'function') continue
    if (options.id === rowId) return config
    if (byName === null) byName = config
  }
  return byName
}

/**
 * The row's own Config schema.
 *
 * A row the profile already mounts carries its schema on the resolved runtime,
 * which is authoritative and needs no resolution guesswork. A row that only
 * exists inside a preset has no runtime entry, so the package export is tried
 * next; when neither answers there is no schema to check a draft against.
 */
async function loadConfigSchema(ctx, rowId, name) {
  if (typeof name !== 'string' || name.length === 0) return null
  const key = `${rowId ?? ''}\u0000${name}`
  if (schemaCache.has(key)) return schemaCache.get(key)
  let schema = schemaFromEntry(ctx, rowId, name)
  if (schema === null) {
    try {
      const url = resolveModuleUrl(name, patchPathOf(ctx))
      if (url !== null) {
        const module = await import(url)
        const candidate = module?.Config ?? module?.default?.Config
        if (typeof candidate === 'function' && typeof candidate.toJSON === 'function') schema = candidate
      }
    } catch {
      schema = null
    }
  }
  schemaCache.set(key, schema)
  return schema
}

async function withDeadline(run, ms) {
  let timer
  try {
    return await Promise.race([
      Promise.resolve().then(run),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** Cheap, no-I/O view of the draft entry for `/state`. */
function draftAvailability(ctx) {
  const llm = ctx.get('llm')
  if (llm === undefined || typeof llm.stream !== 'function' || typeof llm.listProviders !== 'function') {
    return { available: false, reason: 'no-llm', message: 'this Host has no LLM service', providers: [], preferred: null }
  }
  let providers = []
  try {
    providers = officialProviders(llm.listProviders())
  } catch {
    providers = []
  }
  if (providers.length === 0) {
    return {
      available: false,
      reason: 'no-official-provider',
      message: 'no first-party model route is registered (deepseek-official / deepseek-account)',
      providers: [],
      preferred: null,
    }
  }
  const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
  const preferred = selection !== null && typeof selection === 'object'
    && providers.some((provider) => provider.id === selection.provider)
    && typeof selection.model === 'string' && selection.model.length > 0
    ? { provider: selection.provider, model: selection.model }
    : null
  return {
    available: true,
    reason: null,
    message: '',
    providers: providers.map((provider) => ({ id: provider.id, name: provider.name })),
    preferred,
  }
}

/**
 * Whether a first-party route can draft, and which one.
 *
 * Preference goes to the profile's default model when it already runs on a
 * first-party route; otherwise the first registered first-party route answers.
 * There is no fallback to a third-party provider.
 */
async function draftRoute(ctx) {
  const status = draftAvailability(ctx)
  if (status.available !== true) return status
  if (status.preferred !== null) return { available: true, provider: status.preferred.provider, model: status.preferred.model }
  const llm = ctx.get('llm')
  const first = status.providers[0]
  let models = []
  try {
    models = await withDeadline(() => llm.listModels(first.id), 6000)
  } catch {
    models = []
  }
  if (!Array.isArray(models) || models.length === 0 || typeof models[0]?.id !== 'string') {
    return {
      available: false,
      reason: 'no-model',
      message: `${first.id} advertises no model, so nothing can be drafted`,
    }
  }
  return { available: true, provider: first.id, model: models[0].id }
}

/** One non-streaming text reply assembled from the stream chunks. */
async function completeDraft(ctx, route, prompt) {
  const llm = ctx.get('llm')
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, 60_000)
  let text = ''
  let failure = null
  try {
    for await (const chunk of llm.stream({
      provider: route.provider,
      model: route.model,
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 2048,
      temperature: 0.2,
      signal: controller.signal,
      purpose: 'preset-config',
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      if (chunk?.type === 'finish') {
        if (chunk.reason?.kind === 'error') failure = chunk.reason.failure ?? { code: 'LLM_FAILED' }
        if (chunk.reason?.kind === 'aborted') failure = chunk.reason.failure ?? { code: 'ABORTED' }
      }
    }
  } finally {
    clearTimeout(timer)
  }
  if (failure !== null) {
    const error = new Error(typeof failure?.message === 'string' ? failure.message : 'the model call failed')
    error.code = timedOut ? 'TIMEOUT' : (typeof failure?.code === 'string' ? failure.code : 'LLM_FAILED')
    throw error
  }
  return text
}

/**
 * Turn a model failure into something the workbench can act on.
 *
 * The service reports stable codes, so the message says what to do instead of
 * echoing transport prose.
 */
function draftFailureOf(error) {
  const code = typeof error?.code === 'string' ? error.code : 'LLM_FAILED'
  const message = messageOf(error)
  const advice = {
    MISSING_CREDENTIAL: 'the first-party route has no API key; add one in Settings → Models',
    ACCOUNT_SIGN_IN_REQUIRED: 'sign in to DeepSeek, then try again',
    ACCOUNT_TOKEN_INVALID: 'the DeepSeek sign-in is no longer valid; sign in again',
    ACCOUNT_QUOTA: 'the DeepSeek account is out of quota',
    QUOTA: 'the model quota is exhausted',
    RATE_LIMIT: 'the model is rate limited; try again later',
    TIMEOUT: 'the model did not answer in time',
    ABORTED: 'the draft was cancelled',
    NO_ADAPTER: 'the selected provider route is no longer registered',
    UNKNOWN_MODEL: 'the selected model is not available any more',
    CONTEXT_WINDOW_EXCEEDED: 'this row plus the instruction is too large for the model',
    EMPTY_RESPONSE: 'the model returned nothing',
    CONTENT_REFUSED: 'the model refused this instruction',
  }
  return { reason: 'model-failed', code, error: advice[code] ?? `model call failed (${code}): ${message}` }
}

/**
 * Draft one row's config from a sentence.
 *
 * The draft is never written here: the user diffs it, applies it to the
 * workbench draft, and the ordinary verify/save path still runs. One rejected
 * attempt is retried with the validation issues in the prompt.
 */
async function generateConfigDraft(ctx, body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const rowId = typeof body?.rowId === 'string' ? body.rowId.trim() : ''
  const instruction = typeof body?.instruction === 'string' ? body.instruction.trim() : ''
  const currentConfig = body?.currentConfig !== null && typeof body?.currentConfig === 'object' && !Array.isArray(body.currentConfig)
    ? body.currentConfig
    : {}
  if (name.length === 0) return { ok: false, reason: 'no-row', error: 'the row does not name a plugin package' }
  if (instruction.length === 0) return { ok: false, reason: 'no-instruction', error: 'describe what you want in one sentence' }
  if (instruction.length > MAX_INSTRUCTION) {
    return { ok: false, reason: 'instruction-too-long', error: `the instruction is longer than ${MAX_INSTRUCTION} characters` }
  }
  if (JSON.stringify(currentConfig).length > MAX_CONFIG_CHARS) {
    return { ok: false, reason: 'config-too-large', error: 'the current configuration is too large to draft from' }
  }
  const route = await draftRoute(ctx)
  if (route.available !== true) return { ok: false, reason: route.reason, error: route.message }
  const schema = await loadConfigSchema(ctx, rowId, name)
  if (schema === null) {
    return {
      ok: false,
      reason: 'no-schema',
      error: `${name} does not export a Config schema, so a draft cannot be checked against it`,
    }
  }
  const schemaSpec = describeSchema(schema)
  const hidden = []
  const promptConfig = redactConfig(currentConfig, '', hidden)
  let issues = []
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const prompt = buildDraftPrompt({ rowId, name, currentConfig: promptConfig, schemaSpec, instruction, issues })
    let text
    try {
      text = await completeDraft(ctx, route, prompt)
    } catch (error) {
      return { ok: false, ...draftFailureOf(error) }
    }
    let parsed
    try {
      parsed = parseDraftResponse(text)
    } catch (error) {
      lastError = messageOf(error)
      issues = [lastError]
      continue
    }
    const config = restoreConfig(parsed.config, hidden)
    issues = validateConfigValue(schema, config)
    if (issues.length === 0) {
      return {
        ok: true,
        config,
        rationale: parsed.rationale,
        issues: [],
        provider: route.provider,
        model: route.model,
      }
    }
    lastError = issues.join('; ')
  }
  return { ok: false, reason: 'invalid-draft', error: lastError, issues }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function sendJson(res, body, status = 200) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
  })
  res.end(text)
}

function loopbackName(name) {
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]' || name === '::1'
}

function sameOrigin(server, req) {
  if (req.headers?.['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers?.origin
  if (typeof origin === 'string' && origin.length > 0) {
    // The Electron window loads over its own scheme and bridges fetch.
    if (origin.startsWith('dsh-app://')) return true
    try {
      return loopbackName(new URL(origin).hostname)
    } catch {
      return false
    }
  }
  const host = req.headers?.host
  if (typeof host === 'string' && host.length > 0) {
    try {
      return loopbackName(new URL('http://' + host).hostname)
    } catch {
      return false
    }
  }
  return false
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        reject(new Error('request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.length === 0) return resolve({})
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('request body is not valid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function profileFacts(ctx) {
  const profile = ctx.get('profileContext')
  return {
    name: typeof profile?.name === 'string' ? profile.name : '',
    dir: typeof profile?.dir === 'string' ? profile.dir : '',
    patchPath: typeof profile?.patchPath === 'string' ? profile.patchPath : '',
  }
}

function patchPathOf(ctx) {
  const profile = ctx.get('profileContext')
  if (typeof profile?.patchPath !== 'string' || profile.patchPath.length === 0) {
    throw new Error('profile patch path is unavailable; Preset Workshop needs a profile-launched Host')
  }
  return profile.patchPath
}

/**
 * Scope for `!!js` evaluation, mirroring a Loader entry: `baseUrl` is the file
 * URL the declaration lives in, and `ctx` answers `ctx.get(...)` probes.
 */
function expressionScope(ctx, file) {
  let baseUrl
  try {
    if (typeof file === 'string' && file.length > 0) baseUrl = pathToFileURL(file).href
  } catch {
    baseUrl = undefined
  }
  return { baseUrl, ctx, process }
}

async function readPatch(path) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return '[]\n'
    throw error
  }
}

/**
 * Refuse to put a rendered patch on disk that would not parse back.
 *
 * A save writes first and reconciles after; if the Host dies between the two,
 * the rollback never runs and the Loader meets the same broken line on every
 * later start. Validating before the write turns that into a refused save.
 */
function assertWritablePatch(text) {
  try {
    parseYaml(text)
  } catch (error) {
    throw new Error(`refusing to write the profile patch: the rendered text is not valid YAML (${messageOf(error)})`)
  }
}

async function writePatch(path, text) {
  const temporary = join(dirname(path), `.preset-studio-${process.pid}-${Date.now()}.tmp`)
  try {
    await writeFile(temporary, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

async function listRegistryPresets(ctx) {
  const presets = ctx.get('agentPresets')
  if (presets === undefined || typeof presets.list !== 'function') return []
  try {
    const rows = await presets.list()
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}

/**
 * Mount every candidate preset under a throwaway id to prove it can activate.
 *
 * The registry activates a definition eagerly and keeps its diagnostic, so a
 * failed probe is exactly the failure a session would meet. The probe is
 * disposed before returning; a registry without `register`/`resolve` skips.
 *
 * `!!js` config values are evaluated first, anchored at the file that will
 * declare them: the Loader does the same before it registers a row, and a
 * config expression left raw would only meet the plugin's schema as an object.
 */
async function probePresets(ctx, presets) {
  const registry = ctx.get('agentPresets')
  if (registry === undefined || typeof registry.register !== 'function' || typeof registry.resolve !== 'function') {
    return []
  }
  const scope = expressionScope(ctx, patchPathOf(ctx))
  const evaluate = (expression) => evaluateExpression(scope, expression)
  const problems = []
  for (const preset of presets) {
    const resolved = resolvePluginConfig(preset.plugins, evaluate, { skipDisabled: true })
    if (resolved.failures.length > 0) {
      for (const failure of resolved.failures) {
        const row = typeof failure.row === 'string' && failure.row.length > 0 ? `row ${failure.row}: ` : ''
        problems.push(`${preset.id}: ${row}config expression cannot run from the profile patch — ${failure.expression} — ${failure.error}. Re-copy the shipped preset or replace the expression with a plain value.`)
      }
      continue
    }
    const probeId = `preset-studio-probe-${Date.now().toString(36)}`
    const registration = registry.register({ id: probeId, plugins: resolved.plugins })
    const guarded = registration.then((dispose) => ({ dispose }), (error) => ({ error }))
    const outcome = await Promise.race([
      guarded,
      new Promise((resolve) => { setTimeout(() => resolve(null), 8000) }),
    ])
    if (outcome === null) {
      // The mount is still busy; dispose it whenever it settles.
      void registration.then((dispose) => { void Promise.resolve().then(dispose).catch(() => {}) }, () => {})
      problems.push(`${preset.id}: activation did not finish within 8s`)
      continue
    }
    if (outcome.error !== undefined) {
      problems.push(`${preset.id}: ${messageOf(outcome.error)}`)
      continue
    }
    try {
      const info = await registry.resolve(probeId)
      if (typeof info?.broken === 'string' && info.broken.length > 0) {
        problems.push(`${preset.id}: ${info.broken}`)
      }
    } finally {
      try {
        await outcome.dispose()
      } catch {
        // disposal failure must not mask the composition result
      }
    }
  }
  return problems
}

/**
 * Loader rows that declare an Agent preset, keyed by preset id. The declaration
 * row id is what an adopted preset must override.
 */
function presetDeclarations(ctx) {
  const found = new Map()
  let entries = []
  try {
    entries = [...ctx.loader.entries()]
  } catch {
    return found
  }
  for (const entry of entries) {
    const options = entry?.options ?? {}
    if (options.group === true) continue
    if (options.name !== AGENT_PRESET) continue
    const config = options.config
    if (config === null || typeof config !== 'object' || typeof config.id !== 'string') continue
    if (found.has(config.id)) continue
    const rowId = typeof options.id === 'string' && options.id.length > 0
      ? options.id
      : (typeof entry.id === 'string' ? entry.id : '')
    found.set(config.id, { rowId, config: cleanValue(config) })
  }
  return found
}

/** Loader row ids that currently declare an Agent preset (tombstones included). */
function presetRowIds(ctx) {
  const ids = new Set()
  try {
    for (const entry of ctx.loader.entries()) {
      const options = entry?.options ?? {}
      if (options.name !== AGENT_PRESET) continue
      if (typeof options.id === 'string' && options.id.length > 0) ids.add(options.id)
    }
  } catch {
    return ids
  }
  return ids
}

/**
 * Drop tombstones whose declaration row no longer exists (the owning bundle was
 * removed); a stale override would otherwise warn on every start.
 */
function liveTombstones(ctx, model) {
  const ids = presetRowIds(ctx)
  return model.tombstones.filter((rowId) => ids.has(rowId))
}

async function buildState(ctx, config) {
  const path = ctx.get('profileContext')?.patchPath
  const text = typeof path === 'string' && path.length > 0 ? await readPatch(path) : '[]\n'
  const located = locateBlock(text)
  const scanned = scanModule(text)
  const orphan = located.missingComment === true ? findOrphanBlock(text) : null
  const model = parseBlock(extractBlock(text))
  const registry = await listRegistryPresets(ctx)
  const declarations = presetDeclarations(ctx)
  const managedById = new Map(model.presets.map((preset) => [preset.id, preset]))
  const presets = []
  for (const row of registry) {
    const own = managedById.get(row.id)
    if (own !== undefined) {
      managedById.delete(row.id)
      presets.push({
        ...row,
        id: own.id,
        name: own.name ?? row.name ?? '',
        description: own.description ?? row.description,
        order: own.order ?? row.order,
        plugins: cleanValue(own.plugins),
        kind: 'managed',
        adopted: own.adopted === true,
        rowId: own.rowId,
        locked: model.locks.includes(own.id),
        official: false,
      })
      continue
    }
    const official = OFFICIAL_PRESETS.has(row.id)
    const declaration = declarations.get(row.id)
    presets.push({
      ...row,
      kind: official ? 'official' : 'foreign',
      official,
      adopted: false,
      rowId: declaration?.rowId,
      canAdopt: !official && declaration !== undefined,
      locked: model.locks.includes(row.id),
    })
  }
  for (const own of managedById.values()) {
    presets.push({
      ...own,
      plugins: cleanValue(own.plugins),
      kind: 'managed',
      official: false,
      pending: true,
      locked: model.locks.includes(own.id),
    })
  }
  presets.sort((a, b) => {
    if (a.official !== b.official) return a.official ? -1 : 1
    return (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id)
  })
  const inventory = buildInventory(ctx)
  const profileDir = ctx.get('profileContext')?.dir
  const inactiveRows = await addInactiveBundlePackages(ctx, inventory.packages, profileDir)
  const presetTrees = []
  for (const preset of presets) {
    if (Array.isArray(preset.plugins)) presetTrees.push(preset.plugins)
  }
  for (const declaration of declarations.values()) {
    if (Array.isArray(declaration.config?.plugins)) presetTrees.push(declaration.config.plugins)
  }
  for (const id of OFFICIAL_PRESETS) {
    try {
      const builtIn = await readBuiltInPreset(id)
      if (builtIn !== null && Array.isArray(builtIn.plugins)) presetTrees.push(builtIn.plugins)
    } catch {
      // a missing built-in preset is not fatal; the drawer simply lacks its modules
    }
  }
  addPresetOnlyPackages(ctx, inventory.packages, presetTrees)
  return {
    ok: true,
    profile: profileFacts(ctx),
    config: { sidebarEntry: config?.sidebarEntry !== false },
    // Whether the row-config draft entry can appear, and on which first-party
    // route it would run; null preferred means "resolve at request time".
    draft: draftAvailability(ctx),
    revision: blockRevision(extractBlock(text) ?? ''),
    // broken = the patch still carries one of the block markers without the
    // other (usually another tool dropped the BEGIN line): the rows below are
    // no longer managed, and saving would declare the same row ids twice.
    // recoverable = the orphan rows are provably ours, so the marker can be
    // put back from the UI instead of asking the user to edit YAML.
    block: {
      found: located.found === true,
      // Rows another tool appended inside the module; a save moves them out.
      foreign: scanned.foreign.length,
      // Opening comment written by 0.6.x; the next save rewrites it.
      legacy: located.legacy === true,
      // The module is content-owned, so a missing comment is a suggestion.
      missingComment: located.missingComment === true,
      recoverable: orphan !== null,
      line: orphan === null ? null : orphan.line + 1,
    },
    hmr: Boolean(ctx.get('hmr')?.reconcileProfile),
    presets,
    locks: model.locks,
    tombstones: model.tombstones,
    packages: inventory.packages,
    rowCount: inventory.rows,
    inactiveRows,
  }
}

/** Structured source of a preset that is not managed by this plugin. */
async function presetSource(ctx, id) {
  if (typeof id !== 'string' || id.length === 0) throw new Error('id is required')
  const builtIn = await readBuiltInPreset(id)
  if (builtIn !== null) {
    // The copy will be declared in the profile patch, so expressions that
    // resolve against the shipped preset file are materialized here instead of
    // travelling with the expression and breaking at the new anchor.
    const scope = expressionScope(ctx, builtIn.source)
    const resolved = resolvePluginConfig(builtIn.plugins, (expression) => evaluateExpression(scope, expression))
    return {
      ok: true,
      id,
      kind: 'builtin',
      name: builtIn.name,
      description: builtIn.description,
      order: builtIn.order,
      plugins: cleanValue(resolved.plugins),
      ...(resolved.failures.length > 0 ? { unresolved: resolved.failures } : {}),
      source: builtIn.source,
    }
  }
  const document = await readRegistryDocument(ctx, id)
  if (document !== null) {
    return {
      ok: true,
      id,
      kind: document.kind,
      name: document.name,
      description: document.description,
      plugins: cleanValue(document.plugins),
      yaml: document.yaml,
    }
  }
  return { ok: false, error: `preset source not found: ${id}` }
}

async function presetYaml(ctx, id) {
  if (typeof id !== 'string' || id.length === 0) throw new Error('id is required')
  const path = patchPathOf(ctx)
  const text = await readPatch(path)
  const model = parseBlock(extractBlock(text))
  const own = model.presets.find((preset) => preset.id === id)
  if (own !== undefined) {
    const row = {
      id: own.adopted === true && typeof own.rowId === 'string' ? own.rowId : `${ROW_PREFIX}${own.id}`,
      name: AGENT_PRESET,
      config: {
        id: own.id,
        ...(own.name === undefined ? {} : { name: own.name }),
        ...(own.description === undefined ? {} : { description: own.description }),
        ...(own.order === undefined ? {} : { order: own.order }),
        plugins: own.plugins,
      },
    }
    return { ok: true, id, kind: 'managed', yaml: `${emitListItem(row, 0).join('\n')}\n` }
  }
  const document = await readRegistryDocument(ctx, id)
  if (document !== null) {
    return { ok: true, id, kind: document.kind, yaml: document.yaml }
  }
  const builtIn = await readBuiltInPreset(id)
  if (builtIn !== null) {
    const row = {
      id: `${ROW_PREFIX}${id}`,
      name: AGENT_PRESET,
      config: {
        id,
        ...(builtIn.name === undefined ? {} : { name: builtIn.name }),
        ...(builtIn.description === undefined ? {} : { description: builtIn.description }),
        ...(builtIn.order === undefined ? {} : { order: builtIn.order }),
        plugins: builtIn.plugins,
      },
    }
    return { ok: true, id, kind: 'builtin', yaml: `${emitListItem(row, 0).join('\n')}\n` }
  }
  return { ok: false, error: `preset not found: ${id}` }
}

/** Render the draft preset as YAML without touching the profile. */
function yamlPreview(body) {
  const preset = body?.preset
  if (preset === null || typeof preset !== 'object' || Array.isArray(preset)) throw new Error('preset is required')
  if (typeof preset.id !== 'string' || preset.id.length === 0) throw new Error('preset id is required')
  const rowId = typeof body?.rowId === 'string' && body.rowId.length > 0 ? body.rowId : `${ROW_PREFIX}${preset.id}`
  const config = { id: preset.id }
  if (typeof preset.name === 'string' && preset.name.length > 0) config.name = preset.name
  if (typeof preset.description === 'string' && preset.description.length > 0) config.description = preset.description
  if (typeof preset.order === 'number' && Number.isFinite(preset.order)) config.order = preset.order
  config.plugins = Array.isArray(preset.plugins) ? preset.plugins : []
  return { ok: true, yaml: `${emitListItem({ id: rowId, name: AGENT_PRESET, config }, 0).join('\n')}\n` }
}

function conflictOf(body, blockText) {
  if (typeof body?.revision !== 'string') return null
  const current = blockRevision(blockText)
  if (body.revision === current) return null
  return {
    ok: false,
    conflict: true,
    error: 'the managed block changed since this page read it; reload before saving',
    revision: current,
  }
}

/** Write a new block, reconcile the profile, and roll back on failure. */
async function applyAndReconcile(ctx, path, previous, nextBlock) {
  // The module is content-owned, so a missing opening comment never blocks a
  // save: the rows still belong to this plugin and are rewritten in place.
  return applyTextAndReconcile(ctx, path, previous, replaceBlock(previous, nextBlock))
}

/** Write already-rendered patch text, reconcile the profile, roll back on failure. */
async function applyTextAndReconcile(ctx, path, previous, nextText) {
  assertWritablePatch(nextText)
  await writePatch(path, nextText)
  const revision = blockRevision(extractBlock(nextText) ?? '')
  const hmr = ctx.get('hmr')
  if (hmr === undefined || typeof hmr.reconcileProfile !== 'function' || typeof hmr.runExclusive !== 'function') {
    return {
      ok: true,
      applied: false,
      appliedNow: false,
      needsRestart: true,
      revision,
      message: 'saved; HMR is unavailable, restart the application to apply',
    }
  }
  try {
    const result = await hmr.runExclusive(() => hmr.reconcileProfile())
    return {
      ok: true,
      applied: true,
      appliedNow: true,
      needsRestart: result?.restartReason !== undefined,
      restartReason: result?.restartReason ?? null,
      warnings: Array.isArray(result?.warnings) ? result.warnings : [],
      revision,
    }
  } catch (error) {
    let rolledBack = false
    try {
      await writePatch(path, previous)
      await hmr.runExclusive(() => hmr.reconcileProfile())
      rolledBack = true
    } catch {
      rolledBack = false
    }
    return {
      ok: false,
      rolledBack,
      error: `applying the preset failed: ${messageOf(error)}`,
      revision: blockRevision(extractBlock(previous) ?? ''),
    }
  }
}

async function savePresets(ctx, config, body) {
  const presets = body?.presets
  const problems = validatePresets(presets)
  if (problems.length > 0) return { ok: false, error: 'invalid preset payload', problems }
  const path = patchPathOf(ctx)
  const previous = await readPatch(path)
  try {
    const parsed = parseYaml(previous)
    if (parsed !== null && !Array.isArray(parsed)) {
      return { ok: false, error: 'profile patch is not a top-level YAML array; refusing to write' }
    }
  } catch (error) {
    return { ok: false, error: `profile patch is not valid YAML: ${messageOf(error)}` }
  }
  const previousBlock = extractBlock(previous) ?? ''
  const conflict = conflictOf(body, previousBlock)
  if (conflict !== null) return conflict
  const current = parseBlock(previousBlock)
  current.tombstones = liveTombstones(ctx, current)
  const locked = new Set(current.locks)
  const adoptedRows = new Map(current.presets.filter((preset) => preset.adopted === true).map((preset) => [preset.id, preset.rowId]))
  const tombstones = [...current.tombstones]
  const removed = []
  const merged = []
  for (const preset of presets) {
    if (locked.has(preset.id)) {
      const own = current.presets.find((candidate) => candidate.id === preset.id)
      if (own !== undefined) {
        merged.push(own)
        continue
      }
    }
    const rowId = adoptedRows.get(preset.id)
    if (rowId !== undefined) merged.push({ ...preset, adopted: true, rowId })
    else merged.push({ ...preset, adopted: false })
  }
  for (const own of current.presets) {
    if (presets.some((preset) => preset.id === own.id)) continue
    removed.push(own.id)
    if (own.adopted === true && typeof own.rowId === 'string' && !tombstones.includes(own.rowId)) {
      tombstones.push(own.rowId)
    }
  }
  const locks = current.locks.filter((id) => !removed.includes(id))
  const probeProblems = await probePresets(ctx, merged)
  if (probeProblems.length > 0) {
    return { ok: false, error: 'preset composition cannot activate', problems: probeProblems }
  }
  const nextBlock = buildBlock({ presets: merged, tombstones, locks })
  return applyAndReconcile(ctx, path, previous, nextBlock)
}

/** Remove a preset: managed entries are dropped, adopted/foreign declarations are tombstoned. */
async function deletePreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  if (OFFICIAL_PRESETS.has(id)) return { ok: false, error: 'official presets cannot be deleted' }
  const path = patchPathOf(ctx)
  const previous = await readPatch(path)
  const previousBlock = extractBlock(previous) ?? ''
  const conflict = conflictOf(body, previousBlock)
  if (conflict !== null) return conflict
  const model = parseBlock(previousBlock)
  model.tombstones = liveTombstones(ctx, model)
  if (model.locks.includes(id)) return { ok: false, error: 'preset is locked; unlock it first' }
  const own = model.presets.find((preset) => preset.id === id)
  if (own !== undefined) {
    model.presets = model.presets.filter((preset) => preset.id !== id)
    if (own.adopted === true && typeof own.rowId === 'string' && !model.tombstones.includes(own.rowId)) {
      model.tombstones.push(own.rowId)
    }
  } else {
    const declaration = presetDeclarations(ctx).get(id)
    if (declaration === undefined) return { ok: false, error: `preset declaration not found: ${id}` }
    if (!model.tombstones.includes(declaration.rowId)) model.tombstones.push(declaration.rowId)
  }
  model.locks = model.locks.filter((lockId) => lockId !== id)
  return applyAndReconcile(ctx, path, previous, buildBlock(model))
}

/** Take management of another layer's declaration by overriding its Loader row. */
async function adoptPreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  if (OFFICIAL_PRESETS.has(id)) return { ok: false, error: 'official presets cannot be adopted' }
  const path = patchPathOf(ctx)
  const previous = await readPatch(path)
  const previousBlock = extractBlock(previous) ?? ''
  const conflict = conflictOf(body, previousBlock)
  if (conflict !== null) return conflict
  const model = parseBlock(previousBlock)
  model.tombstones = liveTombstones(ctx, model)
  if (model.locks.includes(id)) return { ok: false, error: 'preset is locked; unlock it first' }
  if (model.presets.some((preset) => preset.id === id)) return { ok: false, error: 'preset is already managed' }
  const declaration = presetDeclarations(ctx).get(id)
  if (declaration === undefined) {
    return { ok: false, error: 'cannot adopt: this preset has no Loader declaration row (it may be registered at runtime)' }
  }
  const config = declaration.config ?? {}
  const plugins = Array.isArray(config.plugins) ? cleanValue(config.plugins) : []
  const problems = await probePresets(ctx, [{ id, plugins }])
  if (problems.length > 0) return { ok: false, error: 'preset composition cannot activate', problems }
  model.presets.push({
    id,
    name: typeof config.name === 'string' ? config.name : undefined,
    description: typeof config.description === 'string' ? config.description : undefined,
    order: typeof config.order === 'number' ? config.order : undefined,
    plugins,
    rowId: declaration.rowId,
    adopted: true,
  })
  return applyAndReconcile(ctx, path, previous, buildBlock(model))
}

/**
 * Put the BEGIN marker back on a managed block that lost it.
 *
 * This is the recovery path for damage done by another tool: the rows are
 * provably ours (see findOrphanBlock), so the user does not have to hand-edit
 * YAML. Nothing else in the file is touched, and the write goes through the
 * same reconcile + rollback as a save.
 */
async function repairBlock(ctx, body) {
  const path = patchPathOf(ctx)
  const previous = await readPatch(path)
  const conflict = conflictOf(body, extractBlock(previous) ?? '')
  if (conflict !== null) return conflict
  if (findOrphanBlock(previous) === null) {
    return { ok: false, error: 'nothing to repair: no recognisable managed block is missing its marker' }
  }
  const next = insertBeginMarker(previous)
  if (next === null) return { ok: false, error: 'nothing to repair' }
  return applyTextAndReconcile(ctx, path, previous, next)
}

/** Lock or unlock a custom preset; locked presets are never rewritten. */
async function lockPreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  if (OFFICIAL_PRESETS.has(id)) return { ok: false, error: 'official presets are always read-only' }
  const path = patchPathOf(ctx)
  const previous = await readPatch(path)
  const previousBlock = extractBlock(previous) ?? ''
  const conflict = conflictOf(body, previousBlock)
  if (conflict !== null) return conflict
  const model = parseBlock(previousBlock)
  model.tombstones = liveTombstones(ctx, model)
  const locked = body?.locked === true
  model.locks = locked
    ? [...new Set([...model.locks, id])]
    : model.locks.filter((lockId) => lockId !== id)
  const nextBlock = buildBlock(model)
  const next = replaceBlock(previous, nextBlock)
  assertWritablePatch(next)
  await writePatch(path, next)
  return { ok: true, locked, revision: blockRevision(nextBlock), appliedNow: false }
}
