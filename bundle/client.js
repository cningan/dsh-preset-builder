/**
 * Preset Studio Client half — a left-sidebar entry and a three-column
 * workbench: presets on the left, the selected preset's composition in the
 * middle, and a package drawer on the right.
 *
 * Only the four shipped presets are read-only for good. Every other preset is
 * a custom preset: one this plugin already manages, or one another layer
 * declares (adopt it to edit), and the user may lock any of them.
 */
window.__ModuleLoader__.load({
  id: 'dsh-preset-builder',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'preset-studio'
    const PANEL_ID = 'preset-studio'
    const BASE = '/plugins/preset-studio'

    const zh = {
      panel: '预设工坊',
      title: '预设工坊',
      subtitle: '用已安装的包和行拼出 Agent 预设；保存后与系统内置预设同一套声明。',
      refresh: '刷新',
      loading: '读取中…',
      error: '读取失败',
      retry: '重试',
      official: '内置预设',
      officialTag: '官方',
      builtinTag: '内置',
      thirdParty: '第三方',
      readonly: '只读',
      custom: '自建与插件预设',
      managed: '已托管',
      foreign: '插件声明',
      pluginTag: '插件声明',
      createdTag: '自建',
      overriddenTag: '已覆盖',
      overrideHint: '这个预设由其它层声明。在这里保存会写入一条覆盖行，只改本 profile，不改原插件。',
      builtinEditableHint: '内置预设也可以直接编辑：保存会写入覆盖行，随时可以恢复默认。',
      revert: '恢复默认',
      revertConfirm: '恢复这个预设的默认声明？本 profile 的覆盖行会被删除。',
      disablePreset: '禁用预设',
      disableConfirm: '禁用这个预设？它会从模式选择器里消失，之后可以重新启用。',
      enableHint: '这个预设已被禁用：Loader 行被关闭。启用后重新出现在模式选择器里。',
      conflictId: '代号冲突',
      conflictIdHint: '这个代号已被内置预设或别的插件声明占用，保存后激活会失败（Duplicate agent preset）。改一个代号即可。',
      renameConflict: '改代号',
      runtimeReadonly: '这个预设由运行时注册，没有 Loader 声明行，无法覆盖编辑；可以复制一份再改。',
      locked: '已锁定',
      lock: '锁定',
      unlock: '解锁',
      adopt: '接管',
      adoptConfirm: '接管这个预设？预设工坊会覆盖它的声明行，此后组合由你在这里管理。',
      adoptUnavailable: '无法接管：找不到它的声明行（可能是运行时注册的预设）。',
      lockedHint: '已锁定：预设工坊不会修改或删除它。解锁后可继续管理。',
      foreignHint: '这个预设由其它插件声明。接管后，它的组合在这里可编辑，声明也会写入本 profile。',
      officialHint: '内置预设与自建预设同一套管理：保存会写入覆盖行，随时可以恢复默认。',
      emptyPresets: '还没有自定义预设。先新建一个，或从上面的官方预设复制。',
      emptyCreate: '新建空白预设',
      statusLegend: '来源与状态',
      statusLegendText: '来源：自建（自己新建或复制的，不额外标注）、插件声明、已覆盖（本 profile 覆盖了别处的声明）。状态：冲突（代号与其它声明相撞，保存会被拒绝）、未保存、锁定（只读）、已禁用（声明还在但不启用）、无法挂载（Loader 没注册它，通常是行配置或模块问题）。一个预设最多显示 3 个状态标识，其余收在 +N 里。',
      drawerToggle: '包抽屉',
      blockMissingComment: '托管块缺少说明注释（# >>> dsh-preset-builder managed block …）。这不影响读写；补回后便于识别这个模块。',
      blockMissingCommentAuto: '这些行确实是工坊写的，可以补回注释。',
      blockMissingCommentFix: '补回注释',
      blockMissingCommentDone: '说明注释已补回。',
      blockForeign: '托管块内有 {n} 行不属于预设工坊（通常是设置页追加的配置）。保存任意预设时，这些行会被移到标记块上方并保留。',
      blockLegacy: '托管块仍使用旧标记（dsh-preset-studio）。保存任意预设后会更新为 dsh-preset-builder，块内容不变。',
      emptyComposition: '选择左侧的预设，或新建一个。',
      composition: '组合',
      yaml: 'YAML',
      packages: '包',
      searchPackages: '搜索包名或行 id',
      saveCheckHint: '保存前会挂载校验；服务类行需 isolate 组。',
      collectableSection: '可收录',
      officialCollectable: '官方 · 可收录',
      thirdPartyCollectable: '非官方 · 可收录',
      thirdPartyInactive: '非官方 · 未开 Bundle',
      officialInactive: '官方 · 未开 Bundle',
      inactiveTag: '未开 Bundle',
      bundleEnabledTag: 'bundle 内启用',
      bundleDisabledTag: 'bundle 内禁用',
      inactiveHint: '这些 bundle 未启用，里面的行现在不会在 Host 侧挂载。DSH 的 Host 与预设是独立作用域：启用 bundle 后这些行会在 Host 侧出现，工具/提示词按最近作用域生效；若行提供服务且未 isolate，预挂载校验会拒绝。为保持预设声明清晰，仍建议先启用 bundle 并确认行状态。',
      inactiveBanner: '未开 Bundle 的包可以提前收录。DSH 的 Host 与预设是独立作用域，启用 bundle 后这些行会在 Host 侧出现，通常可并存（预设取最近作用域）；若行提供服务需 isolate，否则预挂载校验会拒绝。建议先启用 bundle 并确认行状态。',
      inactiveCollectNone: '该包在未开 bundle 中没有可安全收录的行（只剩条件行）。',
      inactiveWarning: '{count} 行来自未启用的 bundle（{bundles}）。启用后这些行会在 Host 侧也挂载；跨作用域通常可并存（预设取最近作用域），服务提供者需 isolate，否则预挂载校验会拒绝。建议先启用并确认行状态。',
      inactiveWarningShort: '包含未开 Bundle 的行，启用该 bundle 后请确认行状态。',
      rootConflictWarning: '同一预设启用了 {count} 个根工具注册表（tool-registry-native / tool-registry-ptc）；每个作用域只允许一个根，请只保留一个。',
      rootConflictShort: '同一预设启用了多个根工具注册表。',
      rootConflictHint: 'DSH 的作用域规则：Agent 使用最近的根工具注册表，每个作用域只允许一个根。Host 的根属于 Host 作用域；预设可以在自己的作用域声明同名的根（官方内置 chat 就声明了 tool-registry-native），行 id 跨作用域相同不算冲突。',
      inactiveBadge: '未开 Bundle',
      designButton: '设计说明',
      designHelp: '工坊怎么工作',
      help: '帮助',
      designHost: 'Host 与预设是两层、两个独立作用域：Host 已启用的行不进入可收录列表（工坊的可收录口径只取静态禁用行与仅预设包）。预设行即使与 Host 同 row id 或同模块也不算冲突——官方内置 chat 就在预设里声明了与 Host 同名的 tool-registry-native；Agent 使用最近作用域的根与定义。',
      designBundle: '未启用的 bundle 单独列为一组：它的行现在不会被 Host 挂载，可以提前收录。以后启用该 bundle，这些行也会在 Host 侧出现；跨作用域通常可并存（工具/提示词取最近作用域），但若行提供服务且未 isolate，预挂载校验会拒绝。仍建议先启用并确认行状态。',
      designCollect: '已启用 bundle 里只收录静态禁用、留给预设挂载的行；未启用 bundle 的行单独分组，条件行不收录。',
      designRows: '可收录性只看行：包里还有未启用的行，就只列出并收录这些行；整包都已启用时不显示，官方和第三方一样。',
      designInactive: '未开 Bundle 的包会标「未开 Bundle」；bundle 内启用的行还会标「bundle 内启用」，提醒启用该 bundle 后这些行会在 Host 侧出现，请确认行状态（作用域与隔离规则见上）。',
      helpHighlight: '彩色词提示：Tool 工具、Skill 技能、Persona 人设。',
      helpCollect: '可收录：Host 已启用 bundle 里静态禁用、留给预设挂载的行。',
      helpOfficialHost: '官方 Host 行：只读，展开可看。',
      helpSearch: '搜索包名、标题、简介或行 id。',
      helpPresetKinds: '所有预设同一套管理：内置或插件声明的预设，保存时写入本 profile 的覆盖行；自建预设写入自己的插入行。',
      helpOrder: '数字越小越靠前；同序按 id。',
      helpId: '保存前可改：小写字母、数字、连字符；保存后固定。',
      helpFiltered: '当前预设已声明的行会从抽屉隐藏。',
      presetOnly: '仅预设',
      presetOnlyHint: '该包只被预设使用，不在 Host 装载树里；收录后由预设挂载。',
      hostActive: 'Host 已启用',
      hostActiveSection: 'Host 管理 · 不可收录',
      hostActiveHint: '这些包的行已由 Host 启用，或由平台/环境条件决定，因此不提供收录入口（工坊沿用「只收录静态禁用行」的口径；跨作用域本身可以并存，真正的冲突由根注册表检查与保存前预挂载校验判断）。',
      conditionalRow: '条件行',
      collectUsable: '收录可用行',
      collectNone: '该包没有可收录的行（都已在 Host 启用，或只是条件行）。',
      conditionalHint: '条件行由 Host 按平台、环境变量或 profile 状态决定是否挂载，Host 侧状态无法静态确定；工坊只提供静态禁用行的收录入口，条件行只在展开的包里标记，需要时可手动「添加行」并自行确认条件。',
      filteredHint: '已声明的行会从可收录列表移出；整个包都收录后，包会出现在下面的「已收录」分组。',
      collectedSection: '已收录',
      collectedHint: '这个包的每一行都在当前预设里，所以不再提供收录动作。到「结构」视图可以看它们的位置，并调整启停与配置。',
      alreadyDeclared: '这些行已经在当前预设里了。',
      emptyPackages: '没有匹配的包。',
      rows: '行',
      noRows: '这个预设还没有任何行。从右侧包抽屉收录开始。',
      broken: '加载失败',
      brokenHint: '这个预设无法激活。按提示移除或修改对应行后重新保存；也可以直接删除预设。',
      newPreset: '新建预设',
      blank: '空白预设',
      blankName: '新预设',
      copyOfficial: '复制官方预设',
      copyCustom: '复制自定义预设',
      copySuffix: '副本',
      deletePreset: '删除预设',
      deleteConfirm: '删除这个预设？已打开它的会话不受影响。',
      discardThenDelete: '有未保存的更改，继续会丢弃它们。继续？',
      save: '保存',
      saving: '保存中…',
      discard: '放弃更改',
      unsaved: '有未保存的更改',
      saved: '已保存',
      saveFailed: '保存失败',
      conflict: '托管块已被别处修改，已重新读取；请重试。',
      warnings: '检查提示',
      healthCheck: '检查',
      healthTitle: '检查结果',
      healthAllGood: '没有发现问题。',
      healthChecked: '已检查 {n} 个预设。',
      healthSummary: '{presets} 个预设有问题 · {errors} 个错误 · {warnings} 个警告',
      healthClose: '关闭',
      healthIssues: '有检查问题',
      healthMissing: '包不存在：{name}',
      healthNotPlugin: '不是插件（没有根模块入口）：{name}',
      healthUnreadable: '读不到这个包：{name}',
      healthConflict: '代号冲突：{ids}',
      healthNotRegistered: '没有注册到 Loader：{detail}',
      healthBuiltinAdded: '内置预设新增了 {n} 行：{ids}',
      healthBuiltinRemoved: '内置预设不再声明 {n} 行：{ids}',
      cleanupButton: '清理旧预设',
      cleanupTitle: '清理旧预设',
      cleanupHint: '只列出与当前 DSH 版本不兼容的旧预设。清理只移除引用了已不存在插件的行（空组一并移除），不会自动生成或改写其它行。删除按声明位置处理：自建预设删除，覆盖的内置或插件预设还原原声明，其它层声明的预设写入禁用标记。',
      cleanupDirty: '有未保存改动，先保存或放弃后再清理。',
      cleanupSelectAll: '全选',
      cleanupRows: '失效行：{n} 行',
      cleanupGroups: '将一并移除 {n} 个空组',
      cleanupEmptyAfter: '清理后该预设将没有剩余行。',
      cleanupLocked: '已锁定，解锁后才能清理。',
      cleanupPrune: '清理所选失效行',
      cleanupDelete: '删除所选预设',
      cleanupDeleteConfirm: '确认删除所选预设',
      cleanupPruneDone: '已清理 {presets} 个预设，移除 {rows} 行失效引用。',
      cleanupDeleteDone: '已处理 {presets} 个预设。',
      cleanupClose: '关闭',
      cleanupNone: '没有需要清理的旧预设。',
      cleanupActionResult: '清理结果',
      cleanupFailed: '清理失败',
      viewStructure: '结构视图',
      viewPackage: '包视图',
      addGroup: '新建组',
      addRow: '添加行',
      addRowHint: '手动加入模块行（适合仅预设使用的包，如 persona 人设）；配置按 JSON 对象填写，长字符串会自动变成多行编辑。',
      moduleNamePlaceholder: '模块名，如 @deepseek-ai/dsh-persona',
      rowIdPlaceholder: '行 id（可选）',
      configJsonPlaceholder: '配置 JSON，如 {"section": "..."}',
      addRowConfirm: '添加',
      personaTemplate: '人设模板',
      moduleRequired: '请填写模块名。',
      configJsonInvalid: '配置必须是 JSON 对象。',
      cancel: '取消',
      removeGroup: '删除组',
      isolate: 'isolate',
      isolateHint: 'JSON，例如 {"planMode": true}',
      apply: '应用',
      enable: '启用',
      disable: '禁用',
      remove: '移出',
      config: '配置',
      resetConfig: '重置为全局',
      configRefTitle: '配置项说明',
      configRefCount: '共 {count} 项',
      configRefIntro: '这些是这一行可以设置的配置项。字段与类型来自插件自己的配置声明，说明来自插件源码里的注释（随应用安装的配置目录）；有 Config schema 时还会补上默认值与范围。',
      configRefRequired: '必填',
      configRefDefault: '默认',
      configRefNone: '这个插件不需要配置：它没有导出 Config，配置目录里也没有它的声明。',
      configRefUnreadable: '读不到这个插件的配置声明（模块没能加载）。这通常说明它未安装或版本不匹配，而不是它没有配置项。',
      configRefNotPlugin: '这个包没有根模块入口（通常是 CLI 或构建产物），不能作为预设行。',
      platformReadonly: '平台条件行，开关只读',
      disabledLabel: '已禁用',
      conditional: '条件启用',
      copyYaml: '复制 YAML',
      copied: '已复制',
      yamlFailed: '读取 YAML 失败',
      yamlDraft: '草稿预览：保存前只在这里显示，不会写入文件。',
      collect: '收录整包',
      collectRow: '收录此行',
      targetRoot: '收录到：预设根',
      targetGroup: '收录到：组 {id}',
      name: '名称',
      description: '描述',
      order: '排序',
      presetId: '代号',
      presetIdHint: '保存前可改：小写字母、数字、连字符',
      invalidId: '代号只能包含小写字母、数字和连字符。',
      duplicateId: '代号已被占用。',
      unsavedHere: '未保存',
      pending: '等待生效',
      needsRestart: '已保存；当前没有 HMR，重启应用后生效。',
      groupEmpty: '空组',
      noEditablePreset: '请先选择一个可编辑的预设（官方预设与锁定预设不可收录）。',
      stalePackage: '包未安装',
      duplicateRow: '行 id 重复',
      pageSimple: '快速设置',
      pageStandard: '标准',
      pageCompare: '对比',
      simpleSubtitle: '轻量编辑：名称、ID、描述与人设，改完保存即可。',
      compareSubtitle: '左右并排两个预设，按 Loader 行 id 对齐，查看声明、启停与字段级配置差异。',
      compareTitle: '预设对比',
      comparePickA: '预设 A',
      comparePickB: '预设 B',
      compareSwap: '交换 A/B',
      compareOnlyDiff: '只看差异',
      compareLoading: '读取中…',
      compareLoadFailed: '读取预设失败',
      compareSummary: 'A 启用 {a} 行 · B 启用 {b} 行 · 差异 {diff} 处',
      compareOnlyLeft: '只在 A',
      compareOnlyRight: '只在 B',
      compareStateDiff: '启停不同',
      compareConfigDiff: '配置不同',
      comparePathDiff: '分组不同',
      compareSame: '相同',
      compareEmpty: '两边都没有可比较的行。',
      compareSelf: '两侧是同一个预设。',
      compareDraft: '含未保存草稿',
      compareEnabled: '启用',
      compareDisabled: '禁用',
      compareConditional: '条件',
      compareRow: '行',
      compareConfigMismatch: '两边的 config 不一致',
      comparePathMismatch: '两边的分组路径不一致',
      compareRoot: '根',
      compareNoDiff: '没有差异。',
      compareHelp: '按 Loader 行 id 对齐：同 id 才视为同一行。状态取有效值，组被禁用时其子行也按禁用比较；条件行单列，不与启用合并。',
      compareRules: '对齐规则',
      compareModeRow: '按行',
      compareModePackage: '按包',
      comparePackageHint: '按包归并：每个包显示两侧的行数差与变动，展开看具体行。',
      simpleTitle: '快速设置',
      simpleIntro: '选一个预设，改名字、ID、描述与人设，保存即可。',
      simplePickBase: '基础预设',
      simpleReadonly: '这个预设由运行时注册，没有 Loader 声明行可以覆盖；会先复制一个副本再改。',
      simpleCopyEdit: '复制并编辑',
      simpleName: '预设名称',
      simpleId: '预设 ID',
      simpleIdHint: '小写字母、数字、连字符；留空自动生成；保存后不可改。',
      simpleIdBlankUses: '当前将使用 {id}；保存后不可改。',
      simpleIdPlaceholder: '留空自动生成',
      simpleIdInvalid: 'ID 只能使用小写字母、数字和连字符，且以字母或数字开头。',
      simpleDescription: '描述',
      simpleDescriptionPlaceholder: '一句话说明这个预设的用途（可留空）',
      simplePersona: '人设提示词',
      simplePersonaHint: '写清这个 Agent 是谁、该怎么做事；会写入 persona 的 prefix，保存后对新会话生效。',
      simplePersonaPlaceholder: '例如：你是一名谨慎的代码审阅者，先读代码再给结论……',
      simpleNoPersona: '这个预设没有 persona 行，且当前不可编辑。',
      simplePersonaAdd: '这个预设还没有 persona 行；在这里输入会新增一行 persona。',
      simpleMore: '更多设置（标准页）',
      simpleSuffix: ' 简易版',
      simpleEditing: '正在编辑',
      simpleLocked: '这个预设已锁定，解锁后才能在简易页修改。',
      simpleEmpty: '没有可编辑的自定义预设；先从官方预设复制一个，或去标准页新建。',
      simpleDraftNote: '简易页只改名称与人设，其余行、组与配置请在标准页处理。',
      simpleSavedElsewhere: '保存会同时提交工作台里的其它未保存改动。',
      simpleCopyFailed: '复制失败',
      compareFieldDiff: '字段级差异',
      compareFieldDiffHint: '按 config 的叶子路径逐项比较；对象按键、数组按下标展开，相同字段不列出。',
      compareFieldsCount: '{count} 项配置不同',
      compareLegendSame: '相同',
      compareLegendLeft: '仅左侧',
      compareLegendRight: '仅右侧',
      compareLegendState: '启停不同',
      compareLegendConfig: '配置不同',
      compareLegendPath: '分组不同',
      compareRowsShort: '{rows} 行 · {enabled} 启用',
      compareNoRowsSide: '没有行',
      compareGhost: '未声明',
      compareDiffCount: '差异 {count} 处',
      compareValueEmpty: '空',
      compareInheritedChip: '继承：{state}',
      compareInheritedHint: '行本身为「{declared}」，受祖先组影响后为「{state}」。',
      compareExpand: '展开',
      compareCollapse: '收起',
      expandSection: '展开',
      collapseSection: '收起',
      compareField: '字段',
    }

    const en = {
      panel: 'Preset Workshop',
      title: 'Preset Workshop',
      subtitle: 'Compose an Agent preset from installed packages and rows; saved as ordinary preset declarations, same as built-ins.',
      refresh: 'Refresh',
      loading: 'Loading…',
      error: 'Failed to load',
      retry: 'Retry',
      official: 'Built-in presets',
      officialTag: 'official',
      builtinTag: 'built-in',
      thirdParty: 'community',
      readonly: 'read-only',
      custom: 'Custom presets',
      managed: 'managed',
      foreign: 'plugin-declared',
      pluginTag: 'plugin-declared',
      createdTag: 'created',
      overriddenTag: 'overridden',
      overrideHint: 'Another layer declares this preset. Saving here writes an override row for this profile only; the original plugin is untouched.',
      builtinEditableHint: 'Built-in presets are editable here too: saving writes an override row that can be reverted at any time.',
      revert: 'Restore default',
      revertConfirm: 'Restore this preset to its shipped declaration? The override row in this profile is removed.',
      disablePreset: 'Disable preset',
      disableConfirm: 'Disable this preset? It disappears from the mode picker and can be enabled again later.',
      enableHint: 'This preset is disabled: its Loader row is turned off. Enabling it puts it back in the mode picker.',
      conflictId: 'ID conflict',
      conflictIdHint: 'A built-in preset or another plugin already declares this ID, so activation fails with "Duplicate agent preset". Rename it.',
      renameConflict: 'Rename',
      runtimeReadonly: 'A runtime-registered preset has no Loader declaration row to override; copy it to edit.',
      locked: 'locked',
      lock: 'Lock',
      unlock: 'Unlock',
      adopt: 'Adopt',
      adoptConfirm: 'Adopt this preset? The workshop overrides its declaration row and manages the composition from here.',
      adoptUnavailable: 'Cannot adopt: its declaration row was not found (it may be registered at runtime).',
      lockedHint: 'Locked: the workshop will not modify or delete it. Unlock to manage it again.',
      foreignHint: 'Another layer declares this preset. Adopt it to edit its composition; the declaration is then owned by this profile.',
      officialHint: 'Built-in presets are managed like any other: saving writes an override row that can be reverted.',
      emptyPresets: 'No custom preset yet. Create one, or copy a built-in preset above.',
      emptyCreate: 'Create a blank preset',
      statusLegend: 'Source and state',
      statusLegendText: 'Source: created (made or copied here, not labelled), plugin-declared, overridden (this profile overrides another layer). State: conflict (the id collides with another declaration, so saving is refused), unsaved, locked (read-only), disabled (still declared but not enabled), not mounted (the Loader never registered it — usually a row or module problem). At most three state chips show at once; the rest collapse into +N.',
      drawerToggle: 'Package drawer',
      blockMissingComment: 'The managed module lost its opening comment (# >>> dsh-preset-builder managed block …). This does not affect reads or writes; restoring it only makes the module easier to recognise.',
      blockMissingCommentAuto: 'These rows are provably the Workshop\'s, so the comment can be restored here.',
      blockMissingCommentFix: 'Restore comment',
      blockMissingCommentDone: 'Opening comment restored.',
      blockForeign: 'The managed block holds {n} row(s) the Workshop does not own (usually config appended by the settings page). Saving any preset moves them above the block and keeps them.',
      blockLegacy: 'The managed block still uses the legacy dsh-preset-studio marker. Saving any preset rewrites it as dsh-preset-builder; the block content is unchanged.',
      emptyComposition: 'Pick a preset on the left or create one.',
      composition: 'Composition',
      yaml: 'YAML',
      packages: 'Packages',
      searchPackages: 'Search package or row id',
      saveCheckHint: 'Mounted before save; service rows need an isolate group.',
      collectableSection: 'Collectable',
      officialCollectable: 'Official · collectable',
      thirdPartyCollectable: 'Community · collectable',
      thirdPartyInactive: 'Community · bundle off',
      officialInactive: 'Official · bundle off',
      inactiveTag: 'bundle off',
      bundleEnabledTag: 'on in bundle',
      bundleDisabledTag: 'off in bundle',
      inactiveHint: 'These bundles are not enabled, so their rows are not mounted by the Host now. The Host and a preset are independent scopes: after the bundle is enabled those rows also appear in the Host, and tools/prompts follow the nearest scope. A row that provides a service needs an isolate realm or pre-mount validation rejects it. Enabling the bundle first and checking the row state is still preferred for a clear preset.',
      inactiveBanner: 'Packages from bundles that are off can still be collected early. The Host and a preset are independent scopes: enabling the bundle adds those rows to the Host too, and scoped coexistence is normally fine (the nearest scope wins). A row that provides a service needs isolate or pre-mount validation rejects it. Enabling the bundle first and checking the row state is still preferred.',
      inactiveCollectNone: 'No safe rows in this off bundle (only conditional rows).',
      inactiveWarning: '{count} row(s) come from bundles that are off ({bundles}). After enabling them those rows also mount in the Host; scoped coexistence is normally fine (presets use the nearest scope), and service providers need isolate or pre-mount validation rejects them. Enable the bundle first and check the row state.',
      inactiveWarningShort: 'Contains rows from a bundle that is off; check the row state after enabling it.',
      rootConflictWarning: 'This preset enables {count} root tool registries (tool-registry-native / tool-registry-ptc); each scope allows only one root — keep only one.',
      rootConflictShort: 'This preset enables more than one root tool registry.',
      rootConflictHint: 'DSH scoping: Agents use the nearest root tool registry and each scope allows one. The Host root lives in the Host scope; a preset may declare its own root in its scope (the built-in chat preset declares tool-registry-native), so the same row id across scopes is not a conflict.',
      inactiveBadge: 'bundle off',
      designButton: 'Design notes',
      designHelp: 'How the workshop works',
      help: 'Help',
      designHost: 'Host and presets are two layers in separate scopes: rows active in the Host are not offered for collection (the workshop only collects statically disabled rows and preset-only packages). A preset row is not a conflict merely because it shares a Loader row id or module with the Host — the built-in chat preset declares tool-registry-native with the same id as the Host, and Agents use the nearest scope\'s root and definition.',
      designBundle: 'Bundles that are off get their own groups: their rows are not mounted by the Host now and can be collected early. When the bundle is enabled later those rows also appear in the Host; scoped coexistence is normally fine (tools/prompts follow the nearest scope), but a service provider without isolate is rejected by pre-mount validation. Enabling the bundle first and checking the row state is still preferred.',
      designCollect: 'An active bundle offers only statically disabled rows left for presets; rows from an off bundle are grouped separately, and conditional rows are not collectable.',
      designRows: 'Collectability is row-level, not source-level: if a package still has inactive rows, only those rows are listed and collectable; a package whose rows are all active is not shown, for official and third-party packages alike.',
      designInactive: 'Packages from a bundle that is off are marked "bundle off"; rows that would be active inside that bundle are marked "on in bundle", reminding you that enabling the bundle adds them to the Host — check the row state (see the scope and isolate rules above).',
      helpHighlight: 'Colour cues: Tool, Skill, Persona.',
      helpCollect: 'Collectable: rows statically disabled in an active Host bundle, left for presets to mount.',
      helpOfficialHost: 'Official Host rows are read-only; expand to inspect them.',
      helpSearch: 'Search package name, title, description or row id.',
      helpPresetKinds: 'One management model for every preset: a built-in or plugin-declared preset is saved as an override row in this profile; a created preset keeps its own insert row.',
      helpOrder: 'Lower numbers come first; ties sort by id.',
      helpId: 'Editable before the first save: lowercase letters, digits and hyphens; fixed after saving.',
      helpFiltered: 'Rows already declared by this preset are hidden from the drawer.',
      presetOnly: 'preset-only',
      presetOnlyHint: 'This package is only mounted by presets (absent from the Host loader); collected rows are mounted by the preset.',
      hostActive: 'in host',
      hostActiveSection: 'Host-managed · not collectable',
      hostActiveHint: 'These rows are active in the Host or decided by a platform/environment condition, so they have no collection entry (the workshop keeps its "statically disabled rows only" policy; cross-scope coexistence is fine, and real conflicts are judged by the root-registry check and pre-mount validation).',
      conditionalRow: 'conditional',
      collectUsable: 'Collect available rows',
      collectNone: 'No collectable rows (all active in the Host or conditional).',
      conditionalHint: 'Conditional rows (platform, environment variable or profile context) are decided by the Host at mount time, so their Host-side state is not statically known; the workshop offers collection only for statically disabled rows and just marks conditional rows in an expanded package. Add one manually with "Add row" when you need it and confirm the condition yourself.',
      filteredHint: 'Rows already declared in this preset leave the collectable list; a fully collected package moves to Collected below.',
      collectedSection: 'Collected',
      collectedHint: 'Every row of this package is already in the current preset, so it no longer offers a collect action. Use the Structure view to see where those rows sit, and to change their state or config.',
      alreadyDeclared: 'Those rows are already declared in this preset.',
      emptyPackages: 'No matching package.',
      rows: 'rows',
      noRows: 'This preset has no row yet. Start by collecting a package.',
      broken: 'failed to load',
      brokenHint: 'This preset cannot activate. Remove or fix the row named above and save again, or delete the preset.',
      newPreset: 'New preset',
      blank: 'Blank preset',
      blankName: 'New preset',
      copyOfficial: 'Copy an official preset',
      copyCustom: 'Copy a custom preset',
      copySuffix: 'copy',
      deletePreset: 'Delete preset',
      deleteConfirm: 'Delete this preset? Sessions already using it keep running.',
      discardThenDelete: 'There are unsaved changes; continuing discards them. Continue?',
      save: 'Save',
      saving: 'Saving…',
      discard: 'Discard',
      unsaved: 'Unsaved changes',
      saved: 'Saved',
      saveFailed: 'Save failed',
      conflict: 'The managed block changed elsewhere; reloaded. Please retry.',
      warnings: 'Checks',
      healthCheck: 'Check',
      healthTitle: 'Health check',
      healthAllGood: 'No problems found.',
      healthChecked: 'Checked {n} presets.',
      healthSummary: '{presets} preset(s) with issues · {errors} error(s) · {warnings} warning(s)',
      healthClose: 'Close',
      healthIssues: 'Health issues',
      healthMissing: 'Package not found: {name}',
      healthNotPlugin: 'Not a plugin (no root module entry): {name}',
      healthUnreadable: 'Cannot read this package: {name}',
      healthConflict: 'ID conflict: {ids}',
      healthNotRegistered: 'Not registered by the Loader: {detail}',
      healthBuiltinAdded: 'The built-in preset gained {n} row(s): {ids}',
      healthBuiltinRemoved: 'The built-in preset no longer declares {n} row(s): {ids}',
      cleanupButton: 'Clean up presets',
      cleanupTitle: 'Clean up old presets',
      cleanupHint: 'Lists only old presets incompatible with the current DSH version. Cleanup removes only rows that reference plugins no longer installed (empty groups are removed with them) and never creates or rewrites other rows. Delete follows where the declaration lives: created presets are deleted, overridden built-in or plugin presets are restored, and presets declared by another layer are disabled.',
      cleanupDirty: 'There are unsaved changes. Save or discard them before cleaning up.',
      cleanupSelectAll: 'Select all',
      cleanupRows: 'Stale rows: {n}',
      cleanupGroups: 'Removes {n} empty group(s)',
      cleanupEmptyAfter: 'After cleanup this preset will have no rows left.',
      cleanupLocked: 'Locked — unlock it before cleaning up.',
      cleanupPrune: 'Clean selected stale rows',
      cleanupDelete: 'Delete selected presets',
      cleanupDeleteConfirm: 'Confirm deleting selected presets',
      cleanupPruneDone: 'Cleaned {presets} preset(s), removing {rows} stale reference(s).',
      cleanupDeleteDone: 'Processed {presets} preset(s).',
      cleanupClose: 'Close',
      cleanupNone: 'No old presets to clean up.',
      cleanupActionResult: 'Cleanup result',
      cleanupFailed: 'Cleanup failed',
      viewStructure: 'Structure',
      viewPackage: 'Packages',
      addGroup: 'Add group',
      addRow: 'Add row',
      addRowHint: 'Add a module row by hand (useful for preset-only packages such as persona); config is a JSON object, and long strings become multiline editors.',
      moduleNamePlaceholder: 'module, e.g. @deepseek-ai/dsh-persona',
      rowIdPlaceholder: 'row id (optional)',
      configJsonPlaceholder: 'config JSON, e.g. {"section": "..."}',
      addRowConfirm: 'Add',
      personaTemplate: 'Persona template',
      moduleRequired: 'Module name is required.',
      configJsonInvalid: 'Config must be a JSON object.',
      cancel: 'Cancel',
      removeGroup: 'Remove group',
      isolate: 'isolate',
      isolateHint: 'JSON, e.g. {"planMode": true}',
      apply: 'Apply',
      enable: 'Enable',
      disable: 'Disable',
      remove: 'Remove',
      config: 'Config',
      resetConfig: 'Reset to global',
      configRefTitle: 'Config reference',
      configRefCount: '{count} entries',
      configRefIntro: 'Every key this row accepts. Types, defaults and required flags come from the plugin\'s own Config schema; the prose comes from the source comments shipped in the installation\'s config catalog.',
      configRefRequired: 'required',
      configRefDefault: 'default',
      configRefNone: 'This plugin has nothing to configure: it exposes no Config and the catalog declares none.',
      configRefUnreadable: 'The plugin module could not be loaded, so its config declaration could not be read. That usually means it is missing or out of step with this installation — not that it has no config.',
      configRefNotPlugin: 'This package has no root module entry (a CLI or build payload), so it cannot be a preset row.',
      platformReadonly: 'Platform-conditional row: read-only',
      disabledLabel: 'disabled',
      conditional: 'conditional',
      copyYaml: 'Copy YAML',
      copied: 'Copied',
      yamlFailed: 'Failed to read YAML',
      yamlDraft: 'Draft preview: shown here only; nothing is written until you save.',
      collect: 'Collect package',
      collectRow: 'Collect row',
      targetRoot: 'Collecting to: preset root',
      targetGroup: 'Collecting to: group {id}',
      name: 'Name',
      description: 'Description',
      order: 'Order',
      presetId: 'ID',
      presetIdHint: 'Editable before saving: lowercase letters, digits, hyphens',
      invalidId: 'ID may only contain lowercase letters, digits and hyphens.',
      duplicateId: 'That ID is already taken.',
      unsavedHere: 'unsaved',
      pending: 'pending',
      needsRestart: 'Saved; HMR is unavailable, restart the application to apply.',
      groupEmpty: 'Empty group',
      noEditablePreset: 'Select an editable preset first (official and locked presets cannot collect rows).',
      stalePackage: 'package not installed',
      duplicateRow: 'duplicate row id',
      pageSimple: 'Quick setup',
      pageStandard: 'Standard',
      pageCompare: 'Compare',
      simpleSubtitle: 'Quick edits: name, ID, description and persona. Save when done.',
      compareSubtitle: 'Put two presets side by side, aligned by Loader row id, with state and field-level config differences.',
      compareTitle: 'Preset comparison',
      comparePickA: 'Preset A',
      comparePickB: 'Preset B',
      compareSwap: 'Swap A/B',
      compareOnlyDiff: 'Differences only',
      compareLoading: 'Loading…',
      compareLoadFailed: 'Failed to load the preset',
      compareSummary: 'A enables {a} row(s) · B enables {b} · {diff} difference(s)',
      compareOnlyLeft: 'Only in A',
      compareOnlyRight: 'Only in B',
      compareStateDiff: 'State differs',
      compareConfigDiff: 'Config differs',
      comparePathDiff: 'Group differs',
      compareSame: 'Same',
      compareEmpty: 'Neither preset declares any row.',
      compareSelf: 'Both sides are the same preset.',
      compareDraft: 'includes unsaved draft',
      compareEnabled: 'enabled',
      compareDisabled: 'disabled',
      compareConditional: 'conditional',
      compareRow: 'Row',
      compareConfigMismatch: 'The two configs differ',
      comparePathMismatch: 'The two group paths differ',
      compareRoot: 'root',
      compareNoDiff: 'No differences.',
      compareHelp: 'Aligned by Loader row id: only the same id counts as the same row. States are effective, so a row inside a disabled group is compared as disabled; conditional rows stay separate from enabled ones.',
      compareRules: 'Alignment rules',
      compareModeRow: 'By row',
      compareModePackage: 'By package',
      comparePackageHint: 'Grouped by package: each package shows its row delta on both sides; expand for the rows.',
      simpleTitle: 'Quick setup',
      simpleIntro: 'Pick a preset, then adjust its name, ID, description and persona before saving.',
      simplePickBase: 'Base preset',
      simpleReadonly: 'This runtime-registered preset has no Loader declaration row to override; a copy is created first.',
      simpleCopyEdit: 'Copy and edit',
      simpleName: 'Preset name',
      simpleId: 'Preset ID',
      simpleIdHint: 'Lowercase letters, digits and hyphens; leave blank to auto-generate; fixed after saving.',
      simpleIdBlankUses: 'It will use {id}; fixed after saving.',
      simpleIdPlaceholder: 'Leave blank to auto-generate',
      simpleIdInvalid: 'IDs use lowercase letters, digits and hyphens, starting with a letter or digit.',
      simpleDescription: 'Description',
      simpleDescriptionPlaceholder: 'One line about what this preset is for (optional)',
      simplePersona: 'Persona prompt',
      simplePersonaHint: 'Describe who this Agent is and how it should work; it becomes the persona prefix and applies to new sessions after saving.',
      simplePersonaPlaceholder: 'e.g. You are a careful code reviewer: read the code first, then give conclusions…',
      simpleNoPersona: 'This preset has no persona row and is not editable.',
      simplePersonaAdd: 'This preset has no persona row yet; typing here adds one.',
      simpleMore: 'More settings (Standard page)',
      simpleSuffix: ' simple',
      simpleEditing: 'Editing',
      simpleLocked: 'This preset is locked; unlock it before editing here.',
      simpleEmpty: 'No editable custom preset yet; copy an official one or create one on the Standard page.',
      simpleDraftNote: 'The Simple page only changes the name and persona; rows, groups and config stay on the Standard page.',
      simpleSavedElsewhere: 'Saving also submits other pending changes from the workbench.',
      simpleCopyFailed: 'Copy failed',
      compareFieldDiff: 'Field-level differences',
      compareFieldDiffHint: 'Compares config leaf paths field by field; objects expand by key and arrays by index, and equal fields are omitted.',
      compareFieldsCount: '{count} config field(s) differ',
      compareLegendSame: 'Same',
      compareLegendLeft: 'Only left',
      compareLegendRight: 'Only right',
      compareLegendState: 'State differs',
      compareLegendConfig: 'Config differs',
      compareLegendPath: 'Group differs',
      compareRowsShort: '{rows} rows · {enabled} enabled',
      compareNoRowsSide: 'No rows',
      compareGhost: 'not declared',
      compareDiffCount: '{count} difference(s)',
      compareValueEmpty: 'empty',
      compareInheritedChip: 'Inherited {state}',
      compareInheritedHint: 'Declared {declared}, effective {state} after an ancestor group.',
      compareExpand: 'Expand',
      compareCollapse: 'Collapse',
      expandSection: 'Expand',
      collapseSection: 'Collapse',
      compareField: 'Field',
    }

    const STYLE_TEXT = `
      .ps-root {
        --ps-danger: var(--dsw-alias-state-error-primary, #dc2626);
        --ps-warn: var(--dsw-alias-state-warn-primary, #d97706);
        --ps-ok: var(--dsw-alias-state-success-primary, #16a34a);
        --ps-blue: var(--dsw-alias-state-business-primary, #2563eb);
        --ps-shadow: 0 8px 24px color-mix(in srgb, var(--dsw-alias-bg-mask-1) 35%, transparent), 0 1px 2px color-mix(in srgb, var(--dsw-alias-bg-mask-1) 25%, transparent);
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        min-width: 0;
        overflow: hidden;
        box-sizing: border-box;
        container-type: inline-size;
        container-name: ps;
        color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-bg-base);
        font-family: var(--dsw-font-family, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif);
        font-size: 13px;
        line-height: 1.5;
        -webkit-font-smoothing: antialiased;
      }
      .ps-root *, .ps-root *::before, .ps-root *::after { box-sizing: border-box; }
      :where(.ps-root) :where(button, input, textarea, select) { color: inherit; font-family: inherit; }
      .ps-root button { cursor: pointer; transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease, opacity 120ms ease; }
      .ps-root button:disabled { opacity: 0.45; cursor: default; }
      .ps-root input[type="checkbox"] { accent-color: var(--ps-blue); width: 14px; height: 14px; margin: 0; flex: 0 0 auto; }
      .ps-root :focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--ps-blue)); outline-offset: 2px; }
      .ps-scroll { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent) transparent; }
      .ps-scroll::-webkit-scrollbar { width: 9px; height: 9px; }
      .ps-scroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); border-radius: 999px; border: 2px solid transparent; background-clip: padding-box; }
      .ps-scroll::-webkit-scrollbar-track { background: transparent; }
      .ps-code { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-variant-ligatures: none; }
      .ps-muted { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 1.5; }
      .ps-grow { flex: 1 1 auto; min-width: 0; }
      .ps-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 36px 16px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 12.5px; line-height: 1.55; }
      .ps-loading-view, .ps-error-view { gap: 12px; padding: 24px; justify-content: flex-start; }
      .ps-root .ps-empty svg { color: var(--dsw-alias-label-tertiary); }
      /* chips, counters, dots */
      .ps-chip { display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-height: 18px; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 500; line-height: 1.45; white-space: nowrap; }
      .ps-chip-error { background: color-mix(in srgb, var(--ps-danger) 10%, transparent); color: color-mix(in srgb, var(--ps-danger) 82%, var(--dsw-alias-label-primary)); }
      .ps-chip-warn { background: color-mix(in srgb, var(--ps-warn) 12%, transparent); color: color-mix(in srgb, var(--ps-warn) 72%, var(--dsw-alias-label-primary)); }
      .ps-chip-info { background: color-mix(in srgb, var(--ps-blue) 9%, transparent); color: var(--ps-blue); }
      .ps-count { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 5px; border-radius: 999px; background: color-mix(in srgb, var(--ps-danger) 12%, transparent); color: color-mix(in srgb, var(--ps-danger) 82%, var(--dsw-alias-label-primary)); font-size: 10.5px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; }
      .ps-count-neutral { background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); }
      .ps-dot { width: 6px; height: 6px; border-radius: 999px; flex: 0 0 auto; background: currentColor; }
      .ps-dot-danger { background: var(--ps-danger); }
      .ps-state-dot { width: 7px; height: 7px; border-radius: 999px; flex: 0 0 auto; background: transparent; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent); }
      .ps-state-dot[data-state="enabled"] { background: var(--ps-ok); box-shadow: none; }
      .ps-state-dot[data-state="conditional"] { background: var(--ps-warn); box-shadow: none; }
      /* buttons */
      .ps-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 0 12px; border-radius: var(--dsw-radius-sm, 8px); border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap; text-decoration: none; }
      .ps-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-inverted); font-weight: 600; }
      .ps-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
      .ps-btn-ghost { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
      .ps-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .ps-btn-danger { border-color: color-mix(in srgb, var(--ps-danger) 35%, transparent); background: transparent; color: color-mix(in srgb, var(--ps-danger) 82%, var(--dsw-alias-label-primary)); }
      .ps-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--ps-danger) 8%, transparent); }
      .ps-btn-danger[data-confirm="true"] { border-color: var(--ps-danger); background: color-mix(in srgb, var(--ps-danger) 10%, transparent); }
      .ps-btn-sm { min-height: 28px; padding: 0 9px; font-size: 12px; border-radius: var(--dsw-radius-sm, 8px); }
      .ps-icon-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; width: 32px; height: 32px; padding: 0; border: none; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); flex: 0 0 auto; }
      .ps-icon-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .ps-icon-btn[aria-expanded="true"], .ps-icon-btn[aria-pressed="true"] { background: var(--dsw-alias-button-ghost-active-fill); color: var(--dsw-alias-label-primary); }
      .ps-icon-btn-sm { width: 26px; height: 26px; border-radius: var(--dsw-radius-xs, 6px); }
      .ps-health-toggle, .ps-cleanup-toggle { width: auto; min-width: 32px; padding: 0 7px; }
      .ps-help-label { font-weight: 500; }
      /* form controls */
      .ps-input, .ps-select, .ps-textarea { display: block; width: 100%; min-width: 0; height: 34px; padding: 0 10px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12.5px; line-height: 1.4; box-sizing: border-box; }
      .ps-select { padding-right: 6px; }
      .ps-textarea { height: auto; min-height: 96px; padding: 9px 11px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 12px; line-height: 1.6; resize: vertical; }
      .ps-input::placeholder, .ps-textarea::placeholder, .ps-search::placeholder { color: var(--dsw-alias-label-tertiary); }
      .ps-input:hover, .ps-select:hover, .ps-textarea:hover { border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent); }
      .ps-root .ps-input:focus, .ps-root .ps-select:focus, .ps-root .ps-textarea:focus, .ps-root .ps-name-input:focus, .ps-root .ps-desc-input:focus, .ps-root .ps-meta-input:focus, .ps-root .ps-order-input:focus, .ps-root .ps-search:focus { outline: none; border-color: var(--dsw-alias-border-selected); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ps-blue) 16%, transparent); }
      .ps-field-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ps-btn-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ps-subpanel { display: flex; flex-direction: column; gap: 10px; margin: 0 0 10px; padding: 12px 14px 14px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-module-platform); }
      .ps-subpanel-title { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-subpanel-hint { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      /* help + tooltip */
      .ps-help { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l3); color: var(--dsw-alias-label-tertiary); font-size: 10px; font-weight: 600; line-height: 1; cursor: help; flex: 0 0 auto; opacity: 0.85; }
      .ps-help:hover { opacity: 1; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .ps-tip { position: fixed; z-index: 1000; width: 300px; max-width: calc(100% - 16px); max-height: 340px; overflow: auto; padding: 12px 14px; border-radius: var(--dsw-radius-lg, 16px); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--ps-shadow); font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-primary); animation: ps-fade 120ms ease; }
      .ps-tip-title { font-weight: 600; margin-bottom: 4px; }
      .ps-tip-list { display: flex; flex-direction: column; gap: 6px; }
      .ps-tip-foot { margin-top: 4px; color: var(--dsw-alias-label-tertiary); font-size: 11.5px; line-height: 1.55; }
      @keyframes ps-fade { from { opacity: 0; } to { opacity: 1; } }
      .ps-term { font-weight: 600; }
      .ps-term-tool, .ps-term-skill, .ps-term-persona { color: inherit; }
      /* segmented control */
      .ps-seg { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-module-platform); }
      .ps-seg button { border: none; background: transparent; border-radius: var(--dsw-radius-sm, 8px); padding: 5px 12px; font-size: 12.5px; font-weight: 500; line-height: 1.35; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .ps-seg button:hover { color: var(--dsw-alias-label-primary); }
      .ps-seg button[data-active="true"] { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 600; box-shadow: 0 0 0 1px var(--dsw-alias-border-l1), 0 1px 2px color-mix(in srgb, var(--dsw-alias-bg-mask-1) 30%, transparent); }
      .ps-seg-sm button { padding: 4px 10px; font-size: 12px; }
      /* top bar */
      .ps-topbar { flex: 0 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px 12px; min-height: 60px; padding: 10px 20px; border-bottom: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }
      .ps-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .ps-logo { width: 32px; height: 32px; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); }
      .ps-title { margin: 0; min-width: 0; font-size: 16px; font-weight: 600; line-height: 1.3; letter-spacing: -0.01em; color: var(--dsw-alias-label-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ps-topnav { justify-self: center; min-width: 0; max-width: 100%; }
      .ps-topnav .ps-seg button { padding: 6px 16px; font-size: 13px; }
      .ps-actions { justify-self: end; display: flex; align-items: center; justify-content: flex-end; gap: 4px; min-width: 0; flex-wrap: wrap; }
      .ps-profile { display: inline-flex; align-items: center; gap: 5px; max-width: 170px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; overflow: hidden; }
      .ps-profile-dot { width: 5px; height: 5px; border-radius: 999px; background: currentColor; opacity: 0.6; flex: 0 0 auto; }
      .ps-profile-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ps-design-notes { font-size: 12px; }
      /* banners + panels */
      .ps-banner { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; margin: 10px 20px 0; padding: 9px 12px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid color-mix(in srgb, var(--ps-warn) 24%, transparent); border-left: 3px solid var(--ps-warn); background: color-mix(in srgb, var(--ps-warn) 6%, transparent); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.5; }
      .ps-panel { flex: 0 0 auto; position: relative; z-index: 35; display: flex; flex-direction: column; gap: 10px; margin: 10px 20px 0; padding: 14px 16px; border-radius: var(--dsw-radius-lg, 16px); border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); box-shadow: var(--ps-shadow); }
      .ps-panel-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-height: 24px; }
      .ps-panel-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-panel-hint { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-panel-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ps-panel-toggle { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
      .ps-health-entry { display: flex; flex-direction: column; gap: 4px; padding: 8px 0 0; border-top: 1px solid var(--dsw-alias-border-l1); }
      .ps-health-entry-title { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; max-width: 100%; padding: 0; border: none; background: transparent; font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); text-align: left; }
      .ps-health-entry-title:hover:not(:disabled) { color: var(--ps-blue); background: transparent; }
      .ps-health-issue { display: flex; align-items: baseline; gap: 6px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
      .ps-health-issue-error { color: color-mix(in srgb, var(--ps-danger) 80%, var(--dsw-alias-label-primary)); }
      .ps-health-ok { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-cleanup-list { display: flex; flex-direction: column; gap: 2px; }
      .ps-cleanup-item { display: flex; align-items: flex-start; gap: 9px; padding: 8px 10px; border-radius: var(--dsw-radius-sm, 8px); border: 1px solid transparent; background: transparent; }
      .ps-cleanup-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-cleanup-item input[type="checkbox"] { margin-top: 3px; }
      .ps-cleanup-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1 1 auto; }
      .ps-cleanup-line { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
      .ps-cleanup-name { padding: 0; border: none; background: transparent; font-size: 12.5px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); text-align: left; }
      .ps-cleanup-name:hover:not(:disabled) { color: var(--ps-blue); background: transparent; }
      .ps-cleanup-name[data-locked="true"] { color: var(--dsw-alias-label-secondary); }
      .ps-cleanup-meta { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); word-break: break-word; }
      .ps-cleanup-meta-warn { font-family: inherit; font-size: 11.5px; color: color-mix(in srgb, var(--ps-warn) 72%, var(--dsw-alias-label-primary)); }
      .ps-cleanup-meta-danger { font-family: inherit; font-size: 11.5px; color: color-mix(in srgb, var(--ps-danger) 80%, var(--dsw-alias-label-primary)); }
      .ps-cleanup-dirty, .ps-cleanup-result { margin: 0; }
      /* alerts */
      .ps-alert { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid var(--dsw-alias-border-l2); border-left: 3px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; }
      .ps-alert-error { border-color: color-mix(in srgb, var(--ps-danger) 22%, transparent); border-left-color: var(--ps-danger); background: color-mix(in srgb, var(--ps-danger) 5%, transparent); color: var(--dsw-alias-label-primary); }
      .ps-alert-warn { border-color: color-mix(in srgb, var(--ps-warn) 24%, transparent); border-left-color: var(--ps-warn); background: color-mix(in srgb, var(--ps-warn) 6%, transparent); color: var(--dsw-alias-label-primary); }
      .ps-alert-success { border-color: color-mix(in srgb, var(--ps-ok) 24%, transparent); border-left-color: var(--ps-ok); background: color-mix(in srgb, var(--ps-ok) 6%, transparent); color: var(--dsw-alias-label-primary); }
      .ps-alert-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .ps-alert-title { font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-alert-text { font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
      .ps-alert-line { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; font-size: 11.5px; line-height: 1.5; }
      .ps-alert-code { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); word-break: break-all; }
      /* workbench columns */
      .ps-body { flex: 1 1 auto; min-height: 0; min-width: 0; display: flex; position: relative; }
      .ps-col { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow-y: auto; scrollbar-gutter: stable; }
      .ps-left { flex: 0 0 252px; width: 252px; padding: 0 12px 0 16px; border-right: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }
      .ps-middle { flex: 1 1 auto; padding: 0 24px; background: var(--dsw-alias-bg-base); }
      .ps-right { flex: 0 0 336px; width: 336px; padding: 0 16px 0 14px; border-left: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
      .ps-page { flex: 1 1 auto; padding: 0; }
      /* preset column */
      .ps-preset-col { display: flex; flex-direction: column; gap: 14px; padding: 12px 0 20px; }
      .ps-sticky { position: sticky; top: 0; z-index: 6; padding: 2px 0 8px; background: var(--dsw-alias-bg-base); }
      .ps-new { width: 100%; min-height: 36px; }
      .ps-menu { position: absolute; top: 100%; left: 0; right: 0; z-index: 60; margin-top: 2px; padding: 6px; display: flex; flex-direction: column; gap: 1px; max-height: min(50vh, 420px); overflow-y: auto; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 16px); box-shadow: var(--ps-shadow); }
      .ps-menu-item { display: block; width: 100%; padding: 7px 10px; border: none; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-primary); font-size: 12.5px; line-height: 1.45; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ps-menu-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-menu-title { margin: 6px 2px 2px; padding: 6px 8px 2px; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; color: var(--dsw-alias-label-tertiary); }
      .ps-preset-section { display: flex; flex-direction: column; gap: 2px; }
      .ps-section-head { display: flex; align-items: center; gap: 5px; margin: 0 4px 4px; padding: 0 2px; min-height: 22px; }
      .ps-section-title { margin: 0; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; line-height: 1.4; color: var(--dsw-alias-label-tertiary); }
      .ps-section-toggle { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: none; background: transparent; text-align: left; cursor: pointer; }
      .ps-section-toggle:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: transparent; }
      .ps-preset { position: relative; display: flex; flex-direction: column; gap: 4px; width: 100%; padding: 10px 12px; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 12px); background: transparent; color: var(--dsw-alias-label-primary); text-align: left; font-size: 13px; cursor: pointer; }
      .ps-preset:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-preset-active, .ps-preset-active:hover { background: var(--dsw-alias-bg-module-platform); }
      .ps-preset-active::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 2px; border-radius: 2px; background: var(--ps-blue); }
      .ps-preset-name { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-width: 0; font-size: 13px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary); }
      .ps-preset-meta { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-tertiary); }
      .ps-preset-code { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; color: inherit; }
      .ps-preset-order { margin-left: auto; flex: 0 0 auto; font-size: 10.5px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
      /* editor header */
      .ps-editor { display: flex; flex-direction: column; gap: 12px; padding: 14px 0 28px; min-width: 0; }
      .ps-editor-empty { flex: 1 1 auto; }
      .ps-editor-head { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .ps-name-input { display: block; width: calc(100% + 16px); margin-left: -8px; height: 42px; padding: 0 8px; border: 1px solid transparent; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-primary); font-size: 18px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.35; }
      .ps-name-input:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-name-input:focus { background: var(--dsw-alias-bg-base); }
      .ps-editor-title { margin: 0; padding: 6px 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.35; color: var(--dsw-alias-label-primary); }
      .ps-meta-row { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; min-width: 0; min-height: 28px; }
      .ps-meta-field { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; max-width: 100%; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-meta-label { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
      .ps-meta-code { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11.5px; color: var(--dsw-alias-label-secondary); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ps-meta-input { width: 150px; max-width: 100%; height: 28px; padding: 0 7px; border: 1px solid transparent; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
      .ps-meta-input:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-meta-input:focus { background: var(--dsw-alias-bg-base); }
      .ps-order-input { width: 54px; height: 28px; padding: 0 6px; border: 1px solid transparent; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; text-align: center; font-variant-numeric: tabular-nums; }
      .ps-order-input:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-order-input:focus { background: var(--dsw-alias-bg-base); }
      .ps-meta-action { margin-left: auto; }
      .ps-desc-input { display: block; width: calc(100% + 16px); margin-left: -8px; min-height: 36px; padding: 7px 8px; border: 1px solid transparent; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.55; resize: vertical; }
      .ps-desc-input:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-desc-input:focus { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
      .ps-hint-row { display: flex; align-items: flex-start; gap: 6px; flex-wrap: wrap; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-hint-text { min-width: 0; }
      /* editor toolbar + tabs */
      .ps-editor-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; padding: 2px 0; }
      .ps-tabs { display: inline-flex; align-items: center; gap: 18px; }
      .ps-tab { position: relative; padding: 6px 2px 8px; border: none; border-radius: 0; background: transparent; font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-tertiary); }
      .ps-tab:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: transparent; }
      .ps-tab[data-active="true"] { color: var(--dsw-alias-label-primary); font-weight: 600; }
      .ps-tab[data-active="true"]::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; border-radius: 2px; background: var(--ps-blue); }
      .ps-toolbar-right { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
      .ps-target-hint { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
      .ps-savebar { position: sticky; top: 0; z-index: 6; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-height: 48px; padding: 8px 0; margin: 0 0 2px; background: var(--dsw-alias-bg-base); border-bottom: 1px solid var(--dsw-alias-border-l2); }
      .ps-save-status { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
      /* row tree */
      .ps-tree { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .ps-row-wrap { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .ps-row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 36px; margin-left: calc(var(--ps-depth, 0) * 14px); padding: 5px 8px 5px 10px; border: none; border-radius: var(--dsw-radius-sm, 8px); background: transparent; font-size: 12.5px; }
      .ps-row:hover, .ps-row:focus-within { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-row-warn { background: color-mix(in srgb, var(--ps-warn) 7%, transparent); box-shadow: inset 2px 0 0 var(--ps-warn); }
      .ps-row-warn:hover { background: color-mix(in srgb, var(--ps-warn) 11%, transparent); }
      .ps-row-id { flex: 0 1 auto; min-width: 24px; max-width: 34%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-row-mod { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; color: var(--dsw-alias-label-tertiary); }
      .ps-row[data-state="disabled"] .ps-row-id { color: var(--dsw-alias-label-secondary); }
      .ps-row[data-state="disabled"] .ps-row-mod { color: var(--dsw-alias-label-tertiary); }
      .ps-row-actions { display: inline-flex; align-items: center; gap: 1px; flex: 0 0 auto; margin-left: auto; }
      .ps-row-btn { display: inline-flex; align-items: center; justify-content: center; gap: 3px; height: 26px; padding: 0 7px; border: none; border-radius: var(--dsw-radius-xs, 4px); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 500; line-height: 1; white-space: nowrap; opacity: 0.78; }
      .ps-row-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); opacity: 1; }
      .ps-row-btn[data-danger="true"]:hover:not(:disabled) { color: var(--ps-danger); background: color-mix(in srgb, var(--ps-danger) 9%, transparent); }
      .ps-row-extra { opacity: 0; color: var(--dsw-alias-label-tertiary); }
      .ps-row:hover .ps-row-extra, .ps-row:focus-within .ps-row-extra { opacity: 0.9; }
      .ps-row .ps-row-extra:hover, .ps-row .ps-row-extra:focus-visible { opacity: 1; color: var(--dsw-alias-label-primary); }
      .ps-row .ps-row-extra[data-danger="true"]:hover { color: var(--ps-danger); }
      .ps-row-toggle { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 24px; padding: 0; border: none; border-radius: var(--dsw-radius-xs, 4px); background: transparent; color: var(--dsw-alias-label-tertiary); font-size: 11px; flex: 0 0 auto; }
      .ps-row-toggle:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); }
      .ps-group { display: flex; flex-direction: column; gap: 1px; min-width: 0; margin-left: calc(var(--ps-depth, 0) * 14px); padding-left: 8px; border-left: 1px solid var(--dsw-alias-border-l2); }
      .ps-group > .ps-row { margin-left: 0; }
      .ps-group-children { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .ps-group-empty { padding: 6px 10px; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
      @media (hover: none), (any-hover: none) {
        .ps-row-extra { opacity: 0.9 !important; }
      }
      /* config editor + reference */
      .ps-config-editor { gap: 8px; }
      .ps-config-fields { display: flex; flex-direction: column; gap: 6px; }
      .ps-config-item { display: flex; flex-direction: column; gap: 2px; }
      .ps-config-field { display: flex; align-items: flex-start; gap: 8px; font-size: 12px; }
      .ps-config-key { flex: 0 0 132px; min-width: 0; padding-top: 9px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11.5px; }
      .ps-config-field > .ps-input { flex: 1 1 auto; width: auto; max-width: 280px; }
      .ps-config-field > .ps-textarea { flex: 1 1 auto; min-height: 76px; font-family: inherit; line-height: 1.5; }
      .ps-config-field > input[type="checkbox"] { margin-top: 9px; }
      .ps-config-hint { padding-left: 140px; font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-ref { display: flex; flex-direction: column; gap: 4px; margin-top: 2px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l2); }
      .ps-ref-toggle { align-self: flex-start; }
      .ps-ref-intro { font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-ref-list { display: flex; flex-direction: column; gap: 7px; }
      .ps-ref-row { display: flex; flex-direction: column; gap: 1px; margin-left: calc(var(--ps-depth, 0) * 14px); }
      .ps-ref-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
      .ps-ref-key { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; color: var(--dsw-alias-label-primary); }
      .ps-ref-meta { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-ref-desc { font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
      /* package view inside editor */
      .ps-view-stack { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .ps-view-group { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .ps-view-group-head { display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 6px; border-radius: var(--dsw-radius-sm, 8px); }
      .ps-view-group-head:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-view-group-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-view-group-rows { display: flex; flex-direction: column; gap: 1px; min-width: 0; margin-left: 12px; padding-left: 10px; border-left: 1px solid var(--dsw-alias-border-l2); }
      .ps-yaml-view { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
      .ps-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
      .ps-yaml { margin: 0; padding: 14px 16px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11.5px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; overflow: auto; max-height: 60vh; }
      /* package drawer */
      .ps-drawer { display: flex; flex-direction: column; gap: 0; min-height: 0; flex: 1 1 auto; min-width: 0; padding: 12px 0 0; }
      .ps-drawer-head { flex: 0 0 auto; display: flex; flex-direction: column; gap: 8px; padding: 0 0 10px; border-bottom: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }
      .ps-drawer-title-row { display: flex; align-items: center; gap: 6px; min-height: 24px; }
      .ps-drawer-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-drawer-hint { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }
      .ps-search-wrap { position: relative; display: flex; align-items: center; width: 100%; }
      .ps-search-wrap svg { position: absolute; left: 10px; color: var(--dsw-alias-label-tertiary); pointer-events: none; }
      .ps-search { padding-left: 30px; }
      .ps-drawer-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; padding: 10px 4px 16px 0; }
      .ps-drawer-section { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .ps-inactive-banner { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid color-mix(in srgb, var(--ps-warn) 24%, transparent); border-left: 3px solid var(--ps-warn); background: color-mix(in srgb, var(--ps-warn) 6%, transparent); font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-primary); }
      .ps-card { transition: background-color 120ms ease, border-color 120ms ease; }
      .ps-package { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 10px 10px 9px; border-radius: var(--dsw-radius-md, 12px); border: 1px solid transparent; background: transparent; }
      .ps-package:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-package-collected { padding: 10px; }
      .ps-package-collected .ps-package-title { color: var(--dsw-alias-label-secondary); }
      .ps-package-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
      .ps-pkg-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .ps-package-title { display: block; min-width: 0; font-size: 13px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary); text-align: left; word-break: break-word; }
      .ps-package-module { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ps-package-tags { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex-wrap: wrap; flex: 0 0 auto; max-width: 55%; }
      .ps-package-desc { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .ps-package-foot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 26px; margin-top: 2px; }
      .ps-package-meta { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }
      .ps-package-actions { display: inline-flex; align-items: center; gap: 2px; margin-left: auto; flex: 0 0 auto; }
      .ps-package-toggle { color: var(--dsw-alias-label-tertiary); }
      .ps-package-rows { display: flex; flex-direction: column; gap: 2px; min-width: 0; margin: 2px 0 2px 2px; padding-left: 10px; border-left: 1px solid var(--dsw-alias-border-l2); }
      .ps-package-row { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 28px; padding: 2px 0; font-size: 11.5px; }
      .ps-package-row-id { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .ps-package-row .ps-chip { flex: 0 0 auto; }
      .ps-package-row .ps-btn { flex: 0 0 auto; }
      /* simple page */
      .ps-simple { width: 100%; max-width: 760px; margin: 0 auto; padding: 24px 24px 40px; display: flex; flex-direction: column; color: var(--dsw-alias-label-primary); }
      .ps-simple-head { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 18px; }
      .ps-simple-title { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; color: var(--dsw-alias-label-primary); }
      .ps-simple-intro { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-tertiary); }
      .ps-simple-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 20px 0 22px; border-top: 1px solid var(--dsw-alias-border-l2); }
      .ps-simple-base-row { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; min-width: 0; }
      .ps-simple-base-select { flex: 1 1 260px; max-width: 420px; }
      .ps-simple-label-row { display: flex; align-items: center; gap: 6px; min-height: 20px; }
      .ps-simple-label { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 13px; font-weight: 500; line-height: 1.4; color: var(--dsw-alias-label-primary); }
      .ps-simple-block { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .ps-simple-input { height: 38px; font-size: 13px; }
      .ps-simple-select { height: 38px; max-width: 100%; font-size: 13px; }
      .ps-simple-id-input { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 12.5px; }
      .ps-simple-hint { font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      .ps-simple-error { font-size: 11.5px; line-height: 1.5; color: color-mix(in srgb, var(--ps-danger) 82%, var(--dsw-alias-label-primary)); }
      .ps-simple-persona { min-height: 280px; padding: 12px 14px; border-radius: var(--dsw-radius-md, 12px); font-family: inherit; font-size: 13.5px; line-height: 1.7; resize: vertical; }
      .ps-simple-status { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
      .ps-simple-savebar { top: auto; bottom: 0; margin-top: 4px; padding: 10px 0; border-bottom: none; border-top: 1px solid var(--dsw-alias-border-l2); }
      .ps-simple-foot { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; padding: 14px 0 4px; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
      /* compare page */
      .ps-cmp { display: flex; flex-direction: column; width: 100%; max-width: 1440px; margin: 0 auto; padding: 20px 24px 48px; gap: 12px; }
      .ps-cmp *, .ps-cmp *::before, .ps-cmp *::after { box-sizing: border-box; }
      .ps-cmp-head { position: sticky; top: 0; z-index: 7; display: grid; grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr); align-items: stretch; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 16px); background: var(--dsw-alias-bg-layer-1); }
      .ps-cmp-headcell { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 12px 14px; }
      .ps-cmp-headcell + .ps-cmp-headcell { border-left: 1px solid var(--dsw-alias-border-l1); }
      .ps-cmp-swap-cell { padding: 0; align-items: center; justify-content: center; }
      .ps-cmp-kicker { font-size: 11px; font-weight: 500; letter-spacing: 0.03em; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-select { width: 100%; max-width: none; font-size: 12.5px; }
      .ps-cmp-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
      .ps-cmp-swap { align-self: center; justify-self: center; color: var(--dsw-alias-label-secondary); }
      .ps-cmp-toolbar { display: flex; align-items: center; gap: 10px 12px; flex-wrap: wrap; padding: 2px 2px; min-width: 0; }
      .ps-cmp-legend { display: flex; align-items: center; gap: 10px 12px; flex-wrap: wrap; flex: 0 1 auto; min-width: 0; max-width: 100%; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
      .ps-cmp-toolbar-meta { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px 12px; flex: 0 0 auto; min-width: 0; max-width: 100%; margin-left: auto; }
      .ps-legend-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
      .ps-legend-swatch { width: 9px; height: 9px; border-radius: 3px; border: 1px solid var(--dsw-alias-border-l2); flex: 0 0 auto; }
      .ps-cmp-count, .ps-cmp-self { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-onlydiff { color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .ps-cmp-problem { align-items: center; }
      .ps-cmp-body { display: flex; flex-direction: column; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-base); overflow: hidden; }
      .ps-cmp-row { display: grid; grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr); border-top: 1px solid var(--dsw-alias-border-l1); }
      .ps-cmp-row:first-child { border-top: none; }
      .ps-cmp-row:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 2.5%, transparent); }
      .ps-cmp-cell { display: flex; flex-direction: column; justify-content: center; gap: 4px; min-width: 0; padding: 10px 14px; }
      .ps-cmp-cell.del { background: color-mix(in srgb, var(--ps-danger) 4%, transparent); box-shadow: inset 2px 0 0 color-mix(in srgb, var(--ps-danger) 60%, transparent); }
      .ps-cmp-cell.add { background: color-mix(in srgb, var(--ps-ok) 4%, transparent); box-shadow: inset 2px 0 0 color-mix(in srgb, var(--ps-ok) 60%, transparent); }
      .ps-cmp-cell.mod { background: color-mix(in srgb, var(--ps-warn) 4%, transparent); box-shadow: inset 2px 0 0 color-mix(in srgb, var(--ps-warn) 55%, transparent); }
      .ps-cmp-cell.modconfig { background: color-mix(in srgb, var(--ps-blue) 4%, transparent); box-shadow: inset 2px 0 0 color-mix(in srgb, var(--ps-blue) 55%, transparent); }
      .ps-cmp-cell.modpath { background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); box-shadow: inset 2px 0 0 color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
      .ps-cmp-cell.ghost { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent) 0 6px, transparent 6px 12px); }
      .ps-cmp-gutter { display: flex; align-items: center; justify-content: center; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 13px; font-weight: 600; }
      .ps-cmp-pkg { border-top: 1px solid var(--dsw-alias-border-l1); }
      .ps-cmp-pkg:first-child { border-top: none; }
      .ps-cmp-pkg-head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 14px; border: none; background: transparent; color: var(--dsw-alias-label-primary); font-size: 12.5px; text-align: left; cursor: pointer; }
      .ps-cmp-pkg-head:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .ps-cmp-pkg-body { display: flex; flex-direction: column; gap: 3px; margin-left: 22px; padding: 0 14px 12px 14px; border-left: 1px solid var(--dsw-alias-border-l2); }
      .ps-cmp-pkg-row { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 11.5px; line-height: 1.5; }
      .ps-cmp-pkg-glyph { width: 18px; flex: 0 0 18px; }
      .ps-cmp-main { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; min-width: 0; }
      .ps-cmp-identity { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .ps-cmp-modline { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .ps-cmp-preview { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 8px; border-left: 1px solid var(--dsw-alias-border-l2); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-chips { display: flex; align-items: center; justify-content: flex-end; gap: 5px; flex-wrap: wrap; min-width: 0; }
      .ps-cmp-chip { max-width: 180px; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ps-cmp-id { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .ps-cmp-mod { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-state { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; white-space: nowrap; color: var(--dsw-alias-label-secondary); }
      .ps-cmp-state-off { color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-dot { width: 6px; height: 6px; border-radius: 999px; flex: 0 0 auto; }
      .ps-cmp-ghost { font-size: 11.5px; font-style: italic; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-diffbar { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 14px; border: none; border-top: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; cursor: pointer; text-align: left; }
      .ps-cmp-diffbar:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .ps-cmp-diffbar-tag { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .ps-cmp-diffbar-paths { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
      .ps-cmp-diffbar-action { margin-left: auto; font-size: 10.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
      .ps-cmp-fields { grid-column: 1 / -1; max-height: 320px; margin: 2px 14px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-module-platform); overflow: auto; }
      .ps-cmp-field { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr); gap: 10px; padding: 6px 10px; font-size: 11.5px; line-height: 1.5; }
      .ps-cmp-field + .ps-cmp-field { border-top: 1px solid var(--dsw-alias-border-l1); }
      .ps-cmp-fieldpath { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); color: var(--dsw-alias-label-secondary); word-break: break-all; }
      .ps-cmp-fieldval { min-width: 0; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace); white-space: pre-wrap; word-break: break-word; color: var(--dsw-alias-label-secondary); }
      .ps-cmp-fieldval.del { color: color-mix(in srgb, var(--ps-danger) 78%, var(--dsw-alias-label-primary)); }
      .ps-cmp-fieldval.add { color: color-mix(in srgb, var(--ps-ok) 70%, var(--dsw-alias-label-primary)); }
      .ps-cmp-fieldhead { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr); gap: 10px; padding: 7px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; font-weight: 600; letter-spacing: 0.03em; color: var(--dsw-alias-label-tertiary); }
      /* container responsiveness */
      @container ps (max-width: 1020px) {
        .ps-topbar { padding: 10px 16px; }
        .ps-left { flex-basis: 216px; width: 216px; padding: 0 10px 0 12px; }
        .ps-middle { padding: 0 20px; }
        .ps-right { position: absolute; top: 0; right: 0; bottom: 0; z-index: 30; width: 336px; max-width: calc(100% - 48px); border-left: 1px solid var(--dsw-alias-border-l2); box-shadow: -10px 0 28px color-mix(in srgb, var(--dsw-alias-bg-mask-1) 28%, transparent); }
        .ps-cmp { padding: 16px 20px 40px; }
        .ps-simple { padding: 20px 20px 36px; }
        .ps-banner, .ps-panel { margin-left: 16px; margin-right: 16px; }
      }
      @container ps (max-width: 880px) {
        .ps-topbar { grid-template-columns: minmax(0, 1fr) auto; row-gap: 10px; }
        .ps-brand { grid-column: 1; grid-row: 1; }
        .ps-actions { grid-column: 2; grid-row: 1; }
        .ps-topnav { grid-column: 1 / -1; grid-row: 2; justify-self: start; max-width: 100%; }
      }
      @container ps (max-width: 720px) {
        .ps-left { flex-basis: 188px; width: 188px; }
        .ps-middle { padding: 0 14px; }
        .ps-cmp-head, .ps-cmp-row { grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr); }
        .ps-cmp-main { grid-template-columns: minmax(0, 1fr) auto; }
        .ps-cmp-identity { grid-column: 1; }
        .ps-cmp-chips { grid-column: 1 / -1; justify-content: flex-start; }
        .ps-cmp-field, .ps-cmp-fieldhead { grid-template-columns: minmax(0, 1fr); gap: 2px; }
        .ps-config-hint { padding-left: 0; }
        .ps-config-field { flex-wrap: wrap; }
        .ps-config-key { flex-basis: 100%; padding-top: 0; }
      }
      @container ps (max-width: 560px) {
        .ps-topbar { grid-template-columns: minmax(0, 1fr); }
        .ps-actions { grid-column: 1; grid-row: 2; justify-self: start; justify-content: flex-start; }
        .ps-topnav { grid-row: 3; }
        .ps-topnav .ps-seg { flex-wrap: wrap; }
        .ps-left { flex-basis: 168px; width: 168px; padding: 0 8px 0 10px; }
        .ps-middle { padding: 0 12px; }
        .ps-simple { padding: 16px 16px 32px; }
        .ps-cmp { padding: 12px 12px 32px; }
        .ps-banner, .ps-panel { margin-left: 12px; margin-right: 12px; }
      }
    `

    // ---------- model helpers ----------

    function packageNameOf(specifier) {
      if (typeof specifier !== 'string') return ''
      if (specifier.startsWith('@')) {
        const parts = specifier.split('/')
        return parts.length >= 2 ? parts[0] + '/' + parts[1] : specifier
      }
      return specifier.split('/')[0]
    }

    function slugify(text) {
      const base = String(text ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
      return base.length > 0 ? base : 'preset'
    }

    function uniqueName(base, used) {
      if (!used.has(base)) return base
      let index = 2
      while (used.has(base + '-' + index)) index += 1
      return base + '-' + index
    }

    /**
     * Rows of the custom-preset column: the local drafts first, then the
     * declarations the Host reports as foreign.
     *
     * One preset id may sit in both lists: a warm draft outlives a Host reload,
     * so the page can still hold its copy while the Host already reports the
     * same id as an external declaration (the managed block lost its marker, or
     * another layer started declaring the id). Concatenating the two lists put
     * one preset in the column twice, and because selection is by id, clicking
     * either row highlighted both. One id gets one row; the draft keeps it
     * because that is the copy being edited.
     *
     * Golden contract: `bundle/lib/presets.mjs` `mergeCustomRows`.
     */
    function mergeCustomRows(draft, foreign) {
      const taken = new Set()
      const rows = []
      for (const preset of [...draft, ...foreign]) {
        if (taken.has(preset.id)) continue
        taken.add(preset.id)
        rows.push(preset)
      }
      return rows
    }

    function clone(value) {
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
    }

    function isGroup(row) {
      return row !== null && typeof row === 'object' && row.group === true && Array.isArray(row.config)
    }

    function walkRows(rows, visit) {
      if (!Array.isArray(rows)) return
      for (const row of rows) {
        visit(row)
        if (isGroup(row)) walkRows(row.config, visit)
      }
    }

    function locate(rows, id) {
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index]
        if (row.id === id) return { list: rows, index, row }
        if (isGroup(row)) {
          const found = locate(row.config, id)
          if (found !== undefined) return found
        }
      }
      return undefined
    }

    function findPersonaRow(rows) {
      let found
      walkRows(rows, (row) => {
        if (found === undefined && !isGroup(row) && (row.id === 'persona' || row.name === '@deepseek-ai/dsh-persona')) found = row
      })
      return found
    }

    /**
     * Display names of the presets DSH ships. A shipped declaration publishes no
     * `name` (that is what keeps it in the built-in group with the host's own
     * localized copy), so the workshop carries the same five names as a
     * fallback; an id it does not know falls back to the id itself.
     */
    const BUILTIN_PRESET_NAMES = {
      standard: { zh: '标准模式', en: 'Standard mode' },
      chat: { zh: '聊天模式', en: 'Chat mode' },
      ptc: { zh: 'PTC 模式', en: 'PTC mode' },
      minimal: { zh: '极简模式', en: 'Minimal mode' },
      cordis: { zh: '创造模式', en: 'Creator mode' },
    }

    /** Name to show for a preset: its own name, a built-in's localized name, or the id. */
    function presetLabel(preset, resolveText) {
      if (typeof preset.name === 'string' && preset.name.length > 0) return preset.name
      if (preset.kind === 'builtin' && typeof resolveText === 'function') {
        const localized = resolveText(BUILTIN_PRESET_NAMES[preset.id])
        if (typeof localized === 'string' && localized.length > 0) return localized
      }
      return preset.id
    }

    function presetChoiceLabel(choice, nameCounts, resolveText) {
      const name = String(presetLabel(choice, resolveText))
      return (nameCounts.get(name) ?? 0) > 1 ? name + ' · ' + choice.id : name
    }

    /** One line of the health report, from the Host's issue code. */
    function healthIssueText(t, issue) {
      const ids = Array.isArray(issue.ids) ? issue.ids.join(', ') : ''
      switch (issue.code) {
        case 'missing': return t('healthMissing', { name: issue.module })
        case 'not-a-plugin': return t('healthNotPlugin', { name: issue.module })
        case 'unreadable': return t('healthUnreadable', { name: issue.module })
        case 'conflict': return t('healthConflict', { ids })
        case 'not-registered': return t('healthNotRegistered', { detail: issue.detail })
        case 'builtin-added': return t('healthBuiltinAdded', { n: issue.ids.length, ids })
        case 'builtin-removed': return t('healthBuiltinRemoved', { n: issue.ids.length, ids })
        default: return String(issue.code ?? '')
      }
    }

    function platformLabel(text) {
      const source = String(text ?? '')
      const names = { win32: 'Windows', darwin: 'macOS', linux: 'Linux', freebsd: 'FreeBSD', android: 'Android' }
      const display = (name) => names[name] ?? name
      const positive = []
      const negative = []
      let match
      const eq = /process\.platform\s*===?\s*['"]([a-z0-9]+)['"]/g
      const eqr = /['"]([a-z0-9]+)['"]\s*===?\s*process\.platform/g
      const ne = /process\.platform\s*!==?\s*['"]([a-z0-9]+)['"]/g
      const ner = /['"]([a-z0-9]+)['"]\s*!==?\s*process\.platform/g
      const inc = /\[([^\]]*)\]\s*\.includes\(\s*process\.platform\s*\)/g
      while ((match = eq.exec(source)) !== null) positive.push(match[1])
      while ((match = eqr.exec(source)) !== null) positive.push(match[1])
      while ((match = ne.exec(source)) !== null) negative.push(match[1])
      while ((match = ner.exec(source)) !== null) negative.push(match[1])
      while ((match = inc.exec(source)) !== null) {
        const literals = /['"]([a-z0-9]+)['"]/g
        let name
        while ((name = literals.exec(match[1])) !== null) positive.push(name[1])
      }
      if (positive.length > 0 && negative.length === 0) return '仅 ' + positive.map(display).join(' / ')
      if (negative.length > 0 && positive.length === 0) return '非 ' + negative.map(display).join(' / ')
      return ''
    }

    function rowState(row) {
      if (row.disabled === true) return 'disabled'
      if (row.disabled !== undefined && row.disabled !== null) return 'conditional'
      return 'enabled'
    }

    // ---------- collectability rules ----------
    // Golden contract: bundle/lib/rules.mjs, exercised by test/unit.mjs.
    // The client ships as one plain-JS file, so keep this small copy in sync.

    /**
     * A static-disabled host row is preset-only. A conditional row (platform,
     * environment variable, profile context) is decided by the Host at mount
     * time, so its Host-side state is not statically known; collection stays
     * limited to the static case, and a manual row may still carry a condition.
     */
    function isCollectableRow(row) {
      if (row.bundleActive === false) {
        return row.disabled?.kind === 'static' || row.disabled?.kind === 'none'
      }
      return row.enabled === false && (row.disabled?.kind === 'static' || row.disabled?.kind === 'none')
    }

    const ROOT_REGISTRY_MODULES = new Set([
      '@deepseek-ai/dsh-tool-registry-native',
      '@deepseek-ai/dsh-tool-registry-ptc',
    ])

    /**
     * More than one root tool registry enabled in one preset composition.
     * Scopes are independent (Host vs preset); only multiple roots inside the
     * SAME preset scope conflict (dsh-tools allows one root per scope).
     */
    function rootRegistryConflicts(preset) {
      const found = []
      const visit = (rows) => {
        if (!Array.isArray(rows)) return
        for (const row of rows) {
          if (row === null || typeof row !== 'object') continue
          // Static `disabled: true` and conditional `disabled` (!!js/object) are
          // both conservatively skipped, including their whole group subtree.
          if (row.disabled !== undefined && row.disabled !== null && row.disabled !== false) continue
          if (isGroup(row)) { visit(row.config); continue }
          if (typeof row.name === 'string' && ROOT_REGISTRY_MODULES.has(row.name)) {
            found.push({ id: typeof row.id === 'string' ? row.id : '', name: row.name })
          }
        }
      }
      visit(preset?.plugins)
      return found.length > 1 ? found : []
    }

    // ---------- preset comparison ----------
    // Golden contract: bundle/lib/diff.mjs, exercised by test/unit.mjs.
    // The client ships as one plain-JS file, so keep this small copy in sync.

    function canonicalConfig(value) {
      if (value === null || value === undefined) return 'null'
      if (typeof value !== 'object') return JSON.stringify(value)
      if (Array.isArray(value)) return '[' + value.map(canonicalConfig).join(',') + ']'
      const keys = Object.keys(value).sort()
      if (keys.length === 0) return 'null'
      return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalConfig(value[key])).join(',') + '}'
    }

    function combineRowState(inherited, own) {
      if (inherited === 'disabled' || own === 'disabled') return 'disabled'
      if (inherited === 'conditional' || own === 'conditional') return 'conditional'
      return 'enabled'
    }

    function configFields(value, prefix = '', out = []) {
      if (value === null || value === undefined) {
        out.push({ path: prefix, value: null })
        return out
      }
      if (typeof value !== 'object') {
        out.push({ path: prefix, value })
        return out
      }
      if (Array.isArray(value)) {
        if (value.length === 0) {
          out.push({ path: prefix, value: [] })
          return out
        }
        value.forEach((item, index) => configFields(item, prefix + '[' + index + ']', out))
        return out
      }
      const keys = Object.keys(value).sort()
      if (keys.length === 0) {
        out.push({ path: prefix, value: {} })
        return out
      }
      for (const key of keys) {
        configFields(value[key], prefix.length === 0 ? key : prefix + '.' + key, out)
      }
      return out
    }

    function configFieldDiff(left, right) {
      const leftFields = new Map(configFields(left).map((field) => [field.path, field.value]))
      const rightFields = new Map(configFields(right).map((field) => [field.path, field.value]))
      const paths = [...new Set([...leftFields.keys(), ...rightFields.keys()])].sort()
      const diff = []
      for (const path of paths) {
        const hasLeft = leftFields.has(path)
        const hasRight = rightFields.has(path)
        const leftValue = leftFields.get(path)
        const rightValue = rightFields.get(path)
        if (hasLeft && hasRight && canonicalConfig(leftValue) === canonicalConfig(rightValue)) continue
        diff.push({
          path,
          left: hasLeft ? leftValue : undefined,
          right: hasRight ? rightValue : undefined,
          kind: !hasLeft ? 'added' : !hasRight ? 'removed' : 'changed',
        })
      }
      return diff
    }

    /** Flatten a composition into leaf rows with effective state and group path. */
    function flattenPresetRows(rows) {
      const leaves = []
      const visit = (list, path, inherited) => {
        if (!Array.isArray(list)) return
        for (const row of list) {
          if (row === null || typeof row !== 'object') continue
          if (isGroup(row)) {
            const state = combineRowState(inherited, rowState(row))
            visit(row.config, [...path, typeof row.id === 'string' ? row.id : ''], state)
            continue
          }
          leaves.push({
            id: typeof row.id === 'string' && row.id.length > 0 ? row.id : undefined,
            name: typeof row.name === 'string' ? row.name : '',
            path: [...path],
            state: combineRowState(inherited, rowState(row)),
            declared: rowState(row),
            config: row.config === undefined ? null : row.config,
            configKey: canonicalConfig(row.config),
          })
        }
      }
      visit(rows, [], 'enabled')
      return leaves
    }

    function indexPresetLeaves(leaves) {
      const map = new Map()
      const order = []
      for (const leaf of leaves) {
        const base = leaf.id ?? 'name:' + leaf.name
        let key = base
        let index = 2
        while (map.has(key)) {
          key = base + '#' + index
          index += 1
        }
        map.set(key, leaf)
        order.push(key)
      }
      return { map, order }
    }

    function samePath(left, right) {
      if (left.length !== right.length) return false
      for (let index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return false
      }
      return true
    }

    function diffPresetRows(leftRows, rightRows) {
      const left = indexPresetLeaves(flattenPresetRows(leftRows))
      const right = indexPresetLeaves(flattenPresetRows(rightRows))
      const keys = [...left.order, ...right.order.filter((key) => !left.map.has(key))]
      const items = []
      const summary = {
        leftRows: left.map.size, rightRows: right.map.size,
        leftEnabled: 0, rightEnabled: 0, leftConditional: 0, rightConditional: 0,
        onlyLeft: 0, onlyRight: 0, stateDiff: 0, configDiff: 0, pathDiff: 0, same: 0,
      }
      for (const key of keys) {
        const a = left.map.get(key)
        const b = right.map.get(key)
        if (a !== undefined) {
          if (a.state === 'enabled') summary.leftEnabled += 1
          if (a.state === 'conditional') summary.leftConditional += 1
        }
        if (b !== undefined) {
          if (b.state === 'enabled') summary.rightEnabled += 1
          if (b.state === 'conditional') summary.rightConditional += 1
        }
        const item = {
          key,
          id: a?.id ?? b?.id,
          name: a?.name ?? b?.name ?? '',
          left: a === undefined ? { present: false } : { present: true, state: a.state, declared: a.declared, path: a.path, config: a.config },
          right: b === undefined ? { present: false } : { present: true, state: b.state, declared: b.declared, path: b.path, config: b.config },
          status: 'same',
          stateDiff: false,
          configDiff: false,
          pathDiff: false,
        }
        if (a === undefined) {
          item.status = 'only-right'
        } else if (b === undefined) {
          item.status = 'only-left'
        } else {
          item.stateDiff = a.state !== b.state
          item.configDiff = a.configKey !== b.configKey
          item.pathDiff = !samePath(a.path, b.path)
          if (item.stateDiff) item.status = 'state'
          else if (item.configDiff) item.status = 'config'
          else if (item.pathDiff) item.status = 'path'
        }
        if (item.status === 'only-left') summary.onlyLeft += 1
        else if (item.status === 'only-right') summary.onlyRight += 1
        else if (item.status === 'state') summary.stateDiff += 1
        else if (item.status === 'config') summary.configDiff += 1
        else if (item.status === 'path') summary.pathDiff += 1
        else summary.same += 1
        items.push(item)
      }
      return { items, summary }
    }

    /** Package part of a module specifier; the golden contract lives in lib/diff.mjs. */
    function modulePackageOf(name) {
      if (typeof name !== 'string' || name.length === 0) return ''
      if (name.startsWith('@')) {
        const parts = name.split('/')
        return parts.length >= 2 ? parts[0] + '/' + parts[1] : name
      }
      return name.split('/')[0]
    }

    /**
     * Compare rows regrouped by package: the question a reader actually asks
     * ("switching presets, which packages gain or lose rows?"). Row-id alignment
     * stays the advanced view.
     * Golden contract: `bundle/lib/diff.mjs` `groupDiffByPackage`.
     */
    function groupDiffByPackage(items) {
      const groups = new Map()
      for (const item of items) {
        const pkg = modulePackageOf(item.name)
        let group = groups.get(pkg)
        if (group === undefined) {
          group = { package: pkg, items: [], onlyLeft: 0, onlyRight: 0, state: 0, config: 0, path: 0, same: 0 }
          groups.set(pkg, group)
        }
        group.items.push(item)
        if (item.status === 'only-left') group.onlyLeft += 1
        else if (item.status === 'only-right') group.onlyRight += 1
        else if (item.status === 'state') group.state += 1
        else if (item.status === 'config') group.config += 1
        else if (item.status === 'path') group.path += 1
        else group.same += 1
      }
      return [...groups.values()]
        .map((group) => ({ ...group, changed: group.onlyLeft + group.onlyRight + group.state + group.config + group.path }))
        .sort((left, right) => right.changed - left.changed || left.package.localeCompare(right.package))
    }

    // ---------- view memory ----------

    /**
     * Where the user was looking. The panel unmounts whenever another sidebar
     * entry takes the main slot, so React state alone cannot survive a trip to
     * the Conversation and back. Only the view is remembered here; every mount
     * still reloads `/state` from the Host, and a remembered id that no longer
     * exists falls back to the same default the component would have picked.
     */
    const MEMORY_KEY = 'dsh.preset-studio.view.v1'
    const MEMORY_PAGES = ['simple', 'standard', 'compare']
    const MEMORY_VIEWS = ['structure', 'package']
    const MEMORY_TABS = ['compose', 'yaml']

    /** Last successful `/state` body, reused while the panel remounts. */
    let warmState = null

    function memoryObject(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
    }

    function readMemory() {
      try {
        const raw = window.localStorage?.getItem(MEMORY_KEY)
        if (typeof raw !== 'string' || raw.length === 0) return {}
        const value = memoryObject(JSON.parse(raw))
        return value.v === 1 ? value : {}
      } catch {
        // Storage disabled, full, or a record written by another version: start clean.
        return {}
      }
    }

    function writeMemory(patch) {
      try {
        window.localStorage?.setItem(MEMORY_KEY, JSON.stringify({ ...readMemory(), ...patch, v: 1 }))
      } catch {
        // A full or unavailable store only costs the next restore.
      }
    }

    function memoryText(value) {
      return typeof value === 'string' && value.length > 0 ? value : null
    }

    function memoryOneOf(value, allowed, fallback) {
      return allowed.includes(value) ? value : fallback
    }

    function memoryBool(value, fallback) {
      return typeof value === 'boolean' ? value : fallback
    }

    function memoryFlags(value) {
      const flags = {}
      for (const [key, flag] of Object.entries(memoryObject(value))) if (flag === true) flags[key] = true
      return flags
    }

    // ---------- scroll memory ----------
    // Golden contract: bundle/lib/scroll-memory.mjs, exercised by test/unit.mjs.
    // The client ships as one plain-JS file, so keep this small copy in sync.

    const SCROLL_KEYS = ['left', 'editor', 'drawer', 'page']
    const SCROLL_INPUT_WINDOW = 400
    const SCROLL_CORRECT_WINDOW = 1500

    function rememberOffset(value) {
      if (typeof value !== 'number' || Number.isFinite(value) !== true) return null
      const offset = Math.round(value)
      return offset >= 0 ? offset : null
    }

    function scrollOffsets(value) {
      const record = {}
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return record
      for (const key of SCROLL_KEYS) {
        const offset = rememberOffset(value[key])
        if (offset !== null) record[key] = offset
      }
      return record
    }

    /** A scroll event is stored only when it is the user's own scroll. */
    function rememberScrollEvent({ offset, lastInputAt, now, restoring }) {
      if (restoring === true) return false
      const value = rememberOffset(offset)
      if (value === null) return false
      if (value > 0) return true
      return now - lastInputAt < SCROLL_INPUT_WINDOW
    }

    /**
     * Write a remembered offset before the frame is painted; afterwards only a
     * short window of corrections is allowed so resets cannot cause oscillation.
     */
    function shouldApplyScroll({ offset, max, touched, appliedAt, now }) {
      if (touched === true) return false
      const value = rememberOffset(offset)
      if (value === null || value <= 0) return false
      if (typeof max !== 'number' || Number.isFinite(max) !== true || max < value) return false
      if (appliedAt === null) return true
      return now - appliedAt < SCROLL_CORRECT_WINDOW
    }

    /**
     * Remember where the user scrolled to and put it back on the next mount.
     *
     * Containers are marked with `data-ps-scroll`; the hook binds them as the
     * page renders, without any cooperation from the pages themselves. The rules
     * live in `scroll-memory.mjs`; this function is the DOM adapter.
     */
    function useScrollMemory(rootRef, enabled) {
      const bound = React.useRef(new Set())
      React.useEffect(() => {
        const root = rootRef.current
        if (!enabled || root === null) return undefined
        let alive = true
        let writeTimer = null
        const pendingWrite = new Set()
        // element -> { stored, appliedAt, touched, lastInput, seen }
        const entries = new Map()
        const readOffsets = () => scrollOffsets(memoryObject(readMemory().scroll))

        const flush = () => {
          writeTimer = null
          for (const element of pendingWrite) {
            const entry = entries.get(element)
            if (entry === undefined || entry.seen === undefined) continue
            const key = element.dataset.psScroll
            if (typeof key !== 'string' || key.length === 0) continue
            writeMemory({ scroll: { ...readOffsets(), [key]: entry.seen } })
          }
          pendingWrite.clear()
        }
        const scheduleWrite = (element) => {
          pendingWrite.add(element)
          if (writeTimer === null) writeTimer = setTimeout(flush, 300)
        }

        /**
         * Put the remembered offset in place while the browser has not painted
         * the frame yet: the first frame showing the content is already at the
         * position, so nothing jumps.
         */
        const place = (element) => {
          const entry = entries.get(element)
          if (entry === undefined || alive !== true || entry.touched === true) return
          if (!element.isConnected) return
          const max = element.scrollHeight - element.clientHeight
          if (!shouldApplyScroll({ offset: entry.stored, max, touched: false, appliedAt: entry.appliedAt, now: Date.now() })) return
          entry.appliedAt = Date.now()
          element.scrollTop = entry.stored
        }

        const onScroll = (event) => {
          const element = event.currentTarget
          const entry = entries.get(element)
          if (entry === undefined) return
          const restoring = entry.appliedAt === null && entry.touched !== true
          if (!rememberScrollEvent({ offset: element.scrollTop, lastInputAt: entry.lastInput, now: Date.now(), restoring })) return
          entry.seen = Math.round(element.scrollTop)
          scheduleWrite(element)
        }
        const onInput = (event) => {
          const entry = entries.get(event.currentTarget)
          if (entry === undefined) return
          entry.lastInput = Date.now()
          entry.touched = true
        }
        const sizing = new window.ResizeObserver((records) => {
          for (const record of records) place(record.target)
        })

        const bind = (element) => {
          if (bound.current.has(element)) return
          bound.current.add(element)
          element.addEventListener('scroll', onScroll, { passive: true })
          for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
            element.addEventListener(name, onInput, { passive: true })
          }
          sizing.observe(element)
          const key = element.dataset.psScroll
          const stored = typeof key === 'string' && key.length > 0 ? readOffsets()[key] : undefined
          entries.set(element, {
            stored: stored === undefined ? 0 : stored,
            appliedAt: stored === undefined || stored <= 0 ? Date.now() : null,
            touched: false,
            lastInput: -Infinity,
            seen: undefined,
          })
        }
        const scan = () => {
          for (const element of root.querySelectorAll('[data-ps-scroll]')) {
            bind(element)
            // The frame that lands this content is the one to position.
            place(element)
          }
          for (const [element, entry] of entries) {
            if (element.isConnected) continue
            if (entry.seen !== undefined) scheduleWrite(element)
            entries.delete(element)
            bound.current.delete(element)
          }
        }

        scan()
        const observer = new MutationObserver(() => { if (alive) scan() })
        observer.observe(root, { childList: true, subtree: true, characterData: true })
        const onLeave = () => { for (const element of entries.keys()) scheduleWrite(element) }
        window.addEventListener('pagehide', onLeave)
        return () => {
          alive = false
          observer.disconnect()
          sizing.disconnect()
          window.removeEventListener('pagehide', onLeave)
          if (writeTimer !== null) clearTimeout(writeTimer)
          for (const [element, entry] of entries) {
            element.removeEventListener('scroll', onScroll)
            for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
              element.removeEventListener(name, onInput)
            }
            if (entry.seen !== undefined) pendingWrite.add(element)
          }
          flush()
          bound.current.clear()
          entries.clear()
        }
      }, [enabled, rootRef])
      return rootRef
    }
    // ---------- presentation primitives ----------

    function Icon({ name, size = 14, style }) {
      const common = {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        style: { flex: '0 0 auto', ...style }, 'aria-hidden': true,
      }
      if (name === 'search') {
        return h('svg', common, h('circle', { cx: 11, cy: 11, r: 7 }), h('path', { d: 'M16.5 16.5 21 21' }))
      }
      if (name === 'plus') return h('svg', common, h('path', { d: 'M12 5v14M5 12h14' }))
      if (name === 'refresh') {
        return h('svg', common, h('path', { d: 'M20 11a8 8 0 1 0-2.3 5.7' }), h('path', { d: 'M20 4v7h-7' }))
      }
      if (name === 'spark') {
        return h('svg', common, h('path', { d: 'M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z' }),
          h('path', { d: 'M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z' }))
      }
      if (name === 'package') {
        return h('svg', common, h('path', { d: 'M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7z' }),
          h('path', { d: 'M3 8.5 12 14l9-5.5M12 14v7' }))
      }
      if (name === 'check') {
        return h('svg', common, h('path', { d: 'M12 3l7 3v5c0 4.4-2.9 8.2-7 10-4.1-1.8-7-5.6-7-10V6l7-3z' }),
          h('path', { d: 'M9 12l2.2 2.2L15.2 10' }))
      }
      if (name === 'clean') {
        return h('svg', common, h('path', { d: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5' }))
      }
      return h('svg', common, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'M12 11v5' }), h('path', { d: 'M12 7.5h.01' }))
    }

    const TERM_RE = /\b(tools?|skills?|personas?|personal|presets?|contexts?|workspaces?|sessions?|subagents?|agents?|plans?)\b|(工具|技能|人设|预设|上下文|工作区|会话|子代理)/gi
    function termKind(word) {
      const value = word.toLowerCase()
      if (value.startsWith('tool') || word === '工具') return 'tool'
      if (value.startsWith('skill') || word === '技能') return 'skill'
      if (value.startsWith('person') || word === '人设') return 'persona'
      return null
    }
    function termNodes(text) {
      if (typeof text !== 'string' || text.length === 0) return text
      const pattern = new RegExp(TERM_RE.source, 'gi')
      const out = []
      let last = 0
      let match
      let index = 0
      while ((match = pattern.exec(text)) !== null) {
        const kind = termKind(match[0])
        if (kind === null) continue
        if (match.index > last) out.push(text.slice(last, match.index))
        out.push(h('span', { key: 'term-' + index, className: 'ps-term ps-term-' + kind }, match[0]))
        index += 1
        last = match.index + match[0].length
      }
      if (last < text.length) out.push(text.slice(last))
      return out
    }

    /**
     * A small "?" with a hover tooltip and click-to-pin popover. The popover is
     * fixed-positioned so it escapes scroll containers; the plugin root is the
     * containing block (container-type establishes layout containment), so
     * coordinates are measured against the root box rather than the viewport.
     */
    function Help({ api, title, text, children, label, style, className }) {
      const t = api.t
      const [open, setOpen] = React.useState(false)
      const [pinned, setPinned] = React.useState(false)
      const [pos, setPos] = React.useState(null)
      const ref = React.useRef(null)
      const place = () => {
        const node = ref.current
        if (node === null) return
        const rect = node.getBoundingClientRect()
        const root = node.closest('.ps-root')
        const box = root !== null
          ? root.getBoundingClientRect()
          : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
        const width = Math.max(200, Math.min(300, box.width - 16))
        const left = Math.max(8, Math.min(rect.left - box.left, box.width - width - 8))
        const below = rect.bottom - box.top + 8
        if (below + 240 > box.height) {
          setPos({ left, bottom: Math.max(8, box.height - (rect.top - box.top) + 8) })
        } else {
          setPos({ left, top: below })
        }
      }
      const show = () => {
        place()
        setOpen(true)
      }
      const hide = () => {
        if (!pinned) setOpen(false)
      }
      React.useEffect(() => {
        if (!open) return undefined
        const close = () => {
          setPinned(false)
          setOpen(false)
        }
        const onPointerDown = (event) => {
          if (ref.current !== null && !ref.current.contains(event.target) && !event.target.closest?.('.ps-tip')) close()
        }
        const onKey = (event) => {
          if (event.key === 'Escape') close()
        }
        window.addEventListener('scroll', close, true)
        window.addEventListener('resize', close)
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKey)
        return () => {
          window.removeEventListener('scroll', close, true)
          window.removeEventListener('resize', close)
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])
      const toggle = (event) => {
        event.stopPropagation()
        if (pinned) {
          setPinned(false)
          setOpen(false)
        } else {
          setPinned(true)
          show()
        }
      }
      const trigger = label !== undefined
        ? h('button', {
            type: 'button', ref,
            className: 'ps-btn ps-btn-ghost ps-btn-sm ps-help-label' + (className ? ' ' + className : ''), style,
            'aria-label': title ?? t('help'), 'aria-expanded': open,
            onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, onClick: toggle,
          }, h(Icon, { name: 'info', size: 13 }), label)
        : h('span', {
            ref, role: 'button', tabIndex: 0, className: 'ps-help',
            'aria-label': title ?? t('help'), 'aria-expanded': open,
            onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide,
            onClick: toggle,
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (pinned) {
                  setPinned(false)
                  setOpen(false)
                } else {
                  setPinned(true)
                  show()
                }
              }
            },
          }, '?')
      return h('span', { style: { display: 'inline-flex', position: 'relative' } },
        trigger,
        open
          ? h('div', {
              role: 'tooltip', className: 'ps-tip',
              style: { left: pos?.left ?? 8, ...(pos?.top !== undefined ? { top: pos.top } : { bottom: pos?.bottom ?? 8 }) },
            },
              title !== undefined ? h('div', { className: 'ps-tip-title' }, termNodes(title)) : null,
              children ?? (text !== undefined ? h('div', null, termNodes(text)) : null))
          : null)
    }

    function DesignNotes({ api }) {
      const t = api.t
      return h(Help, {
        api, label: t('designButton'), title: t('designHelp'), className: 'ps-design-notes',
        children: h('div', { className: 'ps-tip-list' },
          h('div', null, '• ', termNodes(t('designHost'))),
          h('div', null, '• ', termNodes(t('designBundle'))),
          h('div', null, '• ', termNodes(t('designCollect'))),
          h('div', null, '• ', termNodes(t('designRows'))),
          h('div', null, '• ', termNodes(t('designInactive'))),
          h('div', { className: 'ps-tip-foot' }, termNodes(t('helpHighlight')))),
      })
    }

    function presetPayload(preset) {
      return {
        id: preset.id,
        name: preset.name,
        description: preset.description,
        order: typeof preset.order === 'number' ? preset.order : undefined,
        plugins: preset.plugins,
        // A draft that edits a declaration another layer makes turns into an
        // override row on save; a created preset keeps its own insert row.
        ...(preset.kind !== 'created' && typeof preset.rowId === 'string' && preset.rowId.length > 0
          ? { overrideRowId: preset.rowId }
          : {}),
      }
    }

    function cleanupDefaultSelection(candidates) {
      return (Array.isArray(candidates) ? candidates : [])
        .filter((candidate) => candidate !== null && typeof candidate === 'object'
          && candidate.locked !== true && typeof candidate.id === 'string')
        .map((candidate) => candidate.id)
    }

    /** A working copy of one Host preset row, as the draft column holds it. */
    function draftEntryOf(preset) {
      return {
        id: preset.id,
        name: preset.name ?? '',
        description: preset.description ?? '',
        order: preset.order,
        plugins: Array.isArray(preset.plugins) ? clone(preset.plugins) : [],
        locked: preset.locked === true,
        kind: preset.kind,
        rowId: preset.rowId,
        overridden: preset.overridden === true,
      }
    }

    async function requestJson(path, options) {
      const response = await fetch(BASE + path, {
        headers: { accept: 'application/json', ...(options?.body ? { 'content-type': 'application/json' } : {}) },
        ...options,
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || body?.ok === false) {
        const error = new Error(body?.error ?? `HTTP ${response.status}`)
        error.body = body
        error.status = response.status
        throw error
      }
      return body
    }

    // ---------- UI ----------

    function PanelIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true },
        h('rect', { x: 2, y: 3, width: 12, height: 2.4, rx: 0.8, fill: 'currentColor' }),
        h('rect', { x: 2, y: 6.8, width: 12, height: 2.4, rx: 0.8, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 2, y: 10.6, width: 7, height: 2.4, rx: 0.8, fill: 'currentColor', opacity: 0.5 }))
    }

    function PresetItem({ api, preset, name, badges }) {
      const t = api.t
      const active = preset.id === api.selectedId
      return h('button', {
        type: 'button',
        className: 'ps-preset' + (active ? ' ps-preset-active' : ''),
        'aria-pressed': active,
        onClick: () => api.selectPreset(preset.id),
      },
        h('span', { className: 'ps-preset-name' },
          name,
          badges,
          (api.healthErrorsOf?.(preset.id) ?? 0) > 0
            ? h('span', { title: t('healthIssues'), className: 'ps-dot ps-dot-danger' })
            : null),
        h('span', { className: 'ps-preset-meta' },
          h('code', { className: 'ps-preset-code' }, preset.id),
          preset.order !== undefined
            ? h('span', { className: 'ps-preset-order', title: t('order') + ' ' + preset.order }, '#' + preset.order)
            : null))
    }

    function PresetColumn({ api }) {
      const { t, draft } = api
      const builtin = api.builtinPresets ?? []
      const others = api.otherPresets ?? []
      const stateById = new Map((api.state?.presets ?? []).map((preset) => [preset.id, preset]))
      const customItems = mergeCustomRows(draft, others)
      // The copy menu lists exactly what the column above lists: one row per
      // preset id. Concatenating `draft` and `others` here printed every managed
      // preset twice (it is in both lists), which is what the menu showed before.
      const menuNameCounts = new Map()
      for (const preset of [...builtin, ...customItems]) {
        const name = String(presetLabel(preset, api.resolveText))
        menuNameCounts.set(name, (menuNameCounts.get(name) ?? 0) + 1)
      }
      const menuLabel = (preset) => presetChoiceLabel(preset, menuNameCounts, api.resolveText)
      /*
       * Two dimensions, one row of chips: where the declaration lives (source)
       * and what needs attention (state). Before this, every channel had its own
       * badge and its own colour, so a preset could carry four chips and a reader
       * had no idea which one mattered. Actionable state comes first, quiet labels
       * fold into `+N`.
       */
      const chipsFor = (preset, meta) => {
        const items = []
        if (meta?.conflict !== undefined) items.push({ tone: 'error', label: t('conflictId'), hint: t('conflictIdHint') })
        if (meta?.broken !== undefined && meta?.disabled !== true) items.push({ tone: 'error', label: t('broken'), hint: t('brokenHint') })
        if (api.presetDirty(preset)) items.push({ tone: 'warn', label: t('unsavedHere'), hint: t('unsaved') })
        if (preset.kind === 'plugin') items.push({ tone: 'source', label: t('pluginTag') })
        if (meta?.overridden === true) items.push({ tone: 'source', label: t('overriddenTag') })
        if (meta?.disabled === true) items.push({ tone: 'muted', label: t('disablePreset') })
        if (preset.locked === true || meta?.locked === true) items.push({ tone: 'muted', label: t('locked'), hint: t('lockedHint') })
        return items
      }
      const chips = (items) => {
        const shown = items.slice(0, 3)
        const rest = items.slice(3)
        const classOf = (tone) => (tone === 'error' ? 'ps-chip ps-chip-error' : tone === 'warn' ? 'ps-chip ps-chip-warn' : 'ps-chip')
        return [
          ...shown.map((item, index) => h('span', { key: 'chip-' + index, className: classOf(item.tone), title: item.hint }, item.label)),
          rest.length === 0
            ? null
            : h('span', {
                key: 'chip-rest', className: 'ps-chip',
                title: rest.map((item) => (item.hint === undefined ? item.label : item.label + ': ' + item.hint)).join('\n'),
              }, '+' + rest.length),
        ]
      }
      return h('div', { className: 'ps-preset-col' },
        h('div', { className: 'ps-sticky' },
          h('button', { type: 'button', className: 'ps-btn ps-btn-primary ps-new', 'aria-expanded': api.menuOpen, onClick: () => api.setMenuOpen(!api.menuOpen) },
            h(Icon, { name: 'plus', size: 14 }), t('newPreset')),
          api.menuOpen ? h('div', { className: 'ps-menu' },
            h('button', { type: 'button', className: 'ps-menu-item', onClick: () => api.createBlank() }, t('blank')),
            builtin.length > 0 ? h('div', { className: 'ps-menu-title' }, t('copyOfficial')) : null,
            builtin.map((preset) => h('button', {
              key: 'o-' + preset.id, type: 'button', className: 'ps-menu-item ps-menu-official',
              onClick: () => api.copyPreset(preset),
            }, menuLabel(preset))),
            customItems.length > 0 ? h('div', { className: 'ps-menu-title' }, t('copyCustom')) : null,
            customItems.map((preset) => h('button', {
              key: 'c-' + preset.id, type: 'button', className: 'ps-menu-item ps-menu-custom',
              onClick: () => api.copyPreset(preset),
            }, menuLabel(preset)))
          ) : null),
        builtin.length > 0
          ? h('div', { className: 'ps-preset-section' },
              h('div', { className: 'ps-section-head' },
                h('span', { className: 'ps-section-title' }, t('official') + ' · ' + builtin.length),
                h(Help, { api, title: t('official'), text: t('officialHint') })),
              builtin.map((preset) => h(PresetItem, {
                key: preset.id, api, preset,
                name: presetLabel(preset, api.resolveText),
                badges: chips(chipsFor(preset, stateById.get(preset.id))),
              })))
          : null,
        h('div', { className: 'ps-preset-section' },
          h('div', { className: 'ps-section-head' },
            h('span', { className: 'ps-section-title' }, t('custom') + ' · ' + customItems.length),
            h(Help, { api, title: t('statusLegend'), text: t('statusLegendText') }),
            h(Help, { api, title: t('custom'), text: t('helpPresetKinds') })),
          customItems.length === 0
            ? h('div', { className: 'ps-empty' },
                h('div', null, t('emptyPresets')),
                h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => api.createBlank() }, t('emptyCreate')))
            : null,
          customItems.map((preset) => {
            const meta = stateById.get(preset.id)
            return h(PresetItem, {
              key: preset.id, api, preset,
              name: presetLabel(preset, api.resolveText),
              badges: chips(chipsFor(preset, meta)),
            })
          })))
    }

    function RowActions({ api, preset, row, readOnly }) {
      const t = api.t
      const state = rowState(row)
      const platform = row.disabled !== undefined && typeof row.disabled === 'object' ? platformLabel(row.disabled.__js) : ''
      return h(React.Fragment, null,
        state === 'conditional'
          ? h('span', { className: 'ps-chip ps-chip-warn', title: t('platformReadonly') }, platform || t('conditional'))
          : state === 'disabled'
            ? h('span', { className: 'ps-chip' }, t('disabledLabel'))
            : null,
        readOnly ? null : h('div', { className: 'ps-row-actions' },
          state === 'conditional'
            ? null
            : h('button', {
                type: 'button', className: 'ps-row-btn',
                onClick: () => api.toggleRow(preset.id, row.id),
              }, state === 'disabled' ? t('enable') : t('disable')),
          h('button', { type: 'button', className: 'ps-row-btn', onClick: () => api.toggleConfig(row.id) }, t('config')),
          h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', onClick: () => api.moveRow(preset.id, row.id, -1) }, '↑'),
          h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', onClick: () => api.moveRow(preset.id, row.id, 1) }, '↓'),
          h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', 'data-danger': 'true', onClick: () => api.removeRow(preset.id, row.id) }, t('remove'))))
    }

    const PROSE_KEY = /(section|prefix|suffix|prompt|instruction|instructions|description|content|text|message|template|role|persona|note)/i

    /** Short display form for a schema default. */
    function shortValue(value) {
      if (value === undefined) return '—'
      const text = JSON.stringify(value)
      return text === undefined ? String(value) : (text.length > 40 ? text.slice(0, 37) + '…' : text)
    }

    /** One row of the config reference list. */
    function ReferenceRow({ t, field }) {
      const meta = [field.type]
      if (field.required) meta.push(t('configRefRequired'))
      if (field.default !== undefined) meta.push(t('configRefDefault') + ' ' + shortValue(field.default))
      if (Array.isArray(field.values)) meta.push(field.values.map((value) => JSON.stringify(value)).join(' | '))
      if (field.min !== undefined || field.max !== undefined) {
        meta.push((field.min ?? '−∞') + ' … ' + (field.max ?? '∞'))
      }
      return h('div', { className: 'ps-ref-row', style: { '--ps-depth': field.depth } },
        h('div', { className: 'ps-ref-head' },
          h('code', { className: 'ps-ref-key' }, field.key),
          h('span', { className: 'ps-ref-meta' }, meta.join(' · '))),
        typeof field.description === 'string' && field.description.length > 0
          ? h('div', { className: 'ps-ref-desc' }, field.description)
          : null)
    }

    function ConfigEditor({ api, preset, row }) {
      const t = api.t
      const [value, setValue] = React.useState(() => clone(row.config ?? {}))
      const [text, setText] = React.useState(() => JSON.stringify(row.config ?? {}, null, 2))
      const [error, setError] = React.useState('')
      const [reference, setReference] = React.useState(null)
      const [showAll, setShowAll] = React.useState(false)
      React.useEffect(() => {
        setValue(clone(row.config ?? {}))
        setText(JSON.stringify(row.config ?? {}, null, 2))
        setError('')
      }, [row.id])
      React.useEffect(() => {
        let alive = true
        setReference(null)
        api.loadRowReference(row).then((body) => {
          if (alive) setReference(body)
        }).catch(() => {
          if (alive) setReference({ ok: false })
        })
        return () => { alive = false }
      }, [row.id, row.name])
      const docs = new Map()
      for (const field of reference?.fields ?? []) docs.set(field.path, field)
      const simpleKeys = Object.entries(value).filter(([, child]) =>
        typeof child === 'string' || typeof child === 'number' || typeof child === 'boolean')
      const update = (next) => {
        setValue(next)
        setText(JSON.stringify(next, null, 2))
        setError('')
      }
      const onText = (next) => {
        setText(next)
        try {
          const parsed = JSON.parse(next)
          if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
            setValue(parsed)
            setError('')
          }
        } catch {
          // keep the last valid form value while the text is mid-edit
        }
      }
      const hintOf = (key) => {
        const field = docs.get(key)
        if (field === undefined || typeof field.description !== 'string' || field.description.length === 0) return null
        return h('div', { className: 'ps-config-hint' }, field.description)
      }
      return h('div', { className: 'ps-subpanel ps-config-editor' },
        simpleKeys.length > 0
          ? h('div', { className: 'ps-config-fields' },
              simpleKeys.map(([key, child]) => h('div', { key, className: 'ps-config-item' },
                h('label', { className: 'ps-config-field' },
                  h('span', { className: 'ps-config-key', title: key }, key),
                  typeof child === 'boolean'
                    ? h('input', {
                        type: 'checkbox',
                        checked: child,
                        onChange: (event) => update({ ...value, [key]: event.target.checked }),
                      })
                    : typeof child === 'string' && (child.includes('\n') || child.length > 80 || PROSE_KEY.test(key))
                      ? h('textarea', {
                          className: 'ps-textarea',
                          value: child,
                          onChange: (event) => update({ ...value, [key]: event.target.value }),
                        })
                      : h('input', {
                          className: 'ps-input',
                          type: typeof child === 'number' ? 'number' : 'text',
                          value: String(child),
                          onChange: (event) => update({
                            ...value,
                            [key]: typeof child === 'number' ? Number(event.target.value) : event.target.value,
                          }),
                        })),
                hintOf(key))))
          : null,
        h('textarea', {
          className: 'ps-textarea',
          value: text,
          spellCheck: false,
          onChange: (event) => onText(event.target.value),
        }),
        error.length > 0 ? h('div', { className: 'ps-alert ps-alert-error' }, error) : null,
        h('div', { className: 'ps-btn-row' },
          h('button', {
            type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm',
            onClick: () => {
              try {
                const parsed = JSON.parse(text)
                if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
                  setError('config must be a JSON object')
                  return
                }
                setError('')
                api.applyRowConfig(preset.id, row.id, parsed)
              } catch (cause) {
                setError(String(cause && cause.message ? cause.message : cause))
              }
            },
          }, t('apply')),
          h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => api.resetRowConfig(preset.id, row.id) }, t('resetConfig')),
          h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.toggleConfig(row.id) }, t('cancel'))),
        reference === null
          ? null
          : reference.ok === false
            ? h('div', { className: 'ps-muted' },
                t(reference.reason === 'unreadable'
                  ? 'configRefUnreadable'
                  : reference.reason === 'not-a-plugin' ? 'configRefNotPlugin' : 'configRefNone'))
            : h('div', { className: 'ps-ref' },
                h('button', {
                  type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm ps-ref-toggle',
                  'aria-expanded': showAll,
                  onClick: () => setShowAll((current) => !current),
                }, (showAll ? '▾ ' : '▸ ') + t('configRefTitle') + ' · ' + t('configRefCount', { count: reference.fields.length })),
                h('div', { className: 'ps-ref-intro' }, t('configRefIntro')),
                showAll
                  ? h('div', { className: 'ps-ref-list' },
                      reference.fields.map((field) => h(ReferenceRow, { key: field.path, t, field })))
                  : null))
    }

    function RowView({ api, preset, row, depth, readOnly }) {
      const t = api.t
      if (isGroup(row)) {
        const open = api.collapsed[row.id] !== true
        return h('div', { className: 'ps-group', style: { '--ps-depth': depth } },
          h('div', { className: 'ps-row ps-group-head' },
            h('button', {
              type: 'button', className: 'ps-row-toggle',
              'aria-expanded': open,
              'aria-label': (open ? t('collapseSection') : t('expandSection')) + ' ' + row.id,
              onClick: () => api.toggleCollapsed(row.id),
            }, open ? '▾' : '▸'),
            h('code', { className: 'ps-row-id' }, row.id),
            h('span', { className: 'ps-chip' }, 'cordis:group'),
            row.isolate !== undefined && row.isolate !== null && Object.keys(row.isolate).length > 0
              ? h('span', { className: 'ps-chip' }, 'isolate: ' + Object.keys(row.isolate).join(','))
              : null,
            !readOnly && api.selectedGroupId === row.id ? h('span', { className: 'ps-chip ps-chip-info' }, t('targetGroup', { id: row.id })) : null,
            h('span', { className: 'ps-grow' }),
            readOnly ? null : h('div', { className: 'ps-row-actions' },
              h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', onClick: () => api.selectGroup(api.selectedGroupId === row.id ? null : row.id) }, '◎'),
              h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', onClick: () => api.toggleIsolateEditor(row.id) }, 'isolate'),
              h('button', { type: 'button', className: 'ps-row-btn ps-row-extra', 'data-danger': 'true', onClick: () => api.removeGroup(preset.id, row.id) }, t('removeGroup')))),
          !readOnly && api.isolateEditorId === row.id
            ? h(IsolateEditor, { api, preset, row })
            : null,
          open
            ? row.config.length === 0
              ? h('div', { className: 'ps-group-empty' }, t('groupEmpty'))
              : h('div', { className: 'ps-group-children' },
                  row.config.map((child) => h(RowView, { key: child.id, api, preset, row: child, depth: depth + 1, readOnly })))
            : null)
      }
      const state = rowState(row)
      const offBundle = typeof row.name === 'string' && api.inactiveModules?.has(row.name) === true
      return h('div', { className: 'ps-row-wrap', style: { '--ps-depth': depth } },
        h('div', { className: 'ps-row' + (offBundle ? ' ps-row-warn' : ''), 'data-state': state },
          h('span', { className: 'ps-state-dot', 'data-state': state }),
          h('code', { className: 'ps-row-id' }, row.id),
          h('code', { className: 'ps-row-mod' }, row.name),
          offBundle ? h('span', { className: 'ps-chip ps-chip-warn' }, t('inactiveBadge')) : null,
          h('span', { className: 'ps-grow' }),
          h(RowActions, { api, preset, row, readOnly })),
        !readOnly && api.configEditorId === row.id
          ? h(ConfigEditor, { api, preset, row })
          : null)
    }

    function IsolateEditor({ api, preset, row }) {
      const t = api.t
      const [text, setText] = React.useState(() => JSON.stringify(row.isolate ?? {}, null, 2))
      const [error, setError] = React.useState('')
      return h('div', { className: 'ps-subpanel' },
        h('div', { className: 'ps-subpanel-hint' }, t('isolateHint')),
        h('textarea', { className: 'ps-textarea', value: text, spellCheck: false, onChange: (event) => setText(event.target.value) }),
        error.length > 0 ? h('div', { className: 'ps-alert ps-alert-error' }, error) : null,
        h('div', { className: 'ps-btn-row' },
          h('button', {
            type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm',
            onClick: () => {
              try {
                const value = JSON.parse(text)
                if (value === null || typeof value !== 'object' || Array.isArray(value)) {
                  setError('isolate must be a JSON object')
                  return
                }
                api.applyIsolate(preset.id, row.id, value)
              } catch (cause) {
                setError(String(cause && cause.message ? cause.message : cause))
              }
            },
          }, t('apply')),
          h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.toggleIsolateEditor(null) }, t('cancel'))))
    }

    function PackageView({ api, preset }) {
      const t = api.t
      const [collapsed, setCollapsed] = React.useState({})
      const groups = new Map()
      walkRows(preset.plugins, (row) => {
        if (isGroup(row)) return
        const name = packageNameOf(row.name)
        if (!groups.has(name)) groups.set(name, [])
        groups.get(name).push(row)
      })
      if (groups.size === 0) return h('div', { className: 'ps-empty' }, t('noRows'))
      return h('div', { className: 'ps-view-stack' },
        [...groups.entries()].map(([name, rows]) => {
          const open = collapsed[name] !== true
          return h('div', { key: name, className: 'ps-view-group' },
            h('div', { className: 'ps-view-group-head' },
              h('button', {
                type: 'button', className: 'ps-row-toggle', 'aria-expanded': open,
                'aria-label': (open ? t('collapseSection') : t('expandSection')) + ' ' + name,
                onClick: () => setCollapsed({ ...collapsed, [name]: open }),
              }, open ? '▾' : '▸'),
              h('span', { className: 'ps-view-group-name' }, name),
              h('span', { className: 'ps-chip' }, rows.length + ' ' + t('rows'))),
            open
              ? h('div', { className: 'ps-view-group-rows' },
                  rows.map((row) => h('div', { key: row.id, className: 'ps-row', 'data-state': rowState(row) },
                    h('span', { className: 'ps-state-dot', 'data-state': rowState(row) }),
                    h('code', { className: 'ps-row-id' }, row.id),
                    h('span', { className: 'ps-grow' }),
                    h(RowActions, { api, preset, row, readOnly: true }))))
              : null)
        }))
    }

    function YAMLView({ api, preset }) {
      const t = api.t
      const [text, setText] = React.useState('')
      const [error, setError] = React.useState('')
      const [copied, setCopied] = React.useState(false)
      const saved = (api.state?.presets ?? []).find((item) => item.id === preset.id)
      const managed = Array.isArray(preset.plugins) && preset.editable !== false
      const persisted = saved !== undefined
      const rowId = typeof saved?.rowId === 'string' ? saved.rowId : (typeof preset.rowId === 'string' ? preset.rowId : undefined)
      const normalized = (value) => JSON.stringify({
        name: value?.name ?? '',
        description: value?.description ?? '',
        order: typeof value?.order === 'number' ? value.order : undefined,
        plugins: Array.isArray(value?.plugins) ? value.plugins : [],
      })
      const changed = persisted && normalized(preset) !== normalized(saved)
      const draft = managed && (!persisted || changed)
      React.useEffect(() => {
        let alive = true
        setText('')
        setError('')
        const request = managed
          ? requestJson('/yaml-preview', { method: 'POST', body: JSON.stringify({ preset, rowId }) })
          : requestJson('/yaml?id=' + encodeURIComponent(preset.id))
        request
          .then((body) => { if (alive) setText(body.yaml ?? '') })
          .catch((cause) => { if (alive) setError(String(cause.message ?? cause)) })
        return () => { alive = false }
      }, [preset.id, preset.plugins, managed, rowId])
      return h('div', { className: 'ps-yaml-view' },
        h('div', { className: 'ps-toolbar' },
          h('button', {
            type: 'button', className: 'ps-btn ps-btn-sm', disabled: text.length === 0,
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(text)
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              } catch {
                setError('clipboard unavailable')
              }
            },
          }, copied ? t('copied') : t('copyYaml')),
          draft ? h('span', { className: 'ps-chip ps-chip-warn' }, t('yamlDraft')) : null),
        error.length > 0 ? h('div', { className: 'ps-alert ps-alert-error' }, t('yamlFailed') + ': ' + error) : null,
        text.length > 0 ? h('pre', { className: 'ps-yaml' }, text) : h('div', { className: 'ps-empty' }, t('loading')))
    }

    function Drawer({ api }) {
      const t = api.t
      const [query, setQuery] = React.useState('')
      const [showActive, setShowActive] = React.useState(false)
      const packages = api.state?.packages ?? []
      const declared = React.useMemo(() => {
        const names = new Set()
        const preset = api.selected
        if (preset !== null && Array.isArray(preset.plugins)) walkRows(preset.plugins, (row) => { if (typeof row.name === 'string') names.add(row.name) })
        return names
      }, [api.selected])
      const ordered = React.useMemo(() => {
        const needle = query.trim().toLowerCase()
        const matches = needle.length === 0 ? packages : packages.filter((pkg) => pkg.name.toLowerCase().includes(needle)
          || String(pkg.title ?? '').toLowerCase().includes(needle)
          || String(pkg.description ?? '').toLowerCase().includes(needle)
          || Object.values(pkg.titles ?? {}).some((text) => String(text).toLowerCase().includes(needle))
          || Object.values(pkg.descriptions ?? {}).some((text) => String(text).toLowerCase().includes(needle))
          || pkg.rows.some((row) => String(row.id).toLowerCase().includes(needle)
            || String(row.moduleName).toLowerCase().includes(needle)))
        return [...matches].sort((left, right) => {
          if (left.official !== right.official) return left.official ? 1 : -1
          return String(left.title || left.name).localeCompare(String(right.title || right.name), 'zh')
        })
      }, [packages, query])
      const listed = ordered.map((pkg) => ({ pkg, rows: pkg.rows.filter((row) => !declared.has(row.moduleName)) }))
      const activeListed = listed.map((entry) => ({ pkg: entry.pkg, rows: entry.rows.filter((row) => row.bundleActive !== false) }))
        .filter((entry) => entry.rows.length > 0)
      const inactiveListed = listed.map((entry) => ({ pkg: entry.pkg, rows: entry.rows.filter((row) => row.bundleActive === false) }))
        .filter((entry) => entry.rows.length > 0)
      const usable = activeListed.filter((entry) => entry.rows.some(isCollectableRow))
      const inactiveUsable = inactiveListed.filter((entry) => entry.rows.some(isCollectableRow))
      const hostManaged = activeListed.filter((entry) => entry.rows.length > 0
        && entry.rows.every((row) => row.enabled || row.disabled?.kind === 'expression'))
      const thirdUsable = usable.filter((entry) => entry.pkg.official !== true)
      const officialUsable = usable.filter((entry) => entry.pkg.official === true)
      const officialHost = hostManaged.filter((entry) => entry.pkg.official === true)
      const thirdInactive = inactiveUsable.filter((entry) => entry.pkg.official !== true)
      const officialInactive = inactiveUsable.filter((entry) => entry.pkg.official === true)
      // A package whose every row is declared is not gone: it sits in the preset.
      // Keeping it visible with a "collected" label answers the question the
      // drawer used to raise by silently hiding it ("why can't I add this?").
      const collectedListed = packages.filter((pkg) => pkg.rows.length > 0
        && pkg.rows.every((row) => declared.has(row.moduleName)))
      const empty = usable.length === 0 && officialHost.length === 0 && inactiveUsable.length === 0
        && collectedListed.length === 0
      const activeOpen = showActive || query.trim().length > 0
      const sectionHead = (label, count, helpTitle, helpText) => h('div', { className: 'ps-section-head' },
        h('span', { className: 'ps-section-title' }, label + ' · ' + count),
        h(Help, { api, title: helpTitle, text: helpText }))
      return h('div', { className: 'ps-drawer' },
        h('div', { className: 'ps-drawer-head' },
          h('div', { className: 'ps-drawer-title-row' },
            h('span', { className: 'ps-drawer-title' }, t('packages')),
            h('span', { className: 'ps-chip' }, packages.length),
            h('span', { className: 'ps-grow' }),
            h(Help, { api, title: t('designHelp'), text: t('designRows') })),
          h('div', { className: 'ps-search-wrap' },
            h(Icon, { name: 'search', size: 14 }),
            h('input', {
              className: 'ps-input ps-search', value: query,
              placeholder: t('searchPackages'), 'aria-label': t('helpSearch'),
              onChange: (event) => setQuery(event.target.value),
            })),
          declared.size > 0
            ? h('div', { className: 'ps-drawer-hint' }, t('filteredHint'))
            : null),
        h('div', { className: 'ps-scroll ps-drawer-list', 'data-ps-scroll': 'drawer' },
          empty
            ? h('div', { className: 'ps-empty' },
                h(Icon, { name: 'package', size: 26 }),
                t('emptyPackages'))
            : h(React.Fragment, null,
                thirdUsable.length > 0
                  ? h('div', { className: 'ps-drawer-section' },
                      sectionHead(t('thirdPartyCollectable'), thirdUsable.length, t('thirdPartyCollectable'), t('helpCollect')),
                      thirdUsable.map((entry) => h(PackageCard, { key: 'active:' + entry.pkg.name, api, pkg: entry.pkg, rows: entry.rows })))
                  : null,
                officialUsable.length > 0
                  ? h('div', { className: 'ps-drawer-section' },
                      sectionHead(t('officialCollectable'), officialUsable.length, t('officialCollectable'), t('helpCollect')),
                      officialUsable.map((entry) => h(PackageCard, { key: 'active:' + entry.pkg.name, api, pkg: entry.pkg, rows: entry.rows })))
                  : null,
                inactiveUsable.length > 0
                  ? h(React.Fragment, null,
                      h('div', { className: 'ps-inactive-banner' },
                        h('span', { className: 'ps-grow' }, t('inactiveBanner')),
                        h(Help, { api, title: t('inactiveTag'), text: t('inactiveHint') })),
                      thirdInactive.length > 0
                        ? h('div', { className: 'ps-drawer-section' },
                            sectionHead(t('thirdPartyInactive'), thirdInactive.length, t('thirdPartyInactive'), t('inactiveHint')),
                            thirdInactive.map((entry) => h(PackageCard, { key: 'inactive:' + entry.pkg.name, api, pkg: entry.pkg, rows: entry.rows })))
                        : null,
                      officialInactive.length > 0
                        ? h('div', { className: 'ps-drawer-section' },
                            sectionHead(t('officialInactive'), officialInactive.length, t('officialInactive'), t('inactiveHint')),
                            officialInactive.map((entry) => h(PackageCard, { key: 'inactive:' + entry.pkg.name, api, pkg: entry.pkg, rows: entry.rows })))
                        : null)
                  : null,
                officialHost.length > 0
                  ? h('div', { className: 'ps-drawer-section' },
                      h('div', { className: 'ps-section-head' },
                        h('button', {
                          type: 'button', className: 'ps-section-title ps-section-toggle',
                          'aria-expanded': activeOpen,
                          onClick: () => setShowActive(!showActive),
                        }, (activeOpen ? '▾ ' : '▸ ') + t('hostActiveSection') + ' · ' + officialHost.length),
                        h(Help, { api, title: t('hostActiveSection'), text: t('hostActiveHint') })),
                      activeOpen ? officialHost.map((entry) => h(PackageCard, { key: 'host:' + entry.pkg.name, api, pkg: entry.pkg, rows: entry.rows })) : null)
                  : null,
                collectedListed.length > 0
                  ? h('div', { className: 'ps-drawer-section' },
                      sectionHead(t('collectedSection'), collectedListed.length, t('collectedSection'), t('collectedHint')),
                      collectedListed.map((pkg) => h('div', { key: 'collected:' + pkg.name, className: 'ps-card ps-package ps-package-collected' },
                        h('div', { className: 'ps-package-head' },
                          h('div', { className: 'ps-pkg-body' },
                            h('span', { className: 'ps-package-title' }, api.resolveText(pkg.titles) ?? pkg.title ?? pkg.name),
                            h('code', { className: 'ps-package-module' }, pkg.name)),
                          h('div', { className: 'ps-package-tags' },
                            h('span', { className: 'ps-chip' }, t('collectedSection')))))))
                  : null)))
    }

    function PackageCard({ api, pkg, rows }) {
      const t = api.t
      const [open, setOpen] = React.useState(false)
      const collectable = rows.filter(isCollectableRow)
      const mixed = collectable.length > 0 && collectable.length < rows.length
      const inactive = rows.some((row) => row.bundleActive === false)
      const title = api.resolveText(pkg.titles) ?? pkg.title ?? pkg.name
      const description = api.resolveText(pkg.descriptions) ?? pkg.description ?? ''
      const displayName = title && title !== pkg.name ? title : pkg.name
      return h('div', { className: 'ps-card ps-package' },
        h('div', { className: 'ps-package-head' },
          h('div', { className: 'ps-pkg-body' },
            h('span', { className: 'ps-package-title', title: pkg.name }, termNodes(displayName)),
            displayName !== pkg.name ? h('div', { className: 'ps-package-module', title: pkg.name }, pkg.name) : null),
          h('div', { className: 'ps-package-tags' },
            h('span', { className: pkg.official ? 'ps-chip' : 'ps-chip ps-chip-warn' }, pkg.official ? t('officialTag') : t('thirdParty')),
            inactive ? h('span', { className: 'ps-chip ps-chip-warn', title: t('inactiveHint') }, t('inactiveTag')) : null,
            pkg.presetOnly === true ? h('span', { className: 'ps-chip', title: t('presetOnlyHint') }, t('presetOnly')) : null,
            collectable.length === 0
              ? rows.some((row) => row.enabled)
                ? h('span', { className: 'ps-chip', title: t('hostActiveHint') }, t('hostActive'))
                : h('span', { className: 'ps-chip ps-chip-warn', title: t('conditionalHint') }, t('conditionalRow'))
              : null)),
        description.length > 0 ? h('div', { className: 'ps-package-desc', title: description }, termNodes(description)) : null,
        h('div', { className: 'ps-package-foot' },
          h('span', { className: 'ps-package-meta' }, rows.length + ' ' + t('rows') + (collectable.length > 0 ? ' · ' + collectable.length + ' ' + t('collectableSection') : '')),
          h('div', { className: 'ps-package-actions' },
            collectable.length === 0
              ? h('span', { className: 'ps-muted' }, inactive ? t('inactiveCollectNone') : t('collectNone'))
              : h('button', {
                  type: 'button', className: 'ps-btn ps-btn-sm ps-package-collect',
                  onClick: () => api.collectPackage(pkg, collectable),
                }, h(Icon, { name: 'plus', size: 12 }), mixed ? t('collectUsable') : t('collect')),
            h('button', {
              type: 'button', className: 'ps-icon-btn ps-icon-btn-sm ps-package-toggle',
              'aria-expanded': open,
              'aria-label': open ? t('collapseSection') : t('expandSection'),
              title: open ? t('collapseSection') : t('expandSection'),
              onClick: () => setOpen(!open),
            }, open ? '▾' : '▸'))),
        open
          ? h('div', { className: 'ps-package-rows' },
              rows.map((row) => h('div', { key: row.id + ':' + row.moduleName, className: 'ps-package-row' },
                h('code', { className: 'ps-package-row-id' }, row.id || row.moduleName),
                row.enabled ? h('span', { className: 'ps-chip' }, t('hostActive')) : null,
                row.bundleActive === false && row.bundleEnabled !== undefined
                  ? h('span', { className: row.bundleEnabled ? 'ps-chip ps-chip-warn' : 'ps-chip', title: row.bundleName ? row.bundleName : t('inactiveHint') }, row.bundleEnabled ? t('bundleEnabledTag') : t('bundleDisabledTag'))
                  : null,
                row.disabled?.kind === 'platform' ? h('span', { className: 'ps-chip ps-chip-warn' }, row.disabled.label) : null,
                row.disabled?.kind === 'expression' ? h('span', { className: 'ps-chip ps-chip-warn', title: t('conditionalHint') }, t('conditional')) : null,
                isCollectableRow(row) ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.collectPackage(pkg, [row]) }, t('collectRow')) : null)))
          : null)
    }

    function AddRowView({ api, preset }) {
      const t = api.t
      const [name, setName] = React.useState('')
      const [id, setId] = React.useState('')
      const [config, setConfig] = React.useState('')
      const [error, setError] = React.useState('')
      const fillPersona = () => {
        setName('@deepseek-ai/dsh-persona')
        setId('persona')
        setConfig(JSON.stringify({ prefix: '' }, null, 2))
        setError('')
      }
      const submit = () => {
        if (name.trim().length === 0) {
          setError(t('moduleRequired'))
          return
        }
        let parsed
        if (config.trim().length > 0) {
          try {
            parsed = JSON.parse(config)
          } catch {
            setError(t('configJsonInvalid'))
            return
          }
          if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
            setError(t('configJsonInvalid'))
            return
          }
        }
        api.addRow(preset.id, { name: name.trim(), id: id.trim(), config: parsed })
      }
      return h('div', { className: 'ps-subpanel' },
        h('div', { className: 'ps-subpanel-title' }, t('addRow')),
        h('div', { className: 'ps-subpanel-hint' }, t('addRowHint')),
        h('div', { className: 'ps-field-row' },
          h('input', {
            className: 'ps-input', style: { flex: '1 1 220px' },
            value: name,
            placeholder: t('moduleNamePlaceholder'),
            onChange: (event) => setName(event.target.value),
          }),
          h('input', {
            className: 'ps-input', style: { flex: '0 1 150px' },
            value: id,
            placeholder: t('rowIdPlaceholder'),
            onChange: (event) => setId(event.target.value),
          })),
        h('textarea', {
          className: 'ps-textarea',
          value: config,
          placeholder: t('configJsonPlaceholder'),
          spellCheck: false,
          onChange: (event) => setConfig(event.target.value),
        }),
        error.length > 0 ? h('div', { className: 'ps-alert ps-alert-error' }, error) : null,
        h('div', { className: 'ps-btn-row' },
          h('button', { type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm', onClick: submit }, t('addRowConfirm')),
          h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: fillPersona }, t('personaTemplate')),
          h('span', { className: 'ps-grow' }),
          h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.setAddRowOpen(false) }, t('cancel'))))
    }

    function PresetIdField({ api, preset }) {
      const t = api.t
      const [text, setText] = React.useState(preset.id)
      const [error, setError] = React.useState('')
      React.useEffect(() => {
        setText(preset.id)
        setError('')
      }, [preset.id])
      const commit = () => {
        const next = text.trim()
        if (next === preset.id) {
          setError('')
          return
        }
        const problem = api.renamePreset(preset.id, next)
        setError(problem ?? '')
      }
      return h('span', { className: 'ps-meta-field' },
        h('span', { className: 'ps-meta-label' }, t('presetId')),
        h(Help, { api, title: t('presetId'), text: t('helpId') }),
        h('input', {
          className: 'ps-meta-input ps-code',
          value: text,
          spellCheck: false,
          'aria-label': t('presetId'),
          onChange: (event) => {
            setText(event.target.value)
            setError('')
          },
          onBlur: commit,
          onKeyDown: (event) => {
            if (event.key === 'Enter') commit()
          },
        }),
        error.length > 0 ? h('span', { className: 'ps-chip ps-chip-error' }, error) : null)
    }

    function SaveBar({ api }) {
      const t = api.t
      const dirty = api.dirty
      return h('div', { className: 'ps-savebar' },
        h('span', { className: 'ps-state-dot', 'data-state': dirty ? 'warn' : 'enabled' }),
        h('span', { className: 'ps-save-status' }, dirty ? t('unsaved') : t('saved')),
        h(Help, { api, title: t('save'), text: t('saveCheckHint') }),
        h('span', { className: 'ps-grow' }),
        h('button', { type: 'button', className: 'ps-btn ps-btn-sm', disabled: !dirty || api.saving, onClick: () => api.discard() }, t('discard')),
        h('button', { type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm', disabled: !dirty || api.saving, onClick: () => api.save() }, api.saving ? t('saving') : t('save')))
    }

    function Editor({ api }) {
      const t = api.t
      const preset = api.selected
      if (preset === null) {
        return h('div', { className: 'ps-empty ps-editor-empty' },
          h('div', null, t('emptyComposition')),
          h('button', { type: 'button', className: 'ps-btn ps-btn-primary', onClick: () => api.createBlank() }, t('emptyCreate')))
      }
      const kind = preset.kind ?? 'created'
      const locked = preset.locked === true
      const disabled = preset.disabled === true
      const runtimeOnly = preset.editable === false
      const editable = !locked && !disabled && !runtimeOnly
      const overridden = preset.overridden === true
      const action = disabled
        ? { label: t('enable'), run: () => api.enablePreset(preset.id) }
        : overridden
          ? { label: t('revert'), run: () => api.deletePreset(preset.id, 'revert') }
          : kind === 'created'
            ? { label: t('deletePreset'), run: () => api.deletePreset(preset.id, 'delete') }
            : { label: t('disablePreset'), run: () => api.deletePreset(preset.id, 'disable') }
      const sourceHint = preset.disabled === true
        ? t('enableHint')
        : runtimeOnly
          ? t('runtimeReadonly')
          : locked
            ? t('lockedHint')
            : kind === 'builtin'
              ? t('builtinEditableHint')
              : kind === 'plugin'
                ? t('overrideHint')
                : null
      const inactive = api.inactiveUsage(preset)
      const inactiveBundles = [...new Set(inactive.map((item) => item.bundle).filter((name) => name.length > 0))]
      const rootConflicts = api.rootRegistryConflicts(preset)
      return h('div', { className: 'ps-editor' },
        h('header', { className: 'ps-editor-head' },
          editable
            ? h('input', {
                className: 'ps-name-input', value: preset.name ?? '',
                placeholder: kind === 'builtin' ? presetLabel(preset, api.resolveText) : t('name'),
                'aria-label': t('name'),
                onChange: (event) => api.updatePreset(preset.id, { name: event.target.value }),
              })
            : h('h2', { className: 'ps-editor-title' }, presetLabel(preset, api.resolveText)),
          h('div', { className: 'ps-meta-row' },
            api.canRenamePreset(preset.id)
              ? h(PresetIdField, { api, preset })
              : h('code', { className: 'ps-meta-code' }, preset.id),
            h('span', { className: 'ps-chip' }, kind === 'builtin' ? t('builtinTag') : kind === 'plugin' ? t('pluginTag') : t('createdTag')),
            overridden ? h('span', { className: 'ps-chip' }, t('overriddenTag')) : null,
            disabled ? h('span', { className: 'ps-chip ps-chip-warn' }, t('disablePreset')) : null,
            locked ? h('span', { className: 'ps-chip ps-chip-warn' }, t('locked')) : null,
            preset.conflict !== undefined ? h('span', { className: 'ps-chip ps-chip-warn' }, t('conflictId')) : null,
            preset.broken ? h('span', { className: 'ps-chip ps-chip-warn' }, t('broken')) : null,
            h('span', { className: 'ps-grow' }),
            editable
              ? h('label', { className: 'ps-meta-field' },
                  h('span', { className: 'ps-meta-label' }, t('order')),
                  h('input', {
                    className: 'ps-order-input', type: 'number', value: preset.order ?? '',
                    placeholder: t('order'), 'aria-label': t('order'),
                    onChange: (event) => api.updatePreset(preset.id, { order: event.target.value === '' ? undefined : Number(event.target.value) }),
                  }),
                  h(Help, { api, title: t('order'), text: t('helpOrder') }))
              : preset.order !== undefined ? h('span', { className: 'ps-meta-label' }, 'order ' + preset.order) : null,
            locked ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.setLocked(preset.id, false) }, t('unlock')) : null,
            !locked && !runtimeOnly ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.setLocked(preset.id, true) }, t('lock')) : null,
            !locked && !runtimeOnly ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm ps-meta-action', onClick: () => action.run() }, action.label) : null),
          editable
            ? h('textarea', {
                className: 'ps-desc-input', rows: 1, value: preset.description ?? '',
                placeholder: t('description'), 'aria-label': t('description'),
                onChange: (event) => api.updatePreset(preset.id, { description: event.target.value }),
              })
            : h('div', { className: 'ps-hint-row' },
                h('span', { className: 'ps-hint-text' }, sourceHint ?? t('lockedHint')),
                h(Help, { api, title: t('helpPresetKinds'), text: sourceHint ?? t('lockedHint') })),
          !editable && typeof preset.description === 'string' && preset.description.length > 0
            ? h('div', { className: 'ps-muted' }, preset.description)
            : null,
          editable && sourceHint !== null
            ? h('div', { className: 'ps-hint-row' },
                h('span', { className: 'ps-hint-text' }, sourceHint),
                h(Help, { api, title: t('helpPresetKinds'), text: sourceHint }))
            : null,
          preset.conflict !== undefined
            ? h('div', { className: 'ps-alert ps-alert-error' },
                h('div', { className: 'ps-alert-body' },
                  h('div', { className: 'ps-alert-title' }, t('conflictId') + ': ' + t('conflictIdHint')),
                  h('div', { className: 'ps-alert-text' }, (preset.conflict.rowIds ?? []).join(', '))),
                h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => api.renameForConflict(preset.id) }, t('renameConflict')))
            : null),
        editable ? h(SaveBar, { api }) : null,
        rootConflicts.length > 0
          ? h('div', { className: 'ps-alert ps-alert-error' },
              h('div', { className: 'ps-alert-body' },
                h('div', { className: 'ps-alert-title' }, t('rootConflictWarning', { count: rootConflicts.length })),
                rootConflicts.map((item) => h('div', { key: item.id + '|' + item.name, className: 'ps-alert-line' },
                  h('code', { className: 'ps-alert-code' }, item.id || '—'),
                  h('code', { className: 'ps-alert-code' }, item.name)))),
              h(Help, { api, title: t('rootConflictShort'), text: t('rootConflictHint') }))
          : null,
        inactive.length > 0
          ? h('div', { className: 'ps-alert ps-alert-warn' },
              h('div', { className: 'ps-alert-body' },
                h('div', { className: 'ps-alert-title' }, t('inactiveWarning', { count: inactive.length, bundles: inactiveBundles.join(', ') })),
                inactive.map((item) => h('div', { key: item.moduleName, className: 'ps-alert-line' },
                  h('code', { className: 'ps-alert-code' }, item.moduleName),
                  h('span', { className: 'ps-alert-code' }, '· ' + item.bundle)))),
              h(Help, { api, title: t('inactiveTag'), text: t('inactiveHint') }))
          : null,
        preset.broken
          ? h('div', { className: 'ps-alert ps-alert-error' },
              h('div', { className: 'ps-alert-body' },
                h('div', { className: 'ps-alert-title' }, t('broken') + ': ' + preset.broken),
                h('div', { className: 'ps-alert-text' }, t('brokenHint'))))
          : null,
        api.notice !== null ? h('div', { className: 'ps-alert', role: 'status' }, api.notice) : null,
        h('div', { className: 'ps-editor-toolbar' },
          h('div', { className: 'ps-tabs' },
            h('button', { type: 'button', className: 'ps-tab', 'data-active': api.tab === 'compose', onClick: () => api.setTab('compose') }, t('composition')),
            h('button', { type: 'button', className: 'ps-tab', 'data-active': api.tab === 'yaml', onClick: () => api.setTab('yaml') }, t('yaml'))),
          h('div', { className: 'ps-toolbar-right' },
            api.tab === 'compose' && Array.isArray(preset.plugins)
              ? h('div', { className: 'ps-seg ps-seg-sm' },
                  h('button', { type: 'button', 'data-active': api.view === 'structure', onClick: () => api.setView('structure') }, t('viewStructure')),
                  h('button', { type: 'button', 'data-active': api.view === 'package', onClick: () => api.setView('package') }, t('viewPackage')))
              : null,
            api.tab === 'compose' && editable
              ? h('span', { className: 'ps-target-hint', title: api.selectedGroupId === null ? t('targetRoot') : t('targetGroup', { id: api.selectedGroupId }) }, api.selectedGroupId === null ? t('targetRoot') : t('targetGroup', { id: api.selectedGroupId }))
              : null,
            api.tab === 'compose' && editable
              ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', 'aria-expanded': api.addRowOpen, onClick: () => api.setAddRowOpen(!api.addRowOpen) },
                  h(Icon, { name: 'plus', size: 13 }), t('addRow'))
              : null,
            api.tab === 'compose' && editable
              ? h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => api.addGroup(preset.id) }, t('addGroup'))
              : null)),
        editable && api.tab === 'compose' && api.addRowOpen ? h(AddRowView, { api, preset }) : null,
        api.tab === 'yaml'
          ? h(YAMLView, { api, preset })
          : !Array.isArray(preset.plugins) || preset.plugins.length === 0
            ? h('div', { className: 'ps-empty' }, t('noRows'))
            : api.view === 'structure'
              ? h('div', { className: 'ps-tree' },
                  preset.plugins.map((row) => h(RowView, { key: row.id, api, preset, row, depth: 0, readOnly: !editable })))
              : h(PackageView, { api, preset }),
        editable && api.warnings.length > 0
          ? h('div', { className: 'ps-alert ps-alert-warn' },
              h('div', { className: 'ps-alert-body' },
                h('div', { className: 'ps-alert-title' }, t('warnings') + ' · ' + api.warnings.length),
                api.warnings.map((warning, index) => h('div', { key: index, className: 'ps-alert-text' }, '• ' + warning))))
          : null)
    }

    function SimplePage({ api }) {
      const t = api.t
      const remembered = React.useMemo(() => readMemory(), [])
      const rememberedSimple = memoryObject(remembered.simple)
      const initialManaged = api.selected !== null && api.selected !== undefined
        ? api.selected.id
        : (api.draft.find((preset) => preset.locked !== true)?.id ?? null)
      const [workingId, setWorkingId] = React.useState(() => memoryText(rememberedSimple.workingId) ?? initialManaged)
      const [baseId, setBaseId] = React.useState(() => memoryText(rememberedSimple.baseId) ?? (initialManaged ?? api.selectedId ?? api.presetChoices[0]?.id ?? null))
      const [notice, setNotice] = React.useState(null)
      const [copying, setCopying] = React.useState(false)
      const [idText, setIdText] = React.useState(initialManaged ?? '')
      const [idError, setIdError] = React.useState(null)

      React.useEffect(() => {
        if (workingId === null) return
        const exists = api.localPreset(workingId) !== null || (api.state?.presets ?? []).some((preset) => preset.id === workingId)
        if (!exists) setWorkingId(null)
      }, [workingId, api.draft])

      // Any preset can be edited here; a built-in or plugin-declared one turns
      // into an override row on save, exactly like a created one.
      const working = workingId === null
        ? null
        : (api.localPreset(workingId) ?? (api.state?.presets ?? []).find((preset) => preset.id === workingId) ?? null)
      const base = baseId === null ? null : (api.localPreset(baseId) ?? (api.state?.presets ?? []).find((preset) => preset.id === baseId) ?? null)
      const persona = working === null ? null : (findPersonaRow(working.plugins) ?? null)
      const locked = working?.locked === true
      const editable = working !== null && !locked && working.editable !== false && working.disabled !== true
      const canEditId = working !== null && !locked && api.canRenamePreset(working.id)
      const idPending = canEditId && idText.trim() !== '' && idText.trim() !== working.id

      React.useEffect(() => {
        if (working === null) return
        setIdText(working.id)
        setIdError(null)
      }, [working?.id])

      React.useEffect(() => {
        if (base !== null || api.presetChoices.length === 0) return
        const next = api.draft.find((preset) => preset.locked !== true)?.id ?? api.presetChoices[0].id
        setBaseId(next)
        setWorkingId(api.localPreset(next) !== null ? next : null)
      }, [base, api.presetChoices, api.draft])

      React.useEffect(() => {
        writeMemory({ simple: { workingId, baseId } })
      }, [workingId, baseId])

      const pick = (id) => {
        setNotice(null)
        setBaseId(id)
        const exists = api.localPreset(id) !== null || (api.state?.presets ?? []).some((preset) => preset.id === id)
        setWorkingId(exists ? id : null)
      }
      const copyAndEdit = async () => {
        if (base === null) return
        setCopying(true)
        setNotice(null)
        try {
          const id = await api.simpleCopy(base)
          if (id !== null) {
            setWorkingId(id)
            setBaseId(id)
          } else {
            setNotice(t('simpleCopyFailed'))
          }
        } finally {
          setCopying(false)
        }
      }
      const applyId = (raw) => {
        if (working === null || !canEditId) return true
        const next = String(raw ?? '').trim()
        if (next === '') return true
        if (!/^[a-z0-9][a-z0-9-]*$/.test(next)) {
          setIdError(t('simpleIdInvalid'))
          return false
        }
        if (next === working.id) {
          setIdError(null)
          return true
        }
        const error = api.renamePreset(working.id, next)
        if (error) {
          setIdError(error)
          return false
        }
        setIdError(null)
        setIdText(next)
        setWorkingId(next)
        setBaseId(next)
        return true
      }
      const changeId = (value) => {
        if (!canEditId) return
        setIdText(value)
        setIdError(null)
        if (value !== '' && /^[a-z0-9][a-z0-9-]*$/.test(value)) applyId(value)
      }
      const blurId = () => {
        if (!canEditId) return
        const text = idText.trim()
        if (text === '') {
          setIdError(null)
          return
        }
        if (!/^[a-z0-9][a-z0-9-]*$/.test(text)) {
          setIdError(t('simpleIdInvalid'))
          return
        }
        if (text !== working.id) applyId(text)
      }
      const saveSimple = async () => {
        await api.save()
        if (idText.trim() === '' && working !== null) setIdText(working.id)
      }
      const options = api.presetChoices
      const nameCounts = new Map()
      for (const choice of options) {
        const name = String(presetLabel(choice, null))
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
      }
      const optionGroups = [
        { label: t('official'), items: options.filter((choice) => choice.kind === 'builtin') },
        { label: t('custom'), items: options.filter((choice) => choice.kind !== 'builtin') },
      ]
      const baseSelect = h('select', {
        id: 'ps-simple-base',
        className: 'ps-select ps-simple-select ps-simple-base-select',
        value: workingId ?? baseId ?? '',
        'aria-label': t('simplePickBase'),
        onChange: (event) => pick(event.target.value),
      }, optionGroups.map((group) => group.items.length === 0 ? null : h('optgroup', { key: group.label, label: group.label },
        group.items.map((choice) => h('option', { key: choice.id, value: choice.id }, presetChoiceLabel(choice, nameCounts, api.resolveText))))))

      return h('div', { className: 'ps-simple' },
        h('header', { className: 'ps-simple-head' },
          h('h2', { className: 'ps-simple-title' }, t('simpleTitle')),
          h('p', { className: 'ps-simple-intro' }, t('simpleIntro'))),
        h('section', { className: 'ps-simple-section' },
          h('div', { className: 'ps-simple-base-row' },
            h('label', { htmlFor: 'ps-simple-base', className: 'ps-simple-label' }, t('simplePickBase')),
            baseSelect),
          working === null && base !== null && base.editable === false
            ? h('div', { className: 'ps-simple-status' },
                h('span', null, t('simpleReadonly')),
                h('button', { type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm', disabled: copying, onClick: () => void copyAndEdit() }, copying ? t('loading') : t('simpleCopyEdit')))
            : null,
          working === null && base !== null && base.editable !== false && base.locked === true
            ? h('div', { className: 'ps-simple-status' }, t('simpleLocked'))
            : null,
          working !== null
            ? h('div', { className: 'ps-simple-status' },
                h('span', { className: 'ps-state-dot', 'data-state': 'enabled' }),
                h('span', null, t('simpleEditing') + ' · ' + presetLabel(working, api.resolveText)))
            : null),
        working === null
          ? (base === null ? h('div', { className: 'ps-empty' }, t('simpleEmpty')) : null)
          : h(React.Fragment, null,
              h('section', { className: 'ps-simple-section' },
                h('div', { className: 'ps-simple-block' },
                  h('label', { htmlFor: 'ps-simple-name', className: 'ps-simple-label' }, t('simpleName')),
                  h('input', {
                    id: 'ps-simple-name',
                    className: 'ps-input ps-simple-input',
                    value: String(working.name ?? ''),
                    placeholder: presetLabel(working, api.resolveText),
                    disabled: !editable,
                    onChange: (event) => api.updatePreset(working.id, { name: event.target.value }),
                  }))),
              h('section', { className: 'ps-simple-section' },
                h('div', { className: 'ps-simple-block' },
                  h('label', { htmlFor: 'ps-simple-id', className: 'ps-simple-label' }, t('simpleId')),
                  h('input', {
                    id: 'ps-simple-id',
                    className: 'ps-input ps-simple-input ps-simple-id-input',
                    value: idText,
                    placeholder: t('simpleIdPlaceholder'),
                    disabled: !canEditId,
                    spellCheck: false,
                    autoCapitalize: 'off',
                    onChange: (event) => changeId(event.target.value),
                    onBlur: blurId,
                    onKeyDown: (event) => { if (event.key === 'Enter') event.currentTarget.blur() },
                  }),
                  h('div', { className: 'ps-simple-hint' },
                    idText.trim() === '' && working !== null
                      ? t('simpleIdBlankUses', { id: working.id })
                      : t('simpleIdHint')),
                  idError !== null ? h('div', { className: 'ps-simple-error' }, idError) : null)),
              h('section', { className: 'ps-simple-section' },
                h('div', { className: 'ps-simple-block' },
                  h('label', { htmlFor: 'ps-simple-description', className: 'ps-simple-label' }, t('simpleDescription')),
                  h('input', {
                    id: 'ps-simple-description',
                    className: 'ps-input ps-simple-input',
                    value: String(working.description ?? ''),
                    placeholder: t('simpleDescriptionPlaceholder'),
                    disabled: !editable,
                    onChange: (event) => api.updatePreset(working.id, { description: event.target.value }),
                  }))),
              h('section', { className: 'ps-simple-section' },
                h('div', { className: 'ps-simple-label-row' },
                  h('label', { htmlFor: 'ps-simple-persona', className: 'ps-simple-label' }, t('simplePersona')),
                  h(Help, { api, title: t('simplePersona'), text: t('simplePersonaHint') })),
                persona !== null || editable
                  ? h(React.Fragment, null,
                      h('textarea', {
                        id: 'ps-simple-persona',
                        className: 'ps-textarea ps-simple-persona',
                        value: persona === null ? '' : String(persona.config?.prefix ?? ''),
                        placeholder: t('simplePersonaPlaceholder'),
                        disabled: !editable,
                        onChange: (event) => api.setPersona(working.id, event.target.value),
                      }),
                      persona === null
                        ? h('div', { className: 'ps-simple-hint' }, t('simplePersonaAdd'))
                        : null)
                  : h('div', { className: 'ps-muted' }, t('simpleNoPersona')),
                h('div', { className: 'ps-simple-hint' }, t('simplePersonaHint'))),
              locked ? h('div', { className: 'ps-simple-status' }, h('span', { className: 'ps-chip ps-chip-warn' }, t('simpleLocked'))) : null,
              !locked && working.kind !== 'created' && editable
                ? h('div', { className: 'ps-simple-status' }, working.kind === 'builtin' ? t('builtinEditableHint') : t('overrideHint'))
                : null,
              h('div', { className: 'ps-savebar ps-simple-savebar' },
                h('span', { className: 'ps-state-dot', 'data-state': api.dirty ? 'warn' : 'enabled' }),
                h('span', { className: 'ps-save-status' }, api.dirty ? t('unsaved') : t('saved')),
                h('span', { className: 'ps-grow' }),
                h('button', { type: 'button', className: 'ps-btn ps-btn-sm', disabled: !api.dirty || api.saving, onClick: () => api.discard() }, t('discard')),
                h('button', { type: 'button', className: 'ps-btn ps-btn-primary ps-btn-sm', disabled: !api.dirty || api.saving || idPending || idError !== null, onClick: () => void saveSimple() }, api.saving ? t('saving') : t('save'))),
              api.notice !== null ? h('div', { className: 'ps-alert', role: 'status' }, api.notice) : null,
              notice !== null ? h('div', { className: 'ps-alert', role: 'status' }, notice) : null,
              h('div', { className: 'ps-simple-foot' },
                h('span', null, t('simpleDraftNote')),
                h('span', null, t('simpleSavedElsewhere')),
                h('span', { className: 'ps-grow' }),
                h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => api.setPage('standard') }, t('simpleMore')))))
    }

    function compareStateLabel(t, state) {
      if (state === 'enabled') return t('compareEnabled')
      if (state === 'disabled') return t('compareDisabled')
      return t('compareConditional')
    }

    function compareStateColor(state) {
      if (state === 'enabled') return 'var(--ps-ok)'
      if (state === 'conditional') return 'var(--ps-warn)'
      return 'color-mix(in srgb, currentColor 32%, transparent)'
    }

    function compareStatusMeta(t, status) {
      if (status === 'only-left') return { glyph: '−', color: 'var(--ps-danger)', label: t('compareLegendLeft') }
      if (status === 'only-right') return { glyph: '+', color: 'var(--ps-ok)', label: t('compareLegendRight') }
      if (status === 'state') return { glyph: '~', color: 'var(--ps-warn)', label: t('compareLegendState') }
      if (status === 'config') return { glyph: 'Δ', color: 'var(--ps-blue)', label: t('compareLegendConfig') }
      if (status === 'path') return { glyph: '↔', color: 'currentColor', label: t('compareLegendPath') }
      return { glyph: '=', color: 'var(--ps-ok)', label: t('compareLegendSame') }
    }

    function compareCellClass(status, side) {
      if (status === 'only-left') return side === 'left' ? 'del' : 'ghost'
      if (status === 'only-right') return side === 'right' ? 'add' : 'ghost'
      if (status === 'state') return 'mod'
      if (status === 'config') return 'modconfig'
      if (status === 'path') return 'modpath'
      return ''
    }

    function formatConfigValue(value, t) {
      if (value === undefined) return t('compareGhost')
      if (value === null) return 'null'
      if (typeof value === 'string') return value.length > 240 ? value.slice(0, 240) + '…' : value
      if (typeof value === 'object') {
        const text = JSON.stringify(value)
        return text.length > 240 ? text.slice(0, 240) + '…' : text
      }
      return String(value)
    }

    function configPreviewOf(config, t) {
      if (config === null || typeof config !== 'object') return ''
      const parts = []
      for (const field of configFields(config)) {
        if (field.value !== null && typeof field.value === 'object') continue
        const text = formatConfigValue(field.value, t)
        parts.push((field.path || 'config') + ': ' + (text.length > 56 ? text.slice(0, 56) + '…' : text))
        if (parts.length >= 2) break
      }
      const joined = parts.join(' · ')
      return joined.length > 120 ? joined.slice(0, 120) + '…' : joined
    }

    function presetStatsOf(rows) {
      const leaves = flattenPresetRows(rows)
      return { rows: leaves.length, enabled: leaves.filter((leaf) => leaf.state === 'enabled').length }
    }

    function CompareCell({ t, item, side }) {
      const entry = side === 'left' ? item.left : item.right
      const className = 'ps-cmp-cell ' + compareCellClass(item.status, side)
      if (entry.present !== true) {
        return h('div', { className },
          h('div', { className: 'ps-cmp-ghost' }, t('compareGhost')))
      }
      const preview = configPreviewOf(entry.config, t)
      return h('div', { className },
        h('div', { className: 'ps-cmp-main' },
          h('span', { className: 'ps-cmp-state' + (entry.state === 'disabled' ? ' ps-cmp-state-off' : '') },
            h('span', { className: 'ps-cmp-dot', style: { background: compareStateColor(entry.state) } }),
            compareStateLabel(t, entry.state)),
          h('div', { className: 'ps-cmp-identity' },
            h('code', { className: 'ps-cmp-id' }, item.id || item.key),
            h('div', { className: 'ps-cmp-modline' },
              h('div', { className: 'ps-cmp-mod', title: item.name }, item.name),
              preview.length > 0 ? h('span', { className: 'ps-cmp-preview', title: preview }, preview) : null)),
          h('div', { className: 'ps-cmp-chips' },
            entry.path.length > 0 ? h('span', { className: 'ps-cmp-chip', title: entry.path.join(' › ') }, entry.path.join(' › ')) : null,
            entry.declared !== entry.state
              ? h('span', { className: 'ps-cmp-chip', title: t('compareInheritedHint', { declared: compareStateLabel(t, entry.declared), state: compareStateLabel(t, entry.state) }) }, t('compareInheritedChip', { state: compareStateLabel(t, entry.state) }))
              : null)))
    }

    function FieldDiffPanel({ t, fields }) {
      return h('div', { className: 'ps-cmp-fields' },
        h('div', { className: 'ps-cmp-fieldhead' },
          h('span', null, t('compareField')),
          h('span', null, 'A'),
          h('span', null, 'B')),
        fields.map((field) => h('div', { key: field.path, className: 'ps-cmp-field' },
          h('code', { className: 'ps-cmp-fieldpath' }, field.path || t('compareValueEmpty')),
          h('code', { className: 'ps-cmp-fieldval' + (field.kind === 'added' ? '' : ' del') }, formatConfigValue(field.left, t)),
          h('code', { className: 'ps-cmp-fieldval' + (field.kind === 'removed' ? '' : ' add') }, formatConfigValue(field.right, t)))))
    }

    function CompareRow({ t, item, expanded, onToggle }) {
      const meta = compareStatusMeta(t, item.status)
      const fields = item.configDiff && item.left.present && item.right.present
        ? configFieldDiff(item.left.config, item.right.config)
        : []
      const paths = fields.slice(0, 4).map((field) => field.path || t('compareValueEmpty')).join(' · ') + (fields.length > 4 ? ' …' : '')
      return h('div', { className: 'ps-cmp-row' },
        h(CompareCell, { t, item, side: 'left' }),
        h('div', { className: 'ps-cmp-gutter', style: { color: meta.color }, title: meta.label }, meta.glyph),
        h(CompareCell, { t, item, side: 'right' }),
        fields.length > 0
          ? h('button', {
              type: 'button',
              className: 'ps-cmp-diffbar',
              'aria-expanded': expanded,
              onClick: onToggle,
            },
              h('span', { className: 'ps-cmp-diffbar-tag' }, 'Δ ' + t('compareFieldsCount', { count: fields.length })),
              h('span', { className: 'ps-cmp-diffbar-paths' }, paths),
              h('span', { className: 'ps-cmp-diffbar-action' }, expanded ? t('compareCollapse') + ' ▴' : t('compareExpand') + ' ▾'))
          : null,
        expanded && fields.length > 0 ? h(FieldDiffPanel, { t, fields }) : null)
    }

    /** One package in the by-package comparison: its row delta, expandable to rows. */
    function PackageDiffRow({ t, group }) {
      const [open, setOpen] = React.useState(false)
      const chips = [
        group.onlyLeft > 0 ? h('span', { key: 'l', className: 'ps-cmp-chip' }, '−' + group.onlyLeft) : null,
        group.onlyRight > 0 ? h('span', { key: 'r', className: 'ps-cmp-chip' }, '+' + group.onlyRight) : null,
        group.state > 0 ? h('span', { key: 's', className: 'ps-cmp-chip' }, '~' + group.state) : null,
        group.config > 0 ? h('span', { key: 'c', className: 'ps-cmp-chip' }, 'Δ' + group.config) : null,
        group.path > 0 ? h('span', { key: 'p', className: 'ps-cmp-chip' }, '↕' + group.path) : null,
        group.same > 0 ? h('span', { key: 'e', className: 'ps-cmp-chip' }, '=' + group.same) : null,
      ]
      return h('div', { className: 'ps-cmp-pkg' },
        h('button', { type: 'button', className: 'ps-cmp-pkg-head', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('code', { className: 'ps-cmp-id' }, group.package || t('compareValueEmpty')),
          h('span', { className: 'ps-grow' }),
          chips,
          h('span', { className: 'ps-cmp-diffbar-action' }, open ? t('compareCollapse') + ' ▴' : t('compareExpand') + ' ▾')),
        open
          ? h('div', { className: 'ps-cmp-pkg-body' },
              group.items.map((item) => {
                const meta = compareStatusMeta(t, item.status)
                return h('div', { key: item.key, className: 'ps-cmp-pkg-row' },
                  h('span', { className: 'ps-cmp-gutter ps-cmp-pkg-glyph', style: { color: meta.color } }, meta.glyph),
                  h('code', { className: 'ps-cmp-id' }, item.id || t('compareValueEmpty')),
                  h('span', { className: 'ps-cmp-mod' }, item.name))
              }))
          : null)
    }

    function ComparePage({ api }) {
      const t = api.t
      const choices = api.presetChoices
      const preferredRight = (left) => {
        for (const id of ['ptc', 'standard', 'cordis', 'minimal']) {
          if (id !== left && choices.some((choice) => choice.id === id)) return id
        }
        return choices.find((choice) => choice.id !== left)?.id ?? left
      }
      const initialLeft = api.selectedId ?? choices[0]?.id ?? null
      const remembered = React.useMemo(() => readMemory(), [])
      const rememberedCompare = memoryObject(remembered.compare)
      const rememberedLeft = memoryText(rememberedCompare.leftId)
      const rememberedRight = memoryText(rememberedCompare.rightId)
      // A remembered pair survives only while the workbench still selects the
      // same preset; selecting another preset means this comparison is new.
      const keepPair = rememberedLeft !== null && rememberedCompare.selectedId === api.selectedId
      const [leftId, setLeftId] = React.useState(() => keepPair ? rememberedLeft : initialLeft)
      const [rightId, setRightId] = React.useState(() => rememberedRight !== null ? rememberedRight : preferredRight(initialLeft))
      const [onlyDiff, setOnlyDiff] = React.useState(() => rememberedCompare.onlyDiff === true)
      const [mode, setMode] = React.useState(() => rememberedCompare.mode === 'package' ? 'package' : 'row')
      const [expanded, setExpanded] = React.useState({})
      const [reload, setReload] = React.useState(0)
      const [remoteLeft, setRemoteLeft] = React.useState({ status: 'idle' })
      const [remoteRight, setRemoteRight] = React.useState({ status: 'idle' })

      React.useEffect(() => {
        writeMemory({ compare: { leftId, rightId, onlyDiff, mode, selectedId: api.selectedId } })
      }, [leftId, rightId, onlyDiff, mode])

      React.useEffect(() => {
        const ids = new Set(choices.map((choice) => choice.id))
        if (leftId !== null && !ids.has(leftId)) setLeftId(choices[0]?.id ?? null)
        if (rightId !== null && !ids.has(rightId)) setRightId(preferredRight(leftId))
      }, [choices, leftId, rightId])

      React.useEffect(() => { setExpanded({}) }, [leftId, rightId])

      React.useEffect(() => {
        if (leftId === null || api.localPreset(leftId) !== null) {
          setRemoteLeft({ status: 'idle' })
          return undefined
        }
        let alive = true
        setRemoteLeft({ status: 'loading' })
        api.loadPresetRows(leftId)
          .then((source) => { if (alive) setRemoteLeft({ status: 'ready', name: source.name, rows: source.rows }) })
          .catch((error) => { if (alive) setRemoteLeft({ status: 'error', error: String(error?.message ?? error) }) })
        return () => { alive = false }
      }, [leftId, api.dataVersion, reload])

      React.useEffect(() => {
        if (rightId === null || api.localPreset(rightId) !== null) {
          setRemoteRight({ status: 'idle' })
          return undefined
        }
        let alive = true
        setRemoteRight({ status: 'loading' })
        api.loadPresetRows(rightId)
          .then((source) => { if (alive) setRemoteRight({ status: 'ready', name: source.name, rows: source.rows }) })
          .catch((error) => { if (alive) setRemoteRight({ status: 'error', error: String(error?.message ?? error) }) })
        return () => { alive = false }
      }, [rightId, api.dataVersion, reload])

      const sourceOf = (id, remote) => {
        if (id === null) return { status: 'idle' }
        const local = api.localPreset(id)
        if (local !== null) {
          return { status: 'ready', rows: local.plugins, name: local.name || id, draft: api.presetDirty(local) }
        }
        return remote
      }
      const left = sourceOf(leftId, remoteLeft)
      const right = sourceOf(rightId, remoteRight)
      const compare = left.status === 'ready' && right.status === 'ready' ? diffPresetRows(left.rows, right.rows) : null
      const totalDiff = compare === null ? 0
        : compare.summary.onlyLeft + compare.summary.onlyRight + compare.summary.stateDiff + compare.summary.configDiff + compare.summary.pathDiff
      const items = compare === null ? [] : (onlyDiff ? compare.items.filter((item) => item.status !== 'same') : compare.items)
      const leftStats = left.status === 'ready' ? presetStatsOf(left.rows) : null
      const rightStats = right.status === 'ready' ? presetStatsOf(right.rows) : null
      const optionGroups = [
        { label: t('official'), items: choices.filter((choice) => choice.kind === 'builtin') },
        { label: t('custom'), items: choices.filter((choice) => choice.kind !== 'builtin') },
      ]
      const nameCounts = new Map()
      for (const choice of choices) {
        const name = String(presetLabel(choice, null))
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
      }
      const picker = (value, setValue, label) => h('select', {
        className: 'ps-input ps-select ps-cmp-select',
        value: value ?? '',
        'aria-label': label,
        onChange: (event) => setValue(event.target.value),
      }, optionGroups.map((group) => group.items.length === 0 ? null : h('optgroup', { key: group.label, label: group.label },
        group.items.map((choice) => h('option', { key: choice.id, value: choice.id }, presetChoiceLabel(choice, nameCounts, api.resolveText))))))
      const headerCell = (side, id, source, stats, setter) => h('div', { className: 'ps-cmp-headcell' },
        h('span', { className: 'ps-cmp-kicker' }, side === 'left' ? t('comparePickA') : t('comparePickB')),
        picker(id, setter, side === 'left' ? t('comparePickA') : t('comparePickB')),
        h('div', { className: 'ps-cmp-meta' },
          source.status === 'ready' && stats !== null
            ? h('span', null, t('compareRowsShort', { rows: stats.rows, enabled: stats.enabled }))
            : source.status === 'error' ? h('span', null, t('error')) : h('span', null, t('compareLoading')),
          source.draft ? h('span', { className: 'ps-chip ps-chip-warn' }, t('compareDraft')) : null))
      const swap = () => {
        setLeftId(rightId)
        setRightId(leftId)
      }
      const legend = [
        [t('compareLegendSame'), 'transparent'],
        [t('compareLegendLeft'), 'color-mix(in srgb, var(--ps-danger) 45%, transparent)'],
        [t('compareLegendRight'), 'color-mix(in srgb, var(--ps-ok) 45%, transparent)'],
        [t('compareLegendState'), 'color-mix(in srgb, var(--ps-warn) 50%, transparent)'],
        [t('compareLegendConfig'), 'color-mix(in srgb, var(--ps-blue) 50%, transparent)'],
        [t('compareLegendPath'), 'color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent)'],
      ]
      const problems = left.status === 'error' || right.status === 'error'
        ? h('div', { className: 'ps-alert ps-alert-error ps-cmp-problem' },
            t('compareLoadFailed') + ': ' + (left.status === 'error' ? left.error : right.error),
            h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => { api.clearCompareCache?.(); setReload(reload + 1) } }, t('retry')))
        : null
      return h('div', { className: 'ps-cmp' },
        h('div', { className: 'ps-cmp-head' },
          headerCell('left', leftId, left, leftStats, setLeftId),
          h('div', { className: 'ps-cmp-headcell ps-cmp-swap-cell' },
            h('button', { type: 'button', className: 'ps-icon-btn ps-cmp-swap', title: t('compareSwap'), 'aria-label': t('compareSwap'), onClick: swap }, '⇄')),
          headerCell('right', rightId, right, rightStats, setRightId)),
        h('div', { className: 'ps-cmp-toolbar' },
          h('div', { className: 'ps-seg', role: 'group' },
            [['row', t('compareModeRow')], ['package', t('compareModePackage')]].map(([key, label]) =>
              h('button', { key, type: 'button', 'data-active': mode === key, onClick: () => setMode(key) }, label))),
          h('div', { className: 'ps-cmp-legend' }, legend.map(([label, color]) => h('span', { key: label, className: 'ps-legend-item' },
            h('span', { className: 'ps-legend-swatch', style: { background: color } }), label))),
          h(Help, { api, title: t('compareFieldDiff'), text: t('compareFieldDiffHint') }),
          h('div', { className: 'ps-cmp-toolbar-meta' },
            compare !== null ? h('span', { className: 'ps-muted ps-cmp-count' }, t('compareDiffCount', { count: totalDiff })) : null,
            h('label', { className: 'ps-panel-toggle ps-cmp-onlydiff' },
              h('input', { type: 'checkbox', checked: onlyDiff, onChange: (event) => setOnlyDiff(event.target.checked) }),
              t('compareOnlyDiff')),
            h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => { api.clearCompareCache?.(); setReload(reload + 1) } }, t('refresh')))),
        leftId === rightId ? h('div', { className: 'ps-muted ps-cmp-self' }, t('compareSelf')) : null,
        problems,
        left.status === 'loading' || right.status === 'loading' || left.status === 'idle' || right.status === 'idle'
          ? h('div', { className: 'ps-empty' }, t('compareLoading'))
          : compare === null
            ? null
            : compare.items.length === 0
              ? h('div', { className: 'ps-empty' }, t('compareEmpty'))
              : items.length === 0
                ? h('div', { className: 'ps-empty' }, t('compareNoDiff'))
                : mode === 'package'
                  ? h('div', { className: 'ps-cmp-body' },
                      groupDiffByPackage(items).map((group) => h(PackageDiffRow, { key: group.package || '-', t, group })))
                  : h('div', { className: 'ps-cmp-body' },
                      items.map((item) => h(CompareRow, {
                        key: item.key,
                        t,
                        item,
                        expanded: expanded[item.key] === true,
                        onToggle: () => setExpanded({ ...expanded, [item.key]: expanded[item.key] !== true }),
                      }))))
    }

    function StudioPage({ t, resolveText }) {
      const remembered = React.useMemo(() => readMemory(), [])
      const warm = warmState
      const [state, setState] = React.useState(() => warm === null ? null : warm.body)
      const [draft, setDraft] = React.useState(() => warm === null ? [] : clone(warm.draft ?? warm.managed))
      const [saved, setSaved] = React.useState(() => warm === null ? [] : clone(warm.saved ?? warm.managed))
      const [baseRevision, setBaseRevision] = React.useState(() => warm === null ? '' : warm.revision)
      const [selectedId, setSelectedId] = React.useState(() => {
        const rememberedId = memoryText(remembered.selectedId)
        if (rememberedId !== null) return rememberedId
        const presets = warm === null ? [] : (warm.body.presets ?? [])
        return presets.find((preset) => preset.kind !== 'builtin')?.id ?? presets[0]?.id ?? null
      })
      const [view, setView] = React.useState(() => memoryOneOf(remembered.view, MEMORY_VIEWS, 'structure'))
      const [tab, setTab] = React.useState(() => memoryOneOf(remembered.tab, MEMORY_TABS, 'compose'))
      const [menuOpen, setMenuOpen] = React.useState(false)
      const [healthOpen, setHealthOpen] = React.useState(false)
      const [cleanupOpen, setCleanupOpen] = React.useState(false)
      const [cleanupSelected, setCleanupSelected] = React.useState([])
      const [cleanupConfirm, setCleanupConfirm] = React.useState(false)
      const [cleanupResult, setCleanupResult] = React.useState(null)
      const [cleaning, setCleaning] = React.useState(false)
      const [saving, setSaving] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [status, setStatus] = React.useState(() => warm === null ? { phase: 'loading', message: '' } : { phase: 'ready', message: '' })
      const [collapsed, setCollapsed] = React.useState(() => memoryFlags(remembered.collapsedGroups))
      // The drawer is 332px of permanent width; on a 1366px screen that is most of
      // the difference between a cramped and a comfortable editor, so it can fold
      // away. The choice is remembered like the other positions.
      const [drawerOpen, setDrawerOpen] = React.useState(() => memoryBool(remembered.drawerOpen, true))
      const [configEditorId, setConfigEditorId] = React.useState(null)
      const [isolateEditorId, setIsolateEditorId] = React.useState(null)
      const [selectedGroupId, setSelectedGroupId] = React.useState(() => memoryText(remembered.targetGroupId))
      const [addRowOpen, setAddRowOpen] = React.useState(false)
      const [page, setPage] = React.useState(() => memoryOneOf(remembered.page, MEMORY_PAGES, 'standard'))
      const [dataVersion, setDataVersion] = React.useState(0)
      const compareCache = React.useRef(new Map())
      const rootRef = React.useRef(null)
      useScrollMemory(rootRef, state !== null)

      const dirty = React.useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])
      const cleanupCandidates = React.useMemo(() => {
        const candidates = state?.cleanup?.candidates
        return Array.isArray(candidates) ? candidates : []
      }, [state])

      // Read by `load` and handed to the next mount, so that switching panels
      // neither discards unsaved drafts nor forgets the dirty baseline.
      const draftRef = React.useRef(draft)
      const savedRef = React.useRef(saved)
      React.useEffect(() => {
        draftRef.current = draft
        savedRef.current = saved
        if (warmState !== null) {
          warmState.draft = draft
          warmState.saved = saved
        }
      }, [draft, saved])

      const load = React.useCallback(async (options) => {
        const resetDraft = options?.resetDraft !== false
        setStatus({ phase: 'loading', message: '' })
        try {
          const body = await requestJson('/state')
          const managed = (body.presets ?? [])
            .filter((preset) => preset.managed === true || preset.pending === true)
            .map(draftEntryOf)
          setState(body)
          if (resetDraft) {
            setDraft(managed)
            setSaved(clone(managed))
          }
          setBaseRevision(body.revision ?? '')
          warmState = {
            body,
            managed: clone(managed),
            draft: resetDraft ? clone(managed) : clone(draftRef.current),
            saved: resetDraft ? clone(managed) : clone(savedRef.current),
            revision: body.revision ?? '',
          }
          compareCache.current.clear()
          setDataVersion((value) => value + 1)
          setSelectedId((current) => (body.presets ?? []).some((preset) => preset.id === current)
            || draftRef.current.some((preset) => preset.id === current)
            ? current
            : ((body.presets ?? []).find((preset) => preset.kind !== 'builtin')?.id ?? (body.presets ?? [])[0]?.id ?? null))
          setStatus({ phase: 'ready', message: '' })
          return body
        } catch (cause) {
          setStatus({ phase: 'error', message: String(cause && cause.message ? cause.message : cause) })
          return null
        }
      }, [])

      // A remount (another panel took the main slot) keeps the local draft; a
      // cold start reads it from the Host. The mode is decided once: `warmState`
      // is rewritten by `load()`, so watching it would re-run this effect.
      const warmStart = React.useRef(warm === null)
      React.useEffect(() => { void load({ resetDraft: warmStart.current }) }, [load])

      React.useEffect(() => {
        writeMemory({
          page, selectedId, view, tab,
          collapsedGroups: collapsed,
          targetGroupId: selectedGroupId,
          drawerOpen,
        })
      }, [page, selectedId, view, tab, collapsed, selectedGroupId, drawerOpen])

      const selected = React.useMemo(() => {
        const own = draft.find((preset) => preset.id === selectedId)
        if (own !== undefined) {
          const meta = (state?.presets ?? []).find((preset) => preset.id === own.id)
          return {
            ...own,
            kind: meta?.kind ?? own.kind ?? 'created',
            managed: true,
            editable: meta?.editable !== false,
            rowId: own.rowId ?? meta?.rowId,
            overridden: own.overridden === true || meta?.overridden === true,
            disabled: meta?.disabled === true,
            conflict: meta?.conflict,
            locked: own.locked === true || meta?.locked === true,
            broken: meta?.broken,
          }
        }
        const meta = (state?.presets ?? []).find((preset) => preset.id === selectedId)
        return meta ?? null
      }, [draft, state, selectedId])

      // A remembered target group may belong to another preset or to a group the
      // user removed meanwhile; drop it rather than aim new rows at a dead id.
      React.useEffect(() => {
        if (selectedGroupId === null || selected === null || !Array.isArray(selected.plugins)) return
        const found = locate(selected.plugins, selectedGroupId)
        if (found === undefined || !isGroup(found.row)) setSelectedGroupId(null)
      }, [selected, selectedGroupId])

      const builtinPresets = React.useMemo(() => (state?.presets ?? []).filter((preset) => preset.kind === 'builtin'), [state])
      const otherPresets = React.useMemo(() => (state?.presets ?? []).filter((preset) => preset.kind !== 'builtin'), [state])
      const health = state?.health ?? null
      // Health is a separate channel on purpose: a red dot in the list, details
      // only in the report. Folding it into the preset chips would undo the
      // two-dimension model those chips just established.
      const healthOf = (id) => (health?.entries ?? []).find((entry) => entry.id === id) ?? null
      const healthErrorsOf = (id) => (healthOf(id)?.issues ?? []).filter((issue) => issue.severity === 'error').length
      const cleanupUnlocked = cleanupCandidates.filter((candidate) => candidate.locked !== true)
      const cleanupSelection = cleanupSelected.filter((id) => cleanupUnlocked.some((candidate) => candidate.id === id))
      const cleanupAllSelected = cleanupUnlocked.length > 0 && cleanupUnlocked.every((candidate) => cleanupSelection.includes(candidate.id))
      const cleanupBusy = cleaning || saving
      const cleanupCanRun = cleanupSelection.length > 0 && !dirty && !cleanupBusy

      React.useEffect(() => {
        if (dirty) setCleanupConfirm(false)
      }, [dirty])

      /**
       * Seed a draft entry from the Host row before the first edit, so a preset
       * another layer declares is edited exactly like a created one: the save
       * turns the draft into an override row, with no separate "adopt" step.
       */
      const seed = (prev, id) => {
        if (prev.some((preset) => preset.id === id)) return prev
        const meta = (state?.presets ?? []).find((preset) => preset.id === id)
        if (meta === undefined || meta.editable === false) return prev
        return [...prev, draftEntryOf(meta)]
      }
      const updatePreset = (id, patch) => setDraft((prev) => seed(prev, id).map((preset) => preset.id === id ? { ...preset, ...patch } : preset))

      const savedById = React.useMemo(() => new Map(saved.map((preset) => [preset.id, preset])), [saved])
      // Only the draft entry itself can be dirty: any other row carrying the same
      // id (a stale warm copy, or a declaration the Host now reports as foreign)
      // compares against a baseline it was never built from and would always
      // read 未保存.
      const presetDirty = (preset) => {
        if (!draft.some((entry) => entry === preset)) return false
        const base = savedById.get(preset.id)
        return base === undefined || JSON.stringify(base) !== JSON.stringify(preset)
      }
      const presetChoices = React.useMemo(() => {
        const choices = []
        const seen = new Set()
        for (const preset of state?.presets ?? []) {
          seen.add(preset.id)
          choices.push({ id: preset.id, name: preset.name ?? '', kind: preset.kind })
        }
        for (const preset of draft) {
          if (!seen.has(preset.id)) choices.push({ id: preset.id, name: preset.name ?? '', kind: preset.kind ?? 'created' })
        }
        return choices
      }, [state, draft])
      const localPreset = (id) => draft.find((preset) => preset.id === id) ?? null
      const loadPresetRows = (id) => {
        const key = String(id)
        if (compareCache.current.has(key)) return compareCache.current.get(key)
        const pending = requestJson('/preset-source?id=' + encodeURIComponent(id)).then((body) => ({
          name: typeof body.name === 'string' ? body.name : id,
          rows: Array.isArray(body.plugins) ? body.plugins : [],
        }))
        compareCache.current.set(key, pending)
        pending.catch(() => { compareCache.current.delete(key) })
        return pending
      }
      // An id may be changed before it is first saved, or when it collides with
      // a declaration another layer makes (the repair path for a DSH upgrade
      // that shipped a preset the user already used that id for).
      const canRenamePreset = (id) => {
        const meta = (state?.presets ?? []).find((preset) => preset.id === id)
        return meta?.conflict !== undefined || (!saved.some((preset) => preset.id === id) && draft.some((preset) => preset.id === id))
      }
      const renamePreset = (oldId, rawId) => {
        const next = String(rawId ?? '').trim()
        if (next === oldId) return undefined
        if (!/^[a-z0-9][a-z0-9-]*$/.test(next)) return t('invalidId')
        if (draft.some((preset) => preset.id === next) || (state?.presets ?? []).some((preset) => preset.id === next)) {
          return t('duplicateId')
        }
        setDraft((prev) => prev.map((preset) => preset.id === oldId ? { ...preset, id: next } : preset))
        if (selectedId === oldId) setSelectedId(next)
        return undefined
      }
      /** Rename a conflicting preset from a prompt, then let the user save. */
      const renameForConflict = (id) => {
        const next = window.prompt(t('presetId'), id + '-custom')
        if (next === null) return
        const problem = renamePreset(id, next)
        if (problem !== undefined) setNotice(problem)
      }

      const mutatePlugins = (id, mutate) => setDraft((prev) => seed(prev, id).map((preset) => {
        if (preset.id !== id) return preset
        const plugins = clone(preset.plugins)
        mutate(plugins)
        return { ...preset, plugins }
      }))

      // Take the number after every preset the user can already see, including
      // official ones: the shipped presets own 1–4, so a new preset starts at 5.
      const nextOrder = () => {
        const values = [...(state?.presets ?? []), ...draft]
          .map((preset) => typeof preset.order === 'number' && Number.isFinite(preset.order) ? preset.order : null)
          .filter((value) => value !== null)
        return values.length === 0 ? 1 : Math.max(...values) + 1
      }

      const createPreset = (source) => {
        // A copy must not take an id another layer already declares: that
        // collision is exactly what puts one preset in the column twice.
        const used = new Set([
          ...draft.map((preset) => preset.id),
          ...(state?.presets ?? []).map((preset) => preset.id),
        ])
        const id = uniqueName(slugify((source?.id ?? 'preset') + (source === undefined ? '' : '-copy')), used)
        const preset = {
          id,
          name: source === undefined ? t('blankName') : (source.name || source.id) + ' ' + t('copySuffix'),
          description: source?.description ?? '',
          order: nextOrder(),
          plugins: source?.plugins ? clone(source.plugins) : [],
          locked: false,
        }
        setDraft((prev) => [...prev, preset])
        setSelectedId(id)
        setMenuOpen(false)
        setNotice(null)
      }

      const copyPreset = async (source) => {
        setMenuOpen(false)
        try {
          if (Array.isArray(source.plugins)) {
            createPreset(source)
            return
          }
          const body = await requestJson('/preset-source?id=' + encodeURIComponent(source.id))
          createPreset({ id: source.id, name: source.name || source.id, description: body.description, plugins: body.plugins })
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
        }
      }

      const simpleCopy = async (base) => {
        try {
          let plugins = Array.isArray(base.plugins) ? clone(base.plugins) : null
          if (plugins === null) {
            const body = await requestJson('/preset-source?id=' + encodeURIComponent(base.id))
            plugins = Array.isArray(body.plugins) ? clone(body.plugins) : []
          }
          const used = new Set([...draft.map((preset) => preset.id), ...(state?.presets ?? []).map((preset) => preset.id)])
          const id = uniqueName(slugify(base.id + '-simple'), used)
          const preset = {
            id,
            name: (base.name || base.id) + t('simpleSuffix'),
            description: base.description ?? '',
            order: nextOrder(),
            plugins,
            locked: false,
          }
          setDraft((prev) => [...prev, preset])
          setSelectedId(id)
          setNotice(null)
          return id
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
          return null
        }
      }

      const setPersona = (presetId, text) => mutatePlugins(presetId, (plugins) => {
        let row = findPersonaRow(plugins)
        if (row === undefined) {
          // A blank preset starts without a persona row; typing a prompt here
          // creates it, so the simple page is enough to write one from scratch.
          row = { id: 'persona', name: '@deepseek-ai/dsh-persona', config: {} }
          plugins.unshift(row)
        }
        const config = row.config !== null && typeof row.config === 'object' && !Array.isArray(row.config) ? { ...row.config } : {}
        config.prefix = text
        row.config = config
      })

      const guardDirty = () => !dirty || window.confirm(t('discardThenDelete'))

      /**
       * Remove a preset from the roster. The mode follows where the declaration
       * lives: a created preset is deleted, an override is reverted to the
       * declaration it shadows, and a declaration another layer owns is
       * disabled with a tombstone (reversible with enablePreset).
       */
      const deletePreset = async (id, requestedMode) => {
        const meta = (state?.presets ?? []).find((preset) => preset.id === id)
        const own = draft.find((preset) => preset.id === id)
        const mode = requestedMode ?? (own?.overridden === true || meta?.overridden === true
          ? 'revert'
          : own !== undefined ? 'delete' : 'disable')
        const question = mode === 'revert' ? t('revertConfirm') : mode === 'disable' ? t('disableConfirm') : t('deleteConfirm')
        if (!window.confirm(question)) return
        if (!guardDirty()) return
        try {
          const body = await requestJson('/presets/delete', {
            method: 'POST',
            body: JSON.stringify({ id, mode, revision: baseRevision }),
          })
          if (body.needsRestart) setNotice(t('needsRestart'))
          else setNotice(null)
          await load()
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
        }
      }

      /** Turn a tombstoned declaration back on. */
      const enablePreset = async (id) => {
        if (!guardDirty()) return
        try {
          await requestJson('/presets/enable', {
            method: 'POST',
            body: JSON.stringify({ id, revision: baseRevision }),
          })
          setNotice(null)
          await load()
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
        }
      }

      /** Put the BEGIN marker back after another tool ate it (Host verifies ownership). */
      const repairBlockMarker = async () => {
        if (!guardDirty()) return
        try {
          const body = await requestJson('/presets/repair-block', {
            method: 'POST',
            body: JSON.stringify({ revision: baseRevision }),
          })
          if (body.needsRestart) setNotice(t('needsRestart'))
          else setNotice(t('blockBrokenDone'))
          await load()
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
        }
      }

      const setLocked = async (id, locked) => {
        if (!guardDirty()) return
        try {
          await requestJson('/presets/lock', {
            method: 'POST',
            body: JSON.stringify({ id, locked, revision: baseRevision }),
          })
          await load()
        } catch (cause) {
          setNotice(String(cause && cause.message ? cause.message : cause))
        }
      }

      const save = async () => {
        setSaving(true)
        setNotice(null)
        try {
          const body = await requestJson('/save', {
            method: 'POST',
            body: JSON.stringify({ revision: baseRevision, presets: draft.map(presetPayload) }),
          })
          setNotice(body.needsRestart ? t('needsRestart') : null)
          await load()
        } catch (cause) {
          const body = cause.body
          if (body?.problems) setNotice(t('saveFailed') + ': ' + body.problems.join('; '))
          else if (body?.conflict) {
            setNotice(t('conflict'))
            await load()
          } else setNotice(t('saveFailed') + ': ' + String(cause.message ?? cause))
        } finally {
          setSaving(false)
        }
      }

      const discard = () => {
        if (!window.confirm(t('discardThenDelete'))) return
        setDraft(clone(saved))
        setNotice(null)
        setSelectedId((current) => saved.some((preset) => preset.id === current) ? current : (saved[0]?.id ?? null))
      }

      const openCleanup = () => {
        setCleanupSelected(cleanupDefaultSelection(cleanupCandidates))
        setCleanupConfirm(false)
        setCleanupResult(null)
        setCleanupOpen(true)
      }

      const closeCleanup = () => {
        setCleanupOpen(false)
        setCleanupSelected([])
        setCleanupConfirm(false)
        setCleanupResult(null)
      }

      const toggleCleanupOpen = () => {
        if (cleanupOpen) closeCleanup()
        else openCleanup()
      }

      const toggleCleanupCandidate = (id) => {
        setCleanupSelected((prev) => prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id])
        setCleanupConfirm(false)
      }

      const toggleCleanupAll = () => {
        setCleanupSelected(cleanupAllSelected ? [] : cleanupUnlocked.map((candidate) => candidate.id))
        setCleanupConfirm(false)
      }

      const openCleanupPreset = (id) => {
        setSelectedId(id)
        setPage('standard')
        closeCleanup()
      }

      const runCleanup = async (mode) => {
        if (cleanupSelection.length === 0 || dirty || cleanupBusy) return
        const ids = cleanupSelection
        setCleaning(true)
        setCleanupConfirm(false)
        setCleanupResult(null)
        try {
          const body = await requestJson('/presets/cleanup', {
            method: 'POST',
            body: JSON.stringify({ revision: baseRevision, ids, mode }),
          })
          const changed = Array.isArray(body?.changed) ? body.changed : []
          const text = mode === 'prune'
            ? t('cleanupPruneDone', {
                presets: changed.length,
                rows: changed.reduce((sum, item) => sum + (Array.isArray(item?.rows) ? item.rows.length : 0), 0),
              })
            : t('cleanupDeleteDone', { presets: changed.length })
          const next = await load()
          setCleanupResult({ kind: 'ok', text })
          setCleanupSelected(cleanupDefaultSelection(next?.cleanup?.candidates))
          setCleanupConfirm(false)
        } catch (cause) {
          const body = cause && cause.body
          if (body?.conflict === true) {
            setCleanupResult({ kind: 'error', text: t('conflict') })
            const next = await load()
            setCleanupSelected(cleanupDefaultSelection(next?.cleanup?.candidates))
          } else {
            const detail = Array.isArray(body?.problems) && body.problems.length > 0
              ? body.problems.join('; ')
              : String(cause && cause.message ? cause.message : cause)
            setCleanupResult({ kind: 'error', text: t('cleanupFailed') + ': ' + detail })
          }
          setCleanupConfirm(false)
        } finally {
          setCleaning(false)
        }
      }

      const toggleRow = (presetId, rowId) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, rowId)
        if (found === undefined) return
        const { row } = found
        if (row.disabled !== undefined && typeof row.disabled === 'object') return
        if (row.disabled === true) delete row.disabled
        else row.disabled = true
      })

      const removeRow = (presetId, rowId) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, rowId)
        if (found !== undefined) found.list.splice(found.index, 1)
      })

      const moveRow = (presetId, rowId, delta) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, rowId)
        if (found === undefined) return
        const target = found.index + delta
        if (target < 0 || target >= found.list.length) return
        const [row] = found.list.splice(found.index, 1)
        found.list.splice(target, 0, row)
      })

      const loadRowReference = (row) => requestJson('/config-reference?' + new URLSearchParams({
        rowId: typeof row.id === 'string' ? row.id : '',
        name: typeof row.name === 'string' ? row.name : '',
        locale: typeof navigator === 'undefined' ? '' : (navigator.language || ''),
      }).toString())

      const applyRowConfig = (presetId, rowId, config) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, rowId)
        if (found !== undefined) found.row.config = config
        setConfigEditorId(null)
      })

      const resetRowConfig = (presetId, rowId) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, rowId)
        if (found === undefined) return
        const pkg = (state?.packages ?? []).find((candidate) => candidate.name === packageNameOf(found.row.name))
        const global = pkg?.rows.find((row) => row.moduleName === found.row.name && row.id === found.row.id)
          ?? pkg?.rows.find((row) => row.moduleName === found.row.name)
        if (global?.config !== undefined && global.config !== null) found.row.config = clone(global.config)
        else delete found.row.config
      })

      const addGroup = (presetId) => mutatePlugins(presetId, (plugins) => {
        const used = new Set()
        walkRows(plugins, (row) => used.add(row.id))
        const id = uniqueName('group', used)
        plugins.push({ id, name: 'cordis:group', group: true, config: [] })
      })

      const removeGroup = (presetId, groupId) => {
        if (!window.confirm(t('removeGroup') + '? ' + groupId)) return
        mutatePlugins(presetId, (plugins) => {
          const found = locate(plugins, groupId)
          if (found !== undefined) found.list.splice(found.index, 1)
        })
        if (selectedGroupId === groupId) setSelectedGroupId(null)
      }

      const applyIsolate = (presetId, groupId, value) => mutatePlugins(presetId, (plugins) => {
        const found = locate(plugins, groupId)
        if (found === undefined) return
        if (Object.keys(value).length === 0) delete found.row.isolate
        else found.row.isolate = value
        setIsolateEditorId(null)
      })

      const collectPackage = (pkg, onlyRows) => {
        const target = selected
        if (target === null || target.editable === false || target.disabled === true || target.locked === true) {
          setNotice(t('noEditablePreset'))
          return
        }
        const declared = new Set()
        walkRows(target.plugins, (row) => { if (typeof row.name === 'string') declared.add(row.name) })
        const sourceRows = (onlyRows ?? pkg.rows).filter((row) => isCollectableRow(row) && !declared.has(row.moduleName))
        if (sourceRows.length === 0) {
          setNotice(t('alreadyDeclared'))
          return
        }
        mutatePlugins(target.id, (plugins) => {
          const used = new Set()
          walkRows(plugins, (row) => used.add(row.id))
          const rows = sourceRows.map((row) => {
            const base = row.id || slugify(row.moduleName) || 'row'
            const id = uniqueName(base, used)
            used.add(id)
            const next = { id, name: row.moduleName }
            if (row.config !== undefined && row.config !== null && Object.keys(row.config).length > 0) next.config = clone(row.config)
            return next
          })
          if (rows.length === 0) return
          const group = selectedGroupId === null ? undefined : locate(plugins, selectedGroupId)
          const list = group !== undefined ? group.row.config : plugins
          if (rows.length === 1) {
            list.push(rows[0])
            return
          }
          const usedGroups = new Set(plugins.filter((row) => isGroup(row)).map((row) => row.id))
          const gid = uniqueName('group-' + slugify(pkg.name), usedGroups)
          list.push({ id: gid, name: 'cordis:group', group: true, config: rows })
        })
      }

      const addRow = (presetId, { name, id, config }) => {
        const target = selected
        if (target === null || target.editable === false || target.disabled === true || target.locked === true) {
          setNotice(t('noEditablePreset'))
          return
        }
        mutatePlugins(presetId, (plugins) => {
          const used = new Set()
          walkRows(plugins, (row) => used.add(row.id))
          const rowId = uniqueName(id || slugify(packageNameOf(name)) || 'row', used)
          const row = { id: rowId, name }
          if (config !== undefined && config !== null && Object.keys(config).length > 0) row.config = config
          const group = selectedGroupId === null ? undefined : locate(plugins, selectedGroupId)
          const list = group !== undefined ? group.row.config : plugins
          list.push(row)
        })
        setAddRowOpen(false)
      }

      const inactiveModules = React.useMemo(() => {
        const map = new Map()
        for (const pkg of state?.packages ?? []) {
          for (const row of pkg.rows ?? []) {
            if (row.bundleActive === false && !map.has(row.moduleName)) {
              map.set(row.moduleName, {
                bundle: typeof row.bundleName === 'string' ? row.bundleName : '',
                bundleEnabled: row.bundleEnabled === true,
              })
            }
          }
        }
        return map
      }, [state])

      const inactiveUsage = (preset) => {
        const found = new Map()
        walkRows(preset.plugins, (row) => {
          const hit = inactiveModules.get(row.name)
          if (hit !== undefined && !found.has(row.name)) {
            found.set(row.name, { moduleName: row.name, bundle: hit.bundle, bundleEnabled: hit.bundleEnabled })
          }
        })
        return [...found.values()]
      }

      const warnings = React.useMemo(() => {
        const issues = []
        for (const preset of draft) {
          if (preset.locked === true) continue
          if (typeof preset.name !== 'string' || preset.name.trim().length === 0) issues.push(preset.id + ': ' + t('name') + ' —')
          const meta = (state?.presets ?? []).find((savedPreset) => savedPreset.id === preset.id)
          if (typeof meta?.broken === 'string' && meta.broken.length > 0) issues.push(preset.id + ': ' + meta.broken)
          const seen = new Set()
          walkRows(preset.plugins, (row) => {
            if (seen.has(row.id)) issues.push(preset.id + ': ' + t('duplicateRow') + ' ' + row.id)
            seen.add(row.id)
          })
          if (inactiveUsage(preset).length > 0) issues.push(preset.id + ': ' + t('inactiveWarningShort'))
          if (rootRegistryConflicts(preset).length > 0) issues.push(preset.id + ': ' + t('rootConflictShort'))
        }
        return issues
      }, [draft, state, inactiveModules])

      const api = {
        t, state, draft, selectedId, selected, dirty, saving, notice, status,
        resolveText,
        inactiveModules, inactiveUsage, rootRegistryConflicts,
        view, tab, menuOpen, collapsed, configEditorId, isolateEditorId, selectedGroupId, warnings, baseRevision,
        health, healthOf, healthErrorsOf, healthOpen, setHealthOpen,
        loadRowReference,
        builtinPresets, otherPresets, page, presetChoices, dataVersion,
        setMenuOpen, setView, setTab, setNotice, setPage, localPreset, loadPresetRows,
        clearCompareCache: () => compareCache.current.clear(),
        load, selectPreset: (id) => setSelectedId(id),
        brokenOf: (id) => (state?.presets ?? []).find((preset) => preset.id === id)?.broken,
        createBlank: () => createPreset(undefined), copyPreset, simpleCopy, setPersona,
        deletePreset, enablePreset, setLocked, repairBlock: repairBlockMarker,
        updatePreset, save, discard,
        presetDirty, canRenamePreset, renamePreset, renameForConflict,
        toggleRow, removeRow, moveRow, applyRowConfig, resetRowConfig,
        toggleConfig: (id) => setConfigEditorId((current) => current === id ? null : id),
        addGroup, removeGroup,
        addRowOpen, setAddRowOpen, addRow,
        toggleIsolateEditor: (id) => setIsolateEditorId((current) => current === id ? null : id),
        applyIsolate,
        selectGroup: (id) => setSelectedGroupId(id),
        collectPackage,
        toggleCollapsed: (id) => setCollapsed((prev) => ({ ...prev, [id]: prev[id] !== true })),
      }

      if (status.phase === 'loading' && state === null) {
        return h('div', { className: 'ps-root ps-loading-view' }, h('div', { className: 'ps-empty' }, t('loading')))
      }
      if (status.phase === 'error') {
        return h('div', { className: 'ps-root ps-error-view' },
          h('div', { className: 'ps-alert ps-alert-error' }, t('error') + ': ' + status.message),
          h('div', null, h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => void load() }, t('retry'))))
      }

      return h('div', { className: 'ps-root', ref: rootRef },
        h('div', { className: 'ps-topbar' },
          h('div', { className: 'ps-brand' },
            h('span', { className: 'ps-logo' }, h(Icon, { name: 'spark', size: 16 })),
            h('h1', { className: 'ps-title', title: t(page === 'compare' ? 'compareSubtitle' : page === 'simple' ? 'simpleSubtitle' : 'subtitle') }, t('title'))),
          h('div', { className: 'ps-topnav' },
            h('div', { className: 'ps-seg', role: 'group' },
              [['simple', t('pageSimple')], ['standard', t('pageStandard')], ['compare', t('pageCompare')]].map(([key, label]) =>
                h('button', { key, type: 'button', 'data-active': page === key, onClick: () => setPage(key) }, label)))),
          h('div', { className: 'ps-actions' },
            state?.profile?.name
              ? h('span', { className: 'ps-profile', title: 'profile: ' + state.profile.name },
                  h('span', { className: 'ps-profile-dot' }),
                  h('span', { className: 'ps-profile-text' }, 'profile: ' + state.profile.name))
              : null,
            state?.hmr === false ? h('span', { className: 'ps-chip ps-chip-warn' }, 'HMR off') : null,
            health !== null
              ? h('button', {
                  type: 'button', 'aria-label': t('healthCheck'), title: t('healthTitle'),
                  className: 'ps-icon-btn ps-health-toggle', 'aria-expanded': healthOpen,
                  onClick: () => setHealthOpen(!healthOpen),
                }, h(Icon, { name: 'check', size: 16 }), health.errors > 0 ? h('span', { className: 'ps-count' }, health.errors) : null)
              : null,
            cleanupCandidates.length > 0
              ? h('button', {
                  type: 'button', 'aria-label': t('cleanupButton'), title: t('cleanupTitle'),
                  className: 'ps-icon-btn ps-cleanup-toggle',
                  onClick: toggleCleanupOpen,
                }, h(Icon, { name: 'clean', size: 16 }), h('span', { className: 'ps-count ps-count-neutral' }, cleanupCandidates.length))
              : null,
            page === 'standard'
              ? h('button', {
                  type: 'button', 'aria-label': t('drawerToggle'), 'aria-pressed': drawerOpen,
                  title: t('drawerToggle'),
                  className: 'ps-icon-btn',
                  onClick: () => setDrawerOpen((open) => !open),
                }, h(Icon, { name: 'package', size: 16 }))
              : null,
            h(DesignNotes, { api }),
            h('button', {
              type: 'button', className: 'ps-icon-btn', title: t('refresh'), 'aria-label': t('refresh'),
              onClick: () => void load(),
            }, h(Icon, { name: 'refresh', size: 16 })))),
        state?.block?.missingComment === true
          ? h('div', { className: 'ps-banner', role: 'status' },
              h('span', { className: 'ps-grow' },
                t('blockMissingComment'),
                state?.block?.recoverable === true ? ' ' + t('blockMissingCommentAuto') : ''),
              state?.block?.recoverable === true
                ? h('button', { type: 'button', className: 'ps-btn ps-btn-sm', onClick: () => void api.repairBlock() }, t('blockMissingCommentFix'))
                : null)
          : state?.block?.foreign > 0
            ? h('div', { className: 'ps-banner', role: 'status' },
                h('span', { className: 'ps-grow' }, t('blockForeign').replace('{n}', String(state.block.foreign))))
            : state?.block?.legacy === true
              ? h('div', { className: 'ps-banner', role: 'status' },
                  h('span', { className: 'ps-grow' }, t('blockLegacy')))
              : null,
        healthOpen && health !== null
          ? h('div', { className: 'ps-health ps-panel', role: 'status' },
              h('div', { className: 'ps-panel-head' },
                h('span', { className: 'ps-panel-title' }, t('healthTitle')),
                health.presets === 0
                  ? h('span', { className: 'ps-chip' }, t('healthAllGood'))
                  : h('span', { className: 'ps-chip ps-chip-warn' }, t('healthSummary', { presets: health.presets, errors: health.errors, warnings: health.warnings })),
                h('span', { className: 'ps-grow' }),
                h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm', onClick: () => setHealthOpen(false) }, t('healthClose'))),
              health.presets === 0
                ? h('div', { className: 'ps-health-ok' }, t('healthChecked', { n: health.checked }))
                : health.entries.filter((entry) => entry.issues.length > 0).map((entry) => h('div', { key: entry.id, className: 'ps-health-entry' },
                    h('button', {
                      type: 'button', className: 'ps-health-entry-title',
                      onClick: () => { setSelectedId(entry.id); setPage('standard'); setHealthOpen(false) },
                    }, entry.name, ' ', h('code', { className: 'ps-code ps-cleanup-meta' }, entry.id)),
                    entry.issues.map((issue, index) => h('div', {
                      key: entry.id + '-' + index,
                      className: 'ps-health-issue' + (issue.severity === 'error' ? ' ps-health-issue-error' : ''),
                    }, h('span', { className: 'ps-dot', style: { marginTop: 6 } }), healthIssueText(t, issue))))))
          : null,
        cleanupOpen
          ? h('div', { className: 'ps-cleanup ps-panel', role: 'region', 'aria-label': t('cleanupTitle') },
              h('div', { className: 'ps-panel-head' },
                h('span', { className: 'ps-panel-title' }, t('cleanupTitle')),
                h('span', { className: 'ps-grow' }),
                h('button', { type: 'button', className: 'ps-btn ps-btn-ghost ps-btn-sm ps-cleanup-close', onClick: closeCleanup }, t('cleanupClose'))),
              h('div', { className: 'ps-panel-hint' }, t('cleanupHint')),
              dirty
                ? h('div', { className: 'ps-cleanup-dirty ps-alert ps-alert-warn', role: 'status' }, t('cleanupDirty'))
                : null,
              cleanupCandidates.length === 0
                ? h('div', { className: 'ps-panel-hint' }, t('cleanupNone'))
                : h(React.Fragment, null,
                    h('div', { className: 'ps-panel-row' },
                      h('label', { className: 'ps-panel-toggle' },
                        h('input', {
                          type: 'checkbox',
                          'aria-label': t('cleanupSelectAll'),
                          checked: cleanupAllSelected,
                          disabled: cleanupUnlocked.length === 0 || cleanupBusy,
                          ref: (node) => { if (node) node.indeterminate = cleanupSelection.length > 0 && !cleanupAllSelected },
                          onChange: toggleCleanupAll,
                        }),
                        t('cleanupSelectAll')),
                      h('span', { className: 'ps-grow' }),
                      h('button', {
                        type: 'button', className: 'ps-btn ps-btn-sm ps-cleanup-prune',
                        disabled: !cleanupCanRun, onClick: () => void runCleanup('prune'),
                      }, t('cleanupPrune')),
                      h('button', {
                        type: 'button', className: 'ps-btn ps-btn-sm ps-btn-danger ps-cleanup-delete',
                        'data-confirm': cleanupConfirm ? 'true' : 'false',
                        disabled: !cleanupCanRun,
                        onClick: () => {
                          if (cleanupConfirm) void runCleanup('delete')
                          else setCleanupConfirm(true)
                        },
                      }, t(cleanupConfirm ? 'cleanupDeleteConfirm' : 'cleanupDelete'))),
                    h('div', { className: 'ps-cleanup-list' },
                      cleanupCandidates.map((candidate) => {
                        const rows = Array.isArray(candidate.rows) ? candidate.rows : []
                        const modules = rows
                          .map((row) => row !== null && typeof row === 'object'
                            ? (typeof row.module === 'string' && row.module.length > 0 ? row.module : (typeof row.id === 'string' ? row.id : ''))
                            : '')
                          .filter((value) => value.length > 0)
                        const selected = cleanupSelection.includes(candidate.id)
                        const locked = candidate.locked === true
                        return h('div', {
                          key: candidate.id, className: 'ps-cleanup-item', 'data-preset-id': candidate.id,
                        },
                          h('input', {
                            type: 'checkbox',
                            'aria-label': candidate.name || candidate.id,
                            checked: selected,
                            disabled: locked || cleanupBusy,
                            onChange: () => toggleCleanupCandidate(candidate.id),
                          }),
                          h('div', { className: 'ps-cleanup-main' },
                            h('div', { className: 'ps-cleanup-line' },
                              h('button', {
                                type: 'button', className: 'ps-cleanup-name',
                                'data-locked': locked ? 'true' : 'false',
                                onClick: () => openCleanupPreset(candidate.id),
                              }, candidate.name || candidate.id),
                              h('code', { className: 'ps-cleanup-meta' }, candidate.id)),
                            h('div', { className: 'ps-cleanup-meta' },
                              t('cleanupRows', { n: rows.length }) + (modules.length > 0 ? ' · ' + modules.join(', ') : '')),
                            typeof candidate.groups === 'number' && candidate.groups > 0
                              ? h('div', { className: 'ps-cleanup-meta' }, t('cleanupGroups', { n: candidate.groups }))
                              : null,
                            candidate.emptyAfter === true
                              ? h('div', { className: 'ps-cleanup-meta ps-cleanup-meta-warn' }, t('cleanupEmptyAfter'))
                              : null,
                            locked
                              ? h('div', { className: 'ps-cleanup-meta ps-cleanup-meta-danger' }, t('cleanupLocked'))
                              : null))
                      }))),
              cleanupResult !== null
                ? h('div', {
                    className: 'ps-cleanup-result ps-alert ' + (cleanupResult.kind === 'error' ? 'ps-alert-error' : 'ps-alert-success'),
                    role: cleanupResult.kind === 'error' ? 'alert' : 'status',
                    'aria-label': t('cleanupActionResult'),
                  }, cleanupResult.text)
                : null)
          : null,
        h('div', { className: 'ps-body' },
          page === 'standard'
            ? h(React.Fragment, null,
                h('aside', { className: 'ps-col ps-scroll ps-left', 'data-ps-scroll': 'left' }, h(PresetColumn, { api })),
                h('main', { className: 'ps-col ps-scroll ps-middle', 'data-ps-scroll': 'editor' }, h(Editor, { api })),
                drawerOpen
                  ? h('aside', { className: 'ps-right' }, h(Drawer, { api }))
                  : null)
            : page === 'compare'
              ? h('main', { className: 'ps-col ps-scroll ps-page', 'data-ps-scroll': 'page' }, h(ComparePage, { api }))
              : h('main', { className: 'ps-col ps-scroll ps-page', 'data-ps-scroll': 'page' }, h(SimplePage, { api }))))
    }

    async function sidebarEntryEnabled() {
      try {
        const response = await fetch(BASE + '/config', {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) return true
        const body = await response.json()
        return body?.config?.sidebarEntry !== false
      } catch {
        return true
      }
    }

    async function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'preset-studio: dictionaries')
      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute('data-preset-studio', '')
        style.textContent = STYLE_TEXT
        document.head.append(style)
        return () => { style.remove() }
      }, 'preset-studio: styles')
      const t = ctx.locale.bind(NS)
      const resolveText = (value) => {
        try {
          if (ctx.locale !== undefined && typeof ctx.locale.resolveText === 'function') {
            const text = ctx.locale.resolveText(value)
            if (typeof text === 'string' && text.length > 0) return text
          }
        } catch {
          // fall through to the static map
        }
        if (typeof value === 'string') return value
        if (value !== null && typeof value === 'object') {
          for (const key of ['zh', 'zh-cn', 'en']) {
            if (typeof value[key] === 'string' && value[key].length > 0) return value[key]
          }
        }
        return undefined
      }
      if (!(await sidebarEntryEnabled())) return

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 120,
        label: () => t('panel'),
        locale: NS,
      }, PanelIcon))

      ctx.slots.inject('main', function* () {
        yield ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, () => h(StudioPage, { t, resolveText }))
      })
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
