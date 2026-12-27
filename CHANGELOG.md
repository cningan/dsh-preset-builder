# 变更记录

## 0.12.0 — 对齐 DSH 设计语言、版本化托管数据生命周期

- **问题（界面）**：工作台长期累积出蓝色渐变、悬浮上移阴影、卡片套卡片、多层描边与高饱和状态色，和 DSH 官方界面的克制语言越走越远；1366px 下左侧预设栏与 332px 右栏同时常驻，编辑区被挤窄；全宽蓝色「新建预设」比保存更抢眼，预设行上「未保存」重复出现，行操作与说明文字争抢注意力。
- **问题（数据）**：profile 用户补丁层的托管块是用户数据唯一真相，但此前没有显式 schema 版本；新版本写入的未知字段可能被旧界面保存裁掉，损坏块会被当作空模型覆盖；并发保存存在读改写交错，写盘与 reconcile 之间失败没有自动恢复，`/save` 遗漏锁定预设有被当成删除的风险，清理也没有只读预演入口。此外，Windows 上 rename 可能被瞬时共享句柄拒绝而让保存直接失败；UI 冒烟收尾的进程与临时目录清理竞态也可能掩盖真实测试结果。
- **方案（UI，3673eb1）**：全量样式迁到语义 class 与宿主 `--dsw-alias-*` token，去掉蓝色渐变、悬浮阴影与卡片套卡片，以底色、留白和分隔线分层。顶栏约 60px、官方 segmented 三页导航；标准页左 252px / 右 336px / 中间自适应，容器 ≤1020px 右抽屉改覆盖层、≤880px 顶栏换行。预设列表选中为柔和底＋2px 业务蓝条并去重「未保存」；编辑器去卡片化，大号名称、轻量 meta 行、sticky 保存条；组合/YAML 改下划线页签，行树用分隔线与缩进，次要操作 hover/focus-within 显现、无 hover 触屏常显；插件库固定头部与安静列表项，包卡单一展开按钮并新增 `expandSection`/`collapseSection` 文案。对比页改 4% 轻底＋2px 语义条＋符号，移除父级 opacity；快速设置改居中 760px 无卡片表单；Help、菜单、健康检查与清理统一官方浮层风格。全部功能、存储、接口与既有 UI 文案/ARIA/选择器契约保留。
- **方案（数据生命周期）**：托管块在 BEGIN 后写入 `# schema: 1`，旧的无版本块检测为 0，显式注册 `0→1` 迁移；`CURRENT_SCHEMA_VERSION = 1`，迁移分步、纯、幂等，写入总是升到当前版本。未来更高版本或损坏块（`parseError`）拒绝所有写路由；`/state` 增加 `lifecycle: { schemaVersion, latestSchemaVersion, pendingMigrations, parseError? }`。未知 preset config 键与行外层未知键经内部 `extra`/`wrapperExtra` 往返保留、不暴露给界面，未知行字段与行 Config 键随 plugins 保留。所有写操作走同进程按路径串行锁（Windows 忽略大小写），写前保留同目录单份 `<patch>.preset-builder.bak`，临时文件＋fsync＋rename 原子替换；reconcile 失败自动回滚并保留备份。`/save` 原样保留被遗漏的锁定预设；cleanup 新增可选 `dryRun: true`，同一套校验/探针，只返回计划、不写盘不生成备份。Windows 写入对 rename 的 EPERM/EACCES/EBUSY/ENOTEMPTY 做有界退避重试（10/25/50/100/200/400/800ms，累计约 1.6s）：只重试 rename，不重写或重新 fsync 临时文件；其他错误立即抛，重试耗尽抛原错误并清理临时文件。
- **验证**：`bundle/package.json` 与 lock 已升至 0.12.0；`bundle/` 下 `npm run check`（ESLint＋语法，新增 `node --check lib/schema.mjs` 与 `node --check lib/store.mjs`）通过；`node test/unit.mjs` **84 项通过**（原 68＋新 16，即首批 82 项＋Windows rename 重试 2 项），覆盖显式版本与迁移、损坏/更高版本拒写、未知字段往返、备份、写锁与并发、`/state.lifecycle`、锁定遗漏保留、cleanup dryRun、reconcile 回滚，以及瞬时 EPERM 重试不重写临时文件、有界重试与非可重试错误立即失败。完整隔离 UI 冒烟**连续通过**：1366×839、page errors 为空，清理旧预设 prune/delete、对比、快速设置、滚动记忆等全部断言通过；另由 lead 在隔离实例检查 1440×900、1366×839、1024×839 的浅色与深色截图：无横向溢出，主按钮语义色正确。
- **测试稳定性（9e33b5a）**：`test/ui-smoke.ps1` 收尾时在停止 server 与监听端口的 owner 后 `Wait-Process`，再对临时目录 `Remove-Item` 做有限重试 20×200ms（每次间隔 200ms）；清理异常或失败不再覆盖真实测试结果。
- **边界**：schema 迁移只指托管块格式版本，**不是旧预设语义迁移**；旧预设继续不做兼容层、不自动迁移/生成/替换包，也不迁移 `config.mode` 等旧配置键，只保留显式清理。写锁仅在单 Host 进程内有效，不提供跨进程锁、全文件 revision、`planId` 或自动 restore API；`.bak` 只有一代、只作恢复副本，不是真相。取舍见 [ADR-0008](docs/adr/0008-versioned-managed-data-lifecycle.md)。

## 0.11.1 — 冲突判据对齐 DSH 0.4 作用域：官方内置预设不再误报 Host 冲突

- **问题（误报）**：官方内置 `chat` 预设声明了 `- id: tool-registry-native, name: '@deepseek-ai/dsh-tool-registry-native', config: { allow: [web_search, web_fetch] }`，而 Host 当前启用了同 row id、同模块的 `include:tool-registry-native` 行。工坊旧的「Host 冲突」启发式把「预设行与 Host 已启用行同 Loader row id」当成重复注册，于是选中官方 `chat` 时把 `tool-registry-native` 行标红（红色框 + 「Host 冲突」徽标），而官方语义下这是合法的作用域用法。
- **官方语义（DSH 0.4.0-rc.1 `app.asar` 源码核验）**：
  - `@deepseek-ai/dsh-agent-preset-registry/src/mount.ts`：每个 preset revision 创建独立的 `PresetTree`（内存 Loader 树）与 registry-owned scope；预设不是挂进 Host 装载树的同一层。
  - `@deepseek-ai/dsh-tools`：`ctx.tools.setRoot()` 在调用 scope 安装根工具注册表；**Agents use the nearest root, and each scope allows one**；同一 scope 已有 live root 时再 `setRoot()` 抛 `Only one root tool registry may be installed in each scope`。
  - `@deepseek-ai/dsh-tool-registry-native`：原生根工具注册表，模型直接逐个调用工具；`config.allow` 限制可声明/调用的工具名（`chat` 用它把工具收窄为 `web_search` / `web_fetch`）。`@deepseek-ai/dsh-tool-registry-ptc`：PTC 根，模型通过 `run_code` 程序调用工具，需要宿主提供 `systemPrompt` / `ptcRuntime` / `workingDirectory`。
  - 行 id 只需在同一组合（同一 Loader 树 / scope）内唯一；跨 Host / 预设的同 row id 或同模块不是冲突，Agent 使用最近作用域的根。
