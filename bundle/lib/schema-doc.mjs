/**
 * Human-readable config reference for one row.
 *
 * Two sources, merged:
 *  - the plugin's own Config schema, read at runtime: the authoritative set of
 *    keys, their types, defaults and ranges;
 *  - the installation's generated config catalog (`docs/config-catalog.*.md`),
 *    which carries the JSDoc each plugin author wrote for every field.
 *
 * The schema alone lists keys; the catalog alone is not the running contract.
 * A person configuring a row needs both: what can be set, and what it does.
 */

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function schemaMeta(node) {
  const meta = isPlainObject(node.meta) ? node.meta : {}
  const spec = {}
  const description = typeof meta.description === 'string' ? meta.description : undefined
  if (description !== undefined && description.length > 0) spec.description = description
  if (meta.default !== undefined && typeof meta.default !== 'function') spec.default = meta.default
  if (typeof meta.min === 'number') spec.min = meta.min
  if (typeof meta.max === 'number') spec.max = meta.max
  if (typeof meta.step === 'number') spec.step = meta.step
  if (meta.required === true) spec.required = true
  if (typeof meta.role === 'string' && meta.role.length > 0) spec.role = meta.role
  return spec
}

/**
 * Render one schemastery node as a JSON tree a person can read.
 *
 * Schemastery's own `toJSON()` is a uid/refs graph built for the settings
 * form renderer; a person reading a row wants nested field names and defaults.
 */
export function describeSchema(node, depth = 0) {
  if (node === null || (typeof node !== 'object' && typeof node !== 'function') || depth > 8) return { type: 'value' }
  const type = typeof node.type === 'string' ? node.type : 'value'
  const spec = { type, ...schemaMeta(node) }
  if (type === 'const') return { type: 'const', value: node.value }
  if (type === 'object') {
    const dict = isPlainObject(node.dict) ? node.dict : {}
    const keys = Object.keys(dict)
    spec.type = 'object'
    spec.fields = Object.fromEntries(keys.map((key) => [key, describeSchema(dict[key], depth + 1)]))
    return spec
  }
  if (type === 'dict' || type === 'array') {
    const inner = describeSchema(node.inner, depth + 1)
    return type === 'array' ? { ...spec, type: 'array', items: inner } : { ...spec, type: 'object', values: inner }
  }
  if (type === 'union') {
    const list = Array.isArray(node.list) ? node.list : []
    const values = list.map((child) => (child?.type === 'const' ? child.value : undefined))
    if (list.length > 0 && values.every((value) => value !== undefined)) return { ...spec, type: 'enum', values }
    return { ...spec, type: 'union', options: list.map((child) => describeSchema(child, depth + 1)) }
  }
  return spec
}

/**
 * Split the generated catalog into one section per package.
 *
 * The doc is generated with paired markers, so the split is exact rather than
 * heading-based (package names also appear in prose and links).
 */
export function splitCatalog(text) {
  const sections = new Map()
  const block = /<!-- BEGIN GENERATED config-catalog:(\S+) -->\n([\s\S]*?)<!-- END GENERATED config-catalog:\1 -->/g
  let match
  while ((match = block.exec(String(text ?? ''))) !== null) {
    sections.set(match[1], parseCatalogSection(match[2]))
  }
  return sections
}

