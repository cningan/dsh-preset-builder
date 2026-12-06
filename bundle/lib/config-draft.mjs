/**
 * Pure helpers for the natural-language config draft.
 *
 * The Host turns one sentence of intent into a candidate row `config`, shows a
 * field-level diff, and never writes it: the user applies it to the workbench
 * draft and the ordinary save/verify path still decides what reaches the file.
 *
 * Only first-party model routes may produce the draft. The draft has to obey a
 * plugin's Config schema, and the official routes are the ones whose JSON
 * adherence and data handling are predictable; there is no fallback to a
 * third-party provider.
 */

/** Provider ids allowed to produce a draft, in preference order. */
export const OFFICIAL_PROVIDERS = Object.freeze(['deepseek-official', 'deepseek-account'])

/** Longest instruction accepted from the workbench. */
export const MAX_INSTRUCTION = 2000

/** Longest serialized current config accepted from the workbench. */
export const MAX_CONFIG_CHARS = 20000

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Schemastery schemas are callable nodes, so both shapes must count. */
function isSchemaNode(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function')
}

/** Keep only the registered first-party routes, in the declared order. */
export function officialProviders(providers) {
  return (Array.isArray(providers) ? providers : [])
    .filter((provider) => provider !== null && typeof provider === 'object' && OFFICIAL_PROVIDERS.includes(provider.id))
}

function schemaMeta(node) {
  const meta = node.meta !== null && typeof node.meta === 'object' ? node.meta : {}
  const spec = {}
  const description = meta.description ?? meta.comment
  if (typeof description === 'string' && description.length > 0) spec.description = description
  if (meta.default !== undefined && typeof meta.default !== 'function') spec.default = meta.default
  if (typeof meta.min === 'number') spec.min = meta.min
  if (typeof meta.max === 'number') spec.max = meta.max
  return spec
}

/**
 * Render one schemastery node as a JSON description the model can follow.
 *
 * Schemastery's own `toJSON()` is a uid/refs graph built for the settings
 * form renderer; a model reads nested field descriptions far better.
 */
export function describeSchema(node, depth = 0) {
  if (!isSchemaNode(node) || depth > 6) return { type: 'value' }
  const type = typeof node.type === 'string' ? node.type : 'value'
  const spec = { type, ...schemaMeta(node) }
  if (type === 'const') return { type: 'const', value: node.value }
  if (type === 'object') {
    const dict = node.dict !== null && typeof node.dict === 'object' ? node.dict : {}
    const keys = Object.keys(dict)
    spec.type = 'object'
    spec.fields = Object.fromEntries(keys.map((key) => [key, describeSchema(dict[key], depth + 1)]))
    return spec
  }
  if (type === 'dict') {
    return { ...spec, type: 'object', values: describeSchema(node.inner, depth + 1) }
  }
  if (type === 'array') {
    return { ...spec, type: 'array', items: describeSchema(node.inner, depth + 1) }
  }
  if (type === 'union') {
    const list = Array.isArray(node.list) ? node.list : []
    const values = list.map((child) => (child?.type === 'const' ? child.value : undefined))
    if (list.length > 0 && values.every((value) => value !== undefined)) return { type: 'enum', values }
    return { ...spec, type: 'union', options: list.map((child) => describeSchema(child, depth + 1)) }
  }
  return spec
}

/** Field paths the schema does not declare, as `foo.bar` strings. */
export function undeclaredFields(node, value, prefix = '', out = [], depth = 0) {
  if (!isSchemaNode(node) || depth > 6 || !isPlainObject(value)) return out
  if (node.type !== 'object' || node.dict === null || typeof node.dict !== 'object') return out
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node.dict, key)) out.push(prefix + key)
  }
  for (const [key, child] of Object.entries(node.dict)) {
    if (Object.hasOwn(value, key)) undeclaredFields(child, value[key], prefix + key + '.', out, depth + 1)
  }
  return out
}

/**
 * Check one candidate config against the plugin's own Config schema.
 *
 * Unknown keys are reported explicitly: a schema object drops them silently,
 * and the Loader's own config object would then differ from what the user saw.
 * Type, range and default materialization stay with schemastery by calling the
 * schema the same way the Loader does.
 */
export function validateConfigValue(schema, value) {
  if (!isPlainObject(value)) return ['the draft must be a JSON object']
  const issues = []
  for (const field of undeclaredFields(schema, value)) issues.push(`${field} is not a declared field`)
  if (issues.length === 0 && typeof schema === 'function') {
    try {
      schema(value)
    } catch (error) {
      issues.push(error instanceof Error ? error.message : String(error))
    }
  }
  return issues
}

