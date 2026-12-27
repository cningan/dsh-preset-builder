/**
 * Preset Studio Host half.
 *
 * The Host reads the current composition and the profile's user patch layer,
 * serves them to the Client workbench, and owns the writes that make a custom
 * preset an ordinary `@deepseek-ai/dsh-agent-preset` declaration in the marked
 * managed block of `cordis.patch.yml`.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Schema from '@deepseek-ai/schemastery'
import { referenceFields, splitCatalog, zodSchemaNode } from './lib/schema-doc.mjs'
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
  locateBlock,
  parseBlock,
  replaceBlock,
  scanModule,
  validatePresets,
} from './lib/patch.mjs'
import { CURRENT_SCHEMA_VERSION, modelWriteError, pendingMigrations } from './lib/schema.mjs'
import { withPatchLock, writePatchAtomic } from './lib/store.mjs'
import { deleteModeOf, duplicateDeclaration, readBuiltInPreset, readRegistryDocument, shippedPresetIds } from './lib/presets.mjs'
import { healthSummary, leafRows, presetDrift } from './lib/health.mjs'
import { cleanupCandidates, invalidModulesFromIssues, pruneInvalidRows } from './lib/cleanup.mjs'
import { modulePackageOf } from './lib/diff.mjs'
import { emitListItem, parseYaml } from './lib/yaml.mjs'

export const name = 'dsh-preset-builder'

export const inject = ['webServer']

export const Config = Schema.object({
  sidebarEntry: Schema.boolean().default(true)
    .description('在左侧栏显示「预设工坊」入口（Show the Preset Workshop entry in the left sidebar）'),
})

const PREFIX = '/plugins/preset-studio'
const BODY_LIMIT = 1024 * 1024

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
    if (req.method === 'GET' && route === '/config-reference') {
      return sendJson(res, await configReference(ctx, url))
    }
    if (req.method === 'GET' && route === '/config-reference/audit') {
      return sendJson(res, await auditReferences(ctx, url))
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
    if (req.method === 'POST' && route === '/presets/enable') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      return sendJson(res, await enablePreset(ctx, await readJsonBody(req)))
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
    if (req.method === 'POST' && route === '/presets/cleanup') {
      if (!sameOrigin(server, req)) return sendJson(res, { ok: false, error: 'cross-origin request rejected' }, 403)
      const body = await readJsonBody(req)
      return sendJson(res, await cleanupPresets(ctx, config, body))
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


// ---------- row config reference: live schema + generated catalog ----------

/**
 * Every lookup ends in one of three answers, and the UI says which:
 *
 *  - `schema`      the plugin exports a Config schema (authoritative keys);
 *  - `catalog`     no schema, but the installation's generated catalog
 *                  documents the declared config type;
 *  - `no-config`   the module loaded and declares nothing configurable;
 *  - `unreadable`  the module could not be resolved or evaluated.
 *
 * A package without config is a normal answer, not a failure: claiming "cannot
 * read the schema" for half the installed plugins is what hides real gaps.
 */
const schemaCache = new Map()
const catalogCache = new Map()
/** Modules whose config declaration could not be read; logged once each. */
const unreadableReported = new Set()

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

/** The package manifest, when the package exports it. */
async function packageManifest(ctx, name) {
  try {
    const url = resolveModuleUrl(`${name}/package.json`, patchPathOf(ctx))
    if (url === null) return null
    return JSON.parse(await readFile(fileURLToPath(url), 'utf8'))
  } catch {
    return null
  }
}

/** Whether a package can be imported as a root module at all. */
function hasRootEntry(manifest) {
  if (manifest === null || typeof manifest !== 'object') return false
  if (typeof manifest.main === 'string' && manifest.main.length > 0) return true
  if (typeof manifest.exports === 'string') return true
  if (manifest.exports !== null && typeof manifest.exports === 'object') {
    return Object.hasOwn(manifest.exports, '.')
  }
  return false
}

/**
 * Resolve one row's Config schema.
 *
 * `error === null` with `schema === null` is a real answer: the module loaded
 * and simply has no Config. Only `error !== null` means the reference could
 * not be read at all.
 */
