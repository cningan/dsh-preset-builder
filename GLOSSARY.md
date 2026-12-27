# 预设工坊词汇表

本词汇表只定义领域术语，不含实现细节。

## 语言

**Agent 预设（Agent preset）**：新建会话时可选择的一套 Agent 能力组合，由插件行与结构组构成；它决定模型可用的工具、提示与运行方式，不是权限策略。
_Avoid_: 会话模式、权限预设、配置模板

**预设声明（preset declaration）**：组合树中的一条 `@deepseek-ai/dsh-agent-preset` 行，字段为 `id`、`name`、`description`、`order`、`plugins`。
_Avoid_: 预设文件、预设目录

**官方预设（official preset）**：随 DSH 安装包声明的内置预设（当前为 Standard、Chat、PTC、Minimal、Creator），显示名由界面文案提供；在工坊里可直接编辑（保存为覆盖行）或恢复默认，内置名单从安装目录动态读取。
_Avoid_: 内置预设、系统预设

**自定义预设（custom preset）**：除官方四个以外的一切预设——无论由本插件创建、用户手写，还是其它插件包声明。默认由本插件管理，可被锁定。

**已托管预设（managed preset）**：托管块内有创建条目或覆盖条目的自定义预设；可直接编辑组合与元数据。

**外部预设（foreign preset）**：由其它补丁层声明、托管块内尚无对应条目的自定义预设；可在工坊中直接编辑，保存时按原 Loader 行 id 写覆盖行（旧流程称为接管）。

**接管（adopt）**：按外部预设原有的 loader 行 id 写一条覆盖声明，把它的组合纳入本插件的托管块。

**锁定（lock）**：把自定义预设标记为「不归本插件管理」；锁定期间不保存、不删除、不接管，界面上只读。

**删除墓碑（tombstone）**：`- id: <loader 行 id>` + `disabled: true` 的补丁条目，用于在删除接管或外部预设后压制原声明，避免其随 bundle 升级复活。
_Avoid_: 删除标记、备份

**插件行（plugin entry）**：预设组合中的一个组成项，`name` 指向提供能力的包，可携带 `config` 与 `disabled`。
_Avoid_: 插件、工具（行不一定注册模型工具）

**Host 行（Host row）**：在 profile 装载树（Host 作用域）中挂载的插件行；与预设行分属不同作用域，跨作用域同名、同 row id 或同模块不构成冲突。若预设行提供服务提供者但未 `isolate`，会泄漏到 Host 根 realm。
_Avoid_: 全局插件、系统插件

**预设行（preset row）**：预设在自身作用域（预设 scope）内挂载的插件行；由 `config.plugins` 声明，随预设启用。
_Avoid_: 会话插件

**可收录行（collectable row）**：已启用 bundle 中当前被**静态禁用**（`disabled: true`）或仅预设提供的行；未启用 bundle 中非条件行也列为可提前收录，但归入「未开 Bundle」组并带作用域/未开 Bundle 提醒。条件行不算；收录后默认在预设内启用。
_Avoid_: 可用行、空闲插件

**未启用 bundle（inactive bundle）**：已安装为 profile 直接依赖、声明了 `dsh.bundle.patch`，但不在 `dsh.profile.bundles` 列表里的 bundle。它的行现在不被 Host 挂载，工坊单独分组并允许提前收录；启用该 bundle 后这些行会在 Host 侧出现，Host 与预设是独立作用域，通常可并存（预设取最近作用域），服务提供者需 `isolate`。它不是「仅预设包」。
_Avoid_: 未安装插件、禁用插件

**未开 Bundle 行（off-bundle row）**：来自未启用 bundle 的补丁行。标 `bundleActive: false`，并带 `bundleName` 与 `bundleEnabled`（在该 bundle 内是否启用）；可以提前收录，条件行除外。
_Avoid_: 禁用插件、未安装插件

**根工具注册表（root tool registry）**：安装在某个作用域、决定该作用域内 Agent 如何调用工具的一等插件行；`@deepseek-ai/dsh-tool-registry-native` 让模型直接调用工具（可用 `allow` 限制工具名），`@deepseek-ai/dsh-tool-registry-ptc` 让模型通过 `run_code` 程序调用工具。Agent 使用最近的根，每个作用域只允许一个根。
_Avoid_: 工具注册表（泛称）、工具插件

**作用域（scope）**：DSH 隔离插件注册与工具视图的上下文层级（Host、预设、Agent 各是不同 scope）；行 id 只需在同一组合/Loader 树内唯一，跨作用域同名同 id 不构成冲突。
_Avoid_: 全局注册、命名空间

