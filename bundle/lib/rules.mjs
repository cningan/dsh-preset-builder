/**
 * Pure collectability and root-registry conflict rules shared by the client
 * contract tests.
 *
 * The Web client ships as one plain-JS file, so it keeps a small copy of these
 * functions; test/unit.mjs treats this module as the golden contract. Keep the
 * two copies in sync when changing the matching rules.
 */

export function isGroup(row) {
  return row !== null && typeof row === 'object' && row.group === true && Array.isArray(row.config)
}

export function walkRows(rows, visit) {
  if (!Array.isArray(rows)) return
  for (const row of rows) {
    visit(row)
    if (isGroup(row)) walkRows(row.config, visit)
  }
}

export function rowState(row) {
  if (row.disabled === true) return 'disabled'
  if (row.disabled !== undefined && row.disabled !== null) return 'conditional'
  return 'enabled'
}

export function isCollectableRow(row) {
  if (row.bundleActive === false) {
    return row.disabled?.kind === 'static' || row.disabled?.kind === 'none'
  }
  return row.enabled === false && (row.disabled?.kind === 'static' || row.disabled?.kind === 'none')
}

/** Rows in a preset whose module also came from a bundle that is not active. */
export function inactiveUsage(preset, inactiveModules) {
  const found = new Map()
  walkRows(preset?.plugins, (row) => {
    const hit = inactiveModules.get(row.name)
    if (hit !== undefined && !found.has(row.name)) {
      found.set(row.name, { moduleName: row.name, bundle: hit.bundle, bundleEnabled: hit.bundleEnabled })
    }
  })
  return [...found.values()]
}

export const ROOT_REGISTRY_MODULES = [
  '@deepseek-ai/dsh-tool-registry-native',
  '@deepseek-ai/dsh-tool-registry-ptc',
]
/**
 * More than one root tool registry enabled in one preset composition.
 * Scopes are independent (Host vs preset); only multiple roots inside the
 * SAME preset scope conflict (dsh-tools allows one root per scope).
 */
export function rootRegistryConflicts(preset) {
  const found = []
  const visit = (rows) => {
    if (!Array.isArray(rows)) return
    for (const row of rows) {
      if (row === null || typeof row !== 'object') continue
      // Static `disabled: true` and conditional `disabled` (!!js/object) are
      // both conservatively skipped, including their whole group subtree.
      if (row.disabled !== undefined && row.disabled !== null && row.disabled !== false) continue
      if (isGroup(row)) { visit(row.config); continue }
      if (typeof row.name === 'string' && ROOT_REGISTRY_MODULES.includes(row.name)) {
        found.push({ id: typeof row.id === 'string' ? row.id : '', name: row.name })
      }
    }
  }
  visit(preset?.plugins)
  return found.length > 1 ? found : []
}