async function loadConfigSchema(ctx, rowId, name) {
  if (typeof name !== 'string' || name.length === 0) return { schema: null, error: 'the row names no module' }
  const key = `${rowId ?? ''}\u0000${name}`
  if (schemaCache.has(key)) return schemaCache.get(key)
  let result = { schema: schemaFromEntry(ctx, rowId, name), error: null }
  if (result.schema === null) {
    try {
      const url = resolveModuleUrl(name, patchPathOf(ctx))
      if (url === null) {
        // A package that exists but has no root entry (CLI bins, build-only
        // payloads) can never be a loader row; that is not a broken reference.
        const manifest = await packageManifest(ctx, name)
        result = manifest !== null && !hasRootEntry(manifest)
          ? { schema: null, error: null, notPlugin: true }
          : { schema: null, error: `cannot resolve ${name} from the profile` }
      } else {
        const module = await import(url)
        const candidate = module?.Config ?? module?.default?.Config
        // Schemastery schemas are callable nodes; zod-declared configs are
        // plain objects. Both describe the same thing, so both count.
        const schema = typeof candidate === 'function' && typeof candidate.toJSON === 'function'
          ? candidate
          : zodSchemaNode(candidate)
        result = { schema, error: null }
      }
    } catch (error) {
      result = { schema: null, error: messageOf(error) }
    }
  }
  schemaCache.set(key, result)
  return result
}

/**
 * Locate the installed config catalog.
 *
 * The doc ships inside the installation's own `@deepseek-ai/dsh` package and is
 * generated from the plugin sources, so it carries the JSDoc that says what a
 * field means; the runtime schema carries only its name, type and default.
 */
function catalogFileOf(ctx, locale) {
  const chinese = typeof locale === 'string' && locale.toLowerCase().startsWith('zh')
  try {
    const url = resolveModuleUrl('@deepseek-ai/dsh/package.json', patchPathOf(ctx))
    if (url === null) return null
    return join(dirname(fileURLToPath(url)), 'docs', chinese ? 'config-catalog.zh.md' : 'config-catalog.md')
  } catch {
    return null
  }
}

async function loadCatalog(ctx, locale) {
  const file = catalogFileOf(ctx, locale)
  if (file === null) return null
  if (catalogCache.has(file)) return catalogCache.get(file)
  let sections = null
  try {
    sections = splitCatalog(await readFile(file, 'utf8'))
  } catch {
    sections = null
  }
  catalogCache.set(file, sections)
  return sections
}

/**
 * Classify one row. Never throws, and never returns a bare failure: a plugin
 * with no config is `no-config`, not an error.
 */
async function referenceOfRow(ctx, rowId, name, locale) {
  const catalog = await loadCatalog(ctx, locale)
  const section = catalog === null ? null : (catalog.get(name) ?? null)
  const lookup = await loadConfigSchema(ctx, rowId, name)
  const { schema, error } = lookup
  const reference = referenceFields(schema, section)
  if (reference.source !== 'none') {
    return { ok: true, source: reference.source, documented: reference.source === 'schema' && section !== null, fields: reference.fields }
  }
  if (lookup.notPlugin === true) {
    return { ok: false, reason: 'not-a-plugin', error: `${name} has no root module, so it cannot be a preset row` }
  }
  if (error === null) {
    return { ok: false, reason: 'no-config', error: `${name} declares nothing configurable` }
  }
  if (!unreadableReported.has(name)) {
    unreadableReported.add(name)
    ctx.logger?.warn?.('preset-studio: cannot read the config declaration of %s: %s', name, error)
  }
  return { ok: false, reason: 'unreadable', error: `cannot read ${name}: ${error}` }
}

/** One row's config reference. */
async function configReference(ctx, url) {
  const rowId = url.searchParams.get('rowId') ?? ''
  const name = url.searchParams.get('name') ?? ''
  const locale = url.searchParams.get('locale') ?? ''
  if (name.length === 0) return { ok: false, reason: 'no-row', error: 'the row does not name a plugin package' }
  const result = await referenceOfRow(ctx, rowId, name, locale)
  return { ...result, package: name, rowId }
}

/**
 * Coverage over every row the inventory knows about.
 *
 * This is the guard against "one more package quietly has no reference": the
 * counts and the list of unresolved rows are one request away, instead of
 * being discovered by clicking into rows.
 */