- **真正会冲突/失败的情形**：① 同一预设（同一 scope）启用两个根工具注册表（native + PTC）→ `setRoot()` 报错；② 同一预设内重复 Loader row id；③ 同一预设 id 被多层声明 → `Duplicate agent preset`；④ 预设行提供服务提供者但泄漏到 Host 根 realm（未 isolate）→ 官方激活审计 `Preset services require isolate realms`；⑤ 同一作用域内两个不同定义注册同一工具名 → `INVALID_TOOL_COMPOSITION`。跨 Host/预设同 row id 或同模块不是冲突。
- **删除旧判据**：`bundle/lib/rules.mjs` 的 `conflictUsage`（服务端 golden contract 与客户端同步副本）及 `api.activeRowIds` 删除；行级 `hostConflict` 红边、「Host 冲突」徽标、编辑器红色 Host 同 id 警告框一并移除。
- **新的根注册表检查**：`bundle/lib/rules.mjs` 导出 `ROOT_REGISTRY_MODULES`（native / PTC 两个模块名）与 `rootRegistryConflicts(preset)`，客户端保留同步副本。同一预设启用多个根工具注册表时，编辑器显示红色框「同一预设启用了 N 个根工具注册表（tool-registry-native / tool-registry-ptc）；每个作用域只允许一个根，请只保留一个。」并列出这些行的 id 与模块名。检测保守跳过静态 `disabled: true` 与条件 `disabled`（`!!js`/对象）的行及整棵组子树；嵌套在未禁用组内的多个根同样检测。
- **保留不变**：同一预设内重复 row id 的 `duplicateRow` 提示；预设代号冲突（health `conflict` + 改代号）；保存前 `probePresets` 预挂载校验（官方诊断，服务泄漏等）；0.11.0 的清理旧预设逻辑。编辑器的红色框与「检查提示」列表会带上「同一预设启用了多个根工具注册表」。
- **「未开 Bundle」文案改为作用域/隔离口径**：`inactiveHint`、`inactiveWarning`、`inactiveWarningShort`、`inactiveBanner`、`designHost`、`designBundle`、`designInactive`、`hostActiveHint` 等 zh/en 同步更新——启用 bundle 后这些行会在 Host 侧出现，Host 与预设是独立作用域，跨作用域通常可并存（预设取最近作用域）；若行提供服务且未 isolate，预挂载校验会拒绝。**收录规则不变**：已启用 bundle 只收静态禁用行/仅预设行，未开 bundle 可提前收录；不再声称「启用后会与 Host 重复/冲突」。
- **测试**：`test/unit.mjs` 仍 **68 项，全部通过**（在原有测试块内扩充 `rootRegistryConflicts` 断言：单 native 根 → 空；native + PTC → 2 项；静态 disabled / 条件 disabled → 空；父组 `disabled: true` 内的根不计；未禁用组内嵌两个根 → 2 项；并断言客户端源码不再含 `api.activeRowIds`、`Host 已启用行同 id`、`Host 冲突`，且含 `rootRegistryConflicts` / `根工具注册表`）。`test/ui-smoke.mjs` 新增内置 `chat` 回归断言：选中官方 `chat` 后 `tool-registry-native` 行仍在编辑器里，页面不出现 `Host 冲突` / `Host 已启用行同 id` / `可能重复注册`，行上没有 `Host 冲突` 徽标。`bundle/` 的 `npm run check`（ESLint + 语法）通过；完整 UI 冒烟由 lead 复跑。
- **不涉及**：旧预设兼容/自动迁移（维持 0.11.0 的明确不做），也不做自动迁移或自动改写预设内容。

## 0.11.0 — 适配 DSH 0.4；显式清理旧预设

