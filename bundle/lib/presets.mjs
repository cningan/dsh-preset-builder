/**
 * Preset sources.
 *
 * Managed presets are read from the managed block. Shipped presets are read
 * from the installed Web bundle's preset patch files, which keep groups,
 * isolate and `!!js` expressions that the registry's viewing API flattens away.
 *
 * The shipped id list is **read from the directory**, never hardcoded: DSH
 * ships a new preset by adding a file, and a plugin that kept a fixed list
 * would silently misclassify it (this is exactly what broke after DSH added
 * the `chat` preset).
 */
import { existsSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { AGENT_PRESET } from './patch.mjs'
import { parseYaml } from './yaml.mjs'

const PRESETS_DIR = join('node_modules', '@deepseek-ai', 'dsh-web-app', 'presets')

/** Locate the `dsh` installation root when the app is packaged. */
export function installRoot() {
  const candidates = []
  if (typeof process.resourcesPath === 'string' && process.resourcesPath.length > 0) {
    candidates.push(join(process.resourcesPath, 'app.asar', 'dsh'))
    candidates.push(join(process.resourcesPath, 'app', 'dsh'))
  }
  candidates.push(join(dirname(process.execPath), 'resources', 'app.asar', 'dsh'))
  for (const candidate of candidates) {
    if (existsSync(join(candidate, PRESETS_DIR))) return candidate
  }
  return undefined
}

/**
 * Ids of the presets the installed Web bundle ships, discovered from its
 * preset directory. An empty list (an installation this plugin cannot inspect)
 * is not an error: every preset then behaves as a preset another layer
 * declares, and the id-conflict guard falls back to the Loader declarations.
 */
export function shippedPresetIds(extraDir) {
  const dirs = []
  const root = installRoot()
  if (root !== undefined) dirs.push(join(root, PRESETS_DIR))
  if (typeof extraDir === 'string' && extraDir.length > 0) dirs.push(extraDir)
  for (const dir of dirs) {
    try {
      return readdirSync(dir)
        .map((file) => /^(.+)\.patch\.ya?ml$/.exec(file))
        .filter((match) => match !== null)
        .map((match) => match[1])
        .sort()
    } catch {
      continue
    }
  }
  return []
}

/** Whether the installed Web bundle ships a preset with this id. */
export function isShippedPresetId(id) {
  return typeof id === 'string' && shippedPresetIds().includes(id)
}

function presetFileCandidates(base, id) {
  return [
    join(base, `${id}.patch.yml`),
    join(base, `${id}.patch.yaml`),
  ]
}

/** Read the declaration of a shipped preset from its patch file. */
export async function readShippedPreset(id, extraDir) {
  const root = installRoot()
  const dirs = []
  if (root !== undefined) dirs.push(join(root, PRESETS_DIR))
  if (typeof extraDir === 'string' && extraDir.length > 0) dirs.push(extraDir)
  for (const file of dirs.flatMap((dir) => presetFileCandidates(dir, id))) {
    let text
    try {
      text = await readFile(file, 'utf8')
    } catch {
      continue
    }
    let data
    try {
      data = parseYaml(text)
    } catch {
      continue
    }
    if (!Array.isArray(data)) continue
    for (const patch of data) {
      if (patch === null || typeof patch !== 'object' || !Array.isArray(patch.insert)) continue
      for (const row of patch.insert) {
        if (row === null || typeof row !== 'object') continue
        if (row.name !== AGENT_PRESET) continue
        const config = row.config
        if (config === null || typeof config !== 'object') continue
        if (config.id !== id) continue
        return {
          id,
          name: typeof config.name === 'string' ? config.name : undefined,
          description: typeof config.description === 'string' ? config.description : undefined,
          order: typeof config.order === 'number' ? config.order : undefined,
          plugins: Array.isArray(config.plugins) ? config.plugins : [],
          kind: 'shipped',
          source: file,
        }
      }
    }
  }
  return null
}

/** Historical name kept for the Host half and its tests. */
export const readBuiltInPreset = readShippedPreset

/** Registry viewing API, used when no source file is reachable. */
export async function readRegistryDocument(ctx, id) {
  const presets = ctx.get('agentPresets')
  if (presets === undefined || typeof presets.readDocument !== 'function') return null
  try {
    const document = await presets.readDocument(id)
    if (document === null || typeof document !== 'object') return null
    let plugins = []
    try {
      const parsed = parseYaml(String(document.content ?? ''))
      if (Array.isArray(parsed)) plugins = parsed
    } catch {
      plugins = []
    }
    return {
      id,
      name: typeof document.name === 'string' ? document.name : undefined,
      description: typeof document.description === 'string' ? document.description : undefined,
      plugins,
      kind: 'view',
      yaml: typeof document.content === 'string' ? document.content : '',
    }
  } catch {
    return null
  }
}

/**
 * Rows of the custom-preset column: managed drafts first, then the declarations
 * the Host reports as foreign.
 *
 * One preset id may sit in both lists. A warm client draft outlives a Host
 * reload, so the page can still hold its copy while the Host already reports the
 * same id as an external declaration; concatenating the two lists renders one
 * preset twice, and because the column selects by id, clicking either row
 * highlights both. One id gets one row, and the draft keeps it because that is
 * the copy the user is editing.
 *
 * Golden contract for the synced copy in `client.js`; exercised by test/unit.mjs.
 */
export function mergeCustomRows(draft, foreign) {
  const taken = new Set()
  const rows = []
  for (const preset of [...draft, ...foreign]) {
    if (taken.has(preset.id)) continue
    taken.add(preset.id)
    rows.push(preset)
  }
  return rows
}

/**
 * Whether a preset this plugin created duplicates a declaration another layer
 * already makes.
 *
 * Two declarations of one id cannot both register: the second one fails with
 * `Duplicate agent preset: <id>` and disappears from every selection surface.
 * A DSH release that ships a new preset can therefore break a profile that
 * already used that id for a created preset — the roster must show the conflict
 * and the save must refuse to create another one.
 *
 * @param {{ id: string, managedCreated: boolean, declaredRowIds?: string[], shipped?: boolean }} input
 * @returns `{ kind, rowIds }` describing the conflicting declaration, or undefined.
 */
export function duplicateDeclaration({ id, managedCreated, declaredRowIds = [], shipped = false }) {
  if (managedCreated !== true) return undefined
  const rowIds = declaredRowIds.length > 0 ? [...declaredRowIds] : shipped ? [`preset-${id}`] : []
  if (rowIds.length === 0) return undefined
  return { kind: shipped ? 'builtin' : 'plugin', rowIds }
}

/**
 * Which removal action fits a preset.
 *
 *  - `delete`  a created preset: drop its insert row;
 *  - `revert`  an override: drop the override row, restoring the declaration
 *              another layer makes;
 *  - `disable` a declaration this plugin does not own: tombstone its row.
 * @param {{ managed: boolean, overridden?: boolean }} input
 * @returns {'delete' | 'revert' | 'disable'}
 */
export function deleteModeOf({ managed, overridden }) {
  if (managed !== true) return 'disable'
  return overridden === true ? 'revert' : 'delete'
}
