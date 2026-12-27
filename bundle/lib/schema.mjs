/**
 * Schema lifecycle for the managed block inside the profile user patch layer.
 *
 * The block is the only source of truth. A `# schema: N` comment inside the
 * module names the data format; blocks written before that comment existed
 * are version 0. Migrations are pure, registered steps that run one version
 * at a time, so a future format can be introduced without guessing.
 */
export const CURRENT_SCHEMA_VERSION = 1

const MIGRATIONS = new Map()

export class UnsupportedSchemaError extends Error {
  constructor(schemaVersion, supportedVersion = CURRENT_SCHEMA_VERSION) {
    super(`managed block schema version ${schemaVersion} is newer than supported version ${supportedVersion}`)
    this.name = 'UnsupportedSchemaError'
    this.schemaVersion = schemaVersion
    this.supportedVersion = supportedVersion
  }
}

/** Register the step that lifts a model from `from` to `from + 1`. */
export function registerMigration(from, migrate) {
  if (!Number.isInteger(from) || from < 0) throw new TypeError('migration origin must be a non-negative integer')
  if (typeof migrate !== 'function') throw new TypeError('migration must be a function')
  MIGRATIONS.set(from, migrate)
}

// Version 0 (no schema comment) is format-compatible with 1; the step only
// makes the version explicit. Future steps transform data here.
registerMigration(0, (model) => ({ ...model, schemaVersion: 1 }))

/** Read the schema version from raw block text, a model, or a legacy payload. */
export function detectSchema(raw) {
  if (typeof raw === 'string') {
    const line = /^#[ \t]*schema:[ \t]*(\d+)[ \t]*\r?$/gm
    let version = 0
    let match
    while ((match = line.exec(raw)) !== null) version = Number(match[1])
    return version
  }
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)
    && Number.isInteger(raw.schemaVersion) && raw.schemaVersion >= 0) {
    return raw.schemaVersion
  }
  return 0
}

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

const CONFIG_RESERVED = new Set(['id', 'name', 'description', 'order', 'plugins'])
const WRAPPER_RESERVED = new Set(['id', 'name', 'config'])

function cleanExtra(extra, reserved) {
  const result = {}
  for (const [key, value] of Object.entries(plainObject(extra) ?? {})) {
    if (reserved.has(key) || value === undefined) continue
    result[key] = value
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/**
 * Normalize a model without knowing its version. Unknown preset-config and
 * loader-row wrapper keys live in `extra` / `wrapperExtra` and are preserved;
 * transient fields a caller happens to carry (for example `overrideRowId`)
 * are dropped so they can never leak into the written preset config or into
 * the UI roster. Pure: the input is never mutated.
 */
export function normalizeModel(raw) {
  const source = Array.isArray(raw)
    ? { schemaVersion: 0, presets: raw, tombstones: [], locks: [] }
    : (plainObject(raw) ?? {})
  const schemaVersion = Number.isInteger(source.schemaVersion) && source.schemaVersion >= 0 ? source.schemaVersion : 0
  const presets = []
  for (const item of Array.isArray(source.presets) ? source.presets : []) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    if (typeof item.id !== 'string') continue
    const preset = {
      id: item.id,
      name: typeof item.name === 'string' ? item.name : undefined,
      description: typeof item.description === 'string' ? item.description : undefined,
      order: typeof item.order === 'number' ? item.order : undefined,
      plugins: Array.isArray(item.plugins) ? [...item.plugins] : [],
    }
    if (item.adopted === true) preset.adopted = true
    else if (item.adopted === false) preset.adopted = false
    if (typeof item.rowId === 'string' && item.rowId.length > 0) preset.rowId = item.rowId
    const extra = cleanExtra(item.extra, CONFIG_RESERVED)
    if (extra !== undefined) preset.extra = extra
    const wrapperExtra = cleanExtra(item.wrapperExtra, WRAPPER_RESERVED)
    if (wrapperExtra !== undefined) preset.wrapperExtra = wrapperExtra
    presets.push(preset)
  }
  const tombstones = Array.isArray(source.tombstones)
    ? [...new Set(source.tombstones.filter((value) => typeof value === 'string' && value.length > 0))]
    : []
  const locks = Array.isArray(source.locks)
    ? [...new Set(source.locks.filter((value) => typeof value === 'string' && value.length > 0))]
    : []
  return { schemaVersion, presets, tombstones, locks }
}

/**
 * Run registered migrations one version at a time.
 * Returns `{ model, applied }`; `applied` lists the steps that ran. Pure and
 * idempotent at the data level: re-running the same step yields the same
 * model, and asking for the version a model already has applies nothing.
 * A version newer than this build understands throws UnsupportedSchemaError.
 */
export function migrateModel(model, from = detectSchema(model), to = CURRENT_SCHEMA_VERSION) {
  if (!Number.isInteger(from) || from < 0) throw new RangeError(`invalid schema version: ${from}`)
  if (!Number.isInteger(to) || to < 0) throw new RangeError(`invalid target schema version: ${to}`)
  if (from > CURRENT_SCHEMA_VERSION || to > CURRENT_SCHEMA_VERSION) {
    throw new UnsupportedSchemaError(Math.max(from, to), CURRENT_SCHEMA_VERSION)
  }
  if (to < from) throw new RangeError(`cannot downgrade schema from ${from} to ${to}`)
  let current = normalizeModel(model)
  current.schemaVersion = from
  const applied = []
  for (let version = from; version < to; version += 1) {
    const step = MIGRATIONS.get(version)
    if (typeof step !== 'function') throw new Error(`no schema migration registered for version ${version} -> ${version + 1}`)
    const next = step(current)
    if (next === null || typeof next !== 'object' || Array.isArray(next)) {
      throw new Error(`schema migration ${version} -> ${version + 1} did not return a model`)
    }
    current = normalizeModel({ ...next, schemaVersion: version + 1 })
    current.schemaVersion = version + 1
    applied.push(`${version}->${version + 1}`)
  }
  return { model: current, applied }
}

/** Step labels still needed to bring `from` up to the current schema. */
export function pendingMigrations(from = 0, to = CURRENT_SCHEMA_VERSION) {
  if (!Number.isInteger(from) || from < 0 || from >= to) return []
  const pending = []
  for (let version = from; version < to; version += 1) pending.push(`${version}->${version + 1}`)
  return pending
}

/**
 * Why a parsed model cannot be written, or `null` when it can.
 * Covers unparseable blocks and blocks written by a newer format.
 */
export function modelWriteError(model) {
  if (model === null || typeof model !== 'object') return null
  if (typeof model.parseError === 'string' && model.parseError.length > 0) {
    return `the managed block is not valid YAML (${model.parseError}); refusing to write`
  }
  if (Number.isInteger(model.schemaVersion) && model.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return `the managed block uses schema ${model.schemaVersion}, but this version supports schema ${CURRENT_SCHEMA_VERSION}; refusing to write`
  }
  return null
}