function cleanDoc(lines) {
  const text = lines
    .map((line) => line.replace(/^\s*\/\*\*/, ' ').replace(/\*\/$/, ' ').replace(/^\s*\*\s?/, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text
}

/**
 * Parse the `ts config-catalog` block of one catalog section.
 *
 * The block is generated from source, so its shape is regular: one or more
 * `export interface` declarations, each field on its own line with an optional
 * JSDoc comment above it. Anything unexpected is skipped rather than guessed.
 */
export function parseCatalogSection(markdown) {
  const fenced = /```ts config-catalog\s*\n([\s\S]*?)```/.exec(String(markdown ?? ''))
  const source = fenced === null ? '' : fenced[1]
  const interfaces = new Map()
  const header = /export interface (\w+)(?:\s+extends\s+([\w\s,]+))?\s*\{/g
  let match
  while ((match = header.exec(source)) !== null) {
    const name = match[1]
    const parents = typeof match[2] === 'string' ? match[2].split(',').map((item) => item.trim()).filter(Boolean) : []
    const bodyStart = header.lastIndex
    const bodyEnd = source.indexOf('\n}', bodyStart)
    if (bodyEnd < 0) break
    interfaces.set(name, { name, extends: parents, fields: parseFields(source.slice(bodyStart, bodyEnd)) })
    header.lastIndex = bodyEnd
  }
  return { interfaces }
}

function parseFields(body) {
  const fields = new Map()
  const lines = body.split('\n')
  let doc = []
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]
    const line = raw.trim()
    if (line.length === 0) continue
    if (line.startsWith('/**')) {
      doc = [line]
      // A one-line comment is complete; otherwise collect until the closing marker.
      if (!line.endsWith('*/')) {
        while (index + 1 < lines.length && !lines[index + 1].includes('*/')) {
          index += 1
          doc.push(lines[index].trim())
        }
        if (index + 1 < lines.length) { index += 1; doc.push(lines[index].trim()) }
      }
      continue
    }
    if (line.startsWith('*')) { doc.push(line); continue }
    const field = /^(?:readonly\s+)?([A-Za-z_$][\w$]*)(\?)?\s*:\s*(.+)$/.exec(line)
    if (field === null) continue
    let type = field[3].trim()
    // A union or generic type may continue on the next line.
    while (index + 1 < lines.length && /^[|&>.,)\]]/.test(lines[index + 1].trim())) {
      index += 1
      type += ' ' + lines[index].trim()
    }
    fields.set(field[1], {
      name: field[1],
      optional: field[2] === '?',
      type,
      description: cleanDoc(doc),
    })
    doc = []
  }
  return fields
}

/** Fields of one interface with its `extends` parents merged in. */
export function interfaceFields(section, name, depth = 0) {
  if (depth > 4 || section === null || typeof section !== 'object') return null
  const iface = section.interfaces.get(name)
  if (iface === undefined) return null
  const fields = new Map()
  for (const parent of iface.extends) {
    const inherited = interfaceFields(section, parent, depth + 1)
    if (inherited !== null) for (const [key, value] of inherited) if (!fields.has(key)) fields.set(key, value)
  }
  for (const [key, value] of iface.fields) fields.set(key, value)
  return fields
}

/** The interface name a field type points at (`Foo[]`, `Foo | undefined`). */
export function interfaceNameOf(type) {
  if (typeof type !== 'string') return null
  const candidate = type.replace(/\[\]/g, '').replace(/\s+/g, '')
  if (!/^[A-Za-z_$][\w$]*$/.test(candidate)) return null
  return candidate
}

/**
 * Pick the interface that describes the schema root.
 *
 * The catalog block may hold several declarations; the one whose field names
 * match the schema's top-level keys is the config type, not a helper type.
 */
export function pickRootInterface(section, schemaKeys) {
  if (section === null || section === undefined) return null
  const names = [...section.interfaces.keys()]
  if (names.length === 0) return null
  const keys = new Set(Array.isArray(schemaKeys) ? schemaKeys : [])
  let best = null
  let bestScore = -1
  for (const name of names) {
    const fields = interfaceFields(section, name)
    const score = fields === null ? 0 : [...keys].filter((key) => fields.has(key)).length
    if (score > bestScore) { best = name; bestScore = score }
  }
  return best
}

/** Prefer `Config`, then the first `*Config`, then the widest interface. */
export function pickConfigInterface(section) {
  if (section === null || section === undefined) return null
  const names = [...section.interfaces.keys()]
  if (names.length === 0) return null
  if (names.includes('Config')) return 'Config'
  // Only a name that says "this is a config type" counts. A package's catalog
  // section may document constructor internals or test seams instead; showing
  // those as config would be worse than showing nothing.
  const configs = names.filter((name) => name.endsWith('Config'))
  return configs.length > 0 ? configs[0] : null
}

