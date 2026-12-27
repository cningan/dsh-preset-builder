> 归档说明：本文件是 2026-12-27 针对本机 DSH 0.4.0-rc.1 的只读调研快照，记录相对上一次适配基线 0.3.0-rc.1 的宿主变化及其对「预设工坊」插件与预设数据的影响；宿主继续升级后请以当场调研为准。

# DSH 0.4.0-rc.1 升级调研（相对 0.3.0-rc.1）

调研对象：本机 Windows 桌面端 DeepSeek Harness，安装目录 `C:\Users\11029\AppData\Local\Programs\DeepSeek Harness`。
调研性质：**只读**。除本文件外未改动仓库文件、未改动 `C:\Users\11029\.dsh` 与 `app.asar`，未升级/安装/发布任何东西。

路径缩写（下文一律使用）：

- `P` = `C:\Users\11029\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai`
- `U` = `P\dsh\docs\upgrade-guide`
- `G` = `P\dsh-agent-preset\skills\dsh-doc\references`

`app.asar` 是归档文件，读取方式：用 `read` 工具直接读 asar 内文本路径，或用仓库工作区 `node tools\dsh-asar.mjs extract <asar内路径>` 抽到 `%TEMP%` 后检索。本轮抽取件在 `%TEMP%\dsh-upgrade-read\`（`upgrade-index.md`、`tool-registry.md`、`ptc-exec.md`、`compositions.md`、`presets-040\`、`webserver-*.md/ts`、`registry-readme*.md`）。

---

## 一、版本区间与事实来源

### 1.1 三个事实来源

| 来源 | 事实 | 证据 |
|---|---|---|
| 运行版本 | **0.4.0-rc.1** | `cordis_inspect` 的 `Runtime.getVersion` 返回 `0.4.0-rc.1`；从 `app.asar` 抽出的 `dsh/package.json` 中 `version` 同为 `0.4.0-rc.1` |
| 升级指南索引 | 区间内共 **7 个小节、58 条** | `U\README.md`（解出为 `%TEMP%\dsh-upgrade-read\upgrade-index.md`）的 `## v0.3.0-rc.1` 至 `## v0.4.0-alpha.3` |
| 本机安装 | 内置预设仍为 `standard`/`chat`/`ptc`/`minimal`/`cordis` 五个 | `P\dsh-web-app\presets\*.patch.yml`；隔离实例动态读取名单结果一致 |

上一次适配基线是 **0.3.0-rc.1**（`docs/upgrade-0.3.md`、`SPEC.md` 的 DSH 0.3.0-rc.1 升级复盘、README 的 0.10.0 验收记录）。本轮实测基线为 **0.10.2**（`bundle/package.json`），清理功能在 **0.11.0** 实现。

### 1.2 指南语义与覆盖范围

- 指南索引的语义是 **“`v<T>` 一节 = 从 v<T> 升到它的下一个版本”**，`v<T>` 是离开的版本、不是目标版本（`U\README.md:3-5`）。因此 0.3.0-rc.1 → 0.4.0-rc.1 覆盖七节：`v0.3.0-rc.1`（1 条）、`v0.3.0-rc.2`（11）、`v0.3.0-rc.3`（5）、`v0.3.0-rc.4`（13）、`v0.4.0-alpha.1`（12）、`v0.4.0-alpha.2`（15）、`v0.4.0-alpha.3`（1）。
- 本文只展开与**预设声明/预设数据、插件接口与 Web 路由**相关的条目；其余条目（工作区存储 v3、会话搜索流式端点、辅助模型、CUA 等）属于其他面，未逐条展开。

---

## 二、与预设数据/插件相关的破坏性变更

### 2.1 总表（旧行为 → 新行为 → 对旧预设/本插件的影响 → 证据）