async function auditReferences(ctx, url) {
  const locale = url.searchParams.get('locale') ?? ''
  const inventory = buildInventory(ctx)
  const seen = new Set()
  const counts = {}
  const unresolved = []
  let total = 0
  for (const pkg of inventory.packages) {
    for (const row of Array.isArray(pkg.rows) ? pkg.rows : []) {
      const name = row.moduleName
      if (typeof name !== 'string' || name.length === 0) continue
      const key = `${row.id ?? ''}\u0000${name}`
      if (seen.has(key)) continue
      seen.add(key)
      total += 1
      const result = await referenceOfRow(ctx, row.id, name, locale)
      const label = result.ok === true ? result.source : result.reason
      counts[label] = (counts[label] ?? 0) + 1
      if (result.ok !== true) {
        unresolved.push({ id: row.id ?? '', name, reason: result.reason, error: result.error })
      }
    }
  }
  return { ok: true, total, counts, unresolved }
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
 * The installed Web bundle's preset directory, resolved from the profile
 * (works for the packaged Desktop, an npm `dsh` install, and a checkout alike).
 * `undefined` when the bundle cannot be resolved; every caller then falls back
 * to the Loader declarations alone.
 */
function shippedPresetDir(ctx) {
  try {
    const url = resolveModuleUrl('@deepseek-ai/dsh-web-app/package.json', patchPathOf(ctx))
    return url === null ? undefined : join(dirname(fileURLToPath(url)), 'presets')
  } catch {
    return undefined
  }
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
 * Every Loader row that declares an Agent preset. A preset id may appear more
 * than once: that is a duplicate declaration, and one of the rows fails to
 * register (`Duplicate agent preset: <id>`), so the list keeps all of them.
 *
 * @returns `{ rows, byId }`: `rows` in Loader order, `byId` grouping them.
 */
function presetDeclarations(ctx) {
  const rows = []
  const byId = new Map()
  let entries = []
  try {
    entries = [...ctx.loader.entries()]
  } catch {
    return { rows, byId }
  }
  for (const entry of entries) {
    const options = entry?.options ?? {}
    if (options.group === true) continue
    if (options.name !== AGENT_PRESET) continue
    const config = options.config
    if (config === null || typeof config !== 'object' || typeof config.id !== 'string') continue
    const rowId = typeof options.id === 'string' && options.id.length > 0
      ? options.id
      : (typeof entry.id === 'string' ? entry.id : '')
    const declaration = { id: config.id, rowId, config: cleanValue(config) }
    rows.push(declaration)
    const list = byId.get(declaration.id)
    if (list === undefined) byId.set(declaration.id, [declaration])
    else list.push(declaration)
  }
  return { rows, byId }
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

/**
 * Reference health for every preset in the roster.
 *
 * Deliberately narrow: a row whose package is gone or is not a plugin, a preset
 * the Loader never registered, a duplicate declaration, and — for a built-in
 * preset this profile overrides — rows the shipped preset gained or dropped.
 * Nothing here judges a preset's design, and a hand-made copy of a built-in is a
 * legitimate snapshot rather than a defect, so copies are not compared.
 */
async function buildHealth(ctx, presets, presetDir, mountedModules = new Set()) {
  const manifestCache = new Map()
  /**
   * Resolve the row's module the way the Loader does. Subpath specifiers such as
   * `@deepseek-ai/dsh-plugin-manager/tools` are normal rows, so the package
   * manifest is only consulted when the module itself will not resolve — a
   * package that exists without a root entry (CLI bins, build payloads) is a
   * real "not a plugin", while anything else unresolved is simply missing.
   */
  const stateOf = async (name) => {
    if (manifestCache.has(name)) return manifestCache.get(name)
    let state = 'ok'
    // A module the Loader has mounted right now exists by definition, whatever
    // its exports map looks like; this also keeps subpath rows such as
    // `@deepseek-ai/dsh-plugin-manager/tools` from being called missing.
    if (mountedModules.has(name)) {
      manifestCache.set(name, state)
      return state
    }
    try {
      if (resolveModuleUrl(name, patchPathOf(ctx)) === null) {
        const manifest = await packageManifest(ctx, modulePackageOf(name))
        state = manifest !== null && !hasRootEntry(manifest) ? 'not-a-plugin' : 'missing'
      }
    } catch {
      state = 'unreadable'
    }
    manifestCache.set(name, state)
    return state
  }
  const entries = []
  for (const preset of presets) {
    const issues = []
    if (preset.conflict !== undefined) {
      issues.push({ severity: 'error', code: 'conflict', ids: Array.isArray(preset.conflict.rowIds) ? preset.conflict.rowIds : [] })
    }
    if (typeof preset.broken === 'string' && preset.broken.length > 0) {
      issues.push({ severity: 'error', code: 'not-registered', detail: preset.broken })
    }
    const reported = new Set()
    for (const row of leafRows(preset.plugins)) {
      if (row.name.length === 0 || row.name.startsWith('cordis:')) continue
      if (reported.has(row.name)) continue
      const state = await stateOf(row.name)
      if (state === 'ok') continue
      reported.add(row.name)
      issues.push({ severity: 'error', code: state, module: row.name, rowId: row.id })
    }
    if (preset.kind === 'builtin' && preset.overridden === true) {
      try {
        const shipped = await readBuiltInPreset(preset.id, presetDir)
        if (shipped !== null && Array.isArray(shipped.plugins)) {
          const drift = presetDrift(shipped.plugins, preset.plugins)
          if (drift.added.length > 0) issues.push({ severity: 'warn', code: 'builtin-added', ids: drift.added })
          if (drift.removed.length > 0) issues.push({ severity: 'warn', code: 'builtin-removed', ids: drift.removed })
        }
      } catch {
        // An unreadable shipped preset leaves nothing to compare against.
      }
    }
    entries.push({
      id: preset.id,
      name: typeof preset.name === 'string' && preset.name.length > 0 ? preset.name : preset.id,
      kind: preset.kind,
      managed: preset.managed === true,
      issues,
    })
  }
  return { entries, ...healthSummary(entries) }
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
  const presetDir = shippedPresetDir(ctx)
  const shipped = new Set(shippedPresetIds(presetDir))
  const managedById = new Map(model.presets.map((preset) => [preset.id, preset]))
  const rowsById = new Map(registry.map((row) => [row.id, row]))
  const presets = []
  const seen = new Set()
  /**
   * One roster row per preset id, from every layer that mentions it. `kind`
   * names where its declaration lives; `managed` says this plugin owns a block
   * row for it; `conflict` says a created row duplicates a declaration another
   * layer already makes (the failure mode a shipped preset added by a DSH
   * update once caused).
   */
  const consider = (id) => {
    if (seen.has(id)) return
    seen.add(id)
    const own = managedById.get(id)
    const row = rowsById.get(id)
    const declared = declarations.byId.get(id) ?? []
    // This plugin's own row is a declaration too; it is not a second declaration.
    const ownRowId = own === undefined ? undefined : own.adopted === true ? own.rowId : `${ROW_PREFIX}${own.id}`
    const external = declared.filter((entry) => entry.rowId !== ownRowId)
    const kind = shipped.has(id) ? 'builtin' : (external.length > 0 ? 'plugin' : 'created')
    const sourcePlugins = external[0]?.config?.plugins
    const plugins = own !== undefined && Array.isArray(own.plugins)
      ? cleanValue(own.plugins)
      : (Array.isArray(sourcePlugins) ? cleanValue(sourcePlugins) : undefined)
    const rowId = own?.adopted === true
      ? own.rowId
      : (external[0]?.rowId ?? (shipped.has(id) ? `preset-${id}` : undefined))
    const conflict = duplicateDeclaration({
      id,
      managedCreated: own !== undefined && own.adopted !== true,
      declaredRowIds: external.map((entry) => entry.rowId),
      shipped: shipped.has(id),
    })
    presets.push({
      ...(row ?? {}),
      id,
      ...(own === undefined ? {} : {
        name: own.name ?? row?.name,
        description: own.description ?? row?.description,
        order: own.order ?? row?.order,
      }),
      ...(plugins === undefined ? {} : { plugins }),
      kind,
      managed: own !== undefined,
      overridden: own?.adopted === true,
      ...(rowId === undefined ? {} : { rowId }),
      editable: own !== undefined || rowId !== undefined,
      locked: model.locks.includes(id),
      ...(conflict === undefined ? {} : { conflict }),
      ...(own !== undefined && row === undefined ? { pending: true } : {}),
    })
  }
  for (const row of registry) consider(row.id)
  for (const id of managedById.keys()) consider(id)
  for (const id of declarations.byId.keys()) consider(id)
  for (const id of shipped) consider(id)
  for (const preset of presets) {
    if (preset.plugins !== undefined || preset.kind !== 'builtin') continue
    try {
      const file = await readBuiltInPreset(preset.id, presetDir)
      if (file !== null && Array.isArray(file.plugins)) preset.plugins = cleanValue(file.plugins)
    } catch {
      // a shipped preset this installation cannot read stays view-only
    }
  }
  const tombstoned = new Set(model.tombstones)
  for (const preset of presets) {
    // A tombstone turns a declaration another layer makes off; the row keeps
    // existing in the Loader as a disabled entry, so the roster can offer
    // "enable" instead of pretending the preset is gone.
    if (preset.rowId !== undefined && tombstoned.has(preset.rowId)) {
      preset.disabled = true
      delete preset.pending
      continue
    }
    if (preset.pending === true && preset.conflict === undefined && preset.broken === undefined) {
      preset.broken = 'not registered by the Loader (activation failed; see the Host log)'
    }
  }
  presets.sort((a, b) => {
    return (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id)
  })
  const inventory = buildInventory(ctx)
  const profileDir = ctx.get('profileContext')?.dir
  const inactiveRows = await addInactiveBundlePackages(ctx, inventory.packages, profileDir)
  const presetTrees = []
  for (const preset of presets) {
    if (Array.isArray(preset.plugins)) presetTrees.push(preset.plugins)
  }
  for (const declaration of declarations.rows) {
    if (Array.isArray(declaration.config?.plugins)) presetTrees.push(declaration.config.plugins)
  }
  addPresetOnlyPackages(ctx, inventory.packages, presetTrees)
  const mountedModules = new Set()
  for (const pkg of inventory.packages) {
    for (const row of pkg.rows) {
      if (row.source === 'global') mountedModules.add(row.moduleName)
    }
  }
  const health = await buildHealth(ctx, presets, presetDir, mountedModules)
  return {
    ok: true,
    profile: profileFacts(ctx),
    config: { sidebarEntry: config?.sidebarEntry !== false },
    revision: blockRevision(extractBlock(text) ?? ''),
    lifecycle: lifecycleOf(model),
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
    health,
    cleanup: { candidates: cleanupCandidates(presets, health.entries) },
  }
}

/** Structured source of a preset that is not managed by this plugin. */
async function presetSource(ctx, id) {
  if (typeof id !== 'string' || id.length === 0) throw new Error('id is required')
  const declaration = presetDeclarations(ctx).byId.get(id)?.[0]
  const model = parseBlock(extractBlock(await readPatch(patchPathOf(ctx))) ?? '')
  const overridden = model.presets.some((preset) => preset.id === id && preset.adopted === true)
  const builtIn = await readBuiltInPreset(id, shippedPresetDir(ctx))
  if (builtIn !== null && !overridden) {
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
  if (declaration !== undefined && Array.isArray(declaration.config.plugins)) {
    // A declaration another layer makes (including this plugin's own override)
    // keeps groups, isolate and `!!js` expressions the registry flattens away.
    return {
      ok: true,
      id,
      kind: 'declaration',
      name: typeof declaration.config.name === 'string' ? declaration.config.name : undefined,
      description: typeof declaration.config.description === 'string' ? declaration.config.description : undefined,
      order: typeof declaration.config.order === 'number' ? declaration.config.order : undefined,
      plugins: cleanValue(declaration.config.plugins),
      rowId: declaration.rowId,
    }
  }
  if (builtIn !== null) {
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
  const builtIn = await readBuiltInPreset(id, shippedPresetDir(ctx))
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
  await writePatchAtomic(path, nextText, { backup: true })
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
      // Rollback restores the pre-change text without overwriting the
      // recovery copy written before this transaction.
      await writePatchAtomic(path, previous, { backup: false })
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

/** Schema facts for `/state`; never throws, so a damaged block stays visible. */
function lifecycleOf(model) {
  const schemaVersion = Number.isInteger(model?.schemaVersion) ? model.schemaVersion : 0
  return {
    schemaVersion,
    latestSchemaVersion: CURRENT_SCHEMA_VERSION,
    pendingMigrations: pendingMigrations(schemaVersion),
    ...(typeof model?.parseError === 'string' && model.parseError.length > 0 ? { parseError: model.parseError } : {}),
  }
}

/** Managed-only extras are carried across a UI save that cannot see them. */
function carryManagedExtras(prior, incoming) {
  const carried = {}
  if (prior === undefined || prior === null) return carried
  if (incoming?.extra === undefined && prior.extra !== undefined) carried.extra = prior.extra
  if (incoming?.wrapperExtra === undefined && prior.wrapperExtra !== undefined) carried.wrapperExtra = prior.wrapperExtra
  return carried
}

async function savePresets(ctx, config, body) {
  const presets = body?.presets
  const problems = validatePresets(presets)
  if (problems.length > 0) return { ok: false, error: 'invalid preset payload', problems }
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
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
    const current = parseBlock(previousBlock)
    const blocked = modelWriteError(current)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    current.tombstones = liveTombstones(ctx, current)
    const locked = new Set(current.locks)
    const declarations = presetDeclarations(ctx)
    const shipped = new Set(shippedPresetIds(shippedPresetDir(ctx)))
    /**
     * The Loader row a saved preset overrides, if it edits a declaration another
     * layer already makes. A preset this plugin created itself keeps its own
     * `preset-studio-<id>` row and must not take over anything.
     */
    const overrideRowOf = (preset) => {
      const own = current.presets.find((candidate) => candidate.id === preset.id)
      if (own !== undefined && own.adopted === true && typeof own.rowId === 'string') return own.rowId
      if (typeof preset.overrideRowId === 'string' && preset.overrideRowId.length > 0) return preset.overrideRowId
      return undefined
    }
    const tombstones = [...current.tombstones]
    const removed = []
    const merged = []
    for (const incoming of presets) {
      const own = current.presets.find((candidate) => candidate.id === incoming.id)
      if (locked.has(incoming.id)) {
        if (own !== undefined) {
          merged.push(own)
          continue
        }
      }
      const preserved = carryManagedExtras(own, incoming)
      const rowId = overrideRowOf(incoming)
      if (rowId !== undefined) {
        const preset = await materializeShippedExpressions(ctx, incoming)
        merged.push({ ...preset, ...preserved, adopted: true, rowId })
        continue
      }
      // Creating a preset may not reuse an id another layer already declares: the
      // second declaration fails to register (`Duplicate agent preset`) and the
      // preset disappears from every selection surface.
      const declared = (declarations.byId.get(incoming.id) ?? []).filter((entry) => entry.rowId !== `${ROW_PREFIX}${incoming.id}`)
      const collision = declared[0] ?? (shipped.has(incoming.id) ? { rowId: `preset-${incoming.id}` } : undefined)
      if (collision !== undefined) {
        return {
          ok: false,
          error: `preset id "${incoming.id}" is already declared by ${collision.rowId}; rename this preset or edit that declaration instead`,
          problems: [`${incoming.id}: duplicate declaration ${collision.rowId}`],
        }
      }
      merged.push({ ...incoming, ...preserved, adopted: false })
    }
    for (const own of current.presets) {
      if (presets.some((preset) => preset.id === own.id)) continue
      // A locked preset the draft did not submit is kept, never silently removed.
      if (locked.has(own.id)) {
        merged.push(own)
        continue
      }
      removed.push(own.id)
      // Dropping an override restores the declaration another layer made; it is
      // never tombstoned, because the preset itself was not created here.
    }
    const locks = current.locks.filter((id) => !removed.includes(id))
    const probeProblems = await probePresets(ctx, merged)
    if (probeProblems.length > 0) {
      return { ok: false, error: 'preset composition cannot activate', problems: probeProblems }
    }
    const nextBlock = buildBlock({ schemaVersion: current.schemaVersion, presets: merged, tombstones, locks })
    return applyAndReconcile(ctx, path, previous, nextBlock)
  })
}

/**
 * Remove a preset from the roster.
 *
 * `mode` names what happens to the declaration:
 *  - `delete`  a preset this plugin created: drop its insert row;
 *  - `revert`  an override: drop the override row, restoring the declaration
 *              another layer makes;
 *  - `disable` a declaration this plugin does not own: keep it but disable its
 *              Loader row with a tombstone.
 *
 * The default picks the mode from where the declaration lives, so a client
 * that sends only `{ id }` still does the right thing.
 */
async function deletePreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    model.tombstones = liveTombstones(ctx, model)
    if (model.locks.includes(id)) return { ok: false, error: 'preset is locked; unlock it first' }
    const own = model.presets.find((preset) => preset.id === id)
    const declarations = presetDeclarations(ctx)
    const external = (declarations.byId.get(id) ?? []).filter((entry) => own?.adopted !== true || entry.rowId !== own.rowId)
    const mode = typeof body?.mode === 'string' && body.mode.length > 0
      ? body.mode
      : deleteModeOf({ managed: own !== undefined, overridden: own?.adopted === true })
    if (mode === 'delete' || mode === 'revert') {
      if (own === undefined) {
        return { ok: false, error: `${id} is not managed by the preset workshop; use mode "disable" to turn off a declaration another layer makes` }
      }
      model.presets = model.presets.filter((preset) => preset.id !== id)
    } else if (mode === 'disable') {
      const rowId = own?.adopted === true
        ? own.rowId
        : (external[0]?.rowId ?? (own === undefined ? `preset-${id}` : `${ROW_PREFIX}${own.id}`))
      if (own !== undefined) model.presets = model.presets.filter((preset) => preset.id !== id)
      if (typeof rowId === 'string' && rowId.length > 0 && !model.tombstones.includes(rowId)) model.tombstones.push(rowId)
    } else {
      return { ok: false, error: `unknown delete mode: ${mode}` }
    }
    model.locks = model.locks.filter((lockId) => lockId !== id)
    return applyAndReconcile(ctx, path, previous, buildBlock(model))
  })
}

/**
 * Explicit cleanup of presets that reference modules this installation lost.
 *
 * `prune` drops rows whose modules are provably missing or no longer plugins;
 * `delete` removes the preset itself (delete / revert an override / disable a
 * declaration another layer makes), mirroring deletePreset's three modes.
 * Locked presets are always skipped. Nothing is ever migrated or regenerated.
 * `dryRun: true` computes the same changed/skipped lists and runs the same
 * validation, including probes, but never writes.
 */
async function cleanupPresets(ctx, config, body) {
  const mode = body?.mode
  if (mode !== 'prune' && mode !== 'delete') {
    return { ok: false, error: 'mode must be "prune" or "delete"' }
  }
  const ids = Array.isArray(body?.ids)
    ? [...new Set(body.ids.filter((id) => typeof id === 'string' && id.length > 0))]
    : []
  if (ids.length === 0) return { ok: false, error: 'ids must be a non-empty array of preset ids' }
  const dryRun = body?.dryRun === true
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    model.tombstones = liveTombstones(ctx, model)
    const built = await buildState(ctx, config)
    const presetById = new Map(built.presets.map((preset) => [preset.id, preset]))
    const healthById = new Map()
    for (const entry of built.health.entries) {
      if (!healthById.has(entry.id)) healthById.set(entry.id, entry)
    }
    const changed = []
    const skipped = []
    if (mode === 'prune') {
      const candidateById = new Map(built.cleanup.candidates.map((candidate) => [candidate.id, candidate]))
      const probeList = []
      for (const id of ids) {
        const preset = presetById.get(id)
        if (preset === undefined) { skipped.push({ id, reason: 'missing' }); continue }
        if (preset.locked === true) { skipped.push({ id, reason: 'locked' }); continue }
        if (preset.editable === false) { skipped.push({ id, reason: 'not-editable' }); continue }
        const candidate = candidateById.get(id)
        if (candidate === undefined) { skipped.push({ id, reason: 'already-clean' }); continue }
        const invalid = invalidModulesFromIssues(healthById.get(id)?.issues)
        const plan = pruneInvalidRows(preset.plugins, invalid)
        const own = model.presets.find((entry) => entry.id === id)
        let writtenPlugins = plan.plugins
        if (own !== undefined) {
          own.plugins = plan.plugins
        } else {
          const meta = {}
          if (typeof preset.name === 'string' && preset.name.length > 0) meta.name = preset.name
          if (typeof preset.description === 'string' && preset.description.length > 0) meta.description = preset.description
          if (typeof preset.order === 'number' && Number.isFinite(preset.order)) meta.order = preset.order
          const entry = { id, ...meta, plugins: plan.plugins, overrideRowId: preset.rowId }
          if (shippedPresetIds(shippedPresetDir(ctx)).includes(id)) {
            writtenPlugins = (await materializeShippedExpressions(ctx, entry)).plugins
          }
          model.presets.push({ id, ...meta, plugins: writtenPlugins, adopted: true, rowId: preset.rowId })
        }
        changed.push({ id, action: 'prune', rows: plan.removedRows, groups: plan.removedGroups })
        probeList.push({ id, plugins: writtenPlugins })
      }
      if (probeList.length > 0) {
        const problems = await probePresets(ctx, probeList)
        if (problems.length > 0) return { ok: false, error: 'preset composition cannot activate', problems }
      }
    } else {
      const shipped = new Set(shippedPresetIds(shippedPresetDir(ctx)))
      for (const id of ids) {
        const preset = presetById.get(id)
        if (preset === undefined) { skipped.push({ id, reason: 'missing' }); continue }
        if (preset.locked === true) { skipped.push({ id, reason: 'locked' }); continue }
        const own = model.presets.find((entry) => entry.id === id)
        if (own !== undefined) {
          const action = own.adopted === true ? 'revert' : 'delete'
          model.presets = model.presets.filter((entry) => entry.id !== id)
          model.locks = model.locks.filter((lockId) => lockId !== id)
          changed.push({ id, action, rows: [], groups: 0 })
          continue
        }
        const shippedPreset = shipped.has(id)
        const hasRowId = typeof preset.rowId === 'string' && preset.rowId.length > 0
        if (preset.editable === false || (!hasRowId && !shippedPreset)) {
          skipped.push({ id, reason: 'not-editable' })
          continue
        }
        const rowId = hasRowId ? preset.rowId : (shippedPreset ? `preset-${id}` : `${ROW_PREFIX}${id}`)
        if (model.tombstones.includes(rowId)) {
          skipped.push({ id, reason: 'already-clean' })
          continue
        }
        model.tombstones.push(rowId)
        changed.push({ id, action: 'disable', rows: [], groups: 0 })
      }
    }
    if (changed.length === 0) {
      return {
        ok: true,
        mode,
        ...(dryRun ? { dryRun: true } : {}),
        changed: [],
        skipped,
        revision: blockRevision(previousBlock),
        applied: false,
        appliedNow: false,
      }
    }
    if (dryRun) {
      return {
        ok: true,
        mode,
        dryRun: true,
        changed,
        skipped,
        revision: blockRevision(previousBlock),
        applied: false,
        appliedNow: false,
      }
    }
    return { ...(await applyAndReconcile(ctx, path, previous, buildBlock(model))), mode, changed, skipped }
  })
}

