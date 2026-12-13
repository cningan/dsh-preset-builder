/**
 * Health facts for presets that reference other packages.
 *
 * The workshop can only answer questions about *references*: does the module a
 * row names still exist, is it still a plugin, and did a built-in preset the
 * user overrode change underneath them. It cannot judge a preset's design, and
 * it must not try: a hand-made copy of a built-in preset is a deliberate
 * snapshot, not a defect.
 *
 * Everything here is pure so the Host and the tests share one definition.
 */

/**
 * Every non-group row of a preset tree, in declaration order.
 *
 * Groups carry no module of their own; their children do. Rows that name no
 * module (a malformed hand edit) are returned too, so the caller can report
 * them instead of silently skipping a line that will never mount.
 */
export function leafRows(plugins) {
  const rows = []
  const visit = (list) => {
    if (!Array.isArray(list)) return
    for (const row of list) {
      if (row === null || typeof row !== 'object') continue
      if (row.group === true && Array.isArray(row.config)) {
        visit(row.config)
        continue
      }
      rows.push({ id: typeof row.id === 'string' ? row.id : '', name: typeof row.name === 'string' ? row.name : '' })
    }
  }
  visit(plugins)
  return rows
}

/**
 * Rows a shipped preset declares that an override does not, and the reverse.
 *
 * Matched by Loader row id: that is the identity a preset registers with, so
 * an id is either covered by the override or not. `added` therefore means the
 * shipped preset gained rows after the override was written; `removed` means
 * the override still mounts rows the new shipped preset no longer declares.
 */
export function presetDrift(shippedPlugins, presetPlugins) {
  const shipped = leafRows(shippedPlugins)
  const own = leafRows(presetPlugins)
  const shippedIds = new Set(shipped.map((row) => row.id))
  const ownIds = new Set(own.map((row) => row.id))
  return {
    added: shipped.filter((row) => !ownIds.has(row.id)).map((row) => row.id),
    removed: own.filter((row) => !shippedIds.has(row.id)).map((row) => row.id),
  }
}

/**
 * Totals for the report header. `presets` counts the presets that carry at
 * least one issue; `checked` counts everything the report looked at.
 */
export function healthSummary(entries, checked = entries.length) {
  let errors = 0
  let warnings = 0
  let presets = 0
  for (const entry of entries) {
    const issues = Array.isArray(entry.issues) ? entry.issues : []
    if (issues.length > 0) presets += 1
    for (const issue of issues) {
      if (issue.severity === 'error') errors += 1
      else warnings += 1
    }
  }
  return { checked, presets, errors, warnings }
}