/** Field names whose values never leave the Host, whatever their type. */
const SECRET_KEY = /(?:^|[._-])(?:api[-_]?key|apikey|secret|token|password|passwd|credential|private[-_]?key)(?:$|[._-])/i

/** Placeholder a redacted value is shown as to the model. */
export const HIDDEN = '<hidden>'

/**
 * Replace secret-looking values with {@link HIDDEN} and remember them.
 *
 * A preset row's config can carry a literal API key. The draft request goes to
 * a first-party route, but a third-party credential must not travel there at
 * all; the value is restored after the reply instead of being asked for.
 */
export function redactConfig(value, prefix = '', hidden = [], depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item, index) => redactConfig(item, `${prefix}[${index}]`, hidden, depth + 1))
  const out = {}
  for (const [key, child] of Object.entries(value)) {
    const path = prefix.length === 0 ? key : `${prefix}.${key}`
    if (SECRET_KEY.test(key) && child !== null && child !== undefined && typeof child !== 'object') {
      hidden.push({ path, value: child })
      out[key] = HIDDEN
      continue
    }
    out[key] = redactConfig(child, path, hidden, depth + 1)
  }
  return out
}

function assignPath(root, path, value) {
  const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.')
  let node = root
  for (let index = 0; index < parts.length - 1; index += 1) {
    const key = parts[index]
    if (node === null || typeof node !== 'object' || !(key in node)) return
    node = node[key]
  }
  const last = parts[parts.length - 1]
  if (node !== null && typeof node === 'object') node[last] = value
}

/** Put the redacted values back, whatever the model did with the placeholder. */
export function restoreConfig(config, hidden) {
  const restored = config === null || typeof config !== 'object' ? {} : JSON.parse(JSON.stringify(config))
  for (const entry of Array.isArray(hidden) ? hidden : []) assignPath(restored, entry.path, entry.value)
  return restored
}

const SYSTEM = [
  'You turn one short instruction into a plugin configuration object.',
  'Reply with one JSON object and nothing else, shaped like:',
  '{"config": {...}, "rationale": "<one sentence in the language of the instruction>"}',
  'Rules:',
  '- Use only fields declared in the schema. Never invent, rename or nest fields.',
  '- Keep every field you are not asked to change exactly as it appears in the current configuration.',
  '- Respect the declared types: strings stay strings, numbers stay numbers, booleans stay booleans.',
  '- Values shown as "<hidden>" are secrets that never leave the Host; repeat them unchanged and do not invent them.',
  '- If the instruction cannot be satisfied, return the current configuration unchanged and explain why in rationale.',
].join('\n')

/**
 * Build the one model request for a draft.
 *
 * The model sees this row only: its id, module name, current config, the schema
 * of that config, and the user's sentence. The rest of the composition stays
 * Host-side.
 */
export function buildDraftPrompt({ rowId, name, currentConfig, schemaSpec, instruction, issues }) {
  const sections = [
    `Plugin: ${name}`,
    typeof rowId === 'string' && rowId.length > 0 ? `Row id: ${rowId}` : '',
    'Current configuration (JSON):',
    JSON.stringify(isPlainObject(currentConfig) ? currentConfig : {}, null, 2),
    'Field schema (JSON):',
    JSON.stringify(schemaSpec, null, 2),
    `Instruction: ${instruction}`,
  ]
  if (Array.isArray(issues) && issues.length > 0) {
    sections.push(`The previous attempt was rejected: ${issues.join('; ')}. Fix exactly that and try again.`)
  }
  return {
    system: SYSTEM,
    messages: [{ role: 'user', content: [{ type: 'text', text: sections.filter((line) => line.length > 0).join('\n') }] }],
  }
}

function firstJsonObject(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  const body = fenced === null ? text : fenced[1]
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(body.slice(start, end + 1))
  } catch {
    return null
  }
}

/**
 * Read `{config, rationale}` out of a model reply.
 *
 * A model that answers with the bare config is accepted too; the envelope is a
 * convenience, not a contract the draft depends on.
 */
export function parseDraftResponse(text) {
  const parsed = firstJsonObject(String(text ?? ''))
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('the model did not return a JSON object')
  }
  const envelope = Object.hasOwn(parsed, 'config')
  if (envelope && !isPlainObject(parsed.config)) throw new Error('the model did not return a configuration object')
  const config = envelope ? parsed.config : parsed
  if (!isPlainObject(config)) throw new Error('the model did not return a configuration object')
  const rationale = envelope && typeof parsed.rationale === 'string' ? parsed.rationale.trim() : ''
  return { config, rationale }
}
