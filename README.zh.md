# 预设工坊（dsh-preset-builder）

一个 DSH profile 插件：在左侧栏提供一个工作台，用 GUI 构建自定义 Agent 预设，不必手写 YAML。

## 为什么要有它

DSH 的 Web 界面能查看预设配置（只读 YAML）、能把某个预设设为新任务默认，但不能创建或编辑预设。目前新增预设的唯一路径是开一个 Creator 会话让 Agent 写 YAML，或者手改 profile 的用户补丁层；内置预设（随宿主版本的 `presets/*.patch.yml`，当前为 Standard、Chat、PTC、Minimal、Creator）也只能在设置页查看与设为默认。

## 它做什么

- 顶栏约 60px，采用 DSH 官方三条目分段导航：「快速设置」「标准」「对比」。默认的「标准」就是三栏工作台；「快速设置」用居中的安静表单改常用字段；「对比」左右并排两个预设。
- **界面记忆**：切到别的侧栏面板或整页刷新后回来，仍停在上次的页面、选中的预设、结构/包视图、组合/YAML 标签页、折叠的分组、收录目标组与各列的滚动位置；对比页保留 A/B 与「只看差异」，简易页保留基准与正在编辑的预设。只记位置、不缓存数据：每次打开仍从 Host 重新读取；未保存的草稿在切面板时不再丢，但整页刷新仍会丢，需要保留请先保存。
- **复制官方预设直接可用**：内置预设里依赖来源文件的 `!!js` 配置（例如 Creator 的 `customSkillDirs`）在复制时按来源文件求值成具体值，副本落到本 profile 后可以直接保存；若表达式在 profile 处求不出来，保存会说明是哪一行、哪段表达式以及如何修，而不是抛出 `expected string but got [object Object]`。
- 新预设的排序号接在现有最大号之后（内置预设当前占 1–5，所以首个自建预设是 6；宿主新增内置预设后自动顺延），不会和已有预设撞号。
- 左侧栏入口「预设工坊」，三栏工作台：预设列表、组合区、包抽屉。
- 简易页：选任意预设为基准，改名称、ID、描述与人设提示词并保存；内置与插件声明的预设直接保存为覆盖行，只有运行时注册的预设才先复制。空白预设还没有 persona 行时输入框为空，第一次输入会新增一行 persona。ID 在首次保存前可改，留空时输入框显示「留空自动生成」并沿用背后的自动 ID。行、组、包与 YAML 不出现，锁定预设只读。
- **所有预设同一套管理**：内置预设、其它插件声明的预设与自建预设都在同一列表里，带来源徽标（内置 / 插件声明 / 自建 / 已覆盖）。编辑内置或插件声明的预设不需要「接管」：第一次修改进入草稿，保存时按原 Loader 行 id 写覆盖行（只改本 profile，不改原插件），内置预设随时可「恢复默认」。内置名单从安装目录的 `presets/*.patch.y[a]ml` **动态读取**，宿主新增内置预设后自动跟上。
- **代号冲突可见可修**：宿主更新如果新增了与你自建预设同 id 的内置预设，工坊会标「代号冲突」并给出一键改代号，而不是让你的预设静默激活失败（这正是 0.9.0 升级到 DSH 0.3.0 后「聊天」预设失效的原因）。
- 从空白、任一内置预设或其它任一预设新建；可改名称、描述、排序；**保存前可改预设代号**（小写字母、数字、连字符，校验重名）。
- 有改动的预设显示「未保存」，未改动的保持安静；预设项的排序数字 `#n` 在各自容器内右对齐。
- 「锁定」对任意预设生效：锁定后工坊不改写、不删除它。
- 删除即时生效，语义跟着声明位置走：自建 → 删插入行；覆盖 → 删覆盖行、恢复原声明；内置或插件声明本身 → 写禁用墓碑（可随时「启用」还原）。
- **清理旧预设（显式清理，不做兼容/自动生成）**：顶栏只在存在候选时出现「清理旧预设」按钮；面板只列出引用了当前 DSH 版本已不存在插件（健康检查的 `missing` / `not-a-plugin`）的旧预设，勾选后可以一键「清理所选失效行」（递归移除命中失效模块的行，因此变空的组一并移除，其它行保持不动），或「删除所选预设」（自建删除插入行、覆盖还原当前原声明、其它层声明写禁用墓碑；删除需两段确认）。锁定的预设跳过并在面板中禁用；有未保存草稿时先保存或放弃。不自动迁移、不自动生成或改写其它行、不替换/猜测替代包。
- **托管模块靠内容定位，注释只是说明**：`cordis.patch.yml` 里的 `# >>> dsh-preset-builder managed block …` 起始注释被删掉也不影响读写，工坊仍按 `preset-studio-<id>` 行与 agent-preset 声明认出模块，顶栏给出非阻断提示和「补回注释」。**模块没有末尾注释**：别的工具（如官方设置页）把新配置追加到文件末尾时，行会落在模块之后，不会被下次保存吞掉。0.6.x 写下的 `dsh-preset-studio` 旧注释与 `# <<< …` 末尾注释在下次保存时自动迁移。
- 把包及其行收录进预设；多行包自动建同名包组，单行包直接呈现为一行。
- 包抽屉只提供**静态禁用**的行（`disabled: true`，即预设专用行）；Host 已启用或由条件决定的行不提供收录入口（条件行由 Host 在挂载时决定，工坊只标记并解释，不猜）。**整包都已启用的包不显示在抽屉里**（官方与第三方同一判据，原因见「设计说明」）；官方包在 Host 已启用的行仍折叠在「Host 管理」区。当前预设已声明的行也会被过滤掉。
- 未启用的 bundle 单独进入「非官方 · 未开 Bundle」「官方 · 未开 Bundle」，可以提前收录；行上标「bundle 内启用 / 禁用」，编辑器和分组顶部提示：启用该 bundle 后这些行会在 Host 侧出现，Host 与预设是独立作用域，通常可并存（预设取最近作用域）；若行提供服务需 isolate，否则预挂载校验会拒绝。建议先启用并确认行状态。
- **跨作用域不冲突，只查同一预设内的根工具注册表**：DSH 的 Host 与预设是独立作用域，Agent 使用最近作用域的根工具注册表，每个作用域只允许一个根。`@deepseek-ai/dsh-tool-registry-native` 让模型直接调用工具（`config.allow` 可限制工具名），`@deepseek-ai/dsh-tool-registry-ptc` 让模型通过 `run_code` 程序调用工具。官方内置 `chat` 在自己的预设作用域声明 `tool-registry-native`，与 Host 的同名同模块行并存，不标红。只有同一预设同时启用多个根工具注册表（native + PTC）时，编辑器才用红色框列出相关行并附模块名（保守跳过静态 `disabled: true`、条件 `disabled` 的行及组子树）；服务提供者未 isolate、会泄漏到 Host 根 realm 时，由保存前的预挂载校验拒绝。未开 Bundle 仍用黄色框/黄边提示。0.11.1 已移除旧的「Host 冲突」红框/红边/徽标。
- 对比页：任选两个预设（官方、自定义、未保存草稿都行），左右并排、按 **Loader row id** 对齐，默认展示全部行。中间标记列用 Git 风格符号区分 `−` 只在左、`+` 只在右、`~` 启停、`Δ` 字段级配置、`↔` 分组、`=` 相同；仅左/仅右分别用红/绿底，启停琥珀、配置蓝，相同行不铺底色，只留绿色 `=`。每侧在模块名后显示一行配置摘要；配置差异用整行宽的 diffbar 展开为字段级 A/B 表格，「只看差异」可切换到过滤视图。自定义一侧直接读工作台草稿并标「含未保存草稿」，保存前就能比较。
- 说明按需出现：分区、排序、代号、保存校验用 `?` 气泡（悬停看、点击固定），顶部「设计说明」解释 Host/预设分层、为什么第三方包可能不出现。
- 关键词只高亮 Tool、Skill、Persona（含「工具/技能/人设」），帮助快速判断行/包的用途；不再满屏上色。
- 视觉语言对齐 DSH 官方设计：语义 class 与宿主 `--dsw-alias-*` token、留白与分隔线分层；详见下方「界面设计语言」。
- 包卡片显示官方中文名称与简介（取自包内 `locale/zh.json`），非官方包置顶、官方包后置。
- 标题与简介跟随界面语言（设置里的语言或系统语言）；第三方包带 `locale/*.json` 时同样生效。
- 自动发现仅预设使用的包（如 persona、工具调用方式），直接从包里收录并带上声明中的配置；右侧搜索框固定，只有包卡片滚动。
- 未启用的 bundle 也能看到：profile 的直接依赖中声明了 `dsh.bundle.patch`、但没有列进 `dsh.profile.bundles` 的包，会单独分组并允许提前收录；Host 与预设是独立作用域，启用后这些行也会在 Host 侧出现，通常可并存（预设取最近作用域）；服务提供者需要 isolate，否则预挂载校验会拒绝，界面会提示先启用 bundle 并确认行状态。
- 配置编辑对 `section`、`prefix`、`prompt` 等长字符串改用多行文本框；YAML 输出为 `|` 块标量。
- 「添加行」可手动加入模块（带 `persona` 人设模板），覆盖仅预设使用的包；收录与手动添加都支持放进当前选中的结构组。
- YAML 视图可直接预览未保存草稿，并标注「草稿预览」，新建预设不再报读取失败。
- 行三态：启用、禁用（保留声明）、移出（删除行）。
- 结构视图（根 / 组 / 行）与包视图（按包归并行）可切换。
- 平台条件行（`disabled: !!js process.platform === ...`）只读，并显示平台徽标。
- 行 `config` 用常用字段表单编辑，复杂字段用 JSON 兜底。
- **配置项说明**：行配置编辑器里每个字段下方就地显示说明；「配置项说明 · 共 N 项」展开后列出这一行接受的**全部**配置项（键名、类型、必填、默认值、范围/枚举、说明），嵌套字段带完整路径（如 `modelPolicies[].provider`）。键集来自插件自己的 Config schema，文字来自随应用安装的生成配置目录（插件源码里的 JSDoc）；只读、本地，不生成配置也不调用模型。
- 只读 YAML 视图，一键复制。
- 插件配置项 `sidebarEntry` 可隐藏侧栏入口。