/**
 * Rows built from the catalog alone.
 *
 * Some plugins (e.g. `dsh-plan-mode`) validate their config by hand and export
 * no schemastery `Config`. The generated catalog still documents the declared
 * config type, so that is the best description available for such a row.
 */
export function fieldsFromCatalog(section) {
  const root = pickConfigInterface(section)
  if (root === null) return null
  const out = []
  walkInterface(section, root, '', 0, out, new Set())
  return out.length > 0 ? out : null
}

function walkInterface(section, name, prefix, depth, out, seen) {
  if (depth > 6 || seen.has(name)) return
  seen.add(name)
  const fields = interfaceFields(section, name)
  if (fields === null) return
  for (const [key, doc] of fields) {
    const path = prefix + key
    const type = typeof doc.type === 'string' ? doc.type : 'value'
    const row = { path, key, depth, type, required: doc.optional !== true }
    if (typeof doc.description === 'string' && doc.description.length > 0) row.description = doc.description
    out.push(row)
    const target = interfaceNameOf(type)
    if (target !== null && section.interfaces.has(target)) {
      const isArray = /\[\]\s*$/.test(type)
      walkInterface(section, target, path + (isArray ? '[]' : '') + '.', depth + 1, out, new Set(seen))
    }
  }
}

/**
 * Fill schema descriptions from the catalog and return the merged tree.
 *
 * The schema stays authoritative: catalog fields that the schema does not
 * declare never appear. A field keeps its schema description when it has one.
 */
export function annotateSpec(spec, section) {
  if (section === null || section === undefined || spec === null || typeof spec !== 'object') return spec
  if (!isPlainObject(spec.fields)) return spec
  const root = pickRootInterface(section, Object.keys(spec.fields))
  if (root === null) return spec
  return annotateNode(spec, section, root)
}

function annotateNode(node, section, interfaceName) {
  const docs = interfaceFields(section, interfaceName)
  if (docs === null || !isPlainObject(node.fields)) return node
  const fields = {}
  for (const [key, child] of Object.entries(node.fields)) {
    const doc = docs.get(key)
    let next = child
    if (doc !== undefined && typeof doc.description === 'string' && doc.description.length > 0 && next.description === undefined) {
      next = { ...next, description: doc.description }
    }
    const target = doc === undefined ? null : interfaceNameOf(doc.type)
    if (target !== null && section.interfaces.has(target)) {
      if (next.type === 'object') next = annotateNode(next, section, target)
      else if (next.type === 'array' && isPlainObject(next.items) && next.items.type === 'object') {
        next = { ...next, items: annotateNode(next.items, section, target) }
      }
    }
    fields[key] = next
  }
  return { ...node, fields }
}

function typeLabel(node) {
  if (node === null || typeof node !== 'object') return 'value'
  if (node.type === 'enum') return (node.values ?? []).map((value) => JSON.stringify(value)).join(' | ')
  if (node.type === 'const') return JSON.stringify(node.value)
  if (node.type === 'array') return `${typeLabel(node.items)}[]`
  if (node.type === 'object') return '对象'
  if (node.type === 'union') return (node.options ?? []).map(typeLabel).join(' | ')
  if (node.type === 'dict') return '键值表'
  return node.type
}

/**
 * Flatten a merged spec into display rows.
 *
 * Paths use `[]` for array items and `<键>` for free-form dictionaries, so a
 * person sees where a nested setting actually lives.
 */
export function flattenSpec(spec, prefix = '', depth = 0, out = []) {
  if (!isPlainObject(spec) || depth > 8) return out
  if (isPlainObject(spec.fields)) {
    for (const [key, child] of Object.entries(spec.fields)) {
      const path = prefix + key
      out.push(rowOf(child, path, key, depth))
      walkChild(child, path, depth, out)
    }
  }
  return out
}

