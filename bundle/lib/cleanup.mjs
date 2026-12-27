/**
 * Cleanup planning for presets that reference modules this installation no
 * longer has.
 *
 * There is no compatibility layer here: a missing module is never replaced or
 * migrated. The helpers only describe which rows an explicit cleanup would
 * drop, so the Host and the tests share one definition.
 */
import { leafRows } from './health.mjs'

/**
 * Modules that are provably absent (or no longer a plugin). A read failure is
 * not proof the module is gone, so `unreadable` is deliberately ignored.
 */
export function invalidModulesFromIssues(issues) {
  const invalid = new Set()
  if (!Array.isArray(issues)) return invalid
  for (const issue of issues) {
    if (issue === null || typeof issue !== 'object') continue
    if (issue.code !== 'missing' && issue.code !== 'not-a-plugin') continue
    if (typeof issue.module === 'string' && issue.module.length > 0) invalid.add(issue.module)
  }
  return invalid
}

/**
 * Drop rows whose module is in `invalidModules`, recursively through groups.
 *
 * Pure: the input tree is never modified. A group that was not empty before
 * and becomes empty after pruning is removed and counted; an originally empty
 * group stays. Rows that are not groups and not invalid leaves are kept as-is.
 */
export function pruneInvalidRows(plugins, invalidModules) {
  const invalid = invalidModules instanceof Set
    ? invalidModules
    : new Set(Array.isArray(invalidModules) ? invalidModules : [])
  const removedRows = []
  let removedGroups = 0
  if (!Array.isArray(plugins)) return { plugins, removedRows, removedGroups }
  const pruneList = (list) => {
    const kept = []
    let changed = false
    for (const row of list) {
      if (row === null || typeof row !== 'object') {
        kept.push(row)
        continue
      }
      if (row.group === true && Array.isArray(row.config)) {
        const inner = pruneList(row.config)
        if (inner.changed === false && row.config.length === 0) {
          kept.push(row)
          continue
        }
        if (inner.plugins.length === 0 && row.config.length > 0) {
          removedGroups += 1
          changed = true
          continue
        }
        if (inner.changed) {
          kept.push({ ...row, config: inner.plugins })
          changed = true
        } else {
          kept.push(row)
        }
        continue
      }
      if (typeof row.name === 'string' && invalid.has(row.name)) {
        removedRows.push({ id: typeof row.id === 'string' ? row.id : '', module: row.name })
        changed = true
        continue
      }
      kept.push(row)
    }
    return { plugins: changed ? kept : [...list], changed }
  }
  const result = pruneList(plugins)
  return { plugins: result.plugins, removedRows, removedGroups }
}

/**
 * Presets an explicit cleanup could act on, in roster order.
 *
 * A locked preset is still listed so the Client can show it as disabled; the
 * Host skips it when executing. View-only presets without plugins are skipped.
 */
export function cleanupCandidates(presets, healthEntries) {
  const issuesById = new Map()
  if (Array.isArray(healthEntries)) {
    for (const entry of healthEntries) {
      if (entry === null || typeof entry !== 'object') continue
      if (typeof entry.id !== 'string' || issuesById.has(entry.id)) continue
      issuesById.set(entry.id, entry.issues)
    }
  }
  const candidates = []
  if (!Array.isArray(presets)) return candidates
  for (const preset of presets) {
    if (preset === null || typeof preset !== 'object') continue
    if (preset.editable === false || !Array.isArray(preset.plugins)) continue
    const invalid = invalidModulesFromIssues(issuesById.get(preset.id))
    if (invalid.size === 0) continue
    const plan = pruneInvalidRows(preset.plugins, invalid)
    if (plan.removedRows.length === 0 && plan.removedGroups === 0) continue
    const remaining = leafRows(plan.plugins).length
    candidates.push({
      id: preset.id,
      name: preset.name,
      kind: preset.kind,
      managed: preset.managed === true,
      overridden: preset.overridden === true,
      locked: preset.locked === true,
      editable: preset.editable !== false,
      rows: plan.removedRows,
      groups: plan.removedGroups,
      remaining,
      emptyAfter: remaining === 0,
    })
  }
  return candidates
}