预设声明写入 profile 用户补丁层中按内容定位的托管模块（首行注释仅说明；`insert` 创建、按 loader 行 id 覆盖内置或插件声明、`disabled` 墓碑、`# locks:` 锁定名单），因此创建出来的预设就是普通的 `@deepseek-ai/dsh-agent-preset` 行：同一 registry、同一选择器，其它地方不需要任何特殊处理。保存经 HMR 热应用；HMR 不可用时界面会明确提示需要重启。

## 界面设计语言

0.12.0 把整套界面样式改为语义 class 与 DSH 宿主主题 token（`--dsw-alias-*` 的背景、边框、文字、主按钮、状态色与圆角），去掉蓝色渐变、悬浮上移与阴影、卡片套卡片，改用底色、留白和分隔线分层。

- 顶栏约 60px，官方 segmented 三段导航（快速设置 / 标准 / 对比）。
- 标准页左栏 252px、右栏 336px、编辑区自适应；容器 ≤1020px 时右栏改为覆盖层，≤880px 时顶栏换行。
- 预设列表选中为柔和底色加 2px 业务蓝条，未保存只显示一次；编辑器去卡片化，使用大号名称、轻量 meta 行与 sticky 保存条。
- 组合/YAML 改下划线页签，行树用分隔线与缩进；次要操作在 hover/focus-within 时显现，无 hover 的触屏常显。
- 插件库固定头部、安静的列表项与单一展开按钮（新增 `expandSection` / `collapseSection` 文案）；对比页用 4% 语义轻底＋2px 语义条＋符号并移除父级 `opacity`；快速设置居中 760px、无卡片表单；Help、菜单、健康检查与清理统一官方浮层风格。