function walkChild(child, path, depth, out) {
  if (child.type === 'object' && isPlainObject(child.fields)) return flattenSpec(child, path + '.', depth + 1, out)
  if (child.type === 'object' && isPlainObject(child.values)) return flattenSpec(child.values, path + '.<键>.', depth + 1, out)
  if (child.type !== 'array' || !isPlainObject(child.items)) return undefined
  const items = child.items
  if (isPlainObject(items.fields)) return flattenSpec(items, path + '[].', depth + 1, out)
  if (items.type === 'object' && isPlainObject(items.values)) return flattenSpec(items.values, path + '[].<键>.', depth + 1, out)
  return undefined
}

function rowOf(node, path, key, depth) {
  const row = {
    path,
    key,
    depth,
    type: typeLabel(node),
    required: node.required === true,
  }
  if (node.description !== undefined) row.description = node.description
  if (node.default !== undefined) row.default = node.default
  if (node.min !== undefined) row.min = node.min
  if (node.max !== undefined) row.max = node.max
  if (node.type === 'enum') row.values = node.values
  if (node.role !== undefined) row.role = node.role
  return row
}

/**
 * Decide what to show for one row, in one place.
 *
 * \`schema\` wins because it is the running contract; the catalog is the fallback
 * for plugins that validate config by hand; \`none\` means the caller must pick
 * between "this plugin has nothing to configure" and "the module could not be
 * read" — a distinction the UI depends on.
 */
export function referenceFields(schema, section) {
  if (schema !== null && schema !== undefined) {
    return { source: 'schema', fields: flattenSpec(annotateSpec(describeSchema(schema), section ?? null)) }
  }
  if (section !== null && section !== undefined) {
    const fields = fieldsFromCatalog(section)
    if (fields !== null) return { source: 'catalog', fields }
  }
  return { source: 'none', fields: [] }
}

/* ---------- zod-declared configs (v3 and v4) ---------- */

const ZOD_SCALARS = new Set([
  'string', 'number', 'boolean', 'bigint', 'unknown', 'any', 'null', 'undefined', 'void', 'never', 'date', 'symbol',
])

/** Read a zod schema's internal definition, whichever major produced it. */
function zodDef(schema) {
  if (schema === null || typeof schema !== 'object') return null
  const v4 = schema._zod?.def
  if (v4 !== null && typeof v4 === 'object' && typeof v4.type === 'string') return { version: 4, def: v4 }
  const v3 = schema._def
  if (v3 !== null && typeof v3 === 'object' && typeof v3.typeName === 'string') return { version: 3, def: v3 }
  return null
}

function zodMeta(node, extra = {}) {
  const meta = { ...extra, required: true }
  if (typeof node.description === 'string' && node.description.length > 0) meta.description = node.description
  return meta
}

function zodShape(def) {
  if (def.shape !== null && typeof def.shape === 'object') return def.shape
  return null
}

function zodNumberBounds(def, version) {
  const bounds = {}
  const checks = Array.isArray(def.checks) ? def.checks : []
  for (const check of checks) {
    // v3 keeps the check flat; v4 nests it under def/_zod.def.
    const inner = check !== null && typeof check?.kind === 'string'
      ? check
      : (check?.def ?? check?._zod?.def ?? {})
    const name = inner.check ?? inner.kind
    if ((name === 'greater_than' || name === 'min') && typeof inner.value === 'number') bounds.min = inner.value
    if ((name === 'less_than' || name === 'max') && typeof inner.value === 'number') bounds.max = inner.value
  }
  return bounds
}

function defaultValueOf(def) {
  const raw = def.defaultValue
  if (typeof raw === 'function') {
    try { return raw() } catch { return undefined }
  }
  return raw
}