/** Turn a tombstoned declaration back on. */
async function enablePreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    model.tombstones = liveTombstones(ctx, model)
    const shipped = new Set(shippedPresetIds(shippedPresetDir(ctx)))
    const rowId = presetDeclarations(ctx).byId.get(id)?.[0]?.rowId
      ?? (shipped.has(id) ? `preset-${id}` : `${ROW_PREFIX}${id}`)
    if (!model.tombstones.includes(rowId)) {
      return { ok: false, error: `no tombstone disables ${id} (row ${rowId})` }
    }
    model.tombstones = model.tombstones.filter((candidate) => candidate !== rowId)
    return applyAndReconcile(ctx, path, previous, buildBlock(model))
  })
}

/**
 * Take management of another layer's declaration by overriding its Loader row.
 * Kept for clients written before saving an edit created the override itself.
 */
async function adoptPreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    model.tombstones = liveTombstones(ctx, model)
    if (model.locks.includes(id)) return { ok: false, error: 'preset is locked; unlock it first' }
    if (model.presets.some((preset) => preset.id === id)) return { ok: false, error: 'preset is already managed' }
    const declaration = presetDeclarations(ctx).byId.get(id)?.[0]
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
  })
}

/**
 * Materialize `!!js` config values of a shipped preset before it is copied into
 * the profile patch.
 *
 * A shipped declaration evaluates its expressions against its own bundle file;
 * after the override moves the same rows into the profile patch, the Loader
 * would evaluate them against the profile instead, where the anchors (such as
 * `@deepseek-ai/dsh-agent-preset/package.json`) need not resolve. Overriding a
 * shipped preset therefore lands concrete values, exactly like copying it.
 */