| # | 变化（指南条目） | 旧行为 → 新行为 | 对旧预设 / 本插件的影响 | 证据 |
|---|---|---|---|---|
| 1 | 内置 Chat 预设收敛工具与工作目录提示（`v0.3.0-rc.2` / `chat-tools`） | 旧：内置 `chat` 在启用 CUA、变更请求、工作树等插件时也可能获得那些工具，并带常规 `Current working directory` 提示。新：只提供可用的 `web_search`/`web_fetch`，调用被排除工具返回 `UNKNOWN_TOOL`；省略常规工作目录提示（恢复旧会话时可能收到运行时上下文已失效通知）。 | 0.4 内置 `chat` 使用 `tool-registry-native`（`allow: [web_search, web_fetch]`）与 `optional-working-directory-context`，persona 保留 `includeRuntimeContext: false`。自建“类 chat”预设/旧复制件仍按自己的 `plugins` 列表运行，不会自动收敛；想与内置一致须手动对齐，或直接使用内置 `chat`。工坊动态读取内置名单，无需改名单。 | `U\v0.3.0-rc.2\chat-tools\guide.zh.md`；`P\dsh-web-app\presets\chat.patch.yml:11-31`（解出为 `%TEMP%\dsh-upgrade-read\presets-040\chat.patch.yml`） |
| 2 | 移除 workflow 与 Ralph（`v0.3.0-rc.3` / `workflow-ralph-removal`） | 旧：DSH 提供 `workflow`（JS 编排）与 `ralph`（每 Round 新开 agent）工具、执行引擎和实验性 Ralph 组合包。新：全部移除；打开 profile 时 DSH 会自动从已选组合包中移除已退役的 `@deepseek-ai/dsh-experimental-ralph-bundle`；已有 Session 仍可查看原始工具调用与结果。 | 指南要求从 `cordis.patch.yml`、组合包补丁和预设插件列表中删除 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow`、`@deepseek-ai/dsh-client-ui-workflow-run`、`@deepseek-ai/dsh-tool-ralph` 以及仅服务它们的 `workflowEngine` 隔离/注入配置。**本机真实 profile 的自建旧预设 `ptc-mini`、`cordis-ptc` 仍各带 `@deepseek-ai/dsh-workflow-ptc` 与 `@deepseek-ai/dsh-tool-workflow` 两行（`disabled: true`），工坊健康检查每次都报 `missing`**；即便被禁用，包不存在仍会被判为缺失。0.4 内置 `ptc` 已删除这些行，并新增 `progress-updates` 等行、把 `tool-todo`/`tool-schedule`/subagent 行改为启用。旧自建预设不会自动获得这些新行。 | `U\v0.3.0-rc.3\workflow-ralph-removal\guide.zh.md`；`P\dsh-web-app\presets\ptc.patch.yml`（`presets-040\ptc.patch.yml:15-16,37-38,106-109`）；本机 profile 只读核查（lead 核验）；工坊 `bundle\index.js:530-560,654-669` |
| 3 | 直接挂载工具注册表（`v0.3.0-rc.4` / `tool-registry-selector`） | 旧：自定义 preset/profile 用 `@deepseek-ai/dsh-agent-tool-presentation` 选择器，`config.mode: native\|ptc` 决定根工具注册表。新：该包不再随附；改用 `@deepseek-ai/dsh-tool-registry-native`（原 native）或 `@deepseek-ai/dsh-tool-registry-ptc`（原 ptc），并删除 `config.mode`；在 preset 的 `plugins` 列表里原位替换选择器、保留配置项 ID；未指定根注册表的 preset 会继承最近的根注册表。宿主保留的 `@deepseek-ai/dsh-tools` 服务拒绝 `mode` 字段；PTC 还需宿主提供 `systemPrompt`、`ptcRuntime`（支持 TypeScript）与 `workingDirectory`（基础组合包由 `system-prompt`、`ptc-runtime-node`、`working-directory` 提供）。 | 旧预设若仍写着选择器，设置页会显示 `<id> (@deepseek-ai/dsh-agent-tool-presentation): never started`；在注册表行配置里保留 `config.mode` 会被服务拒绝；把 PTC 注册表挂在另一个插件内的旧写法可能让宿主发现不了 `ptcRuntime` 依赖，导致仍可直接调用继承的原生工具。工坊自身不声明该选择器、也不写预设的根注册表，不受直接影响；受影响的是工坊里列出的旧预设内容本身。 | `U\v0.3.0-rc.4\tool-registry-selector\guide.zh.md:10-33`（解出为 `%TEMP%\dsh-upgrade-read\tool-registry.md`）；`P\dsh-agent-tool-presentation` 已不在安装内；0.4 内置 `chat.patch.yml:23-26`、`ptc.patch.yml:115-116`；工坊代码无该选择器引用 |
| 4 | Node PTC 运行时执行模式收敛（`v0.4.0-alpha.2` / `ptc-remove-execution-mode`） | 旧：`@deepseek-ai/dsh-ptc-runtime-node` 接受 `executionMode`（`persistent-in-memory`/`per-call`/`vm-script` 等）、`scriptPersistence`、`replScoped`，并提供 `./configuration` 的 `resolvePersistentExecution`。新：始终以严格模式 `scoped-repl` 求值（`retainsState: true`）；上述三个键对非默认值直接拒绝，原默认值（`executionMode: 'persistent-in-memory'`、`scriptPersistence: false`、`replScoped: true`）作为无效果值静默接受；`./configuration` 导出移除。跨调用状态保留改由 `PtcRunRequest.stateOwner` 决定。 | 旧预设若在 `@deepseek-ai/dsh-ptc-runtime-node` 或 `@deepseek-ai/dsh-cua`（`standaloneRunCode.runtime`）行配置里写了非默认值，升级后配置校验会失败；写默认值的能加载，但语义等同 `scoped-repl`（原 `per-call` 的顶层 `return`、非严格 `vm-script`、`_`/`_error` 都不可用）。工坊自身不配置 ptc-runtime 行，不受直接影响；但这是**配置键层面**的不兼容，不是“包不存在”，工坊按失效行清理不会自动删掉这些键，需要用户手动编辑预设内容。 | `U\v0.4.0-alpha.2\ptc-remove-execution-mode\guide.zh.md:10-22`（解出为 `%TEMP%\dsh-upgrade-read\ptc-exec.md`）；`P\dsh-ptc-runtime-node`、`P\dsh-cua` |
| 5 | Timer 服务迁移到 `std:timer`（`v0.4.0-alpha.2` / `cordis-std-timer`） | 旧：timer 服务键 `timer`、读取 `ctx.timer`，注入 `timer` 的插件可激活。新：服务键 `std:timer`，读取 `ctx.std.timer`（或 `ctx.get('std:timer')`）；`ctx.timer` 移除；注入 `timer` 的插件不再激活；`ctx.timeout/interval/throttle/debounce` 等 helper 仍混入 `ctx`，但消费插件必须注入 `std:timer`；Loader 行 id 仍可叫 `timer`。 | 与预设工坊及预设数据无直接关系（工坊代码不注入 `timer`、不读 `ctx.timer`，预设声明也不涉及 timer 服务）。记录在此是因为它属于同区间破坏性变更：自定义预设若带注入 `timer` 的插件，该插件将不再激活。 | `U\v0.4.0-alpha.2\cordis-std-timer\guide.zh.md:10-30`（已解出） |
| 6 | Web 路由鉴权默认值（0.4 契约与实测） | 旧：工坊以已认证浏览器界面内的 fetch 为验证口径，注册路由时未显式声明 `auth`。新：`WebRoute` 可声明 `auth`（`required`/`anonymous`/`deny` 或请求选择器），省略时默认 `required`，需要已认证的 Peer（`WebServer.authPolicy` 即 `auth ?? 'required'`）；匿名直达 `GET /plugins/preset-studio/state` 现在返回 401；浏览器/Electron 已认证界面内 fetch 仍正常。 | 工坊 `server.register` 未显式声明 `auth`（`bundle\index.js:53`），沿用默认 `required`。已认证的桌面/Web 界面不受影响；匿名脚本/curl 直连会被鉴权拒绝（本轮实测 state 路由为 401），这是鉴权行为不是插件回归。本轮不改为 `anonymous`：状态接口读写本机 profile，保持宿主默认鉴权更安全。 | `P\dsh-host-webserver\src\index.ts:775-785`（`authPolicy`：`auth ?? 'required'`）、`P\dsh-host-webserver\README.md` 的 auth 段（解出为 `%TEMP%\dsh-upgrade-read\webserver-index.ts`、`webserver-readme.md`）；`bundle\index.js:53`；隔离实例实测（lead 核验） |
| 7 | 预设注册表 `register` 返回 Promise（API 变化） | 旧：`@deepseek-ai/dsh-agent-preset-registry` 的 `register(definition)` 返回同步注销函数。新：`register(definition)` 返回 `Promise<dispose>`。`selectedDefault` 仍是 registry 条目的 volatile 字段；预设声明格式未变（`id`/`plugins` 必填，`name`/`description`/`order` 可选）；内置名单仍为五个。 | 工坊 `probePresets` 已按 Promise 处理（`const registration = registry.register(...)` 后接 `.then((dispose) => ...)`，`bundle\index.js:554-556`），无需改动；名单与声明格式无需迁移。内置 `ptc` 内容变化见第 2 行，与注册表 API 无关。 | `P\dsh-agent-preset-registry\src\index.ts`（`register` 签名，lead 核验）；`bundle\index.js:530-560`；`G\compositions.md:7-9`（解出为 `%TEMP%\dsh-upgrade-read\compositions.md`）；隔离实测内置名单动态读取正常 |

### 2.2 小结

- **工坊代码自身免改**：内置名单动态读取、声明格式与注册表字段未变、`probePresets` 已兼容 Promise、未引用被移除的包/服务。
- **要处理的是旧预设数据**：`ptc-mini`/`cordis-ptc` 的失效行使健康检查持续报 `missing`；内置 `ptc`/`chat` 的新行为不会自动写进旧的自建预设。
- **清理覆盖不到的语义差异**：`config.mode`、ptc-runtime 的 `executionMode`/`scriptPersistence`/`replScoped`、旧 chat 工具清单、缺少 `progress-updates` 等，都不是“包不存在”，需要用户手动编辑或改用当前内置预设。

---

## 三、本插件 0.10.2 在 0.4.0-rc.1 的实测结论

### 3.1 隔离实例

- 环境：2026-12-27，本机 DSH 0.4.0-rc.1，隔离实例（独立 `DSH_HOME` 与临时 profile，由 `pwsh test/ui-smoke.ps1 -Keep` 创建），被测代码为工坊 0.10.2。
- 结果：工坊正常加载；内置预设仍为 `standard`/`chat`/`ptc`/`minimal`/`cordis` 五个，动态读取正常。以下功能面通过：空态、包抽屉折叠/展开、健康检查、简易页、对比页、按包视图、保存、复制 Creator、界面记忆、整页刷新、无 `console.error`。

### 3.2 唯一失败断言与原因

- 失败断言：`the remembered offset is in place on the first painted frame`（`test\ui-smoke.mjs:506-509`）。保存的运行日志 `.tmp-ui-smoke-run.log` 中该条 `ok: false`，detail 为 `{ "frames": 67, "reachable": 0, "atZero": 0 }`；这是整轮唯一失败的断言。
- 原因：测试硬编码 `PAGE_SCROLL = 900`（`test\ui-smoke.mjs:474`），把 `data-ps-scroll="page"` 的 `scrollTop` 设到 900 后读取实际值：0.4 新版对比页的最大可滚动距离只有 880，`scrolled` 为 `{ "top": 880, "max": 880 }`。之后检查“首帧就在记录位置”时用 `max >= PAGE_SCROLL`（即 `>= 900`）筛选采样帧，自然一帧也筛不到（`reachable: 0`）。
- 判定：**测试脆弱，不是插件回归**。滚动本身可用：前两条断言“the compare page scrolls”（`top > 200`）与“the compare scroll offset is remembered”（记住 880）都通过。
- 已在 0.11.0 修复：阈值改为 `scrolled.top`，隔离冒烟通过。

---

## 四、处理策略：不做兼容层，显式清理旧预设

### 4.1 决策

本轮用户明确：**不做旧预设的 backward compatibility（向后兼容）兼容层、不做自动迁移、不自动生成新预设**。旧预设里的失效引用按 **data cleanup（数据清理）/ prune（剪除失效行）/ reset to defaults（还原为默认）** 处理。术语上，data migration（数据迁移）指把旧结构转换成新结构；这里不转换、不重写语义，只让用户显式移除失效内容或回到宿主当前声明。

### 4.2 工坊提供的显式「清理旧预设」

- **候选范围**：只列出引用已不存在模块的旧预设——健康检查里的 `missing`（解析不到包/根入口）与 `not-a-plugin`（包存在但没有根模块）两类问题；`unreadable` 等无法证明模块缺失的问题不纳入自动清理候选。按预设列表顺序（order、id）展示；锁定的预设可见但不可清理，可编辑的才可执行。
- **HTTP 契约**：`GET /state` 的 `cleanup.candidates` 提供候选（字段概要：`id, name, kind, managed, overridden, locked, editable, rows:[{id,module}], groups, remaining, emptyAfter`）；执行走 `POST /plugins/preset-studio/presets/cleanup`（简写 `POST /presets/cleanup`），请求 `{ revision, ids, mode: 'prune' | 'delete' }`。
- **UI 入口**：顶栏的「清理旧预设」按钮仅在存在候选时出现。
- **动作一：一键剪除失效行**。递归处理 `cordis:group` 内的行，只删除命中失效模块的条目；一个原本非空、删完成空的组一并移除并计数；原本就是空组的保持原样。删除前展示将移除的行（id、模块名）与将移除的组数，勾选候选后点击执行按钮（删除需两段确认）。
- **动作二：删除或还原旧预设**。自建旧预设可以直接删除；覆盖内置声明的旧预设可以还原（revert）为当前宿主声明，从而去掉旧的失效内容。锁定/不可编辑的声明不提供这两类改动。
- **不做的事**：不替换失效包、不猜替代包、不自动改写 `config.mode` 或 ptc-runtime 配置键、不把 0.4 内置预设新增的行（如 `progress-updates`、启用的 `tool-todo`/`tool-schedule`/subagent 行）自动补进旧预设、不因为宿主新增内置预设就覆盖用户已有预设。
- **清理之后**：旧预设可能仍是“可运行但行为较旧”的版本（例如缺 `progress-updates`、仍按旧 chat 工具列表）。要获得 0.4 内置行为，应直接使用内置预设或新建一份基于当前内置的预设，而不是期待旧预设被自动升级。

### 4.3 与宿主行为的边界

- 宿主会在打开 profile 时从已选组合包中移除退役的 Ralph 组合包，但**不会**替用户清理预设 `plugins` 列表里的 `@deepseek-ai/dsh-workflow-ptc`/`@deepseek-ai/dsh-tool-workflow` 等行；这一步留给工坊的显式清理或用户手动编辑。
- 若失效行是 `@deepseek-ai/dsh-agent-tool-presentation` 选择器，剪除后该预设不再声明根注册表，按指南会**继承最近的根注册表**，不一定等价于原来选择的 native/ptc；需要特定模式时应手动放入 `@deepseek-ai/dsh-tool-registry-native` 或 `@deepseek-ai/dsh-tool-registry-ptc` 行。
- 剪掉失效的 workflow/Ralph 行不会恢复已被宿主移除的能力；要委派任务请改用 subagent 等现行工具。

### 4.4 0.11.1 冲突判据修正

- **现象**：官方内置 `chat`（`P\dsh-web-app\presets\chat.patch.yml`）在自身预设里声明 `- id: tool-registry-native, name: '@deepseek-ai/dsh-tool-registry-native', config: { allow: [web_search, web_fetch] }`，与 Host 当前已启用的 `include:tool-registry-native` 同 row id、同模块。工坊 0.11.0 及以前的「Host 冲突」启发式把「预设行与 Host 已启用行同 Loader row id」当作重复注册，选中官方 `chat` 时把该行标红——这是误报。
- **官方语义（0.4.0-rc.1 `app.asar`）**：
  - `P\dsh-agent-preset-registry\src\mount.ts`：每个 preset revision 创建独立的 `PresetTree`（内存 Loader 树）与 registry-owned scope。
  - `P\dsh-tools\README.md` / `src\index.ts`：`ctx.tools.setRoot()` 在调用 scope 安装根工具注册表；**Agents use the nearest root, and each scope allows one**；同一 scope 已有 live root 时再 `setRoot()` 抛 `Only one root tool registry may be installed in each scope`。
  - `P\dsh-tool-registry-native\README.md`：原生根工具注册表，模型直接逐个调用工具，`config.allow` 限制可声明/调用的工具名；`P\dsh-tool-registry-ptc` 则让模型通过 `run_code` 程序调用工具，需要宿主提供 `systemPrompt` / `ptcRuntime` / `workingDirectory`。
  - 行 id 只在同一组合（同一 Loader 树 / scope）内唯一；跨 Host/预设的同 row id / 同模块是合法的作用域用法，Agent 使用最近作用域的根。
- **修正（0.11.1）**：删除 Host 同 row id 启发式（`conflictUsage`、`api.activeRowIds`、行级 `hostConflict` 红边/徽标/红框）；新增 `rootRegistryConflicts(preset)`，同一预设启用多个根工具注册表（native + PTC）时用红色框列出具体行（保守跳过静态/条件 disabled 行及组子树）。跨作用域同 id 不再报冲突；服务提供者泄漏到 Host 根 realm 仍由保存前 `probePresets` 预挂载校验（官方诊断 `Preset services require isolate realms`）拦截。收录规则（已启用 bundle 只收静态禁用行/仅预设行，未开 bundle 可提前收录）不变。

---

## 五、未验证 / 范围外

- **未在真实桌面 profile 做破坏性验证**：未在真实 profile 上执行清理、删除或还原；`ptc-mini`/`cordis-ptc` 的失效行仅在只读核查中确认存在。
- **平台与 profile 范围**：只在 Windows 的隔离实例上验证；macOS、Linux、真实桌面端启动路径、其它 profile（如 `sdk-preset`、自定义 headless profile）未验证。
- **Web 鉴权范围**：只验证了匿名 `GET /plugins/preset-studio/state` 返回 401 与已认证界面内功能正常；其它路由、反向代理/远程访问、自定义 `auth` 选择器未逐项验证。
- **旧预设清理与激活链路**：未验证清理后在实际桌面 profile 中重新激活的完整链路；含非默认 `executionMode`/`scriptPersistence`/`replScoped` 的旧预设升级后的实际报错表现未实跑（结论来自指南与源码）。
- **未覆盖全部 58 条指南**：仅覆盖与预设/插件相关的条目。0.4 的其它破坏性变更（workspace 存储 v3、`workspaceId`、`session/searchStream`、`client-commands` 加载顺序、`llm/types` 声明等）不在本文件范围。
- 清理功能的最终契约与验收以仓库 SPEC、测试与提交为准；本文件只记录调研结论与决策。

---

## 附：主要证据文件

- 指南：`U\README.md`；`v0.3.0-rc.2\chat-tools\guide.zh.md`；`v0.3.0-rc.3\workflow-ralph-removal\guide.zh.md`；`v0.3.0-rc.4\tool-registry-selector\guide.zh.md`；`v0.4.0-alpha.2\{ptc-remove-execution-mode,cordis-std-timer}\guide.zh.md`
- 运行时与预设：`app.asar` 内 `dsh/package.json`、`P\dsh-web-app\presets\{chat,ptc}.patch.yml`、`P\dsh-host-webserver\{src\index.ts,README.md}`、`P\dsh-agent-preset-registry\src\index.ts`、`G\compositions.md`
- 工坊：`bundle\package.json`、`bundle\index.js`（`probePresets`、`register` 调用与路由注册）、`bundle\lib\cleanup.mjs`、`test\ui-smoke.mjs`、`test\ui-smoke.ps1`；隔离运行日志 `.tmp-ui-smoke-run.log`
- 基线：`docs\upgrade-0.3.md`、`SPEC.md`、`README.md`
