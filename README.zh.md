# 预设工坊（dsh-preset-builder）

一个 DSH profile 插件：在左侧栏提供一个工作台，用 GUI 构建自定义 Agent 预设，不必手写 YAML。

## 为什么要有它

DSH 的 Web 界面能查看预设配置（只读 YAML）、能把某个预设设为新任务默认，但不能创建或编辑预设。目前新增预设的唯一路径是开一个 Creator 会话让 Agent 写 YAML，或者手改 profile 的用户补丁层；内置预设（随宿主版本的 `presets/*.patch.yml`，0.3.0 起是 Standard、Chat、PTC、Minimal、Creator）也只能在设置页查看与设为默认。

## 它做什么

- 顶栏三页胶囊导航：「简易」「标准」「对比」。默认的「标准」就是三栏工作台；「简易」只改名称与人设提示词；「对比」左右并排两个预设。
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
- **托管模块靠内容定位，注释只是说明**：`cordis.patch.yml` 里的 `# >>> dsh-preset-builder managed block …` 起始注释被删掉也不影响读写，工坊仍按 `preset-studio-<id>` 行与 agent-preset 声明认出模块，顶栏给出非阻断提示和「补回注释」。**模块没有末尾注释**：别的工具（如官方设置页）把新配置追加到文件末尾时，行会落在模块之后，不会被下次保存吞掉。0.6.x 写下的 `dsh-preset-studio` 旧注释与 `# <<< …` 末尾注释在下次保存时自动迁移。
- 把包及其行收录进预设；多行包自动建同名包组，单行包直接呈现为一行。
- 包抽屉只提供**静态禁用**的行（`disabled: true`，即预设专用行）；Host 已启用或由条件决定的行不提供收录入口，避免条件翻转后重复挂载。**整包都已启用的包不显示在抽屉里**（官方与第三方同一判据，原因见「设计说明」）；官方包在 Host 已启用的行仍折叠在「Host 管理」区。当前预设已声明的行也会被过滤掉。
- 未启用的 bundle 单独进入「非官方 · 未开 Bundle」「官方 · 未开 Bundle」，可以提前收录；行上标「bundle 内启用 / 禁用」，编辑器和分组顶部提示启用该 bundle 后可能与 Host 冲突，建议先启用并确认行状态。
- 编辑器按 **Loader row id** 检查预设行与当前 Host 已启用行是否同 id；冲突用红色框列出具体 row id 与模块名，行上标「Host 冲突」。同一模块用不同 row id（如 Standard 的 `skill-filesystem` 与 Host 的 `skill-filesystem-global`）是 scoped 用法，不误报；未开 Bundle 用黄色框/黄边标出。
- 对比页：任选两个预设（官方、自定义、未保存草稿都行），左右并排、按 **Loader row id** 对齐，默认展示全部行。中间标记列用 Git 风格符号区分 `−` 只在左、`+` 只在右、`~` 启停、`Δ` 字段级配置、`↔` 分组、`=` 相同；仅左/仅右分别用红/绿底，启停琥珀、配置蓝，相同行不铺底色，只留绿色 `=`。每侧在模块名后显示一行配置摘要；配置差异用整行宽的 diffbar 展开为字段级 A/B 表格，「只看差异」可切换到过滤视图。自定义一侧直接读工作台草稿并标「含未保存草稿」，保存前就能比较。
- 说明按需出现：分区、排序、代号、保存校验用 `?` 气泡（悬停看、点击固定），顶部「设计说明」解释 Host/预设分层、为什么第三方包可能不出现。
- 关键词只高亮 Tool、Skill、Persona（含「工具/技能/人设」），帮助快速判断行/包的用途；不再满屏上色。
- 三栏布局与卡片内边距收紧，包标题可换行；主色只保留一个蓝色强调。
- 包卡片显示官方中文名称与简介（取自包内 `locale/zh.json`），非官方包置顶、官方包后置。
- 标题与简介跟随界面语言（设置里的语言或系统语言）；第三方包带 `locale/*.json` 时同样生效。
- 自动发现仅预设使用的包（如 persona、工具调用方式），直接从包里收录并带上声明中的配置；右侧搜索框固定，只有包卡片滚动。
- 未启用的 bundle 也能看到：profile 的直接依赖中声明了 `dsh.bundle.patch`、但没有列进 `dsh.profile.bundles` 的包，会单独分组并允许提前收录；启用后可能与 Host 冲突，界面会提示先启用 bundle 处理。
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

## 边界

- 内置预设可直接编辑（写覆盖行）；也可以复制一份再改成新预设。
- 运行时注册、没有 Loader 声明行的预设无法覆盖编辑，只能查看与复制。
- 锁定的预设不会被保存、删除或覆盖，界面只读。
- 不做「设为默认」「用此预设开新会话」（用官方设置页）。
- 不做 bundle 导出/导入；分享走 YAML 复制。
- 不给 Agent 工具，不做跨 profile 共享。
- 配置项说明按插件作者的源码注释原文显示（官方包多为英文），不做翻译；第三方包不在配置目录里时只列键、类型、默认值与范围。
- 插件绝不改动托管块以外的内容；覆盖别的层的声明只在你保存该预设时发生，且可恢复默认或写墓碑撤销。

