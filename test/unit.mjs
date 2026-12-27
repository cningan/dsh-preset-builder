/**
 * Pure-function checks for the Host helpers. Run with `node test/unit.mjs`
 * from the repository root; it needs the bundle's local dependencies.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, readdir, rename as fsRename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { BEGIN, END, buildBlock, parseBlock, readBlock, replaceBlock, extractBlock, findOrphanBlock, insertBeginMarker, locateBlock, scanModule, validatePresets, blockRevision } from '../bundle/lib/patch.mjs'
import { describeDisabledExpression } from '../bundle/lib/platform.mjs'
import { emitListItem, parseYaml } from '../bundle/lib/yaml.mjs'
import { addInactiveBundlePackages, addPresetOnlyPackages, pickText, textMap } from '../bundle/lib/inventory.mjs'
import { inactiveUsage, isCollectableRow, rootRegistryConflicts } from '../bundle/lib/rules.mjs'
import { canonicalConfig, configFieldDiff, configFields, diffPresetRows, flattenPresetRows, groupDiffByPackage, modulePackageOf } from '../bundle/lib/diff.mjs'
import { healthSummary, leafRows, presetDrift } from '../bundle/lib/health.mjs'
import { cleanupCandidates, invalidModulesFromIssues, pruneInvalidRows } from '../bundle/lib/cleanup.mjs'
import { evaluateExpression, resolvePluginConfig, resolveValue } from '../bundle/lib/expressions.mjs'
import { CORRECT_WINDOW, INPUT_WINDOW, rememberOffset, rememberScroll, shouldApply, shouldRemember } from '../bundle/lib/scroll-memory.mjs'
import { deleteModeOf, duplicateDeclaration, mergeCustomRows, readShippedPreset, shippedPresetIds } from '../bundle/lib/presets.mjs'
import { annotateSpec, describeSchema, fieldsFromCatalog, flattenSpec, interfaceFields, referenceFields, splitCatalog, zodSchemaNode } from '../bundle/lib/schema-doc.mjs'
import { apply as applyHost } from '../bundle/index.js'
import { CURRENT_SCHEMA_VERSION, UnsupportedSchemaError, detectSchema, migrateModel, modelWriteError, pendingMigrations } from '../bundle/lib/schema.mjs'
import { RENAME_RETRY_DELAYS_MS, atomicWriteFile, backupPathOf, withPatchLock, writePatchAtomic } from '../bundle/lib/store.mjs'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
  console.log(`ok ${passed} - ${name}`)
}

const preset = {
  id: 'my-mode',
  name: '我的模式',
  description: '测试用',
  order: 7,
  plugins: [
    { id: 'tool-web', name: '@deepseek-ai/dsh-tool-web', config: { fetch: true, note: 'a\nb' } },
    { id: 'tool-pwsh', name: '@deepseek-ai/dsh-tool-pwsh', disabled: { __js: "process.platform !== 'win32'" } },
    {
      id: 'planning',
      name: 'cordis:group',
      group: true,
      isolate: { planMode: true },
      config: [{ id: 'plan-mode', name: '@deepseek-ai/dsh-plan-mode' }],
    },
  ],
}

test('block round trip keeps expressions, groups and multiline strings', () => {
  const block = buildBlock([preset])
  const parsed = readBlock(block)
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].id, 'my-mode')
  assert.equal(parsed[0].rowId, 'preset-studio-my-mode')
  assert.equal(parsed[0].plugins.length, 3)
  assert.deepEqual(parsed[0].plugins[1].disabled, { __js: "process.platform !== 'win32'" })
  assert.equal(parsed[0].plugins[2].config[0].name, '@deepseek-ai/dsh-plan-mode')
  assert.equal(parsed[0].plugins[0].config.note, 'a\nb')
  assert.equal(validatePresets(parsed).length, 0)
})

test('insertion replaces an empty root and preserves surrounding comments', () => {
  const text = '# header\n[]\n'
  const next = replaceBlock(text, buildBlock([preset]))
  assert.ok(next.startsWith('# header\n'))
  assert.ok(!next.includes('\n[]\n'))
  assert.match(next, /preset-studio-my-mode/)
  assert.equal(blockRevision(extractBlock(next)), blockRevision(buildBlock([preset])))
})

test('replacement is idempotent and leaves unrelated rows byte-identical', () => {
  const original = '# keep me\n- id: something\n  disabled: false\n[]\n'
  const first = replaceBlock(original, buildBlock([preset]))
  const second = replaceBlock(first, buildBlock([preset]))
  assert.equal(first, second)
  assert.ok(second.includes('- id: something\n  disabled: false'))
})

test('a row appended after the module stays outside it and is never swallowed', () => {
  const foreign = '- id: llm-pi-ai\n  name: "@deepseek-ai/dsh-llm-pi-ai"\n  config:\n    providers:\n      opencode-go:\n        api: openai-completions\n        models:\n          - id: deepseek-v4.1-flash\n'
  const block = buildBlock([preset])
  const after = replaceBlock(block + foreign, buildBlock([preset]))
  assert.ok(after.includes('- id: llm-pi-ai'), 'foreign row was deleted')
  assert.ok(after.includes('opencode-go'), 'foreign config was deleted')
  assert.ok(after.indexOf('- id: llm-pi-ai') > after.indexOf('preset-studio-my-mode'), 'foreign row stays after the module')
  assert.ok(!extractBlock(after).includes('llm-pi-ai'), 'the module must only hold its own rows')
  assert.equal(replaceBlock(after, buildBlock([preset])), after, 'a second save must not move anything')
})

test('a row mixed into the middle of the module moves above it', () => {
  const model = { presets: [{ id: 'mine', name: '我的', plugins: [] }], tombstones: ['gone-row'], locks: [] }
  const block = buildBlock(model)
  const foreign = '- id: llm-pi-ai\n  name: "@deepseek-ai/dsh-llm-pi-ai"\n'
  const at = block.indexOf('- id: gone-row')
  const before = block.slice(0, at) + foreign + block.slice(at)
  const after = replaceBlock(before, buildBlock(model))
  assert.ok(after.includes('- id: llm-pi-ai'))
  assert.ok(after.indexOf('- id: llm-pi-ai') < after.indexOf(BEGIN))
  assert.ok(!extractBlock(after).includes('llm-pi-ai'))
})

test('a foreign insert group and a top-level comment mixed into the module survive above it', () => {
  const model = { presets: [{ id: 'mine', name: '我的', plugins: [] }], tombstones: ['gone-row'], locks: [] }
  const block = buildBlock(model)
  const injected = '# 外来注释\n- insert:\n    - id: other-tool-row\n      name: some-other-module\n'
  const at = block.indexOf('- id: gone-row')
  const before = block.slice(0, at) + injected + block.slice(at)
  const after = replaceBlock(before, buildBlock(model))
  assert.ok(after.includes('# 外来注释'))
  assert.ok(after.includes('- id: other-tool-row'))
  assert.ok(after.indexOf('- id: other-tool-row') < after.indexOf(BEGIN))
})

test('adopted overrides and tombstones stay inside the module', () => {
  const model = {
    presets: [
      { id: 'mine', name: '我的', plugins: [] },
      { id: 'theirs', adopted: true, rowId: 'foreign-row-id', plugins: [] },
    ],
    tombstones: ['gone-row'],
    locks: ['theirs'],
  }
  const block = buildBlock(model)
  assert.equal(replaceBlock(block, buildBlock(model)), block)
  assert.equal(block.split('- id: foreign-row-id').length - 1, 1)
  assert.equal(block.split('- id: gone-row').length - 1, 1)
  assert.ok(!block.includes('# <<<'))
})

test('a foreign row appended to a CRLF module is preserved', () => {
  const block = buildBlock([preset]).replace(/\n/g, '\r\n')
  const foreign = '- id: llm-pi-ai\r\n  name: "@deepseek-ai/dsh-llm-pi-ai"\r\n'
  const after = replaceBlock(block + foreign, buildBlock([preset]))
  assert.ok(after.includes('- id: llm-pi-ai'))
  assert.ok(after.indexOf('- id: llm-pi-ai') > after.indexOf('preset-studio-my-mode'))
})

/** A module whose only row carries a persona prompt as a block scalar. */
function personaModule(body, scalar = '|') {
  return [
    '# user rows stay above the block',
    '- id: plugin-market',
    '  name: "@deepseek-ai/dsh-plugin-market"',
    BEGIN,
    '- insert:',
    '    - id: preset-studio-demo',
    '      name: "@deepseek-ai/dsh-agent-preset"',
    '      config:',
    '        id: demo',
    '        plugins:',
    '          - id: persona',
    '            name: "@deepseek-ai/dsh-persona"',
    '            config:',
    `              prefix: ${scalar}`,
    ...body,
  ].join('\n') + '\n'
}

const markdownPrompt = [
  '                你是一个聊天助手。',
  '',
  '                ## 语气',
  '                友善、耐心、温暖。',
  '',
  '                ## 风格',
  '                请跟着做。',
]

test('a markdown prompt in a block scalar stays inside the module and round-trips', () => {
  const before = personaModule(markdownPrompt)
  const model = parseBlock(extractBlock(before))
  const after = replaceBlock(before, buildBlock(model))
  // Issue #2: line-form ownership used to read the indented `## 语气` line as a
  // foreign comment, move the block-scalar body above BEGIN and break the file.
  assert.deepEqual(scanModule(after).foreign, [])
  assert.ok(after.indexOf('## 语气') > after.indexOf(BEGIN), 'prompt body must stay inside the module')
  const parsed = parseBlock(extractBlock(after))
  assert.equal(parsed.presets.length, 1)
  assert.equal(parsed.presets[0].plugins[0].config.prefix, '你是一个聊天助手。\n\n## 语气\n友善、耐心、温暖。\n\n## 风格\n请跟着做。\n')
  assert.deepEqual(parseYaml(after).length, 2, 'the file must stay one top-level array with both rows')
  assert.equal(replaceBlock(after, buildBlock(parseBlock(extractBlock(after)))), after, 'a second save must not move anything')
})

test('a list-shaped prompt with "- " lines and a "# locks:" line is not cut apart', () => {
  const before = personaModule([
    '                # 规则',
    '                - 不要输出 emoji',
    '                - 不要复述问题',
    '                # locks: fake, ids',
    '                ## 风格',
    '                请跟着做。',
  ], '|-')
  const after = replaceBlock(before, buildBlock(parseBlock(extractBlock(before))))
  assert.deepEqual(scanModule(after).foreign, [])
  assert.deepEqual(parseBlock(extractBlock(after)).locks, [])
  const text = parseBlock(extractBlock(after)).presets[0].plugins[0].config.prefix
  assert.ok(text.includes('- 不要输出 emoji'))
  assert.ok(text.includes('# locks: fake, ids'))
})