全部功能、存储与接口契约保留；既有 UI 冒烟依赖的 class、`aria-label` 与可见文本保持兼容。

## 数据生命周期

- 托管块紧跟 BEGIN 后写入 `# schema: 1`；无版本旧块检测为 0，经显式注册的 `0→1` 迁移在正常写入时变为显式版本 1。当前这一步只显式化格式版本，不改变预设内容。
- `GET /state` 的 `lifecycle` 返回 `schemaVersion`、`latestSchemaVersion`、`pendingMigrations`，损坏时带 `parseError`；遇到更高版本或无法解析的块，所有写路由一律拒绝。
- 未知预设 config 键与行外层未知键经内部 `extra`/`wrapperExtra` 往返保留，不暴露给界面；未知行字段与行 Config 键随 `plugins` 保留。旧版界面保存时由 Host 从原块补齐，不会裁掉新版本字段。
- 写入在当前 Host 进程内按补丁路径串行（Windows 忽略大小写），先保留同目录单份 `<patch>.preset-builder.bak`，再用临时文件＋fsync＋rename 原子替换；reconcile 失败自动回滚且不清备份。备份只作恢复副本，不是真相来源。
- 清理接口支持可选 `dryRun: true`：复用同一套校验与激活探针，返回变更/跳过计划，但不写盘、不生成备份。