规格见 [SPEC.md](SPEC.md)，英文说明见 [README.md](README.md)。

## 安装

仓库：<https://github.com/cningan/dsh-preset-builder>；npm 包名：`dsh-preset-builder`。

把本仓库的 `bundle/` 用 DSH 的 `plugin_manager` 安装为 bundle（`install_bundle`），或从 npm 按包名 `dsh-preset-builder` 安装。本机开发用 `link:` 指向 `bundle/`。Host 侧改动需要重启 DSH，纯界面改动刷新页面即可。

> 从旧包名迁移：0.2.7 起包名从 `dsh-preset-studio` 改为 `dsh-preset-builder`（旧名在 npm 上属于另一个插件）。以旧名 link 安装的 profile 需要先移除旧包，再按 `dsh-preset-builder` 安装并重启；托管块里的预设置不受影响。

## 状态

v0.10.0 可安装，适配 DSH 0.3.0-rc.1（内置预设 standard / chat / ptc / minimal / cordis）。已在**独立 DSH 实例**（独立 `DSH_HOME` 与临时 profile）中验证：内置预设按安装目录动态识别并显示本地化名称；与内置预置同 id 的自建预设在列表里标「代号冲突」、保存被拒绝、改代号后保存成功且内置预设不受影响；直接编辑内置预设写入 `preset-chat` 覆盖行（`overridden: true`，仍属内置）、「恢复默认」还原宿主声明；禁用内置 `ptc` 写墓碑并可重新启用。界面侧复验了三页胶囊、标准页三栏、新建/改代号/收录/保存/锁定、简易页 ID 清空与保存、对比页 diffbar 与草稿对比、1366px 无横向溢出。纯函数单测 55 项通过。

## 验证

- `node test/unit.mjs`：模块扫描与替换（内容定位、无末尾注释、旧格式迁移、追加行留在模块外）、空根替换、幂等、平台表达式解析、`!!js` 标签、覆盖/墓碑/锁定模型、多行块标量、仅预设包归并、内置预设目录发现、重复声明冲突判定、删除模式选择，以及对比契约（组状态继承、按 row id 对齐、启停/配置/分组差异分类、字段级配置摊平、重复 id、配置键序无关）。
- `ci.yml`：push/PR 安装依赖、ESLint + 语法检查、55 项单测、`npm pack --dry-run`。
- `pwsh test/ui-smoke.ps1`：隔离 UI 冒烟（临时 `DSH_HOME` + profile），断言 1366px 布局、对比页配置摘要/diffbar、简易页 ID 的清空/校验/保存链路；加 `-Screenshots` 另存视觉评审截图。
- HTTP 冒烟：`/state`、`/preset-source`、`/save`、`/presets/delete`（delete / revert / disable 三种模式）、`/presets/enable`、`/presets/lock` 均通过；冲突 id 保存被拒绝，删除后 registry 立即消失，锁定期间保存载荷被忽略。

## 发布

日常发布由 GitHub Actions 完成，不手工 `npm publish`：

- `ci.yml`：push/PR 安装依赖、ESLint + 语法检查、55 项单测、`npm pack --dry-run`。
- `publish.yml`：推 `v*` tag 触发，经 GitHub OIDC（Trusted Publishing）发布到 npm，并自动创建带 tgz 的 GitHub Release；tag 必须等于 `bundle/package.json` 的 version，否则先失败。
- 发布动作：改代码 → 在 `bundle/` 下 `npm version patch|minor|major` → `git push --follow-tags`。
- 只有首次建包允许人工 `npm publish`。
- **仓库改名后**，npm 的 trusted publisher 仍指向旧 owner/repo；先跑 `npm trust list dsh-preset-builder` 并重配（或先发一个 `vX.Y.Z-rc.1` 验证 OIDC），失败过的 tag 不要复用。`bundle/package.json` 的 `repository.url` 保持与当前仓库一致。

## 开发

需要带 profile 的 DSH 桌面端。准备好 bundle 目录后，用 `plugin_manager` 的 `install_bundle` 指向本仓库的 `bundle/` 安装。

命令在 `bundle/` 下运行：`npm install`、`npm run check`（ESLint + 语法）、`npm test`（55 项单测）。UI 冒烟从仓库根运行：`pwsh test/ui-smoke.ps1`（需要 `dsh`、`pnpm`、`ego-browser`，以及 full-access 终端）。契约见 [SPEC.md](SPEC.md)，领域词汇见 [GLOSSARY.md](GLOSSARY.md)，隔离 UI 冒烟步骤见 [test/ui-smoke.md](test/ui-smoke.md)。