/**
 * Project a zod schema into the same node shape describeSchema already reads.
 *
 * Most plugins declare Config with schemastery, but the official tree also has
 * zod-declared ones (e.g. \`dsh-action-cards\`, zod 4). Without this adapter a
 * plugin with a perfectly good schema would be reported as "nothing
 * configurable".
 */
export function zodSchemaNode(candidate, depth = 0) {
  if (candidate === null || typeof candidate !== 'object' || depth > 8) return null
  const parsed = zodDef(candidate)
  if (parsed === null) return null
  const { version, def } = parsed
  const type = version === 4 ? def.type : def.typeName
  const wrapper = version === 4
    ? new Set(['optional', 'nullable', 'default', 'prefault', 'readonly', 'catch', 'pipe'])
    : new Set(['ZodOptional', 'ZodNullable', 'ZodDefault', 'ZodReadonly', 'ZodCatch'])
  if (wrapper.has(type)) {
    const innerType = def.innerType ?? (Array.isArray(def.in) ? def.in[0] : undefined)
    const inner = zodSchemaNode(innerType, depth + 1)
    if (inner === null) return null
    const isDefault = version === 4 ? (type === 'default' || type === 'prefault') : type === 'ZodDefault'
    if (!isDefault) return { ...inner, meta: { ...zodMeta(candidate, inner.meta), required: false } }
    const value = defaultValueOf(def)
    return { ...inner, meta: { ...zodMeta(candidate, inner.meta), required: false, ...(value === undefined ? {} : { default: value }) } }
  }
  if (type === 'object' || type === 'ZodObject') {
    const shape = zodShape(def) ?? (typeof candidate.shape === 'object' ? candidate.shape : null)
    if (shape === null) return null
    const dict = {}
    for (const [key, child] of Object.entries(shape)) {
      const node = zodSchemaNode(child, depth + 1)
      if (node !== null) dict[key] = node
    }
    return { type: 'object', meta: zodMeta(candidate), dict }
  }
  if (type === 'array' || type === 'ZodArray') {
    const inner = zodSchemaNode(def.element ?? def.type, depth + 1)
    return inner === null ? null : { type: 'array', meta: zodMeta(candidate), inner }
  }
  if (type === 'record' || type === 'ZodRecord') {
    const inner = zodSchemaNode(def.valueType, depth + 1)
    return inner === null ? null : { type: 'dict', meta: zodMeta(candidate), inner }
  }
  if (type === 'enum' || type === 'ZodEnum') {
    const values = Array.isArray(def.values)
      ? def.values
      : Object.values(def.entries ?? {})
    return { type: 'union', meta: zodMeta(candidate), list: [...new Set(values)].map((value) => ({ type: 'const', value })) }
  }
  if (type === 'literal' || type === 'ZodLiteral') {
    const values = Array.isArray(def.values) ? def.values : [def.value]
    return values.length === 1
      ? { type: 'const', value: values[0], meta: zodMeta(candidate) }
      : { type: 'union', meta: zodMeta(candidate), list: values.map((value) => ({ type: 'const', value })) }
  }
  if (type === 'union' || type === 'ZodUnion') {
    const options = (Array.isArray(def.options) ? def.options : [])
      .map((option) => zodSchemaNode(option, depth + 1))
      .filter((node) => node !== null)
    return options.length === 0 ? null : { type: 'union', meta: zodMeta(candidate), list: options }
  }
  if (type === 'pipe' || type === 'ZodEffects' || type === 'ZodPipeline') {
    const inner = zodSchemaNode(def.in ?? def.schema, depth + 1)
    return inner === null ? null : { ...inner, meta: zodMeta(candidate, inner.meta) }
  }
  const scalar = type.startsWith('Zod') ? type.slice(3).toLowerCase() : type
  if (!ZOD_SCALARS.has(scalar)) return null
  const meta = zodMeta(candidate)
  if (scalar === 'number') Object.assign(meta, zodNumberBounds(def, version))
  return { type: scalar === 'bigint' ? 'number' : scalar, meta }
}