**边界**：schema 迁移只是托管块格式演进，不是旧预设语义迁移；旧预设继续不做兼容层、不自动迁移/生成或替换包。写锁仅限单进程，不提供跨进程锁、全文件 revision、`planId` 或自动 restore API；恢复备份只有一代。取舍见 [ADR-0008](docs/adr/0008-versioned-managed-data-lifecycle.md)。

## 边界

- 内置预设可直接编辑（写覆盖行）；也可以复制一份再改成新预设。
- 运行时注册、没有 Loader 声明行的预设无法覆盖编辑，只能查看与复制。
- 锁定的预设不会被保存、删除或覆盖，界面只读。
- 不做「设为默认」「用此预设开新会话」（用官方设置页）。
- 不做 bundle 导出/导入；分享走 YAML 复制。
- 不给 Agent 工具，不做跨 profile 共享。
- 配置项说明按插件作者的源码注释原文显示（官方包多为英文），不做翻译；第三方包不在配置目录里时只列键、类型、默认值与范围。
- 插件绝不改动托管块以外的内容；覆盖别的层的声明只在你保存该预设时发生，且可恢复默认或写墓碑撤销。
- 旧预设不自动迁移、不自动生成；提供显式清理（剪除失效行 / 删除或还原），不做旧预设兼容层；不迁移 `config.mode` 或 ptc-runtime 旧配置键。托管块 schema 版本迁移只改块格式，不等于旧预设语义迁移。

规格见 [SPEC.md](SPEC.md)，英文说明见 [README.md](README.md)。

## 安装

仓库：<https://github.com/cningan/dsh-preset-builder>；npm 包名：`dsh-preset-builder`。

把本仓库的 `bundle/` 用 DSH 的 `plugin_manager` 安装为 bundle（`install_bundle`），或从 npm 按包名 `dsh-preset-builder` 安装。本机开发用 `link:` 指向 `bundle/`。Host 侧改动需要重启 DSH，纯界面改动刷新页面即可。

> 从旧包名迁移：0.2.7 起包名从 `dsh-preset-studio` 改为 `dsh-preset-builder`（旧名在 npm 上属于另一个插件）。以旧名 link 安装的 profile 需要先移除旧包，再按 `dsh-preset-builder` 安装并重启；托管块里的预设置不受影响。

## 状态

v0.12.0 已验收。本版两项工作：① UI 对齐 DSH 官方设计语言，以语义 class 与宿主 `--dsw-alias-*` token 重做层级，收敛顶栏、预设列表、编辑器、插件库、对比与快速设置；全部功能与既有界面契约保留。② 托管块引入显式 schema 版本（`# schema: 1`）、`/state.lifecycle`、纯且幂等的逐步迁移、未知字段往返、损坏/更高版本写保护、单进程写锁、原子写与单份备份、reconcile 失败回滚、锁定预设遗漏保护，以及 cleanup `dryRun`；Windows rename 瞬时共享错误做有界退避重试。验证：`bundle/` 的 `npm run check` 通过，`node test/unit.mjs` 84 项单测通过（原 68＋新增 16，即首批 82 项＋Windows rename 重试 2 项）；完整隔离 UI 冒烟连续通过，详见下方验证。0.11.x 及更早验收记录见 SPEC 与 CHANGELOG。

## 验证