test('a folded block scalar keeps its content in place', () => {
  const before = personaModule(['                ## 语气', '                友善。'], '>-')
  const after = replaceBlock(before, buildBlock(parseBlock(extractBlock(before))))
  assert.deepEqual(scanModule(after).foreign, [])
  assert.ok(after.indexOf('## 语气') > after.indexOf(BEGIN))
  assert.equal(parseBlock(extractBlock(after)).presets[0].plugins[0].config.prefix, '## 语气 友善。')
})

test('removing the last managed preset keeps rows that follow the module', () => {
  const block = buildBlock([preset])
  const foreign = '- id: llm-pi-ai\n  name: "@deepseek-ai/dsh-llm-pi-ai"\n'
  const after = replaceBlock(block + foreign, '')
  assert.equal(extractBlock(after), null)
  assert.ok(after.includes('- id: llm-pi-ai'))
  assert.deepEqual(parseYaml(after), [{ id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai' }])
})

test('an agent-preset row without a config id is preserved as foreign', () => {
  const model = { presets: [{ id: 'mine', name: '我的', plugins: [] }], tombstones: ['gone-row'], locks: [] }
  const block = buildBlock(model)
  const injected = '- id: preset-studio-orphan\n  name: "@deepseek-ai/dsh-agent-preset"\n'
  const at = block.indexOf('- id: gone-row')
  const before = block.slice(0, at) + injected + block.slice(at)
  const after = replaceBlock(before, buildBlock(model))
  assert.ok(after.includes('- id: preset-studio-orphan'))
  assert.ok(after.indexOf('- id: preset-studio-orphan') < after.indexOf(BEGIN))
})

test('a module written with the legacy studio comment is read and migrated on save', () => {
  const legacy = '# >>> dsh-preset-studio managed block — 预设工坊维护，请勿手改标记内部\n- insert:\n    - id: preset-studio-my-mode\n      name: "@deepseek-ai/dsh-agent-preset"\n      config:\n        id: my-mode\n        plugins: []\n# <<< dsh-preset-studio managed block\n'
  const located = locateBlock(legacy)
  assert.equal(located.found, true)
  assert.equal(located.legacy, true)
  assert.equal(readBlock(extractBlock(legacy)).length, 1)
  const next = replaceBlock(legacy, buildBlock([preset]))
  assert.ok(next.includes('# >>> dsh-preset-builder managed block'))
  assert.ok(!next.includes('dsh-preset-studio managed block'))
  assert.ok(!next.includes('# <<<'), 'closing markers are not written any more')
  assert.equal(locateBlock(next).legacy, false)
})

test('a legacy module with a mixed-in row keeps it while migrating', () => {
  const legacy = '# >>> dsh-preset-studio managed block — 预设工坊维护，请勿手改标记内部\n- insert:\n    - id: preset-studio-my-mode\n      name: "@deepseek-ai/dsh-agent-preset"\n      config:\n        id: my-mode\n        plugins: []\n# <<< dsh-preset-studio managed block\n'
  const foreign = '- id: llm-pi-ai\n  name: "@deepseek-ai/dsh-llm-pi-ai"\n'
  const endAt = legacy.indexOf('# <<<')
  const before = legacy.slice(0, endAt) + foreign + legacy.slice(endAt)
  const after = replaceBlock(before, buildBlock([preset]))
  assert.ok(after.includes('- id: llm-pi-ai'))
  assert.ok(!after.includes('# <<<'))
  assert.ok(!after.includes('dsh-preset-studio managed block'))
})

test('a module that lost its opening comment is still managed and can get it back', () => {
  const orphan = '- insert:\n    - id: preset-studio-x\n      name: "@deepseek-ai/dsh-agent-preset"\n      config:\n        id: x\n        plugins: []\n# <<< dsh-preset-studio managed block\n'
  assert.equal(locateBlock(orphan).found, true)
  assert.equal(locateBlock(orphan).missingComment, true)
  assert.equal(readBlock(extractBlock(orphan)).length, 1)
  const repaired = insertBeginMarker(orphan)
  assert.ok(repaired.includes('# >>> dsh-preset-builder managed block'))
  assert.ok(!repaired.includes('# <<<'))
  assert.equal(locateBlock(repaired).missingComment, false)
})

test('recovery refuses rows it cannot prove are its own', () => {
  const group = (id, name) => '- insert:\n    - id: ' + id + '\n      name: "' + name + '"\n'
  assert.equal(findOrphanBlock(group('someone-elses-row', '@deepseek-ai/dsh-agent-preset')), null)
  assert.equal(findOrphanBlock(group('preset-studio-x', 'some-other-module')), null)
  assert.equal(findOrphanBlock('- insert:\n    - id: preset-studio-x\n      name: "@deepseek-ai/dsh-agent-preset"\n'), null)
})

test('the lock line stays inside the module the comment is restored to', () => {
  const orphan = '# locks: a\n- insert:\n    - id: preset-studio-x\n      name: "@deepseek-ai/dsh-agent-preset"\n      config:\n        id: x\n        plugins: []\n'
  const repaired = insertBeginMarker(orphan)
  assert.ok(repaired.indexOf('# >>> dsh-preset-builder managed block') < repaired.indexOf('# locks: a'))
  assert.equal(parseBlock(extractBlock(repaired)).locks.length, 1)
})

test('a comment-only file is not a module', () => {
  const text = '# >>> dsh-preset-studio managed block — 预设工坊维护，请勿手改标记内部\n[]\n'
  const next = replaceBlock(text, buildBlock([preset]))
  assert.equal(extractBlock(text), null)
  assert.ok(next.includes('preset-studio-my-mode'))
})


test('platform expressions are read conservatively', () => {
  assert.equal(describeDisabledExpression("process.platform === 'win32'").label, '仅 Windows')
  assert.equal(describeDisabledExpression("process.platform !== 'win32'").label, '非 Windows')
  assert.equal(describeDisabledExpression("['darwin','linux'].includes(process.platform)").label, '仅 macOS / Linux')
  assert.equal(describeDisabledExpression("!ctx.get('profileContext')").label, '条件启用')
  assert.equal(describeDisabledExpression("process.env.FOO").kind, 'expression')
})

test('collectability and root-registry conflicts follow scoped composition rules', () => {
  assert.equal(isCollectableRow({ bundleActive: true, enabled: false, disabled: { kind: 'static' } }), true)
  assert.equal(isCollectableRow({ bundleActive: true, enabled: true, disabled: { kind: 'none' } }), false)
  assert.equal(isCollectableRow({ bundleActive: true, enabled: false, disabled: { kind: 'platform' } }), false)
  assert.equal(isCollectableRow({ bundleActive: false, enabled: false, disabled: { kind: 'none' } }), true)
  assert.equal(isCollectableRow({ bundleActive: false, enabled: false, disabled: { kind: 'static' } }), true)
  assert.equal(isCollectableRow({ bundleActive: false, enabled: false, disabled: { kind: 'conditional' } }), false)

  const native = { id: 'tool-registry-native', name: '@deepseek-ai/dsh-tool-registry-native' }
  const ptc = { id: 'tool-registry-ptc', name: '@deepseek-ai/dsh-tool-registry-ptc' }
  // Only multiple roots inside the same preset scope conflict; a single root
  // (the built-in chat preset declares native) is legal, and the Host root is
  // in an independent scope.
  assert.deepEqual(rootRegistryConflicts({ plugins: [native] }), [])
  assert.deepEqual(rootRegistryConflicts({ plugins: [native, ptc] }), [
    { id: 'tool-registry-native', name: native.name },
    { id: 'tool-registry-ptc', name: ptc.name },
  ])
  assert.deepEqual(rootRegistryConflicts({ plugins: [{ ...ptc, disabled: true }, native] }), [])
  assert.deepEqual(rootRegistryConflicts({ plugins: [{ ...ptc, disabled: { __js: "ctx.get('profileContext')" } }, native] }), [])
  assert.deepEqual(rootRegistryConflicts({
    plugins: [native, { id: 'g', name: 'cordis:group', group: true, disabled: true, config: [ptc] }],
  }), [])
  assert.deepEqual(rootRegistryConflicts({
    plugins: [{ id: 'g', name: 'cordis:group', group: true, config: [native, ptc] }],
  }), [
    { id: 'tool-registry-native', name: native.name },
    { id: 'tool-registry-ptc', name: ptc.name },
  ])

  const skill = { id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem' }
  const inactive = new Map([[skill.name, { bundle: 'dsh-web-app', bundleEnabled: true }]])
  assert.deepEqual(inactiveUsage({ plugins: [{ ...skill, id: 'nested', group: true, config: [skill] }] }, inactive), [
    { moduleName: skill.name, bundle: 'dsh-web-app', bundleEnabled: true },
  ])

  const client = readFileSync(new URL('../bundle/client.js', import.meta.url), 'utf8')
  assert.doesNotMatch(client, /api\.activeRowIds/)
  assert.doesNotMatch(client, /Host 已启用行同 id/)
  assert.doesNotMatch(client, /Host 冲突/)
  assert.match(client, /rootRegistryConflicts/)
  assert.match(client, /根工具注册表/)
  assert.doesNotMatch(client, /api\.activeModules/)
})

test('preset rows flatten with effective group state and group paths', () => {
  const { leaves, groups } = flattenPresetRows([
    { id: 'a', name: 'mod-a' },
    {
      id: 'g',
      name: 'cordis:group',
      group: true,
      config: [
        { id: 'b', name: 'mod-b', disabled: true },
        { id: 'c', name: 'mod-c' },
      ],
    },
    {
      id: 'h',
      name: 'cordis:group',
      group: true,
      disabled: true,
      config: [{ id: 'd', name: 'mod-d' }],
    },
    {
      id: 'p',
      name: 'cordis:group',
      group: true,
      disabled: { __js: "process.platform === 'win32'" },
      config: [{ id: 'e', name: 'mod-e' }],
    },
  ])
  assert.deepEqual(leaves.map((leaf) => [leaf.id, leaf.state, leaf.declared, leaf.path.join('/')]), [
    ['a', 'enabled', 'enabled', ''],
    ['b', 'disabled', 'disabled', 'g'],
    ['c', 'enabled', 'enabled', 'g'],
    ['d', 'disabled', 'enabled', 'h'],
    ['e', 'conditional', 'enabled', 'p'],
  ])
  assert.deepEqual(groups.map((group) => [group.id, group.state]), [['g', 'enabled'], ['h', 'disabled'], ['p', 'conditional']])
})

test('two presets align rows by id and classify every difference', () => {
  const left = [
    { id: 'a', name: 'mod-a', config: { mode: 'x', nested: { one: 1, two: 2 } } },
    { id: 'b', name: 'mod-b' },
    { id: 'c', name: 'mod-c', disabled: true },
  ]
  const right = [
    { id: 'a', name: 'mod-a', config: { nested: { two: 2, one: 1 }, mode: 'y' } },
    { id: 'b', name: 'mod-b', disabled: true },
    { id: 'd', name: 'mod-d' },
  ]
  const { items, summary } = diffPresetRows(left, right)
  const byId = new Map(items.map((item) => [item.id, item]))
  assert.equal(byId.get('a').status, 'config')
  assert.equal(byId.get('b').status, 'state')
  assert.equal(byId.get('c').status, 'only-left')
  assert.equal(byId.get('d').status, 'only-right')
  assert.equal(byId.get('a').configDiff, true)
  assert.equal(byId.get('a').stateDiff, false)
  assert.deepEqual(summary, {
    leftRows: 3,
    rightRows: 3,
    leftEnabled: 2,
    rightEnabled: 2,
    leftConditional: 0,
    rightConditional: 0,
    onlyLeft: 1,
    onlyRight: 1,
    stateDiff: 1,
    configDiff: 1,
    pathDiff: 0,
    same: 0,
  })
})

test('identical presets and group-path moves are distinguishable', () => {
  const same = diffPresetRows(
    [{ id: 'a', name: 'mod-a', config: { k: true } }],
    [{ id: 'a', name: 'mod-a', config: { k: true } }],
  )
  assert.equal(same.items[0].status, 'same')
  assert.equal(same.summary.same, 1)

  const moved = diffPresetRows(
    [{ id: 'a', name: 'mod-a' }],
    [{ id: 'group', name: 'cordis:group', group: true, config: [{ id: 'a', name: 'mod-a' }] }],
  )
  assert.equal(moved.items[0].status, 'path')
  assert.equal(moved.items[0].pathDiff, true)
  assert.equal(moved.summary.pathDiff, 1)
})

test('duplicate row ids keep both rows and config comparison is key-order independent', () => {
  const duplicated = diffPresetRows(
    [{ id: 'x', name: 'mod-x' }, { id: 'x', name: 'mod-x' }],
    [],
  )
  assert.equal(duplicated.items.length, 2)
  assert.deepEqual(duplicated.items.map((item) => item.key), ['x', 'x#2'])
  assert.equal(canonicalConfig({ a: 1, b: [2, { d: 3, c: 4 }] }), canonicalConfig({ b: [2, { c: 4, d: 3 }], a: 1 }))
  assert.notEqual(canonicalConfig({ a: 1 }), canonicalConfig({ a: '1' }))
})

test('config fields flatten and report field-level differences', () => {
  const fields = configFields({ mode: 'ptc', nested: { a: [1, { b: true }] }, empty: {} })
  assert.deepEqual(fields.map((field) => field.path), ['empty', 'mode', 'nested.a[0]', 'nested.a[1].b'])
  const diff = configFieldDiff(
    { mode: 'native', timeout: 1000, list: [1, 2], keep: 'x' },
    { mode: 'ptc', timeout: 1000, list: [1, 3], added: true, keep: 'x' },
  )
  const byPath = new Map(diff.map((field) => [field.path, field]))
  assert.equal(byPath.get('mode').kind, 'changed')
  assert.equal(byPath.get('list[1]').kind, 'changed')
  assert.equal(byPath.get('added').kind, 'added')
  assert.equal(byPath.has('timeout'), false)
  assert.equal(byPath.has('keep'), false)
  assert.deepEqual(configFieldDiff({ a: 1 }, { a: 1 }), [])
})

test('invalid presets are reported, not silently repaired', () => {
  assert.ok(validatePresets([{ id: 'Bad Id', plugins: [] }]).length > 0)
  assert.ok(validatePresets([{ id: 'ok', plugins: [{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }] }]).length > 0)
})

test('managed model keeps adopted rows, tombstones and locks', () => {
  const model = {
    presets: [
      preset,
      {
        id: 'foreign',
        name: 'Foreign',
        plugins: [{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }],
        rowId: 'preset-foreign',
        adopted: true,
      },
    ],
    tombstones: ['preset-gone'],
    locks: ['locked-one', 'foreign'],
  }
  const block = buildBlock(model)
  assert.match(block, /# locks: locked-one, foreign/)
  assert.match(block, /- id: preset-foreign/)
  assert.match(block, /- id: preset-gone\n  disabled: true/)
  const parsed = parseBlock(block)
  assert.equal(parsed.presets.length, 2)
  const adopted = parsed.presets.find((row) => row.id === 'foreign')
  assert.equal(adopted.adopted, true)
  assert.equal(adopted.rowId, 'preset-foreign')
  assert.deepEqual(parsed.tombstones, ['preset-gone'])
  assert.deepEqual(parsed.locks, ['locked-one', 'foreign'])
  assert.equal(parsed.presets.find((row) => row.id === 'my-mode').adopted, false)
})

test('an empty model removes the block, a locks-only model keeps it', () => {
  assert.equal(buildBlock({ presets: [], tombstones: [], locks: [] }), '')
  const locksOnly = buildBlock({ presets: [], tombstones: [], locks: ['locked-one'] })
  assert.match(locksOnly, /# locks: locked-one/)
  const parsed = parseBlock(locksOnly)
  assert.deepEqual(parsed.locks, ['locked-one'])
  assert.equal(parsed.presets.length, 0)
})

test('parsed YAML keeps js tags as expression objects', () => {
  const data = parseYaml("- id: a\n  disabled: !!js process.platform === 'win32'\n")
  assert.deepEqual(data[0].disabled, { __js: "process.platform === 'win32'" })
})

test('localized display text prefers Chinese', () => {
  assert.equal(pickText({ en: 'Web tools', zh: '网页工具' }), '网页工具')
  assert.equal(pickText({ 'zh-cn': '计时服务', en: 'Timer' }), '计时服务')
  assert.equal(pickText('plain'), 'plain')
  assert.equal(pickText(undefined), undefined)
})

test('localized text maps keep lowercase language ids', () => {
  assert.deepEqual(textMap({ ZH: '网页工具', En: 'Web tools' }), { zh: '网页工具', en: 'Web tools' })
  assert.deepEqual(textMap('plain'), { en: 'plain' })
  assert.equal(textMap({}), undefined)
})

test('multiline strings emit block scalars and round-trip', () => {
  const text = emitListItem({
    id: 'persona',
    name: '@deepseek-ai/dsh-persona',
    config: { section: '第一行\n第二行' },
  }).join('\n')
  assert.equal(text.includes('section: |-'), true, text)
  assert.equal(parseYaml(text)[0].config.section, '第一行\n第二行')
  const trailing = emitListItem({ config: { section: 'a\nb\n' } }).join('\n')
  assert.equal(trailing.includes('section: |'), true, trailing)
  assert.equal(parseYaml(trailing)[0].config.section, 'a\nb\n')
})

test('preset-only modules become collectable packages', () => {
  const packages = []
  addPresetOnlyPackages({ get: () => undefined }, packages, [[
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'x' } },
  ]])
  assert.equal(packages.length, 1)
  assert.equal(packages[0].name, '@deepseek-ai/dsh-persona')
  assert.equal(packages[0].presetOnly, true)
  assert.equal(packages[0].official, true)
  assert.deepEqual(packages[0].rows.map((row) => [row.id, row.disabled.kind, row.config.prefix]), [['persona', 'none', 'x']])

  const known = [{ name: '@deepseek-ai/dsh-tool-web', rows: [{ id: 'tool-web', moduleName: '@deepseek-ai/dsh-tool-web' }] }]
  addPresetOnlyPackages({ get: () => undefined }, known, [[{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }]])
  assert.equal(known.length, 1)
})

const tempRoot = await mkdtemp(join(tmpdir(), 'dsh-inactive-bundle-'))
try {
  const profile = join(tempRoot, 'profile')
  const offDir = join(profile, 'node_modules', 'dsh-off-bundle')
  await mkdir(offDir, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({
    dependencies: { 'dsh-on-bundle': '1.0.0', 'dsh-off-bundle': '1.0.0' },
    dsh: { profile: { bundles: ['dsh-on-bundle'] } },
  }))
  await writeFile(join(offDir, 'package.json'), JSON.stringify({
    name: 'dsh-off-bundle',
    version: '1.0.0',
    dsh: { bundle: { patch: './cordis.patch.yml' } },
  }))
  await writeFile(join(offDir, 'cordis.patch.yml'), [
    '- insert:',
    '    - id: off-enabled',
    "      name: '@deepseek-ai/dsh-tool-off-enabled'",
    '    - id: off-static',
    "      name: '@deepseek-ai/dsh-tool-off-static'",
    '      disabled: true',
    "    - id: off-conditional",
    "      name: '@deepseek-ai/dsh-tool-off-conditional'",
    "      disabled: !!js process.platform === 'win32'",
    '',
  ].join('\n'))
  const packages = []
  const added = await addInactiveBundlePackages({ get: () => undefined }, packages, profile)
  assert.equal(added, 3)
  const rows = packages.flatMap((pkg) => pkg.rows)
  const enabled = rows.find((row) => row.id === 'off-enabled')
  const disabled = rows.find((row) => row.id === 'off-static')
  const conditional = rows.find((row) => row.id === 'off-conditional')
  assert.equal(enabled.bundleActive, false)
  assert.equal(enabled.bundleName, 'dsh-off-bundle')
  assert.equal(enabled.bundleEnabled, true)
  assert.equal(disabled.disabled.kind, 'static')
  assert.equal(disabled.bundleEnabled, false)
  assert.equal(conditional.disabled.kind, 'platform')
  assert.equal(packages.every((pkg) => pkg.inactiveBundles.includes('dsh-off-bundle')), true)
} finally {
  await rm(tempRoot, { recursive: true, force: true })
}
passed += 1
console.log(`ok ${passed} - inactive bundles expose their rows with bundle metadata`)

test('removing the managed block keeps the profile patch a YAML array', () => {
  const block = buildBlock([{ id: 'x', name: 'X', plugins: [] }])
  const withBlock = replaceBlock('[]\n', block)
  assert.equal(withBlock.includes(block), true)
  assert.deepEqual(parseYaml(replaceBlock(withBlock, '')), [])
  const commented = replaceBlock('# keep me\n[]\n', block)
  const removed = replaceBlock(commented, '')
  assert.deepEqual(parseYaml(removed), [])
  assert.match(removed, /# keep me/)
})

test('config expressions resolve where the row is read; control keeps its expression', () => {
  const scope = { baseUrl: 'file:///profile/cordis.patch.yml', answer: 40 }
  const plugins = [
    {
      id: 'skill-filesystem',
      name: '@deepseek-ai/dsh-skill-filesystem',
      config: { customSkillDirs: [{ __js: "new URL('./skills', baseUrl).pathname" }, 'C:/plain'] },
    },
    { id: 'tool-pwsh', name: '@deepseek-ai/dsh-tool-pwsh', disabled: { __js: "process.platform !== 'win32'" }, config: { nested: { depth: [{ __js: 'answer + 2' }] } } },
    {
      id: 'group',
      name: 'cordis:group',
      group: true,
      isolate: { timer: true },
      config: [{ id: 'inside', name: '@deepseek-ai/x', config: { value: { __js: 'answer' } } }],
    },
  ]
  const resolved = resolvePluginConfig(plugins, (expression) => evaluateExpression(scope, expression))
  assert.deepEqual(resolved.failures, [])
  assert.equal(resolved.plugins[0].config.customSkillDirs[0], '/profile/skills')
  assert.equal(resolved.plugins[0].config.customSkillDirs[1], 'C:/plain')
  assert.deepEqual(resolved.plugins[1].disabled, { __js: "process.platform !== 'win32'" })
  assert.equal(resolved.plugins[1].config.nested.depth[0], 42)
  assert.deepEqual(resolved.plugins[2].isolate, { timer: true })
  assert.equal(resolved.plugins[2].config[0].config.value, 40)
  assert.deepEqual(plugins[0].config.customSkillDirs[0], { __js: "new URL('./skills', baseUrl).pathname" })
})

test('an expression that cannot evaluate is reported and left in place', () => {
  const resolved = resolvePluginConfig(
    [{ id: 'row', name: '@deepseek-ai/x', config: { dirs: [{ __js: 'missingHelper(1)' }] } }],
    (expression) => evaluateExpression({ baseUrl: 'file:///profile/cordis.patch.yml' }, expression),
  )
  assert.deepEqual(resolved.plugins[0].config.dirs[0], { __js: 'missingHelper(1)' })
  assert.equal(resolved.failures.length, 1)
  assert.match(resolved.failures[0].error, /missingHelper is not defined/)
})

test('a resolved absolute path survives the YAML round trip as a string', () => {
  const path = 'C:\\Users\\u\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-agent-preset\\skills'
  const config = resolveValue({ customSkillDirs: [{ __js: 'process.execPath' }] }, () => path)
  const block = buildBlock([{
    id: 'cordis-copy',
    name: 'Creator copy',
    plugins: [{ id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem', config }],
  }])
  const parsed = readBlock(block)
  assert.equal(parsed[0].plugins[0].config.customSkillDirs[0], path)
  assert.equal(block.includes('!!js'), false)
})

test('a row that will not mount keeps its config and reports nothing', () => {
  const scope = { baseUrl: 'file:///profile/cordis.patch.yml' }
  const evaluate = (expression) => evaluateExpression(scope, expression)
  const plugins = [
    { id: 'off', name: '@deepseek-ai/x', disabled: true, config: { dirs: [{ __js: 'missingHelper(1)' }] } },
    { id: 'conditional', name: '@deepseek-ai/y', disabled: { __js: 'true' }, config: { dirs: [{ __js: 'missingHelper(2)' }] } },
    { id: 'group', name: 'cordis:group', group: true, disabled: true, config: [{ id: 'inner', name: '@deepseek-ai/z', config: { dirs: [{ __js: 'missingHelper(3)' }] } }] },
    { id: 'on', name: '@deepseek-ai/w', config: { dirs: [{ __js: 'missingHelper(4)' }] } },
  ]
  const resolved = resolvePluginConfig(plugins, evaluate, { skipDisabled: true })
  assert.deepEqual(resolved.plugins[0].config, { dirs: [{ __js: 'missingHelper(1)' }] })
  assert.deepEqual(resolved.plugins[1].config, { dirs: [{ __js: 'missingHelper(2)' }] })
  assert.deepEqual(resolved.plugins[2].config[0].config, { dirs: [{ __js: 'missingHelper(3)' }] })
  assert.equal(resolved.failures.length, 1)
  assert.match(resolved.failures[0].error, /missingHelper is not defined/)
})

test('a stored scroll offset is whitelisted', () => {
  assert.equal(rememberOffset(0), 0)
  assert.equal(rememberOffset(914.6), 915)
  assert.equal(rememberOffset(-3), null)
  assert.equal(rememberOffset(Number.NaN), null)
  assert.equal(rememberOffset(Number.POSITIVE_INFINITY), null)
  assert.equal(rememberOffset('900'), null)
  assert.equal(rememberOffset(undefined), null)
  assert.deepEqual(
    rememberScroll({ left: 12.4, editor: -1, drawer: 'x', page: 900, extra: 5 }),
    { left: 12, page: 900 },
  )
  assert.deepEqual(rememberScroll(null), {})
})

test('a page reset is not remembered, the user scrolling to the top is', () => {
  const now = 10_000
  // The container jumped to the top during a re-render: no input, so it is not
  // the user's position and must not overwrite the remembered offset.
  assert.equal(shouldRemember({ offset: 0, lastInputAt: now - 5000, now, restoring: false }), false)
  // The user wheeled to the top a moment ago: remember the top.
  assert.equal(shouldRemember({ offset: 0, lastInputAt: now - 120, now, restoring: false }), true)
  // A non-zero offset is worth keeping even without recent input.
  assert.equal(shouldRemember({ offset: 240, lastInputAt: now - 5000, now, restoring: false }), true)
  // While a remembered offset is still being restored, nothing is the user's.
  assert.equal(shouldRemember({ offset: 240, lastInputAt: now - 10, now, restoring: true }), false)
  assert.ok(INPUT_WINDOW > 0)
})

test('an offset is applied before the page paints, and late resets stay bounded', () => {
  const now = 10_000
  const base = { offset: 900, max: 1200, touched: false, appliedAt: null, now }
  // The content tall enough on the frame it lands: position it now, not after a delay.
  assert.equal(shouldApply(base), true)
  // Not enough content yet: wait until it grows.
  assert.equal(shouldApply({ ...base, max: 400 }), false)
  // Nothing remembered, or the user took over: do nothing.
  assert.equal(shouldApply({ ...base, offset: 0 }), false)
  assert.equal(shouldApply({ ...base, touched: true }), false)
  // A re-render that resets to the top is corrected only inside the window, so a
  // page that keeps resetting cannot make the container oscillate forever.
  assert.equal(shouldApply({ ...base, appliedAt: now - 300 }), true)
  assert.equal(shouldApply({ ...base, appliedAt: now - CORRECT_WINDOW - 1 }), false)
})

test('one preset id gets one row, and a stale draft keeps it', () => {
  const draft = [
    { id: 'cordis-copy', name: 'PTC 创造模式', order: 5, plugins: [] },
    { id: 'ptc-mini', name: '简易 PTC 模式', order: 6, plugins: [] },
  ]
  // The Host still reports the same ids as foreign declarations (the managed
  // block lost its marker while the page held its warm draft). Rendering both
  // lists put each preset in the column twice and made one click select two rows.
  const foreign = [
    { id: 'cordis-copy', kind: 'foreign' },
    { id: 'mini-external', kind: 'foreign' },
  ]
  const rows = mergeCustomRows(draft, foreign)
  assert.deepEqual(rows.map((preset) => preset.id), ['cordis-copy', 'ptc-mini', 'mini-external'])
  // The draft copy wins, not merely the first one with that id.
  assert.equal(rows[0], draft[0])
  // A clean split keeps every row and the draft-first order.
  assert.deepEqual(mergeCustomRows([{ id: 'a' }], [{ id: 'b' }]).map((preset) => preset.id), ['a', 'b'])
  assert.deepEqual(mergeCustomRows([], foreign).map((preset) => preset.id), ['cordis-copy', 'mini-external'])
  assert.deepEqual(mergeCustomRows(draft, []).map((preset) => preset.id), ['cordis-copy', 'ptc-mini'])
  // A duplicated id inside either list is still one row.
  assert.deepEqual(
    mergeCustomRows([], [{ id: 'x' }, { id: 'x', kind: 'foreign' }]).map((preset) => preset.id),
    ['x'])
})



// ---------- row config reference: schema + generated catalog ----------

// The fence is built from char codes so this fixture owns no template syntax.
const FENCE = String.fromCharCode(96) + String.fromCharCode(96) + String.fromCharCode(96)
const catalogFixture = [
  '<!-- BEGIN GENERATED config-catalog:@example/persona -->',
  '## @example/persona',
  '- inject: systemPrompt',
  FENCE + 'ts config-catalog',
  '/** Plugin config: the persona text this composition contributes. */',
  'export interface Config {',
  '  /**',
  '   * Persona prose rendered as the prefix section. A template: complete',
  '   * groups interpolate strictly, and empty text drops the section.',
  '   */',
  '  prefix: string',
  '  /** Make the prefix the complete system prompt. */',
  '  complete?: boolean',
  '}',
  FENCE,
  '<!-- END GENERATED config-catalog:@example/persona -->',
  '',
  '<!-- BEGIN GENERATED config-catalog:@example/compaction -->',
  '## @example/compaction',
  FENCE + 'ts config-catalog',
  '/** Basic compaction configuration with an optional exact-target policy table. */',
  'export interface BasicCompactionConfig extends CompactionPolicyConfig {',
  '  /** Exact provider/model overrides; duplicate targets fail plugin load. */',
  '  modelPolicies?: ModelCompactPolicyConfig[]',
  '  /** Enable automatic listeners. Defaults to true. */',
  '  auto?: boolean',
  '}',
  '',
  '/** Policy fields shared by the default policy and exact model overrides. */',
  'export interface CompactionPolicyConfig {',
  '  /** Window fraction for pressure; defaults to 0.8. */',
  '  thresholdRatio?: number',
  '}',
  '',
  '/** Exact provider/model override merged over the default policy. */',
  'export interface ModelCompactPolicyConfig extends CompactionPolicyConfig {',
  '  /** Registered provider route to match. */',
  '  provider: string',
  '  /** Exact routed model id to match. */',
  '  model: string',
  '}',
  FENCE,
  '<!-- END GENERATED config-catalog:@example/compaction -->',
].join('\n')

test('the generated catalog splits into one section per package', () => {
  const sections = splitCatalog(catalogFixture)
  assert.deepEqual([...sections.keys()], ['@example/persona', '@example/compaction'])
  assert.deepEqual([...sections.get('@example/persona').interfaces.keys()], ['Config'])
})

test('catalog interfaces keep field docs, optionality and extends parents', () => {
  const sections = splitCatalog(catalogFixture)
  const basic = interfaceFields(sections.get('@example/compaction'), 'BasicCompactionConfig')
  assert.ok(basic.has('modelPolicies'))
  assert.ok(basic.has('auto'))
  // inherited from CompactionPolicyConfig
  assert.equal(basic.get('thresholdRatio').description, 'Window fraction for pressure; defaults to 0.8.')
  const policy = interfaceFields(sections.get('@example/compaction'), 'ModelCompactPolicyConfig')
  assert.ok(policy.has('provider'))
  assert.ok(policy.has('thresholdRatio'), 'a child interface inherits its parent fields')
  const persona = interfaceFields(sections.get('@example/persona'), 'Config')
  assert.equal(persona.get('prefix').description,
    'Persona prose rendered as the prefix section. A template: complete groups interpolate strictly, and empty text drops the section.')
  assert.equal(persona.get('prefix').optional, false)
  assert.equal(persona.get('complete').optional, true)
})

test('the schema decides the key set; the catalog only fills in prose', () => {
  const schema = {
    type: 'object',
    dict: {
      prefix: { type: 'string', meta: { required: true } },
      complete: { type: 'boolean', meta: { default: false } },
      undocumented: { type: 'number', meta: { min: 0, max: 5 } },
    },
  }
  const section = splitCatalog(catalogFixture).get('@example/persona')
  const rows = flattenSpec(annotateSpec(describeSchema(schema), section))
  assert.deepEqual(rows.map((row) => row.path), ['prefix', 'complete', 'undocumented'])
  assert.equal(rows[0].description, 'Persona prose rendered as the prefix section. A template: complete groups interpolate strictly, and empty text drops the section.')
  assert.equal(rows[0].required, true)
  assert.equal(rows[1].default, false)
  assert.equal(rows[2].description, undefined, 'a catalog without the key adds nothing')
  assert.equal(rows[2].min, 0)
  assert.equal(rows[2].max, 5)
})

test('nested array entries get their own doc paths', () => {
  const schema = {
    type: 'object',
    dict: {
      modelPolicies: {
        type: 'array',
        meta: { default: [] },
        inner: {
          type: 'object',
          dict: {
            provider: { type: 'string', meta: {} },
            model: { type: 'string', meta: {} },
            thresholdRatio: { type: 'number', meta: {} },
          },
        },
      },
    },
  }
  const rows = flattenSpec(annotateSpec(describeSchema(schema), splitCatalog(catalogFixture).get('@example/compaction')))
  assert.deepEqual(rows.map((row) => row.path), ['modelPolicies', 'modelPolicies[].provider', 'modelPolicies[].model', 'modelPolicies[].thresholdRatio'])
  assert.equal(rows[1].description, 'Registered provider route to match.')
  assert.equal(rows[3].description, 'Window fraction for pressure; defaults to 0.8.')
  assert.equal(rows[0].type, '对象[]')
})

test('a schema with no matching catalog entry still lists keys, types and defaults', () => {
  const schema = { type: 'object', dict: { ratio: { type: 'number', meta: { default: 0.4, min: 0, max: 1 } } } }
  const rows = flattenSpec(describeSchema(schema))
  assert.deepEqual(rows, [{ path: 'ratio', key: 'ratio', depth: 0, type: 'number', required: false, default: 0.4, min: 0, max: 1 }])
})



test('a plugin without a Config schema still gets fields from the catalog', () => {
  const sections = splitCatalog(catalogFixture)
  const persona = fieldsFromCatalog(sections.get('@example/persona'))
  assert.deepEqual(persona.map((row) => [row.path, row.type, row.required]),
    [['prefix', 'string', true], ['complete', 'boolean', false]])
  assert.ok(persona[0].description.startsWith('Persona prose rendered as the prefix section'))
  // Nested array entries keep their own paths.
  const compaction = fieldsFromCatalog(sections.get('@example/compaction'))
  assert.deepEqual(compaction.map((row) => row.path),
    ['thresholdRatio', 'modelPolicies', 'modelPolicies[].thresholdRatio', 'modelPolicies[].provider', 'modelPolicies[].model', 'auto'])
  assert.equal(compaction[2].description, 'Window fraction for pressure; defaults to 0.8.')
})


test('reference selection is one total function over its three sources', () => {
  const sections = splitCatalog(catalogFixture)
  const persona = sections.get('@example/persona')
  const schema = { type: 'object', dict: { prefix: { type: 'string', meta: {} } } }
  const bySchema = referenceFields(schema, persona)
  assert.equal(bySchema.source, 'schema')
  assert.equal(bySchema.fields[0].description.startsWith('Persona prose'), true)
  const byCatalog = referenceFields(null, persona)
  assert.equal(byCatalog.source, 'catalog')
  assert.deepEqual(byCatalog.fields.map((row) => row.path), ['prefix', 'complete'])
  const none = referenceFields(null, null)
  assert.equal(none.source, 'none')
  assert.deepEqual(none.fields, [])
  // A section that only carries a type alias offers no field list either.
  assert.equal(referenceFields(null, { interfaces: new Map() }).source, 'none')
})


test('a zod-declared Config is projected into the same field tree', () => {
  const number = { _def: { typeName: 'ZodNumber', checks: [{ kind: 'min', value: 1 }] }, description: '队列上限' }
  const mode = { _def: { typeName: 'ZodEnum', values: ['a', 'b'] } }
  const optional = { _def: { typeName: 'ZodOptional', innerType: { _def: { typeName: 'ZodString' } } } }
  const withDefault = { _def: { typeName: 'ZodDefault', defaultValue: () => 2, innerType: number } }
  const object = { _def: { typeName: 'ZodObject' }, shape: { limit: withDefault, mode, note: optional } }
  const rows = flattenSpec(describeSchema(zodSchemaNode(object)))
  assert.deepEqual(rows.map((row) => [row.path, row.type, row.required]), [['limit', 'number', false], ['mode', '"a" | "b"', true], ['note', 'string', false]])
  assert.equal(rows[0].description, '队列上限')
  assert.equal(rows[0].min, 1)
  assert.equal(rows[0].default, 2)
  assert.deepEqual(rows[1].values, ['a', 'b'])
  // Anything that is neither schemastery nor zod stays unknown.
  assert.equal(zodSchemaNode({}), null)
  assert.equal(zodSchemaNode({ _def: { typeName: 'ZodPromise' } }), null)
})

async function testAsync(name, fn) {
  await fn()
  passed += 1
  console.log(`ok ${passed} - ${name}`)
}

await testAsync('shipped presets are discovered from the Web bundle directory', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-shipped-'))
  try {
    await writeFile(join(dir, 'chat.patch.yml'), [
      '- insert:',
      '    - id: preset-chat',
      "      name: '@deepseek-ai/dsh-agent-preset'",
      '      config:',
      '        id: chat',
      '        order: 2',
      '        plugins:',
      '          - id: tool-web',
      "            name: '@deepseek-ai/dsh-tool-web'",
      '',
    ].join('\n'), 'utf8')
    await writeFile(join(dir, 'minimal.patch.yaml'), [
      '- insert:',
      '    - id: preset-minimal',
      "      name: '@deepseek-ai/dsh-agent-preset'",
      '      config:',
      '        id: minimal',
      '        plugins: []',
      '',
    ].join('\n'), 'utf8')
    await writeFile(join(dir, 'NOTES.md'), 'not a preset', 'utf8')
    assert.deepEqual(shippedPresetIds(dir), ['chat', 'minimal'])
    const chat = await readShippedPreset('chat', dir)
    assert.equal(chat.id, 'chat')
    assert.equal(chat.order, 2)
    assert.deepEqual(chat.plugins.map((row) => row.id), ['tool-web'])
    assert.equal(await readShippedPreset('ptc', dir), null)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a created preset reusing a declared id is a conflict; an override is not', () => {
  assert.equal(duplicateDeclaration({ id: 'my-mode', managedCreated: false, declaredRowIds: ['preset-my-mode'] }), undefined)
  assert.deepEqual(
    duplicateDeclaration({ id: 'chat', managedCreated: true, declaredRowIds: ['preset-chat'], shipped: true }),
    { kind: 'builtin', rowIds: ['preset-chat'] },
  )
  // A shipped preset whose declaration row is absent still conflicts by id.
  assert.deepEqual(
    duplicateDeclaration({ id: 'chat', managedCreated: true, shipped: true }),
    { kind: 'builtin', rowIds: ['preset-chat'] },
  )
  assert.deepEqual(
    duplicateDeclaration({ id: 'lark', managedCreated: true, declaredRowIds: ['lark-preset'] }),
    { kind: 'plugin', rowIds: ['lark-preset'] },
  )
  assert.equal(duplicateDeclaration({ id: 'mine', managedCreated: true, shipped: false }), undefined)
})

test('removal follows where the declaration lives', () => {
  assert.equal(deleteModeOf({ managed: false }), 'disable')
  assert.equal(deleteModeOf({ managed: true, overridden: true }), 'revert')
  assert.equal(deleteModeOf({ managed: true, overridden: false }), 'delete')
})

test('health rows skip groups and keep the declaration order', () => {
  const rows = leafRows([
    { id: 'persona', name: '@deepseek-ai/dsh-persona' },
    { id: 'planning', name: 'cordis:group', group: true, config: [{ id: 'plan-mode', name: '@deepseek-ai/dsh-plan-mode' }] },
    { id: 'broken' },
  ])
  assert.deepEqual(rows.map((row) => row.id), ['persona', 'plan-mode', 'broken'])
  assert.equal(rows[2].name, '')
})

test('drift compares an override with the shipped preset by row id', () => {
  const shipped = [{ id: 'a', name: 'x' }, { id: 'b', name: 'y' }, { id: 'group', name: 'cordis:group', group: true, config: [{ id: 'c', name: 'z' }] }]
  const own = [{ id: 'a', name: 'x' }, { id: 'c', name: 'z' }, { id: 'old', name: 'w' }]
  assert.deepEqual(presetDrift(shipped, own), { added: ['b'], removed: ['old'] })
})

test('health summary counts presets and severities', () => {
  const summary = healthSummary([
    { issues: [{ severity: 'error' }, { severity: 'warn' }] },
    { issues: [] },
    { issues: [{ severity: 'warn' }] },
  ])
  assert.deepEqual(summary, { checked: 3, presets: 2, errors: 1, warnings: 2 })
})

test('package part of a module name keeps the scope', () => {
  assert.equal(modulePackageOf('@deepseek-ai/dsh-tool-fs/lib/deep'), '@deepseek-ai/dsh-tool-fs')
  assert.equal(modulePackageOf('left-pad'), 'left-pad')
  assert.equal(modulePackageOf(''), '')
})

test('diff rows group by package, biggest change first', () => {
  const groups = groupDiffByPackage([
    { key: 'a', id: 'a', name: '@deepseek-ai/dsh-tool-fs', status: 'only-left' },
    { key: 'b', id: 'b', name: '@deepseek-ai/dsh-tool-fs', status: 'config' },
    { key: 'c', id: 'c', name: '@deepseek-ai/dsh-persona', status: 'same' },
    { key: 'd', id: 'd', name: '@deepseek-ai/dsh-persona', status: 'only-right' },
  ])
  assert.deepEqual(groups.map((group) => [group.package, group.changed]), [
    ['@deepseek-ai/dsh-tool-fs', 2],
    ['@deepseek-ai/dsh-persona', 1],
  ])
  assert.equal(groups[0].onlyLeft, 1)
  assert.equal(groups[0].config, 1)
  assert.equal(groups[0].items.length, 2)
})

test('cleanup removes top-level rows with missing modules and records them', () => {
  const plugins = [
    { id: 'tool-wf', name: '@deepseek-ai/dsh-tool-workflow' },
    { id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' },
    { name: '@deepseek-ai/dsh-workflow-ptc' },
  ]
  const plan = pruneInvalidRows(plugins, new Set(['@deepseek-ai/dsh-tool-workflow', '@deepseek-ai/dsh-workflow-ptc']))
  assert.deepEqual(plan.removedRows, [
    { id: 'tool-wf', module: '@deepseek-ai/dsh-tool-workflow' },
    { id: '', module: '@deepseek-ai/dsh-workflow-ptc' },
  ])
  assert.equal(plan.removedGroups, 0)
  assert.deepEqual(plan.plugins, [{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }])
})

test('cleanup removes groups that become empty and counts nested removals', () => {
  const plugins = [
    {
      id: 'old-group',
      name: 'cordis:group',
      group: true,
      config: [
        { id: 'a', name: '@deepseek-ai/dsh-old-a' },
        { id: 'nested', name: 'cordis:group', group: true, config: [{ id: 'b', name: '@deepseek-ai/dsh-old-b' }] },
      ],
    },
    { id: 'keep', name: '@deepseek-ai/dsh-tool-web' },
  ]
  const plan = pruneInvalidRows(plugins, new Set(['@deepseek-ai/dsh-old-a', '@deepseek-ai/dsh-old-b']))
  assert.deepEqual(plan.plugins, [{ id: 'keep', name: '@deepseek-ai/dsh-tool-web' }])
  assert.deepEqual(plan.removedRows, [
    { id: 'a', module: '@deepseek-ai/dsh-old-a' },
    { id: 'b', module: '@deepseek-ai/dsh-old-b' },
  ])
  assert.equal(plan.removedGroups, 2)
})

test('cleanup keeps a group that still has valid rows and preserves its properties', () => {
  const group = {
    id: 'g',
    name: 'cordis:group',
    group: true,
    isolate: { planMode: true },
    config: [
      { id: 'old', name: 'old-module' },
      { id: 'ok', name: 'good-module', disabled: true },
    ],
  }
  const plan = pruneInvalidRows([group], new Set(['old-module']))
  assert.equal(plan.removedGroups, 0)
  assert.equal(plan.plugins.length, 1)
  assert.equal(plan.plugins[0].id, 'g')
  assert.deepEqual(plan.plugins[0].isolate, { planMode: true })
  assert.deepEqual(plan.plugins[0].config, [{ id: 'ok', name: 'good-module', disabled: true }])
  assert.equal(group.config.length, 2, 'the input group is not mutated')
})

test('cleanup leaves originally empty groups and malformed or non-group rows alone', () => {
  const plugins = [
    { id: 'empty', name: 'cordis:group', group: true, config: [] },
    { id: 'keep-group', name: 'cordis:group', group: true, config: [{ id: 'only', name: 'ok-module' }] },
    null,
    'text',
    ['array'],
    { id: 'timer', name: 'cordis:timer', config: { interval: 1000 } },
    { id: 'conditional', name: 'conditional-module', disabled: { __js: 'process.platform === "win32"' } },
    { id: 'disabled-legacy', name: 'removed-module', disabled: true },
  ]
  const plan = pruneInvalidRows(plugins, new Set(['removed-module']))
  assert.deepEqual(plan.removedRows, [{ id: 'disabled-legacy', module: 'removed-module' }])
  assert.equal(plan.removedGroups, 0)
  assert.equal(plan.plugins.length, 7)
  assert.equal(plan.plugins[0], plugins[0])
  assert.equal(plan.plugins[1], plugins[1])
  assert.equal(plan.plugins[2], null)
  assert.equal(plan.plugins[4], plugins[4])
  assert.equal(plan.plugins[5], plugins[5])
  assert.deepEqual(pruneInvalidRows(null, new Set(['removed-module'])), {
    plugins: null,
    removedRows: [],
    removedGroups: 0,
  })
})

test('only missing and not-a-plugin issues mark modules invalid', () => {
  const invalid = invalidModulesFromIssues([
    { severity: 'error', code: 'missing', module: 'gone-module', rowId: 'a' },
    { severity: 'error', code: 'not-a-plugin', module: 'cli-only', rowId: 'b' },
    { severity: 'error', code: 'unreadable', module: 'read-failed' },
    { severity: 'warn', code: 'builtin-removed', ids: ['x'] },
    { severity: 'error', code: 'conflict', ids: ['y'] },
    { severity: 'error', code: 'missing' },
    null,
  ])
  assert.deepEqual([...invalid].sort(), ['cli-only', 'gone-module'])
  assert.equal(invalidModulesFromIssues(undefined).size, 0)
  assert.equal(invalidModulesFromIssues([{ code: 'unreadable', module: 'read-failed' }]).has('read-failed'), false)
})

test('cleanup candidates skip ineligible presets and keep the locked one listed', () => {
  const presets = [
    {
      id: 'locked-one', name: 'Locked', kind: 'created', managed: true, overridden: false, locked: true, editable: true,
      plugins: [{ id: 'legacy', name: 'removed-module' }, { id: 'keep', name: 'ok-module' }],
    },
    {
      id: 'view-only', name: 'View only', kind: 'builtin', managed: false, overridden: false, locked: false, editable: false,
      plugins: [{ id: 'legacy', name: 'removed-module' }],
    },
    { id: 'no-plugins', kind: 'created', managed: false, overridden: false, locked: false, editable: true },
    {
      id: 'still-clean', kind: 'created', managed: true, overridden: false, locked: false, editable: true,
      plugins: [{ id: 'keep', name: 'ok-module' }],
    },
    {
      id: 'emptied', name: 'Emptied', kind: 'plugin', managed: false, overridden: true, locked: false, editable: true,
      plugins: [{ id: 'legacy', name: 'removed-module' }],
    },
  ]
  const health = [
    { id: 'locked-one', issues: [{ severity: 'error', code: 'missing', module: 'removed-module', rowId: 'legacy' }] },
    { id: 'view-only', issues: [{ severity: 'error', code: 'missing', module: 'removed-module', rowId: 'legacy' }] },
    { id: 'still-clean', issues: [{ severity: 'error', code: 'unreadable', module: 'ok-module' }] },
    { id: 'emptied', issues: [{ severity: 'error', code: 'not-a-plugin', module: 'removed-module', rowId: 'legacy' }] },
  ]
  const candidates = cleanupCandidates(presets, health)
  assert.deepEqual(candidates.map((candidate) => candidate.id), ['locked-one', 'emptied'])
  assert.deepEqual(candidates[0], {
    id: 'locked-one',
    name: 'Locked',
    kind: 'created',
    managed: true,
    overridden: false,
    locked: true,
    editable: true,
    rows: [{ id: 'legacy', module: 'removed-module' }],
    groups: 0,
    remaining: 1,
    emptyAfter: false,
  })
  assert.equal(candidates[1].overridden, true)
  assert.equal(candidates[1].locked, false)
  assert.equal(candidates[1].remaining, 0)
  assert.equal(candidates[1].emptyAfter, true)
})

test('cleanup candidates count removed nested groups and remaining leaves', () => {
  const presets = [{
    id: 'mixed', name: 'Mixed', kind: 'builtin', managed: false, overridden: false, locked: false, editable: true,
    plugins: [
      { id: 'g', name: 'cordis:group', group: true, config: [{ id: 'gone', name: 'dead-module' }] },
      { id: 'keep', name: 'alive-module' },
    ],
  }]
  const health = [{ id: 'mixed', issues: [{ severity: 'error', code: 'missing', module: 'dead-module', rowId: 'gone' }] }]
  const [candidate] = cleanupCandidates(presets, health)
  assert.deepEqual(candidate.rows, [{ id: 'gone', module: 'dead-module' }])
  assert.equal(candidate.groups, 1)
  assert.equal(candidate.remaining, 1)
  assert.equal(candidate.emptyAfter, false)
})

test('cleanup never mutates the input plugins tree', () => {
  const plugins = [
    { id: 'legacy', name: 'removed-module' },
    { id: 'group', name: 'cordis:group', group: true, config: [{ id: 'inner', name: 'removed-module' }] },
    { id: 'keep', name: 'ok-module' },
  ]
  const snapshot = JSON.stringify(plugins)
  const plan = pruneInvalidRows(plugins, new Set(['removed-module']))
  assert.equal(JSON.stringify(plugins), snapshot)
  assert.notEqual(plan.plugins, plugins)
  assert.deepEqual(plan.plugins.map((row) => row.id), ['keep'])
  assert.equal(plugins[1].config.length, 1, 'the nested config array keeps its original contents')
  assert.equal(plugins[1].config[0].name, 'removed-module')
})

// ---------- data lifecycle: schema versions, guards, transactions, cleanup safety ----------

function createTestHost(patchPath, { hmr, agentPresets } = {}) {
  let handler = null
  const registry = agentPresets ?? { list: async () => [] }
  const ctx = {
    baseUrl: pathToFileURL(patchPath).href,
    get(name) {
      if (name === 'profileContext') return { name: 'test', dir: dirname(patchPath), patchPath }
      if (name === 'agentPresets') return registry
      if (name === 'hmr') return hmr
      if (name === 'loader') return { entries: () => [] }
      return undefined
    },
    inject(_deps, callback) {
      callback({
        webServer: { register(def) { handler = def.handler } },
        effect(fn) { fn() },
      })
    },
  }
  applyHost(ctx, { sidebarEntry: true })
  const request = (method, route, body) => new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body)
    const req = Readable.from(body === undefined ? [] : [Buffer.from(text, 'utf8')])
    req.method = method
    req.url = '/plugins/preset-studio' + route
    req.headers = { host: '127.0.0.1:51113', 'content-type': 'application/json' }
    const res = {
      writeHead() {},
      end(payload) { resolve(JSON.parse(payload)) },
    }
    handler(req, res).catch(reject)
  })
  return { request }
}

test('schema: blocks carry an explicit version, legacy blocks are 0 and migrate on write', () => {
  const block = buildBlock([preset])
  assert.match(block, /^# >>> dsh-preset-builder managed block[^\n]*\n# schema: 1\n/)
  assert.equal(detectSchema(block), 1)
  const parsed = parseBlock(block)
  assert.equal(parsed.schemaVersion, 1)
  assert.equal(parsed.parseError, null)
  const legacy = block.replace('# schema: 1\n', '')
  assert.equal(detectSchema(legacy), 0)
  const old = parseBlock(legacy)
  assert.equal(old.schemaVersion, 0)
  assert.equal(old.parseError, null)
  assert.deepEqual(old.presets, parsed.presets)
  const rewritten = buildBlock(old)
  assert.match(rewritten, /^# >>> dsh-preset-builder managed block[^\n]*\n# schema: 1\n/)
  assert.equal(detectSchema(rewritten), 1)
  assert.deepEqual(parseBlock(rewritten).presets, old.presets)
  // A `# schema:` line indented inside a block scalar is prompt text, not metadata.
  const promptBlock = personaModule(['                # schema: 99', '                keep me'])
  assert.equal(detectSchema(promptBlock), 0)
  const promptModel = parseBlock(extractBlock(promptBlock))
  assert.equal(promptModel.schemaVersion, 0)
  const rewrittenPrompt = buildBlock(promptModel)
  assert.equal(scanModule(rewrittenPrompt).foreign.length, 0)
  assert.equal(parseBlock(extractBlock(rewrittenPrompt)).presets[0].plugins[0].config.prefix.includes('# schema: 99'), true)
  assert.equal(parseBlock(extractBlock(rewrittenPrompt)).locks.length, 0)
})

test('schema: migrations are stepwise, pure and idempotent; future versions throw', () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 1)
  const model = { schemaVersion: 0, presets: [{ id: 'x', name: 'X', plugins: [] }], tombstones: ['gone'], locks: ['x'] }
  const snapshot = JSON.stringify(model)
  const first = migrateModel(model, 0, CURRENT_SCHEMA_VERSION)
  assert.deepEqual(first.applied, ['0->1'])
  assert.equal(first.model.schemaVersion, 1)
  assert.equal(JSON.stringify(model), snapshot, 'migration must not mutate its input')
  assert.deepEqual(migrateModel(first.model, 0, 1).model, first.model, 're-running 0->1 is idempotent')
  const noop = migrateModel(first.model, 1, 1)
  assert.deepEqual(noop.applied, [])
  assert.deepEqual(noop.model, first.model)
  assert.deepEqual(pendingMigrations(0), ['0->1'])
  assert.deepEqual(pendingMigrations(1), [])
  const future = { ...model, schemaVersion: CURRENT_SCHEMA_VERSION + 1 }
  assert.equal(detectSchema(future), CURRENT_SCHEMA_VERSION + 1)
  assert.throws(() => migrateModel(future, CURRENT_SCHEMA_VERSION + 1), UnsupportedSchemaError)
  assert.throws(() => migrateModel(model, 0, CURRENT_SCHEMA_VERSION + 1), UnsupportedSchemaError)
})

test('schema: unparseable or non-sequence blocks expose parseError and refuse writes', () => {
  const broken = parseBlock(`${BEGIN}\n- insert: [broken\n`)
  assert.equal(broken.found, true)
  assert.equal(typeof broken.parseError, 'string')
  assert.ok(broken.parseError.length > 0)
  assert.match(modelWriteError(broken), /not valid YAML/)
  const mapping = parseBlock('id: not-a-list\n')
  assert.equal(mapping.found, true)
  assert.equal(typeof mapping.parseError, 'string')
  assert.equal(modelWriteError(parseBlock(buildBlock([preset]))), null)
  const future = parseBlock(buildBlock([preset]).replace('# schema: 1', '# schema: 2'))
  assert.equal(future.parseError, null)
  assert.equal(future.schemaVersion, 2)
  assert.match(modelWriteError(future), /schema 2/)
})

test('schema: unknown preset, wrapper, row and row-config keys survive parse and build', () => {
  const raw = [
    BEGIN,
    '# schema: 1',
    '- insert:',
    '    - id: preset-studio-future',
    "      name: '@deepseek-ai/dsh-agent-preset'",
    '      when: { platform: win32 }',
    '      config:',
    '        id: future',
    '        name: Future',
    '        order: 9',
    '        futureFlag: { keep: [1, 2] }',
    '        plugins:',
    '          - id: tool-web',
    "            name: '@deepseek-ai/dsh-tool-web'",
    '            futureRowKey: kept',
    '            config:',
    '              fetch: true',
    '              futureConfigKey: { nested: true }',
    '',
  ].join('\n')
  const parsed = parseBlock(raw)
  assert.equal(parsed.parseError, null)
  assert.deepEqual(parsed.presets[0].extra, { futureFlag: { keep: [1, 2] } })
  assert.deepEqual(parsed.presets[0].wrapperExtra, { when: { platform: 'win32' } })
  const rebuilt = buildBlock(parsed)
  const again = parseBlock(rebuilt)
  assert.deepEqual(again.presets[0].extra, parsed.presets[0].extra)
  assert.deepEqual(again.presets[0].wrapperExtra, parsed.presets[0].wrapperExtra)
  assert.deepEqual(again.presets[0].plugins, [{
    id: 'tool-web',
    name: '@deepseek-ai/dsh-tool-web',
    futureRowKey: 'kept',
    config: { fetch: true, futureConfigKey: { nested: true } },
  }])
  assert.equal(buildBlock(again), rebuilt, 'second round trip is byte-stable')
  // Transient fields never become preset config keys.
  const transient = buildBlock({ presets: [{ id: 'mine', name: 'Mine', overrideRowId: 'preset-mine', plugins: [] }] })
  assert.equal(transient.includes('overrideRowId'), false)
})

await testAsync('store: atomic write keeps one previous backup; rollback restore keeps it intact', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-store-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    await writeFile(path, 'v0\n', 'utf8')
    await writePatchAtomic(path, 'v1\n')
    assert.equal(await readFile(path, 'utf8'), 'v1\n')
    assert.equal(backupPathOf(path), path + '.preset-builder.bak')
    assert.equal(await readFile(backupPathOf(path), 'utf8'), 'v0\n')
    await writePatchAtomic(path, 'v2\n')
    assert.equal(await readFile(backupPathOf(path), 'utf8'), 'v1\n', 'only one backup generation is kept')
    await writePatchAtomic(path, 'restored\n', { backup: false })
    assert.equal(await readFile(path, 'utf8'), 'restored\n')
    assert.equal(await readFile(backupPathOf(path), 'utf8'), 'v1\n', 'a rollback restore must not clobber the backup')
    assert.deepEqual((await readdir(dir)).filter((name) => name.endsWith('.tmp')), [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('store: withPatchLock serializes writers per path and releases after a failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-lock-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const order = []
    let active = 0
    const task = (name, ms) => withPatchLock(path, async () => {
      active += 1
      assert.equal(active, 1, 'writers must not overlap')
      order.push(name + '-start')
      await new Promise((resolve) => setTimeout(resolve, ms))
      order.push(name + '-end')
      active -= 1
      return name
    })
    const results = await Promise.all([task('a', 30), task('b', 5), task('c', 1)])
    assert.deepEqual(results, ['a', 'b', 'c'])
    assert.deepEqual(order, ['a-start', 'a-end', 'b-start', 'b-end', 'c-start', 'c-end'])
    await assert.rejects(withPatchLock(path, async () => { throw new Error('boom') }), /boom/)
    assert.equal(await withPatchLock(path, async () => 'released'), 'released')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: /state exposes lifecycle; a legacy block is migrated on the next write', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-life-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const legacy = buildBlock([preset]).replace('# schema: 1\n', '')
    assert.equal(detectSchema(legacy), 0)
    await writeFile(path, legacy, 'utf8')
    const host = createTestHost(path)
    const state = await host.request('GET', '/state')
    assert.equal(state.ok, true)
    assert.equal(state.lifecycle.schemaVersion, 0)
    assert.equal(state.lifecycle.latestSchemaVersion, 1)
    assert.deepEqual(state.lifecycle.pendingMigrations, ['0->1'])
    assert.equal(state.lifecycle.parseError, undefined)
    assert.equal(state.revision, blockRevision(extractBlock(legacy)))
    const locked = await host.request('POST', '/presets/lock', { id: 'my-mode', locked: true, revision: state.revision })
    assert.equal(locked.ok, true)
    assert.equal(locked.locked, true)
    assert.equal(locked.appliedNow, false)
    const after = await readFile(path, 'utf8')
    assert.match(after, /^# >>> dsh-preset-builder managed block[^\n]*\n# schema: 1\n# locks: my-mode\n/)
    const next = await host.request('GET', '/state')
    assert.equal(next.lifecycle.schemaVersion, 1)
    assert.deepEqual(next.lifecycle.pendingMigrations, [])
    assert.deepEqual(next.locks, ['my-mode'])
    assert.equal(await readFile(backupPathOf(path), 'utf8'), legacy)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: every mutating route refuses an unparseable or newer-schema block', async () => {
  for (const kind of ['broken', 'future']) {
    const dir = await mkdtemp(join(tmpdir(), 'ps-guard-'))
    try {
      const path = join(dir, 'cordis.patch.yml')
      let text
      if (kind === 'broken') {
        const good = buildBlock([preset])
        const insertAt = good.indexOf('- insert:')
        text = good.slice(0, insertAt) + '- broken: [unclosed\n' + good.slice(insertAt)
        assert.equal(scanModule(text).found, true)
        assert.equal(scanModule(text).foreign.length, 1)
      } else {
        text = buildBlock([preset]).replace('# schema: 1', `# schema: ${CURRENT_SCHEMA_VERSION + 1}`)
      }
      await writeFile(path, text, 'utf8')
      const host = createTestHost(path)
      const state = await host.request('GET', '/state')
      assert.equal(state.ok, true)
      if (kind === 'broken') assert.equal(typeof state.lifecycle.parseError, 'string')
      else assert.equal(state.lifecycle.schemaVersion, CURRENT_SCHEMA_VERSION + 1)
      const calls = [
        ['/save', { revision: state.revision, presets: [] }],
        ['/presets/delete', { revision: state.revision, id: 'my-mode' }],
        ['/presets/enable', { revision: state.revision, id: 'my-mode' }],
        ['/presets/lock', { revision: state.revision, id: 'my-mode', locked: true }],
        ['/presets/adopt', { revision: state.revision, id: 'my-mode' }],
        ['/presets/cleanup', { revision: state.revision, ids: ['my-mode'], mode: 'delete' }],
        ['/presets/repair-block', { revision: state.revision }],
      ]
      for (const [route, body] of calls) {
        const res = await host.request('POST', route, body)
        assert.equal(res.ok, false, `${kind}: ${route} must refuse`)
        assert.equal(typeof res.error, 'string', `${kind}: ${route} needs a readable error`)
        assert.ok(res.error.length > 0)
        assert.equal(await readFile(path, 'utf8'), text, `${kind}: ${route} must not write`)
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
})

await testAsync('host: extras stay out of the UI roster and survive a UI save round trip', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-extra-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const raw = [
      BEGIN,
      '# schema: 1',
      '- insert:',
      '    - id: preset-studio-future',
      "      name: '@deepseek-ai/dsh-agent-preset'",
      '      config:',
      '        id: future',
      '        name: Future',
      '        futureFlag: keep-me',
      '        plugins:',
      '          - id: tool-web',
      "            name: '@deepseek-ai/dsh-tool-web'",
      '            config:',
      '              fetch: true',
      '',
    ].join('\n')
    await writeFile(path, raw, 'utf8')
    const host = createTestHost(path)
    const state = await host.request('GET', '/state')
    const listed = state.presets.find((item) => item.id === 'future')
    assert.ok(listed !== undefined)
    assert.equal('extra' in listed, false)
    assert.equal('futureFlag' in listed, false)
    // What the client actually sends: only the fields presetPayload maps.
    const payload = [{ id: listed.id, name: 'Future renamed', description: listed.description, order: listed.order, plugins: listed.plugins }]
    const saved = await host.request('POST', '/save', { revision: state.revision, presets: payload })
    assert.equal(saved.ok, true, JSON.stringify(saved))
    const after = await readFile(path, 'utf8')
    assert.match(after, /futureFlag: keep-me/)
    const reparsed = parseBlock(extractBlock(after))
    assert.deepEqual(reparsed.presets[0].extra, { futureFlag: 'keep-me' })
    assert.equal(reparsed.presets[0].name, 'Future renamed')
    assert.equal(reparsed.schemaVersion, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: a locked preset omitted from a save draft is kept, never deleted', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-omit-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const lockedPreset = { id: 'keep-locked', name: 'Locked', plugins: [{ id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'locked' } }] }
    const other = { id: 'other', name: 'Other', plugins: [] }
    const seed = buildBlock({ schemaVersion: 1, presets: [lockedPreset, other], tombstones: [], locks: ['keep-locked'] })
    await writeFile(path, seed, 'utf8')
    const host = createTestHost(path)
    const state = await host.request('GET', '/state')
    assert.equal(state.locks.includes('keep-locked'), true)
    const saved = await host.request('POST', '/save', {
      revision: state.revision,
      presets: [{ id: 'other', name: 'Other renamed', plugins: [] }],
    })
    assert.equal(saved.ok, true, JSON.stringify(saved))
    const after = parseBlock(extractBlock(await readFile(path, 'utf8')))
    assert.deepEqual(after.locks, ['keep-locked'])
    const kept = after.presets.find((item) => item.id === 'keep-locked')
    assert.ok(kept !== undefined, 'locked preset must survive an omitted draft entry')
    assert.equal(kept.name, 'Locked')
    assert.deepEqual(kept.plugins, lockedPreset.plugins)
    assert.equal(after.presets.find((item) => item.id === 'other').name, 'Other renamed')
    const next = await host.request('GET', '/state')
    assert.equal(next.presets.find((item) => item.id === 'keep-locked').locked, true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: cleanup dryRun reports the plan without writing; real cleanup is idempotent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-cleanup-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const seed = buildBlock({
      schemaVersion: 1,
      presets: [{ id: 'legacy', name: 'Legacy', plugins: [{ id: 'legacy-row', name: 'dsh-legacy-removed' }] }],
      tombstones: [],
      locks: [],
    })
    await writeFile(path, seed, 'utf8')
    const host = createTestHost(path)
    const state = await host.request('GET', '/state')
    assert.deepEqual(state.cleanup.candidates.map((item) => item.id), ['legacy'])
    const dry = await host.request('POST', '/presets/cleanup', { revision: state.revision, ids: ['legacy'], mode: 'prune', dryRun: true })
    assert.equal(dry.ok, true)
    assert.equal(dry.dryRun, true)
    assert.equal(dry.applied, false)
    assert.equal(dry.appliedNow, false)
    assert.equal(dry.revision, state.revision)
    assert.equal(dry.changed.length, 1)
    assert.equal(dry.changed[0].action, 'prune')
    assert.deepEqual(dry.changed[0].rows, [{ id: 'legacy-row', module: 'dsh-legacy-removed' }])
    assert.equal(await readFile(path, 'utf8'), seed, 'dryRun must not write the patch')
    let backupExists = true
    try { await readFile(backupPathOf(path), 'utf8') } catch { backupExists = false }
    assert.equal(backupExists, false, 'dryRun must not create a backup')
    const real = await host.request('POST', '/presets/cleanup', { revision: state.revision, ids: ['legacy'], mode: 'prune' })
    assert.equal(real.ok, true, JSON.stringify(real))
    assert.equal(real.changed.length, 1)
    assert.equal(real.applied, false)
    assert.equal(real.needsRestart, true)
    const afterFirst = await readFile(path, 'utf8')
    assert.notEqual(afterFirst, seed)
    assert.deepEqual(parseBlock(extractBlock(afterFirst)).presets[0].plugins, [])
    assert.equal(await readFile(backupPathOf(path), 'utf8'), seed)
    const next = await host.request('GET', '/state')
    const beforeSecond = await readFile(path, 'utf8')
    const second = await host.request('POST', '/presets/cleanup', { revision: next.revision, ids: ['legacy'], mode: 'prune' })
    assert.equal(second.ok, true)
    assert.deepEqual(second.changed, [])
    assert.equal(second.applied, false)
    assert.deepEqual(second.skipped, [{ id: 'legacy', reason: 'already-clean' }])
    assert.equal(await readFile(path, 'utf8'), beforeSecond, 'a repeated cleanup must not write')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: cleanup dryRun runs the same activation probe and refuses without writing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-probe-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const seed = buildBlock({
      schemaVersion: 1,
      presets: [{ id: 'legacy', name: 'Legacy', plugins: [{ id: 'legacy-row', name: 'dsh-legacy-removed' }] }],
      tombstones: [],
      locks: [],
    })
    await writeFile(path, seed, 'utf8')
    const host = createTestHost(path, {
      agentPresets: {
        list: async () => [],
        register: async () => { throw new Error('cannot activate') },
        resolve: async () => ({}),
      },
    })
    const state = await host.request('GET', '/state')
    for (const dryRun of [true, false]) {
      const res = await host.request('POST', '/presets/cleanup', { revision: state.revision, ids: ['legacy'], mode: 'prune', dryRun })
      assert.equal(res.ok, false)
      assert.equal(res.error, 'preset composition cannot activate')
      assert.ok(res.problems.some((line) => line.includes('cannot activate')))
    }
    assert.equal(await readFile(path, 'utf8'), seed)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: concurrent saves with one revision serialize; the loser gets a conflict', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-race-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    await writeFile(path, '[]\n', 'utf8')
    const host = createTestHost(path)
    const state = await host.request('GET', '/state')
    const save = (name) => host.request('POST', '/save', {
      revision: state.revision,
      presets: [{ id: 'mine', name, plugins: [] }],
    })
    const [first, second] = await Promise.all([save('First'), save('Second')])
    const winners = [first, second].filter((item) => item.ok === true)
    const losers = [first, second].filter((item) => item.ok === false)
    assert.equal(winners.length, 1, JSON.stringify([first, second]))
    assert.equal(losers.length, 1)
    assert.equal(losers[0].conflict, true)
    const disk = parseBlock(extractBlock(await readFile(path, 'utf8')))
    assert.equal(disk.presets.length, 1)
    assert.equal(disk.presets[0].name, winners[0] === first ? 'First' : 'Second')
    assert.equal(detectSchema(await readFile(path, 'utf8')), 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('host: a reconcile failure rolls the patch back and keeps the recovery backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-rollback-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    const seed = '[]\n'
    await writeFile(path, seed, 'utf8')
    let calls = 0
    const hmr = {
      runExclusive: async (fn) => fn(),
      reconcileProfile: async () => {
        calls += 1
        if (calls === 1) throw new Error('reload failed')
        return {}
      },
    }
    const host = createTestHost(path, { hmr })
    const state = await host.request('GET', '/state')
    assert.equal(state.hmr, true)
    const saved = await host.request('POST', '/save', {
      revision: state.revision,
      presets: [{ id: 'mine', name: 'Mine', plugins: [] }],
    })
    assert.equal(saved.ok, false)
    assert.equal(saved.rolledBack, true)
    assert.match(saved.error, /reload failed/)
    assert.equal(await readFile(path, 'utf8'), seed)
    assert.equal(await readFile(backupPathOf(path), 'utf8'), seed)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('store: rename retries transient EPERM without rewriting or losing the backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-rename-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    await writeFile(path, 'v0\n', 'utf8')
    assert.deepEqual([...RENAME_RETRY_DELAYS_MS], [10, 25, 50, 100, 200, 400, 800])
    assert.equal(RENAME_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0), 1585)
    let failures = 2
    const tempPaths = []
    const sleeps = []
    const rename = async (from, to) => {
      if (to === path) {
        tempPaths.push(from)
        // The temporary file was written and fsynced once before the first rename.
        assert.equal(await readFile(from, 'utf8'), 'v1\n')
        if (failures > 0) {
          failures -= 1
          const error = new Error('EPERM: operation not permitted, rename')
          error.code = 'EPERM'
          throw error
        }
      }
      return fsRename(from, to)
    }
    const sleep = async (ms) => { sleeps.push(ms) }
    await writePatchAtomic(path, 'v1\n', { rename, sleep })
    assert.equal(tempPaths.length, 3)
    assert.equal(new Set(tempPaths).size, 1, 'retries must rename the same temporary file')
    assert.deepEqual(sleeps, [10, 25])
    assert.equal(await readFile(path, 'utf8'), 'v1\n')
    assert.equal(await readFile(backupPathOf(path), 'utf8'), 'v0\n')
    assert.deepEqual((await readdir(dir)).filter((name) => name.endsWith('.tmp')), [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

await testAsync('store: rename retries are bounded, other errors fail immediately and tmp is cleaned', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-rename-fail-'))
  try {
    const path = join(dir, 'cordis.patch.yml')
    await writeFile(path, 'keep\n', 'utf8')
    for (const code of ['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY']) {
      let attempts = 0
      const sleeps = []
      const original = Object.assign(new Error(`${code}: still busy`), { code })
      let caught
      try {
        await atomicWriteFile(path, 'new\n', 0o600, {
          rename: async () => { attempts += 1; throw original },
          sleep: async (ms) => { sleeps.push(ms) },
          delays: [1, 2],
        })
      } catch (error) {
        caught = error
      }
      assert.equal(caught, original, `${code}: the last rename error is rethrown`)
      assert.equal(attempts, 3, `${code}: one initial attempt plus two retries`)
      assert.deepEqual(sleeps, [1, 2])
    }
    let immediateAttempts = 0
    const immediateSleeps = []
    const fatal = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' })
    let caught
    try {
      await atomicWriteFile(path, 'new\n', 0o600, {
        rename: async () => { immediateAttempts += 1; throw fatal },
        sleep: async (ms) => { immediateSleeps.push(ms) },
        delays: [1, 2],
      })
    } catch (error) {
      caught = error
    }
    assert.equal(caught, fatal)
    assert.equal(immediateAttempts, 1, 'a non-retryable error is not retried')
    assert.deepEqual(immediateSleeps, [])
    assert.equal(await readFile(path, 'utf8'), 'keep\n', 'the target stays untouched')
    assert.deepEqual((await readdir(dir)).filter((name) => name.endsWith('.tmp')), [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

console.log(`
${passed} checks passed`)