**根注册表冲突（root-registry conflict）**：同一预设组合内启用了多个根工具注册表；与 Host 同名的行不算冲突。
_Avoid_: Host 冲突、重复注册（用于跨作用域）

**仅预设包（preset-only package）**：只被预设声明挂载、不在 Host 装载树里的包（如 persona）。包抽屉会从预设声明里自动发现它并标「仅预设」；「添加行」仍可手动加入任意模块。
_Avoid_: 未安装包

**结构组（composition group）**：`name: cordis:group` 的行，用于组织子行；不设 `isolate` 时只是文件夹，设了才是服务隔离边界。
_Avoid_: 包组（包组是本插件自动创建的、以包命名的结构组）

**包（package）**：插件行的来源（`name` 字段指向的模块）。包不是预设结构中的节点。
_Avoid_: 模块、插件（同一包可贡献多行）

**包组（package group）**：收录一个多行包时自动创建的结构组，用于把该包的行收在一起。
_Avoid_: 插件分组

**平台变体（platform variant）**：`disabled` 为 `!!js` 表达式（如 `process.platform === 'win32'`）的行；它只在部分平台挂载。
_Avoid_: 平台插件、条件行（条件也可以是其它上下文）

**收录（collect）**：把一个包下**可收录的**行加入预设的动作。
_Avoid_: 安装、启用（收录不改变 Host 侧的安装与启用状态）

**禁用（disable）**：保留行声明但不挂载。
_Avoid_: 停用（口语可用，文档统一用禁用）

**移出（remove）**：把行从预设的 `plugins` 中删除。
_Avoid_: 卸载、禁用（移出与禁用不同）

**组合区（composition area）**：工作台中编辑当前预设结构树的区域。
_Avoid_: 画布、列表

**标准页（standard page）**：顶栏三页导航的默认页，即原有的三栏工作台（预设列表、组合区、包抽屉）。
_Avoid_: 配置页、主页

**简易页（simple page）**：顶栏三页导航中的轻量配置页，改预设名称、ID、描述与 persona 的 `prefix`；官方/外部预设会先复制为自定义副本；ID 留空时沿用自动生成值。不展示行、组、包与 YAML。
_Avoid_: 快速页、向导（当前不是多步向导）

**对比页（compare page）**：顶栏三页导航中的对比视图，左右并排任意两个预设，按 Loader row id 对齐，默认展示全部行，并标出只在一边、启停、字段级配置与分组路径差异。
_Avoid_: 差异表、DIFF 页面（口语可用，文档统一用对比页）

**字段级差异（field-level diff）**：把 config 摊平成叶子路径（对象按键、数组下标）后逐项比较，供对比页展示具体改了哪个配置项。区别于 Git 的逐行文本差异（intra-line diff）。
_Avoid_: 深配置、深度对比（不是标准术语；用字段级差异）

**包抽屉（package drawer）**：工作台中按包浏览、收录行的侧边区域。

**用户补丁层（user patch layer）**：profile 的 `cordis.patch.yml`，位于所有 bundle 层之后，可覆盖行配置、禁用行、插入新行。

**托管块（managed block）**：用户补丁层中由本插件维护的一段带注释标记的区域，含创建声明（`insert`）、接管覆盖条目、删除墓碑与 `# locks:` 锁定名单；插件只替换这段区域。
_Avoid_: 插件配置、数据文件

**热应用（hot apply）**：写入用户补丁层后经 HMR 立即重载组合，无需重启应用。

**草稿（draft）**：尚未保存、只存在于工作台内存与浏览器本地状态中的编辑结果。

**块标量（block scalar）**：YAML 中 `|` / `|-` 形式的多行字符串；本插件对含换行的配置值使用它，保留换行且可读。
_Avoid_: 多行字符串（口语可用，文档用块标量）

**失效引用（stale reference）**：预设引用的包未安装或行 id 已不存在的情况；不自动删除，只标记并提示。

**清理旧预设（preset cleanup）**：显式移除旧预设中引用了当前版本已不存在插件的行（以及因此变空的组），或删除/还原旧预设；不自动生成或改写其它行，不做自动迁移或兼容。
_Avoid_: 自动迁移、自动修复、兼容层、自动升级

**剪除（prune）**：清理旧预设时只移除命中失效模块的行；原本非空、剪后为空的组整体移除，原本空组保留，其它行不变。
_Avoid_: 自动替换、自动修复、删除预设

**删除/还原（delete / revert / disable）**：清理或移除预设时按声明位置处理：自建预设删除插入行，覆盖条目移除覆盖行并还原当前原声明，其它层声明写禁用墓碑（`disabled: true`）。
_Avoid_: 卸载、自动迁移、一键升级