- `node test/unit.mjs`：84 项通过（原 68＋新增 16，即首批 82 项＋Windows rename 重试 2 项）——模块扫描与替换（内容定位、无末尾注释、旧格式迁移、追加行留在模块外）、空根替换、幂等、平台表达式解析、`!!js` 标签、覆盖/墓碑/锁定模型、多行块标量、仅预设包归并、内置预设目录发现、重复声明冲突判定、删除模式选择、根注册表冲突判定（`rootRegistryConflicts`：单根、native+PTC 双根、静态/条件 disabled、父组 disabled、未禁用组内嵌套）、清理旧预设纯函数（仅 `missing` / `not-a-plugin` 判失效、递归剪除、空组计数、保留原本空组、不改入参、候选判定），以及对比契约（组状态继承、按 row id 对齐、启停/配置/分组差异分类、字段级配置摊平、重复 id、配置键序无关）；以及 0.12.0 新增 16 项数据生命周期与写入重试检查（显式 schema 与旧块迁移、纯且幂等的逐步迁移、`parseError`/更高版本拒写、未知字段往返、备份与并发写锁、`/state.lifecycle`、锁定预设遗漏保留、cleanup dryRun、reconcile 失败回滚；Windows rename 瞬时 EPERM 重试不重写临时文件、四类可重试错误有界退避、非可重试错误立即失败）。
- `ci.yml`：push/PR 安装依赖、ESLint + 语法检查、84 项单测、`npm pack --dry-run`。
- `pwsh test/ui-smoke.ps1`：隔离 UI 冒烟（临时 `DSH_HOME` + profile），断言 1366px 布局、对比页配置摘要/diffbar、简易页 ID 的清空/校验/保存链路；清理旧预设端到端（种入两个带失效引用的旧预设、顶栏入口与 1366px 无溢出、只剪除所选预设的失效行、两段确认删除、候选清空、入口消失、面板可关闭、page errors 为空）；0.11.1 新增内置 `chat` 回归断言（选中官方 `chat` 后 `tool-registry-native` 行仍在，页面不出现 `Host 冲突` / `Host 已启用行同 id` / `可能重复注册`，行上无 `Host 冲突` 徽标）。滚动断言按实际 `scrolled.top`，不再硬编码 900。加 `-Screenshots` 另存视觉评审截图。0.12.0 的 UI 改版仍遵守既有结构断言；完整隔离 UI 冒烟已连续通过（1366×839、page errors 为空，清理旧预设 prune/delete、对比、快速设置、滚动记忆等全部断言）。冒烟脚本收尾（9e33b5a）在停止 server 与端口 owner 后 Wait-Process，再对临时目录 Remove-Item 有限重试 20×200ms，清理异常不再覆盖真实测试结果。另由 lead 在隔离实例检查 1440×900、1366×839、1024×839 的浅色与深色截图：无横向溢出，主按钮语义色正确。
- HTTP 冒烟：`/state`、`/preset-source`、`/save`、`/presets/delete`（delete / revert / disable 三种模式）、`/presets/enable`、`/presets/lock` 均通过；冲突 id 保存被拒绝，删除后 registry 立即消失，锁定期间保存载荷被忽略。清理接口 `POST /plugins/preset-studio/presets/cleanup` 经 UI 冒烟的 prune / delete 流程覆盖。

## 发布

日常发布由 GitHub Actions 完成，不手工 `npm publish`：

- `ci.yml`：push/PR 安装依赖、ESLint + 语法检查、84 项单测、`npm pack --dry-run`。
- `publish.yml`：推 `v*` tag 触发，经 GitHub OIDC（Trusted Publishing）发布到 npm，并自动创建带 tgz 的 GitHub Release；tag 必须等于 `bundle/package.json` 的 version，否则先失败。
- 发布动作：改代码 → 在 `bundle/` 下 `npm version patch|minor|major` → `git push --follow-tags`。
- 只有首次建包允许人工 `npm publish`。
- **仓库改名后**，npm 的 trusted publisher 仍指向旧 owner/repo；先跑 `npm trust list dsh-preset-builder` 并重配（或先发一个 `vX.Y.Z-rc.1` 验证 OIDC），失败过的 tag 不要复用。`bundle/package.json` 的 `repository.url` 保持与当前仓库一致。

## 开发

需要带 profile 的 DSH 桌面端。准备好 bundle 目录后，用 `plugin_manager` 的 `install_bundle` 指向本仓库的 `bundle/` 安装。

命令在 `bundle/` 下运行：`npm install`、`npm run check`（ESLint + 语法）、`npm test`（84 项单测）。UI 冒烟从仓库根运行：`pwsh test/ui-smoke.ps1`（需要 `dsh`、`pnpm`、`ego-browser`，以及 full-access 终端）。契约见 [SPEC.md](SPEC.md)，领域词汇见 [GLOSSARY.md](GLOSSARY.md)，隔离 UI 冒烟步骤见 [test/ui-smoke.md](test/ui-smoke.md)。