- **适配 DSH 0.4.0-rc.1**：宿主区间（0.3.0-rc.1 → 0.4.0-rc.1）的变化要点与逐项证据见 [docs/upgrade-0.4.md](docs/upgrade-0.4.md)。结论：工坊代码基本免改——内置预设名单仍从安装目录动态读取（standard / chat / ptc / minimal / cordis 五个），声明格式未变，`probePresets` 已按 `Promise<dispose>` 处理，Web 路由沿用宿主默认 `auth: 'required'`，在已认证的桌面/Web 界面内正常。要处理的是旧预设数据里的失效引用：真实 profile 的 `ptc-mini`、`cordis-ptc` 仍带 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow`（`disabled: true`），健康检查报 `missing`，而 0.4 已移除这两个包；这是数据问题，不是插件代码回归。
- **修复 UI 冒烟滚动断言**：`PAGE_SCROLL = 900` 硬编码在 0.4 对比页（实际最大滚动 880）下导致「首帧就在记录位置」筛不到可达帧；阈值改为实际 `scrolled.top`（两处），不再写死 900。隔离冒烟通过，无 warnings、无 page errors。
- **新增「清理旧预设」（显式清理，不做兼容层）**：
  - **候选判定**：只取健康检查的 `missing`（包不存在/无根入口）与 `not-a-plugin`（包存在但无根模块入口）；`unreadable` 读取失败不是缺失证据，不纳入。`GET /state` 新增 `cleanup.candidates`（`id, name, kind, managed, overridden, locked, editable, rows:[{id,module}], groups, remaining, emptyAfter`）；只列可编辑预设，锁定的仍列出但界面禁用操作。
  - **剪除（prune）**：`pruneInvalidRows` 递归处理 `cordis:group`，只删除命中失效模块的叶子行（`disabled` 行/条件行同样按模块判定），不改入参；原本非空、剪后为空的组整体移除并计入 `removedGroups`，原本空组保留；其它行原样保留。已有托管条目更新 `plugins`，外部/内置声明写覆盖行（内置预设先按来源文件求值 `!!js` 配置）；写盘前只对发生变更的预设做预挂载校验（`probePresets`），失败不写。不会自动补入 0.4 内置预设新增的行。
  - **删除（delete）**：按声明位置处理——自建预设移除插入行（`delete`）、覆盖条目移除覆盖行恢复当前原声明（`revert`）、外部声明写禁用墓碑（`disable`）；锁定的跳过（`skipped: locked`），不可编辑的跳过；无变更不写盘。
  - **HTTP 契约**：`POST /plugins/preset-studio/presets/cleanup`，请求 `{ revision, ids, mode: 'prune' | 'delete' }`；响应带 `ok`、`mode`、`changed`、`skipped`、`revision`、`applied`/`appliedNow`；revision 冲突返回 `{ ok: false, conflict: true }`；复用 `applyAndReconcile`（写盘 → HMR reconcile → 失败回滚）。
  - **UI**：顶栏只在 `state.cleanup.candidates.length > 0` 时出现「清理旧预设」按钮（aria-label 同名）；面板 `.ps-cleanup` 说明只移除失效行（空组一并移除）、不自动生成或改写其它行、删除按声明位置处理；默认全选未锁定候选，锁定项 checkbox 禁用并提示；两个动作「清理所选失效行」与「删除所选预设」，删除采用两段确认（第一次变「确认删除所选预设」，第二次才执行，无浏览器 confirm 弹窗）；存在未保存草稿（dirty）时禁用并提示先保存/放弃；成功后结果区显示「已清理 N 个预设，移除 M 行失效引用。」或「已处理 N 个预设。」并重读 `/state`，面板保持打开（候选清空时显示「没有需要清理的旧预设。」），顶栏按钮在候选为空时消失；失败/冲突显示在结果区；点击候选名可跳到标准页对应预设。
  - **明确不做**：不做旧预设兼容层、不自动迁移、不自动生成新预设、不自动替换或猜测替代包；不迁移 `config.mode`、`executionMode`、`scriptPersistence`、`replScoped` 等旧配置键；不把 0.4 内置预设新增的行自动补进旧预设。兼容与迁移只保留为显式清理/删除。
  - **真实 profile 推演**：只读推演显示 `ptc-mini`、`cordis-ptc` 各会移除 2 行失效引用、其余 24 个顶层行保留；未在真实 profile 实际执行清理。
- **测试**：`test/unit.mjs` 60 → 68 项（新增 8 项清理纯函数测试）；`bundle/` 的 `npm run check` 通过（含 `node --check lib/cleanup.mjs`）。UI 冒烟新增清理端到端断言：种入 `legacy-cleanup` / `legacy-delete`、打开面板、只选一个执行 prune 并验证只删该预设的失效行、另一个两段确认删除、删除后该预设消失且健康检查 `errors: 0`、候选清空、顶栏入口消失、面板可关闭、1366px 无横向溢出、page errors 为空。

## 0.10.2 — 界面改版：先让信息看得懂

- **包抽屉可以收起**：标准页顶栏的包图标切换右栏，收起后编辑区直接拿走那 332px——在 1366px 的窗口里，这是「挤」与「不挤」的差别。状态记进 `dsh.preset-studio.view.v1` 的 `drawerOpen`，切面板和整页刷新都保持。
- **预设状态收敛成两维、一套 chip**：来源（插件声明 / 已覆盖；自建是默认，不标注）与状态（代号冲突、无法挂载、未保存、已禁用、锁定）。可执行的问题排在最前，每条预设最多 3 个 chip，其余折成 `+N`，悬停给出完整清单；自建小节新增「来源与状态」图例（`?`）。
- **没有改动**：行级标识（Host 冲突红框、未开 bundle 黄框、条件行徽标）保持原样，它们说的是「这一行」而不是「这个预设」；路由、托管块、`/state` 字段不变。
- **健康检查（只查引用，不评价设计）**：顶栏「检查」按钮打开一份报告，逐预设列出：① 行引用的包不存在（卸载、升级改名）；② 引用的包不是插件（没有根模块入口，如 CLI/构建产物）；③ 预设在 Loader 里没注册（无法挂载，附原因）；④ 代号冲突；⑤ 你覆盖过的内置预设发生了行漂移（内置新增/删除了行）。只报告不自动改，点预设名直接跳过去编辑。手工副本不参与比较——快照是选择，不是缺陷。
- **对比页新增「按包」视图**：按包归并差异，直接回答「换过去之后哪个包多了/少了行、哪些行变了」；展开看具体行。按 row id 对齐的「按行」视图保留为高级视图，选择记进界面记忆。
- **已收录的包不再消失**：以前收录后整个包从抽屉里静默移除，用户只看到「怎么加不了」。现在抽屉底部有一个「已收录」分组，列出整个包都进了当前预设的项，并说明去「结构」视图看位置、改启停与配置。
- **空状态给出口**：预设列没有自建预设、编辑器还没有选中预设时，各给一个「新建空白预设」按钮，而不是一句空话。
- **「简易」改叫「快速设置」**：它本来就不是「简化版编辑器」，而是四个字段的轻量编辑；页内标题同步。
- **可读性小修**：左栏 248→268px，预设行与分组标题的间距、字号微调；键盘焦点恢复可见（原来 `:focus-visible` 被整体关掉，只能靠鼠标）。
- **冒烟新增**：抽屉折叠后编辑区宽度增加 > 250px、`.ps-search` 消失，再展开宽度还原；空状态有新建按钮；打开工坊的读数由「恰好 1 次」放宽为「1–3 次」——新建 profile 的首次 reconcile 会多读一次，原来的断言会把正常重挂载当死循环。

后续（同一版次继续）：对比页的有效构成视图、包抽屉的「为什么不能收」引导、简易页改称快速设置、空状态与密度切换。
## 0.10.1 — 新建预设菜单不再把同一个预设列两次

- **修复：点开「新建预设」，每个自建预设出现两次**。左栏从 0.6.5 起按 id 合并「本地草稿」与「Host 名单」，但复制菜单把两个列表直接拼接——自建预设在两边都有，于是「极简 PTC 模式」「PTC 创造模式」各出现两遍，四条菜单项其实只有两个预设。现在菜单与左栏读同一份 `mergeCustomRows` 结果，一个 id 一条。
- **菜单文案不再有歧义**：菜单项改用与简易页/对比页下拉相同的 `presetChoiceLabel`，同名条目追加 ` · <id>`，点之前就能分清复制的是哪一个。
- **UI 冒烟新增两条断言**：菜单的自建条目数等于左栏自建行数、菜单文案无重复。旧代码把自建条目列两遍（隔离实例里 3 行会变 6 条），这两条正卡住这个差。
- 契约不变：HTTP 路由、托管块格式、`localStorage` 键、`/state` 字段均未改动，纯客户端渲染修复。

## 0.10.0 — 与系统内置预设同一套管理；修复 0.3.0 升级后「聊天」预设失效

- **修复：升级到 DSH 0.3.0-rc.1 后自建「聊天」预设失效（`Duplicate agent preset: chat`）**。宿主这次新增了内置预设 `chat`（`dsh-web-app/presets/chat.patch.yml`，不写 `name`），而工坊把内置名单硬编码成 minimal/standard/ptc/cordis 四项：既没把它当内置预设，也不阻止用户再用同一个 id。用户此前自建的「聊天」(id `chat`) 与它撞 id，第二条声明注册失败、从模式选择器里消失。现在内置名单从安装目录 `presets/*.patch.y[a]ml` **动态读取**，自建 id 与内置/其它插件声明相同时 `/state` 标 `conflict`、`/save` 拒绝创建并提示改代号，界面给出一键改代号（保存时自动删掉旧插入行）。
- **变更：所有预设同一套管理**。设置页把内置与自定义分开展示是宿主的规则，但工坊内部不再有「官方只读 / 外部需接管 / 自建」三套流程：内置预设、其它插件声明的预设、自建预设都在同一列表里，带来源徽标（内置 / 插件声明 / 自建 / 已覆盖）。编辑内置或插件声明的预设**不需要先接管**——第一次修改进入草稿，保存时按原 Loader 行 id 写覆盖行（DSH 官方文档支持的覆盖写法），只改本 profile，不改原插件；内置预设的覆盖可一键「恢复默认」。
- **删除语义按声明位置决定**：自建 → 删插入行；覆盖 → 删覆盖行、恢复原声明；内置/插件声明本身 → 写禁用墓碑；新增「启用」把墓碑撤掉（`POST /presets/enable`）。
- **兼容：覆盖内置预设时先求值 `!!js` config**。内置声明的表达式是按自己的 bundle 文件求值的（如 Creator 的 `customSkillDirs`），搬进 profile 补丁会指向错误锚点；现在保存覆盖前按内置预设来源文件求值并落成具体值，与「复制官方预设」同一条路径。
- **健壮性：内置名单解析有三条路**。`process.resourcesPath`/`execPath` 定位（桌面 ASAR）、`@deepseek-ai/dsh-web-app/package.json` 模块解析兜底（npm 安装/源码检出）、都读不到时退化为只按 Loader 声明判断——功能不中断。
- **界面**：内置预设显示与设置页一致的本地化名称（标准模式 / 聊天模式 / PTC 模式 / 极简模式 / 创造模式），未知新内置预设回退显示 id；弱化「接管」「外部」文案；冲突行显示可点击的「改代号」；已禁用预设显示「启用」。
- **修复：简易页遇到没有 persona 行的预设会卸载整个主区**。空白预设的行列表是空的，简易页原来用 `persona === null` 判空，`findPersonaRow` 返回的 `undefined` 漏过去，读到 `persona.config` 时抛 `TypeError`；DSH 的 slot 捕获渲染异常后卸载该面板，主区只剩侧栏。现在缺行统一归一为 `null`，并把人设输入框做成「没有行也能写」：输入即新增一行 `@deepseek-ai/dsh-persona`（`config.prefix`，放在最前），空白预设可以在简易页从零写完人设，到标准页能看到这一行。
- **UI 冒烟加固**：除 `window.onerror` / `unhandledrejection` 外同时捕获 `console.error`——slot 崩溃这类由 React 报告、不会触发窗口错误的失败从此会让冒烟直接报出原始堆栈；新建预设菜单按本地化名称（并兼容 id）选择官方预设。
- **不做版本钉子**：不声明 `engines.dsh`。DSH 仍在 rc，钉版本会让一次升级直接拒绝加载整个工坊；抗升级靠动态发现 + 能力探测 + 预挂载校验 + 冲突可见。取舍见 [ADR-0007](docs/adr/0007-uniform-preset-management.md)，升级差异调研见 [docs/upgrade-0.3.md](docs/upgrade-0.3.md)。
- `test/unit.mjs` 49 → 55 项（新增内置名单目录发现、重复声明冲突、删除模式选择 3 项，含合成 `presets/` 目录夹具）；隔离实例 E2E 覆盖冲突拒绝/改代号/覆盖内置/恢复默认/禁用与启用。

## 0.9.0 — 行配置说明：这一行能设置什么、每项是什么意思

- **新增：配置项说明**。行配置编辑器里，简单字段下方就地显示该字段的说明；底部「配置项说明 · 共 N 项」展开后是这一行接受的全部配置项——键名、类型、是否必填、默认值、范围/枚举、说明；嵌套字段按 `modelPolicies[].provider`、`providers.<键>.baseURL` 这样的路径展示。
- **两个来源**：键集来自插件自己的 Config schema（已挂载行直接用 runtime 上的 schema，仅预设行回退到解析包导出的 `Config`），是权威的「能设置哪些键」；文字说明来自安装目录里随应用分发的生成配置目录 `@deepseek-ai/dsh/docs/config-catalog.zh.md`（英文界面用 `config-catalog.md`），按包切段、解析其中的 `ts config-catalog` 接口块（含 `extends` 继承），再按字段路径贴到 schema 树上。第三方包没有目录条目时只显示 schema 事实。
- **没有 schema 的插件也能看**：像 `dsh-plan-mode` 这样手写校验、不导出 schemastery `Config` 的包，退回用配置目录里名字以 `Config` 结尾的声明接口（`PlanModeConfig`）列字段；此时只有类型、必填与说明，没有默认值与范围。目录里只有构造参数/测试 seam 接口时不硬凑，直接当作「没有配置项」。
- **zod 声明的 Config 也认**：`dsh-action-cards` 用 zod（4.x）声明 Config，`export const Config` 不是可调用的 schemastery schema，此前会被误判成「没有配置」。现在适配 zod v3/v4：读 `shape`、`checks`（min/max）、`entries`（enum）、`defaultValue`，把它投影成与 schemastery 相同的字段树。
- **可审计的覆盖**：`GET /plugins/preset-studio/config-reference/audit` 一次列出当前 profile 全部行的分类。全量核对安装里 338 个官方包：149 个 `schema`、1 个 `catalog`、183 个 `no-config`、4 个 `not-a-plugin`（没有根模块入口：CLI/构建产物/原生载荷）、1 个 `unreadable`（`dsh-desktop-host`，桌面引导包，导入即调 Electron）。profile 内的 206 行仍是 0 个 `unreadable`。`unreadable` 表示模块没能加载，是真问题，宿主会按模块名记一次 warn；`no-config` 不再被误报成「读不到 schema」。
- 最初实现的「用一句话生成 config 草稿」方向不对，已整体移除，不保留任何模型调用。
- **加固：写盘前校验渲染出的 YAML**（上游 issue #2 的尾部风险）。保存先写文件再 reconcile，若宿主在两步之间异常退出，回滚来不及执行，坏文件会留在磁盘上、之后每次启动都在同一行 parse 失败。现在 `applyTextAndReconcile()` 与锁定写入在落盘前先解析一遍渲染结果，解析不过就拒绝写入而不是覆盖已有文件。
- **回归测试：块标量正文**（上游 issue #2）。issue 报的是 0.7.0 的逐行归属判定把人设 `prefix: |` 正文里的 `## 标题` 当成外来注释搬出托管块；0.8.0 改成内容定位后该故障已不可复现（同一复现脚本在 v0.7.0 上确实产出非法 YAML，在当前代码上通过且幂等）。补三条回归：Markdown 标题正文、清单式提示词（含 `- ` 开头行与 `# locks:` 行）、折叠标量 `>-`，断言写回后仍是合法 YAML、正文留在块内、二次保存不动。
- `test/unit.mjs` 41 → 49 项（新增配置说明 5 项与块标量回归 3 项）。

## 0.8.0 — 托管模块改为内容定位，去掉末尾注释

- **根治：别的工具追加到文件末尾的配置行不再进入托管模块**。旧设计用首尾注释圈地；YAML 里文件末尾的注释是尾部注释，官方配置编辑器 `document.add()` 追加的行会插在它之前，也就是模块内部，下一次保存被整段重写吞掉。现在**不写末尾注释**：模块的最后一条是真实 YAML 条目，追加行落在它之后。
- **定位改为内容判定**：`scanModule()` 扫描顶层条目，只有本插件可能写出的完整形状（`preset-studio-<id>` + agent-preset 的 insert 组、接管覆盖行、无 name/config 的 disabled 墓碑、`# locks:`）算模块内容；首行注释只做说明，丢失不影响管理（`block.missingComment` 提示，可补回，不再拒写）。模块中间混入的外来行保存时上移到模块前。
- 旧 `# <<< …` 末尾注释在下次保存时删除；旧 studio 首行注释替换为 builder。行 id 前缀、HTTP 路由、`localStorage` 键不变。
- 验证：单测 41 项；真实 desktop profile dry-run（迁移后无末尾注释、追加行在模块外）；隔离实例 E2E 18 项（旧标记迁移、追加行落模块外、保存后保留、缺注释仍管理、补回注释）。

## 0.7.0 — 标记改名 Builder，旧 Studio 标记自动迁移

- **托管块标记从 `dsh-preset-studio` 改为 `dsh-preset-builder`**：起始行 `# >>> dsh-preset-builder managed block — 预设工坊维护，请勿手改标记内部`，结束行 `# <<< dsh-preset-builder managed block`。0.6.x 写下的旧标记仍能读取（`locateBlock()` 返回 `legacy: true`），下一次保存把整块重写为新标记，块内容与顺序不变；旧标记的孤儿块（缺起始行）修复时也直接落成新标记。
- **块内外来行与旧标记现在可见**：`/state` 的 `block` 新增 `foreign`（块内非本插件行数）与 `legacy`。工坊顶栏提示「托管块内有 N 行不属于预设工坊，保存时移到块上方」以及「保存后标记更新为 Builder」，用户不必自己发现。
- 行 id 前缀 `preset-studio-<id>`、HTTP 路由 `/plugins/preset-studio`、`localStorage` 键保持不变：改它们会让已保存的预设行与尚未刷新的页面失效，而它们不是用户可见的「备注」。
- `test/unit.mjs` 40 → 44 项（旧标记读取与迁移、旧标记块内外来行、旧标记孤儿块修复、混合标记）。

## 0.6.6 — 保存不再吞掉设置页追加的行

- **修复：保存预设会静默删除托管块内的非本插件行**（上游 issue #1）。DSH 设置页添加模型提供方时，官方 `configEditor` 用 `document.add()` 把 `- id: llm-pi-ai` 这类行追加到 YAML 序列末尾；而托管块的 `# <<< …` 结束标记在 YAML 里是尾部注释，永远排在文件最后，于是新行落在 BEGIN 与 END 之间。`replaceBlock()` 此前把整个标记区间当作本插件独占区域整体重写，下一次「保存预设」就把这些行直接丢掉——文件仍是合法 YAML、密钥还在 `~/.dsh/.credentials.yaml`，没有任何日志，用户只能重建提供方。
- **修法：按内容判定归属，外来行移到块上方**。`foreignBlockEntries()` 只把本插件可能写出的三种形状留在块内（全为 `preset-studio-<id>` 且 `name` 为 `@deepseek-ai/dsh-agent-preset` 的 `- insert:` 组、该模块的覆盖条目、`disabled: true` 且无 `name` 的墓碑）；其余顶层行与注释按原顺序原样移到 BEGIN 之上，再写新块。外来行 id 与块内行 id 不冲突，位置调整不改变合成优先级；第二次保存不再移动任何东西（幂等）。删除最后一条预设、块整体移除时同样保留外来行。
- 边界：块内被误判为本插件的行只会「不再被管理」，声明仍在文件里，不会丢；外来 `- insert:` 组、顶层注释、CRLF 块都有回归。已被吞掉的历史行无法自动恢复——本机 desktop profile 当前没有残留。
- `test/unit.mjs` 33 → 40 项（外来行保留/上移/幂等、外来 insert 组与注释、缺 `config.id` 的 agent-preset 行、缩进注释、接管与墓碑不被上移、CRLF、块移除后保留）。

## 0.6.5 — 一个预设只占一行

- **修复：自定义预设列出现「重影」**——同一个预设渲染成两行，点其中一行两行一起高亮。原因是自定义列把两个来源直接拼接：本地草稿，以及 Host 报成外部声明的同 id 预设；而选中态按 id 比较。现在按 id 合并成一行（草稿优先），`presetDirty()` 改为按对象同一性判断（同 id 的另一来源行不再永远显示「未保存」），复制预设生成的 id 也与 `/state` 里已有的 id 去重，从源头避免同 id 冲突。
- **修复：托管块丢了起始标记行后工坊静默停止管理**。`# >>> dsh-preset-studio managed block …`、只剩结束行时（`cordis.patch.yml` 被别的工具改写过：2026-11-15 的实例是工作区 `tools/clean-profile-preset.mjs` 删死条目时，把紧随其后的起始标记行当成上一条的尾部一起删了），块里的条目仍被 Loader 注册，但插件定位不到块：这些预设变成「外部声明」，此时再保存还会把同一批 `preset-studio-<id>` 写成第二份。现在 `locateBlock()` 报 `broken`，`/state` 带 `block: { found, broken }`，界面在顶栏下给出黄色告警，写操作直接拒绝并提示补回起始行。
- **新增：一键补回标记**。孤儿块的行是「`preset-studio-<id>` + `@deepseek-ai/dsh-agent-preset`」时，归属可以**从内容证明**，不必依赖注释行：`/state` 带 `block.recoverable` 与行号，顶栏告警旁出现「修复标记」，`POST /presets/repair-block` 把 `# >>> …` 原样插回该行的上一行，再走与保存相同的 reconcile + 失败回滚。接管条目（复用别的层行 id）与墓碑与手写声明无法区分，因此这类块**不**自动修，仍走手动路径。恢复是逐字节幂等的：把修好的文件删掉标记行再恢复，得到的字节与原文件完全相同。
- 排查记录（本机 desktop profile）：`cordis.patch.yml` 正处于这种状态——有 `# <<<` 结束行、没有 `# >>>` 起始行，`/state` 的 `revision` 是空块哈希 `da39a3ee…`；页面里旧的暖启动草稿与 Host 新报的外部声明各出一份，于是出现四行。配对修复在工作区脚本侧（行范围不再吞掉下一段的注释 + 写盘前校验标记行），不在本包内。
- `test/unit.mjs` 增至 30 项（列合并的一 id 一行、标记缺失检测）。

## 0.6.4 — 顶栏下的空隙，以及「本来就在原位」

- **修复：标准页顶栏下方有一条空隙**。滚动列的纵向 padding 放在滚动容器上，粘性头（预设列的「新建预设」）与内容因此总是停在离列顶 10–14px 的位置，往下滚时内容被挡在列顶之下，露出这条白带。改为滚动容器只留横向 padding、纵向留白交给内容：内容可以一直滚到列顶，粘性头严格贴边（实测 0px），不再有死区。
- **滚动还原改为「首帧即就位」**：不再「等内容安静 220ms 再写入」，而是在内容落地的那一帧、浏览器绘制之前写入（MutationObserver/ResizeObserver 的回调本来就在渲染前执行），因此第一帧画出来就已经在记录的位置，不会先闪一下顶部再跳过去。之后只保留 1.5 秒的纠正窗口：页面晚一拍把自己重置到顶部时仍能纠正，但不会无限拉锯。规则同步在 `bundle/lib/scroll-memory.mjs`。
- 隔离实例实测：连续采样 153 帧，内容可滚动的 151 帧里 **没有一帧停在顶部**；顶栏空隙为 0、粘性头贴边 0px；用户滚到顶部仍会被记住、页面重排归零不覆盖记录；复制官方预设保存的回归通过。
- `test/unit.mjs` 28 项（`shouldApply` 语义改为「首次立即写入、之后限窗纠正」）；`test/ui-smoke.mjs` 增加「首帧即就位」「滚动列贴边」「粘性头贴边」三组断言。

## 0.6.3 — 对比页不再闪动，滚动记忆重写

- **修复：打开工作台会反复重读状态、页面闪动**。0.6.2 让 `load()` 的副作用依赖 `warmState`，而 `warmState` 会在 `load()` 里被重新赋值，依赖每轮都「变化」，于是形成每秒十几次的 `/state` 请求循环；对比页因此反复重渲染、停在「读取中…」。改为挂载时定一次冷启动/暖启动，打开工作台只读一次状态。
- **滚动记忆重构**：原来的实现靠「武装位置 / 重排时间戳 / 多轮还原」几条补丁互相配合，容易出现来回跳。现在规则抽成 `bundle/lib/scroll-memory.mjs`（纯函数，`test/unit.mjs` 覆盖），`client.js` 只留一层 DOM 适配器：
  - 只记用户自己的滚动——非零位置，或 400ms 内确有 wheel/touch/pointer/key 输入（所以「用户滚到顶部」会记住，页面重排归零不会覆盖记录）；
  - 记住的位置只在内容停止变化 220ms 后写入一次，之后不再纠正，不与页面重排互相拉扯。
- 隔离实例断言：打开工作台只读一次状态、重开对比页最多两次写入且不出现 0↔900 来回、滚到顶部会记住、重排归零不覆盖记录、包抽屉跨页保位。`test/unit.mjs` 增至 28 项。

## 0.6.2 — 复制官方预设可保存、滚动位置也记住

- **修复：复制 Creator（创造模式）后无法保存**。内置预设的 `customSkillDirs` 是依赖「声明所在文件」的 `!!js` 表达式；复制到本 profile 后表达式仍指向原 bundle，预挂载时既求不出值、又通不过 `skill-filesystem` 的 schema，于是报 `$.customSkillDirs[0] expected string but got [object Object]`。现在 `/preset-source` 读取内置预设时按来源文件求值，副本里落成具体路径（如 `…\app.asar\dsh\node_modules\@deepseek-ai\dsh-agent-preset\skills`），复制即可保存；`disabled`/`isolate` 这类控制值仍是表达式，不落成字面量。
- 预挂载校验改为在「profile 补丁」这个锚点上求值各行的 config 表达式，因此手写表达式若在目标处跑不起来，会明确报出**哪一行、哪段表达式、什么错误**，并给出处理建议，而不是含糊的类型错误。不会挂载的行（`disabled` 为真，含分组禁用）不求值、不校验——这些行 Loader 本来就不加载，保持原样即可保存（例如临时禁用的行）。
- **滚动位置记忆**：标准页的三列（预设列表、组合区、包抽屉）与对比/简易页的主列，切面板再回来会回到原来的纵向位置；整页刷新同样恢复。只记用户自己滚动到的位置：内容是异步渲染的，页面重排会把容器顶回 0，这类「不是用户造成的归零」会被识别并还原，不会写进记录。
- **未保存草稿不再因切面板而丢失**（0.6.1 的草稿只活在当前页面会话里）：切回来仍是同一份草稿、同一条选中项，保存前的「有未保存的更改」提示也保留。整页刷新仍会丢草稿——需要保留请先保存。
- **新预设序号接在已有预设之后**：此前一律从 1 开始，和官方预设（1–4）撞号；现在取现有最大号 +1（首个自建预设是 5）。空白新建、从预设复制、简易页复制都走同一规则。
- 修复：删掉托管块里的最后一条预设后补丁文件会变成空文件，Loader 报「must be a top-level YAML array」；现在空文档回填 `[]`，只留注释时也会补一个 `[]` 锚点。
- `test/unit.mjs` 增至 25 项（表达式求值/禁用行豁免/YAML 往返/空补丁回填）；`test/ui-smoke.mjs` 增加复制官方预设并保存、新预设序号、对比页滚动位置三组断言。

## 0.6.1 — 离开再回来不丢位置

- **界面记忆**：切到别的侧栏面板、或整页刷新后回到预设工坊，仍停在上次的页面（简易/标准/对比）、选中的预设、结构/包视图、组合/YAML 标签页、折叠的分组与收录目标组；对比页记住 A/B 与「只看差异」，简易页记住基准与正在编辑的预设。
- 取「只记位置、不缓存数据」：每次挂载仍从 Host 重新读 `/state`，只有上一次成功的快照在页面进程内复用一次，切回来不再先闪「读取中…」；已被删除的预设 id、被移除的分组会落回默认，不会指向死引用。
- 位置记在浏览器 `localStorage`（键 `dsh.preset-studio.view.v1`，按源隔离），不写 profile、不构成第二套预设定义；清掉站点数据即回到默认布局。多窗口共享同一份记录，后写者生效。
- 未保存的草稿仍按原行为只在当前页面会话内有效：离开页面不会自动暂存改动，需要保留时请先保存。
- `test/ui-smoke.mjs` 增加「切面板再回来」「整页刷新」两组位置断言，并复核工作台确实随面板切换而卸载。
- 新增 `test/ui-smoke.mjs` + `test/ui-smoke.ps1`：临时 `DSH_HOME`、动态端口、临时 profile，自动关弹窗/开侧栏，断言 1366px 无横向溢出、对比页配置摘要/diffbar，以及简易页 ID 的清空占位、非法校验和保存回填；`-Screenshots` 供视觉评审。
- `bundle/client.js` / `bundle/index.js` 接入 ESLint（`no-unused-vars`、`no-undef`、`no-dupe-keys`、`no-unreachable`），并修掉 lint 发现的重复 `cancel` i18n 键和两处死代码；`npm run check` 先跑 lint，CI 同步生效。
- 发布文档补仓库改名后的 npm Trusted Publishing 重配步骤，以及 `-rc` 验证建议；README 开发段明确命令目录。

## 0.6.0 — 对比信息密度与简易页字段

- 对比页改为真正利用横向空间：内容区上限 1440px，补上 `box-sizing` 修复侧栏展开时的横向溢出；行高、字号和间距整体放大，不再挤成细线。
- 每一侧在模块名后增加一条**配置摘要**（如 `prefix: …`、`maxBytes: 128000`），相同配置也有上下文；分组路径与「继承」状态改为右侧小徽标。
- 配置差异改为整行宽度的 `diffbar`：左侧显示「Δ N 项配置不同」与变更字段路径，右侧展开/收起；展开后仍是字段级 A/B 表格。
- 简易页新增**预设 ID**（保存前可改，留空时输入框显示浅色「留空自动生成」，实际沿用背后生成的 ID）与**描述**两个通俗字段；ID 失焦/输入即时校验，非法或重复时禁用保存。
- 简易页简介与副标题同步改为「名称、ID、描述与人设」。
- 顶栏 profile 徽标限宽省略，窄窗口隐藏，避免右操作区被挤出。

## 0.5.1 — 简易配置与左右分列对比

- 原 0.5.0 标签因 npm provenance 要求 `repository.url` 与发布仓库一致而未发布；0.5.1 修正版本号与仓库地址后发布。
- 仓库更名为 `cningan/dsh-preset-builder`；托管块注释标记仍保留 `dsh-preset-studio` 字符串以兼容已有 profile，不要改。
- npm 的 Trusted Publishing 仍绑定旧仓库名；下次发布前需要在 npm 包设置里把 GitHub 仓库改为 `cningan/dsh-preset-builder`（workflow `publish.yml`、environment `npm-publish`），否则 Publish 会失败。
- 「简易」页从占位变为可用：选一个预设作基准，只改名称与 persona 提示词；官方/外部预设可一键复制为自定义副本再编辑。保存复用工作台草稿与保存链路，不展示行、组、包与 YAML。
- 对比页改为左右分列：预设 A/B 逐行并排，默认展示全部行；中间栏用 Git 风格标记（`−` 仅左侧、`+` 仅右侧、`~` 启停、`Δ` 配置、`↔` 分组、`=` 相同）。相同行不铺底色，只保留绿色匹配标记，避免整页染色。
- 配置差异下沉到**字段级**：按 config 的叶子路径展开（对象按键、数组按下标），逐项显示 A/B 值；新增 `configFields` / `configFieldDiff` 契约与单测，单测增至 20 项。
- 顶栏导航居中；左侧标题与副标题限宽并在放不下时省略，窄窗口下导航自动换到第二行。
- 对比页保留「只看差异」、交换 A/B、刷新；新增图例与字段级差异说明，配置差异可在行内展开。

## 0.4.0 — 三页导航与预设对比

- 顶栏新增三页胶囊导航：「简易」「标准」「对比」。标准页是原三栏工作台；简易页预留空页；对比页全宽展示两个预设的行级差异。
- 对比页：按 Loader row id 对齐叶子行，分「只在 A / 只在 B / 启停不同 / 配置不同 / 分组不同 / 相同」；有效状态继承祖先组（组禁用则子行禁用），条件行单列；配置比较与键序无关；每行显示分组路径与配置/分组差异徽标。
- 官方、外部与未保存草稿都可作为对比对象：自定义一侧直接读工作台草稿并标「含未保存草稿」，其它预设复用 `/preset-source` 并按 id 缓存；对比只读，不改任何文件。
- 默认两侧为当前选中的预设与官方 PTC（不存在时依次回退 Standard/Creator/Minimal），支持交换 A/B 与「只看差异」。
- 抽出 `bundle/lib/diff.mjs` 作为对比契约（与客户端内小份实现同步），单测增至 19 项。

## 0.3.3 — 规则契约、语义色与开发工具

- 抽出 `bundle/lib/rules.mjs`，把可收录、未开 Bundle、Host 冲突规则固定成单测的 golden contract；覆盖 Standard 的 `skill-filesystem` 不冲突、同 row id 冲突、预设禁用行不冲突、嵌套组与未开 Bundle 行。单测 15 项。
- 红色/黄色标记改用语义 CSS 变量，优先读取宿主 danger/warning token，缺失时才回退；徽标文字和行背景改为与 `currentColor`/`Canvas` 混合，改善深浅色主题可读性。
- 补充隔离 UI 冒烟文档（`test/ui-smoke.md`）；`bundle/package.json` 的 `check` / `test` 脚本继续由 CI 使用。

## 0.3.2 — Host 冲突改为按 Loader row id 判断

- 修复误报：同一模块在 Host 和预设里使用不同 row id 是 scoped 用法，不再标红。官方 Standard 的 `skill-filesystem` 与 Host 的 `skill-filesystem-global` 即属此类；Host 的 `skill-filesystem` 行本身是静态禁用。
- 红色「Host 冲突」现在只在预设行与当前 Host 已启用行 **同 Loader row id** 时出现，并继续列出具体 row id 与模块名；预设里已禁止挂载的行不参与检查。
- 说明文案与规格同步改为 row id 判据。
- `bundle/package.json` 增加 `check` / `test` 脚本，CI 改用 `npm run check`、`npm test`；工作区审计不再报缺少脚本。

## 0.3.1 — 冲突红标、未开 Bundle 黄标

- Host 冲突改为红色警告框，并逐行列出预设 row id 与模块名；对应的预设行加红边和「Host 冲突」徽标，明确是哪一行。
- 未开 Bundle 的警告框、行和包徽标改为黄色；警告框列出模块名与所属 bundle，预设行加黄边和「未开 Bundle」徽标。
- 冲突检查排除预设里已禁用（`disabled: true`）的行；保存仍不阻断，先给出可见提示。

## 0.3.0 — 未启用 bundle 单独成组，可提前收录

- 收录模型改为「bundle 状态 × 行状态」：已启用 bundle 仍只收静态禁用行；未启用 bundle 的行单独进入「非官方 · 未开 Bundle」「官方 · 未开 Bundle」，可以提前收录，包括该 bundle 内默认启用的行。条件行（平台/环境表达式）仍不收录。
- profile 直接依赖中声明了 `dsh.bundle.patch`、但不在 `dsh.profile.bundles` 的 bundle，现在会被读取；行带 `bundleActive`、`bundleName`、`bundleEnabled` 元数据。
- 抽屉四组 + 顶部冲突提醒；未开 Bundle 的行标「bundle 内启用 / 禁用」；编辑器显示「N 行来自未启用的 bundle」警告，保存不阻断。
- 编辑器新增 Host 冲突检查：预设行与当前 Host 已启用模块按模块名重合时，显示「N 行已在 Host 启用」警告；官方 Standard 不误报。
- 目的：官方实验性插件（如 Compute Use）在 bundle 未开启时可以提前体验；同时明确提醒启用 bundle 后可能与 Host 重复，建议先启用并确认行状态。
- 单测增加到 14 项（新增未开 Bundle 行元数据验证）。

## 0.2.13 — 明确收录按行判断，与包来源无关

- 规格和提示文案改为中性表述：官方包与第三方包使用同一判据。整包已启用时不显示，是因为没有可收录的行，不是因为它是第三方。
- 合成验证通过：在一个已启用的第三方 bundle 中放一行 `disabled: true`、一行启用行；抽屉只出现前者所属的包（「非官方 · 可收录」），后者不出现。启用 bundle 中只要有静态禁用行，第三方包同样可收录。

## 0.2.12 — 整包已启用的非官方插件不再单列

- 回退 0.2.8 引入的「非官方 · Host 已启用」常显区：整包行都已启用的第三方包现在完全不出现在抽屉里；只有已启用 bundle 中仍有静态禁用行或仅预设行时，才进入「非官方 · 可收录」。
- 原因收进「设计说明」和抽屉提示：Host 已经挂载，再收录会重复；没有可展示的包时，列表里不出现该区并不是遗漏。
- 官方包的 Host 已启用行仍保留「Host 管理」折叠区，便于查看它贡献了什么。

## 0.2.11 — 界面信息层级与配色收敛

- 说明按需披露：抽屉分区、排序、代号、保存校验都改成 `?` 气泡（悬停显示、点击固定）；顶部新增「设计说明」，解释 Host 与预设两层、为什么 Host 已启用的包和未启用的 bundle 不可收录。
- 关键词高亮只保留 Tool / Skill / Persona（含中文「工具 / 技能 / 人设」），不再给预设、上下文、会话等词加色，也不再用彩色底块。
- 去掉预设的字母头像、包的首字母图标与分区彩点；主色只留一个蓝色强调（新建、选中条、Tool），选中态改为细左条。
- 三栏与卡片内边距整体收紧，包标题允许换行，减少页面空旷感与信息噪音。
- 提示气泡改为固定定位并按视口夹取，点击空白或 Esc 关闭，避免被抽屉滚动容器裁切。

## 0.2.10 — 回退 0.2.9 的未启用 bundle 收录

- 回退 0.2.9：不再从已安装、但未在 Host 启用的 bundle 的 `cordis.patch.yml` 合成可收录行，也不再显示「未启用」徽标。未启用的 bundle 可能在之后的某次启动被启用为 Host 使用；预设再声明同一行会在那时重复挂载。
- 收录边界固定为两层：先判断 bundle 是否已启用装配，再判断它贡献的行是否未启用。已启用 bundle 里的静态禁用行可以收；未启用 bundle 的补丁行一律不收。该原则已写入 `SPEC.md`。
- 保留 0.2.8 的抽屉分组：非官方可收录 → 非官方 Host 已启用 → 官方可收录 → 官方 Host 管理。
- 保留 0.2.9 的另一处安全修正：仅预设包合成时会跳过 `!!js` 条件行。

## 0.2.9 — 未发布

- 已安装、但未在 Host 启用的第三方 bundle（例如 Blender、IM、Ops）不再从抽屉里消失：Host 会读取 profile 依赖中每个 bundle 的 `cordis.patch.yml`，把其中的行发现为「非官方 · 可收录」包，卡片标「未启用」「仅预设」，配置取自补丁；`!!js` 条件行跳过，避免条件翻转后重复挂载。
- 这类包和「仅预设」包共用收录/保存校验；收录后由预设挂载，不改变 Host 的 bundle 启用状态。

## 0.2.8 — 未发布

- 右侧包抽屉按来源分组：先列「非官方 · 可收录」，再列「非官方 · Host 已启用」（带原因说明），官方包排在后面。之前非官方但已在 Host 启用的包被压在两百多个官方包之后，几乎找不到；现在第三方包优先可见，且明确标注「Host 已启用、不可收录」，避免重复注册。
- 新增 `ci.yml`（push/PR 安装依赖、语法检查、单测、打包清单）与 `publish.yml`（推 `v*` tag 走 GitHub OIDC/Trusted Publishing 发布并自动开 Release；tag 与 `bundle/package.json` 版本不一致时先失败）。

## 0.2.7 — 未发布

- 预设项的未保存标记从小圆点改为「未保存」文字，并只标在真正有改动的预设上（之前只有当前选中项显示圆点）。
- 保存前可以修改预设代号：编辑区显示「代号」输入框，校验小写字母、数字、连字符，拒绝重名（含官方/外部预设）；保存后代号固定。
- 排序输入加上「排序」标签，不再出现孤零零的数字。
- 修复 `PresetItem` 引用未定义的 `t` 导致工作台主区崩溃的问题。
- npm 包名确定为 `dsh-preset-builder`（`dsh-preset-studio` 已被其它插件占用）；仓库名与侧栏显示名「预设工坊」不变。

## 0.2.6 — 未发布

- 自动发现「仅预设包」：Host 扫描托管/外部/官方预设声明里的模块，把不在装载树里的包（persona、工具调用方式等）补进包清单，标记 `presetOnly`；抽屉直接列出，带官方中文标题与简介。
- 收录时复制声明里的行配置作为合法起点（persona 会带上 `prefix`），避免新增行因缺少必填字段而挂载失败。
- 人设模板改为 `{"prefix": ""}`：persona 的必填键是 `prefix`，不是 `section`；`section` 仍按散文键走多行编辑。
- 右侧抽屉改为固定头部：搜索框和说明不随卡片滚动，只有卡片列表滚动，并加分隔线；连续滚动时搜索框位置不再抖动。
- 独立实例验证：种子预设声明 persona（`prefix: 测试人设`）后抽屉自动出现「智能体角色设定 · 仅预设」，收录并保存成功，`/state` 保留 `prefix`；列表滚动 1200px 时搜索框纵坐标不变。

## 0.2.5 — 未发布

- 去掉预设项的焦点外框：选中态只保留背景填充和左侧强调条，点击后不再留下多余黑框。
- 配置编辑支持多行：`section`、`prompt` 等长字符串/散文键改用多行文本框，换行原样保留；JSON 视图仍是兜底。
- 新增「添加行」：手动填入模块名、行 id 和 JSON 配置，可放进当前选中的结构组；带「人设模板」一键填入 `@deepseek-ai/dsh-persona`。仅预设使用的包（不在 Host 清单里）也能这样加入。
- YAML 输出改用块标量：含换行的字符串写成 `|-` / `|`，预览和落盘都保持可读。
- 移除「包未安装」的前端警告（仅预设包本来就不在 Host 清单里）；真正的挂载失败由保存时的预挂载校验报告。
- 独立实例验证：手动加 `persona` 行并填入两行 `section`，配置编辑器显示多行文本；用 `dsh-tool-web` 走通保存，`/state` 中 `config.note` 保留 `\n`，YAML 预览输出 `note: |-` 块。

## 0.2.4 — 未发布

- 收录规则收紧为「静态禁用才可收录」：`disabled: true` 的行是预设专用行；`disabled: !!js …` 的条件行由 Host 按平台/环境变量/profile 状态决定是否挂载，收进预设可能在条件翻转后重复挂载，因此不再提供收录入口。条件行在展开的包里标「条件启用」并带解释，`收录可用行` 只收静态行。
- 抽屉新增「Host 管理 · 不可收录」区，收纳全部启用或仅条件行的包，默认折叠、搜索时展开；包卡片显示「Host 已启用」或「条件行」徽标。
- GUI 舒适度：左栏新建按钮、保存栏、抽屉搜索在滚动时固定；预设列表更紧凑并显示分区计数；编辑区标题行重排（名称、排序、锁定、删除一行完成）；行悬停、按钮禁用、键盘焦点环、细滚动条等交互细节统一。
- 独立实例验证：插入 `disabled: !!js process.env.PRESET_STUDIO_PROBE !== '1'` 的探针行后，抽屉只给同包的静态行提供「收录此行」；`收录可用行` 保存结果只含静态行（无 `disabled` 字段），条件行未被写入。

## 0.2.3 — 未发布

- 包标题/简介跟随界面语言：`/state` 返回 `titles`/`descriptions` 本地化映射，客户端用 `ctx.locale.resolveText()` 解析（系统语言或设置里的语言选择）；第三方包只要带 `locale/*.json` 也走同一条路径，缺失时退回 manifest 名称/描述。
- YAML 视图支持未保存草稿：新增 `POST /yaml-preview`，用保存时的同一序列化器渲染当前草稿；新建或未保存时显示「草稿预览」标签，不再报「读取 YAML 失败」。
- 包卡片重排：中文标题、模块名、两行简介、操作区分行；长标题省略；复制 YAML 按钮在无内容时禁用。
- 独立实例验证：`dsh-tool-web` 卡片显示「网页搜索与读取工具」；新建空白预设切到 YAML 能立即看到 `- id: preset-studio-preset …` 与「草稿预览」提示。

## 0.2.2 — 未发布

- 包卡片显示官方中文名称与简介：读取各包 `locale/zh.json` 的 `meta.title`/`meta.description`。`pluginPackages.metaOf()` 返回的是本地化映射（`{en, zh}`），此前只接受字符串，所以全部退回包名。
- 抽屉过滤当前预设已经声明的行：按模块名判断，已收录的行不再出现，也不会重复收录。
- 包排序：非官方包置顶、官方包后置，卡片显示「第三方」徽标；搜索同时匹配中文标题与简介。
- 修复：选中没有 `plugins` 字段的预设时抽屉遍历崩溃（`walkRows` 对非数组输入直接返回）。
- 独立实例验证：搜索 `dsh-tool-web` 显示「网页搜索与读取工具 / 让 AI 搜索网页并读取页面内容。」；收录后该包从抽屉消失；保存结果为启用行（无 `disabled` 字段）。

## 0.2.1 — 未发布

- 包抽屉只提供**未在 Host 启用**的行：整包都已在 Host 启用的包折叠到列表底部，搜索时自动展开；包内已启用的行标「Host 已启用」且没有收录按钮。
- 收录静态禁用的 Host 行时，写进预设的行默认**启用**（此前会把 `disabled: true` 一起抄进预设，收进来就是死行）；平台条件行仍保留 `!!js` 表达式。
- 独立实例回归：`@deepseek-ai/dsh-tool-web` 收录后为启用行、保存后出现在注册表；`timer` 等 Host 已启用包只剩说明文字，没有收录入口。

## 0.2.0 — 未发布

- 自定义预设一视同仁：只有官方四个（minimal/standard/ptc/cordis）永久只读；其余全部归入「自定义」。
- 外部预设可「接管」：按原 loader 行 id 写覆盖声明，接管后可直接编辑。
- 锁定：任意自定义预设可锁定/解锁，锁定期间本插件不保存、不删除、不接管；名单存在托管块 `# locks:` 行。
- 删除即时生效：创建条目直接移除，接管/外部声明留下 `disabled` 墓碑，bundle 升级不会复活。
- 托管块升级为四类条目（insert、覆盖、墓碑、锁定名单）；保存只处理已托管预设。
- 服务冲突预挂载校验保留：保存前仍会实际挂载每个候选预设。
- 修复：删除后官方预设页仍显示该预设的问题（删除此前只改页面草稿）。
- 修复：新建自定义预设后主区白屏（`PresetColumn` 引用了已删除的局部变量）。
- 独立实例验证：新建 → 收录 → 保存 → 锁定 → 解锁 → 删除，以及外部声明「接管 → 编辑 → 删除墓碑」全部走通。

## 0.1.0 — 未发布

- 初始化仓库与规格（SPEC、词汇表、ADR）。
- 侧栏入口「预设工坊」与三栏工作台。
- 预设的新建、复制、改名、删除；声明写入 profile 用户补丁层的托管 `insert` 块，保存后热应用。
- 包抽屉、收录与自动包组。
- 行三态、平台条件行只读与平台徽标。
- 结构视图 / 包视图切换，组与 isolate 编辑。
- 行 config 表单 + JSON 编辑。
- 只读 YAML 视图与复制。
- `sidebarEntry` 配置项。
- 保存前预挂载校验：无法激活的组合（如直接收录宿主服务提供者）会被拒绝并给出 registry 诊断，不写文件；已损坏的预设在工作台中显示「加载失败」徽标与诊断。