async function materializeShippedExpressions(ctx, preset) {
  const dir = shippedPresetDir(ctx)
  if (!shippedPresetIds(dir).includes(preset.id)) return preset
  let shipped
  try {
    shipped = await readBuiltInPreset(preset.id, dir)
  } catch {
    return preset
  }
  if (shipped === null || !Array.isArray(shipped.plugins)) return preset
  const scope = expressionScope(ctx, shipped.source)
  const resolved = resolvePluginConfig(preset.plugins, (expression) => evaluateExpression(scope, expression), { skipDisabled: true })
  return { ...preset, plugins: resolved.plugins }
}

/**
 * Put the BEGIN marker back on a managed block that lost it.
 *
 * This is the recovery path for damage done by another tool: the rows are
 * provably ours (see findOrphanBlock), so the user does not have to hand-edit
 * YAML. Nothing else in the file is touched, the write goes through the same
 * reconcile + rollback as a save, and a legacy block is migrated on the way.
 */
async function repairBlock(ctx, body) {
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    if (findOrphanBlock(previous) === null) {
      return { ok: false, error: 'nothing to repair: no recognisable managed block is missing its marker' }
    }
    const next = replaceBlock(previous, buildBlock(model))
    return applyTextAndReconcile(ctx, path, previous, next)
  })
}

/** Lock or unlock a preset; locked presets are never rewritten. */
async function lockPreset(ctx, body) {
  const id = body?.id
  if (typeof id !== 'string' || id.length === 0) return { ok: false, error: 'id is required' }
  const path = patchPathOf(ctx)
  return withPatchLock(path, async () => {
    const previous = await readPatch(path)
    const previousBlock = extractBlock(previous) ?? ''
    const model = parseBlock(previousBlock)
    const blocked = modelWriteError(model)
    if (blocked !== null) return { ok: false, error: blocked }
    const conflict = conflictOf(body, previousBlock)
    if (conflict !== null) return conflict
    model.tombstones = liveTombstones(ctx, model)
    const locked = body?.locked === true
    model.locks = locked
      ? [...new Set([...model.locks, id])]
      : model.locks.filter((lockId) => lockId !== id)
    const nextBlock = buildBlock(model)
    const next = replaceBlock(previous, nextBlock)
    assertWritablePatch(next)
    // Locks are a comment-only change: no Loader reconcile is needed, and the
    // existing response shape stays intact.
    await writePatchAtomic(path, next, { backup: true })
    return { ok: true, locked, revision: blockRevision(nextBlock), appliedNow: false }
  })
}
