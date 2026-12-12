> 归档说明：本文件是 2026-12-12 针对本机 DSH 0.3.0-rc.1 的只读调研快照，用于解释 0.10.0 的兼容修复与取舍；宿主继续升级后请以当场调研为准。

# DSH 0.3.0-rc.1 插件接口差异调研（相对 0.2.2-rc.5）

调研对象：本机 Windows 桌面端 DeepSeek Harness，安装目录 `C:\Users\11029\AppData\Local\Programs\DeepSeek Harness`。
调研性质：**只读**。未安装/升级/发布任何东西，未改动 `C:\Users\11029\.dsh` 与 `app.asar`，只写了本文件。

路径缩写（下文一律使用）：

- `P` = `C:\Users\11029\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai`
- `U` = `P\dsh\docs\upgrade-guide`
- `S` = `P\dsh-agent-preset\skills\dsh-doc\references`

`app.asar` 是归档文件，本报告的读取方式：`read` 工具直接读 asar 内文本路径，或 `node tools\dsh-asar.mjs list|extract` 抽单个文件到 `%TEMP%` 后再用 `Select-String` 检索。

---

## 一、版本区间：上一次正式发布 → 当前版本

### 1.1 三个独立来源的一致结论

| 事实 | 值 | 证据 |
|---|---|---|
| 上一次正式发布（`latest` 标签） | **0.2.2-rc.5** | `npm view @deepseek-ai/dsh dist-tags --json` → `{"next":"0.3.0-rc.1","latest":"0.2.2-rc.5","alpha":"0.3.0-alpha.1"}` |
| 当前运行版本 | **0.3.0-rc.1**（只在 `next` 通道） | 同上；且桌面运行时清单 `dsh\package.json:4` `"version": "0.3.0-rc.1"`，其依赖表把全部 `@deepseek-ai/dsh-*` 钉在 `0.3.0-rc.1`（同文件 13–394 行） |
| 桌面更新器渠道 | `generic` + `channel: stable` | `resources\app-update.yml:1-3` |

结论：**0.2.2-rc.5 → 0.3.0-rc.1** 就是本次的版本区间。注意 DSH 的 `latest` 本身也是 rc——它的“正式线”停在 0.2.2-rc.5，而 0.3.0-rc.1 尚未进 `latest`；本机装的 0.3.0-rc.1 属预发布线（`next`），`app-update.yml` 里的 `channel: stable` 只是打包时的默认值，运行时“更新渠道”由桌面设置决定（对应 `U\v0.2.3-alpha.2\desktop-channel-convergence\guide.zh.md`、`U\v0.2.3-alpha.3\desktop-three-channels\guide.zh.md` 两节）。

### 1.2 中间版本序列与升级指南小节语义

npm 上已发布版本在区间内依次为：`0.2.3-alpha.1 → 0.2.3-alpha.2 → 0.2.3-alpha.3 → 0.2.3-alpha.4 → 0.3.0-alpha.1 → 0.3.0-rc.1`（`npm view @deepseek-ai/dsh versions`）。

指南索引的语义是 **“v\<T\> 一节 = 从 vT 升到它的下一个版本”**，vT 是离开的版本、不是目标版本（`U\README.md:3-5`）。因此“0.2.2-rc.5 → 0.3.0-rc.1”恰好覆盖索引里的 **6 个 v 小节**；`0.3.0-alpha.1` 之后到 `0.3.0-rc.1` 只有一步，且该步只有 1 条。**这也说明：所有插件相关破坏都集中在 0.2.3-alpha.2/3/4 三个版本里，0.3.0 线本身几乎没有新增破坏。**

### 1.3 六节条目全量清单（★ = 与插件作者/preset 相关，正文第二节展开）

**`## v0.2.2-rc.5`（→ 0.2.3-alpha.1，14 条）**
archive-worktrees-without-sandbox-policy（归档清理忽略只读沙箱）；compaction-summary-preview（从事件读压缩摘要）；cua-activity-helper、cua-held-inputs、cua-system-input（CUA 三项）；independent-action-cards（后轮卡片不覆盖早先卡片）；★list-agents-capacity（`list_agents` 返回 `capacity`+`agents` 数组）；office-single-skill（三个 office 技能并为 `office`）；★personalized-recommendations-bundle-retired（可选 bundle 退役，行改由 Web 组合挂载）；pi-image-resize-defaults；ptc-default-scoped-repl；sdk-prompt-time-zone；★session-query-inspect-session-removed（`ctx.sessionQuery.inspectSession` 移除，插件编译失败）；★system-prompt-integrations（系统消息 section 必须累计更新）。

**`## v0.2.3-alpha.1`（→ alpha.2，1 条）**
node-24-22-3（要 Node 24.22.3+ 或 26.13.1+，旧 24/26 不再支持）。

**`## v0.2.3-alpha.2`（→ alpha.3，30 条，本区间破坏最密集的一版）**
apply-patch-default-on；★bundle-row-package-selection；★client-packages-dynamic-plugins；conversation-focus-kinds；cordis-inspect-providers-host-runner；cua-macos-show、cua-windows-partial-observations；desktop-channel-convergence；★factory-content-roots；forge-local-changes-head、forge-review-lists-host-scope、forge-viewer-list-rows；★general-settings-group-slots；★headless-session-preset；★hoc-slot-children-outlet；invalid-tool-arguments-code；★list-item-roots；★office-tools-renamed-document；★react-19-client-runtime；★responsive-standard-props；sdk-cordis-inspect；session-panel-indicators；★slot-class-name-props；sqlite-event-rows；★theme-standard-prop；time-context-reminder；tool-registry-roots；voice-input-cloud-default；windows-cua-identities；workspace-changes-timeout。

**`## v0.2.3-alpha.3`（→ alpha.4，24 条）**
★chat-node-presentation-hook；★cordis-emit-error-isolation；★cordis-listener-removal-snapshot；cua-application-authorization、cua-macos-other-spaces、cua-macos-window-obscured、cua-system-input-default；★desktop-files-remote；desktop-three-channels；★directory-picker-composition；environment-protocol-1；liveshare-plugin-offer-waits-for-bundles；macos-cua-foreground-input；message-feedback-live-sessions；★models-remote；pi-ai-model-catalog、pi-ai-request-defaults；ptc-state-loss；★session-construction-data；★session-data-package；session-empty-seed；★session-panel-indicator-removed；★session-store-package；★tool-call-parent。

**`## v0.2.3-alpha.4`（→ 0.3.0-alpha.1，22 条）**
★agent-creation-registry；app-cast-frame-rate；cua-macos-window-watches、cua-windows-user-active；★declarative-agent-config；★deepseek-chat-import-bundle-retired；★exec-host-rename；exec-host-ssh-bootstrap-settings、exec-host-ssh-node-runtime；forge-tool-missing-failure、forge-viewer-list-queries；pi-ai-1-9-model-catalog；projection-cache-cached-snapshot-options、session-projection-publication、session-projection-stopped-units、session-state-map；ptc-bootstrap-protocol；session-data-service-binding；★session-panel-activities-api；subagent-continuable-provider；★unrecorded-session-preset；working-directory-context-plugin。

**`## v0.3.0-alpha.1`（→ 0.3.0-rc.1，1 条）**
★client-ui-rewind-removed（实验 bundle `@deepseek-ai/dsh-client-ui-rewind`、`ctx.rewind`、`rewind` Remote、消息撤回控件全部移除）。

其余未标注项集中在 CUA、Forge、pi-ai 模型目录、SQLite 存储、语音、LiveShare、PTC 协议号等“普通插件作者基本不碰”的面，摘要见上，不再展开。

---

## 二、只谈第三方插件（bundle）作者：0.2.3-alpha.1 → 0.3.0-rc.1 的破坏性变化

### 2.1 总表（旧写法 → 新写法 → 指南 → `dsh-preset-builder` 是否踩到）

| # | 变化点 | 旧写法 | 新写法 | 指南文件 | builder |
|---|---|---|---|---|---|
| 1 | React 运行时 | React 18.3 + `@types/react` 18.3 | React 19.3 + `@types/react` ~19.3；`ReactDOM.render`/`findDOMNode`/字符串 ref/`defaultProps` 等在运行时失效 | `U\v0.2.3-alpha.2\react-19-client-runtime\guide.zh.md:12-16` | 否：`client.js:13` 只 `require('react')`，用 `createElement`/`useState`，无已移除 API |
| 2 | Slot 主题 prop | 插件注入私有主题源 `hooks:{ theme:{ getSnapshot, subscribe } }` | `GlobalStandardProps.useTheme(selector, isEqual?)` 由 ui-theme 发布到所有 Slot scope；组件读 `props.useTheme`，`inject` 里保留 `'theme'` | `U\v0.2.3-alpha.2\theme-standard-prop\guide.zh.md:12-19` | 否（组件不读主题）；手搓完整 props 的测试会编译失败 |
| 3 | 响应式/文档 hooks | 组件自调 `window.matchMedia` / `isMobileDevice()` | `useMediaQuery`/`useMobile`（由新 `@deepseek-ai/dsh-client-ui-responsive` 的 `uiResponsive` 服务发布）+ 渲染器提供 `useDocumentPortal`/`useDocumentViewport` | `U\v0.2.3-alpha.2\responsive-standard-props\guide.zh.md:12-28` | 否 |
| 4 | list slot DOM | 贡献组件输出直接挂在 `[data-slot]` 出口内 | 每个胜出组件外多一层 `[data-slot-item]` 行根（`display:contents`，即使 `only` 选一个 id 也有） | `U\v0.2.3-alpha.2\list-item-roots\guide.zh.md:12-17` | 低：只影响 CSS/`querySelector`；`sidebar.panellist` 正是 list slot |
| 5 | Factory slot DOM | Factory 输出与 caller local 组件裸挂 | 外包一层 DOM 元素，`:scope >`/`:empty` 判定改变 | `U\v0.2.3-alpha.2\factory-content-roots\guide.zh.md`（摘要见 `U\README.md:81`） | 低：`main` 上的页面是 factory 形态 |
| 6 | hoc slot children | hoc 层直接转发 children | 转发 children 现位于一层 DOM 元素内，直接子/兄弟选择器受影响 | `U\v0.2.3-alpha.2\hoc-slot-children-outlet\guide.zh.md`（`U\README.md:87`） | 否 |
| 7 | `className` prop 消失 | `renderFactorySlot('contextMenu.button',{className})`；`conversation.hero.brand.mark` 收 `className` | 两者都删；菜单按钮改 `size:'sm'\|'row'`，品牌标志只收 `{size}` | `U\v0.2.3-alpha.2\slot-class-name-props\guide.zh.md:12-21` | 否 |
| 8 | 三个 Client 包动态插件化 | `ui-slots`/`ui-primitives`/`ui-dockkit` 是静态链接的浏览器 ESM，包根带 `__$dsh_client_module_manifest` | 三者成为 `immediately:true` 的动态插件包：Node 包根只剩空 `apply`，值/类型/`declare module` 一律用 `<包名>/client`；**自定义完整 Web 组合必须在 `ui-renderer` 之前列出这三行** | `U\v0.2.3-alpha.2\client-packages-dynamic-plugins\guide.zh.md:12-36` | 否：builder 不 import 这三个包；受影响的是自写 `cordis.yml` 的完整 Web 组合 |
| 9 | bundle 插入行的包解析 | profile 里最近的同名包会替换 bundle 插入行所加载的包 | bundle 在 `dependencies`/`optionalDependencies` 声明就用 bundle 自己那份；多 bundle 由 `dsh.profile.bundles` 首位决定 | `U\v0.2.3-alpha.2\bundle-row-package-selection\guide.zh.md:12-16` | 需自查：`cordis.patch.yml:5-7` 的行名是自身包名，实际按本文规则解析，行为与旧版不同 |
| 10 | 会话面板活动注册 | `ctx.sessionActivities.registerSource` / `SessionActivitySource` / `{id,status}` | `ctx.sessionPanelActivities.register` / `SessionPanelActivity` / `SessionPanelActivityItem`；面板/分栏内部组件类型不再重导出 | `U\v0.2.3-alpha.4\session-panel-activities-api\guide.zh.md:12-22` | 否 |
| 11 | 面板开关角标插槽 | `conversation.session.panel.indicator` + `SessionPanelIndicatorOwnerProps` | 插槽移除；改用 `registerSource` + keyed `conversation.session.panel.activity.icon` | `U\v0.2.3-alpha.3\session-panel-indicator-removed\guide.zh.md:12-17` | 否 |
| 12 | Chat 节点 renderer | 注册时注入 `hooks:{ presentation }`，类型 `PresentationInjected` | 由节点槽位下发 `props.usePresentation`；`PresentationInjected` 删除；`ChatPresentationPolicy` 新增必需 `programCallsOpen` | `U\v0.2.3-alpha.3\chat-node-presentation-hook\guide.zh.md:12-23` | 否 |
| 13 | 通用设置内置行 | 注册到 `settings.general.item` 并遮蔽内置行 ID | 改注册到 `settings.general.group.{display,interaction,data,updates}.item`；旧写法变成“多出一行”而非“替换” | `U\v0.2.3-alpha.2\general-settings-group-slots\guide.zh.md:12-27` | 否（builder 不碰通用设置行） |
| 14 | Session 构造与 Store 包 | `@deepseek-ai/dsh-session` 兼作插件；静态工厂/SessionStore 创建与 fork 重载 | 组合改挂 `@deepseek-ai/dsh-session-store`；会话经 `ctx.sessionData`（`dsh-session-data` + provider `dsh-session-data-persisted`）创建/打开/fork；旧静态工厂移除 | `U\v0.2.3-alpha.3\session-store-package\guide.zh.md`、`...\session-data-package\guide.zh.md:12-22`、`...\session-construction-data\guide.zh.md`（`U\README.md:62-66`） | 否（builder 不建会话） |
| 15 | 执行环境改名 | `@deepseek-ai/dsh-environment*`、`ctx.execHosts` 旧名、`ToolDefinition.environment`、`ENVIRONMENT_*` 错误码 | `dsh-exec-host*`；`ctx.execHosts`/`ctx.toolExecHosts`/`ctx.execHostOption`；`ToolDefinition.host`；`HOST_UNSUPPORTED`/`HOST_UNAVAILABLE`；投影 `workingDirectoryHost`/`toolExecHost` | `U\v0.2.3-alpha.4\exec-host-rename\guide.zh.md:12-33` | 否 |
| 16 | Agent 创建入口 | `ctx.agentLoop.createAgent/resume/createFromData`、`CONFIGURED_AGENT_IDENTITIES_KEY`、`agent-loop.config.agents`、事件 `agent-loop/config-start-failed` | `ctx.agents.create/resume/createFromData`；标识机制与声明式 `agents` 移除（仍写 `agents:` 会配置校验失败） | `U\v0.2.3-alpha.4\agent-creation-registry\guide.zh.md:12-21`、`...\declarative-agent-config\guide.zh.md:12-18` | 否 |
| 17 | `ctx.emit()` 语义 | 监听器抛错即中断，后续不执行；监听器 promise 拒绝走 `unhandledRejection` | 全部监听器都执行，同步错误合并为 `AggregateError`（`one or more listeners of event "<name>" failed`）；异步拒绝记 error 日志 | `U\v0.2.3-alpha.3\cordis-emit-error-isolation\guide.zh.md:12-14` | 否 |
| 18 | dispatch 中注销监听器 | 活跃 dispatch 中已注销的监听器仍可能执行 | 一律跳过；`waterfall` 继续下一个 | `U\v0.2.3-alpha.3\cordis-listener-removal-snapshot\guide.zh.md`（`U\README.md:46`） | 否 |
| 19 | 无预设记录的会话 | 一直可换 preset、可被 `--profile headless --session-id` 接管；客户端靠 `agent-preset/locked` 判断 | Web/桌面首轮 `turn/start` 前自动追加 `agent-preset/selected`；新增 `agentPresetSelectable` 投影；headless 一次性运行拒绝该类会话 | `U\v0.2.3-alpha.4\unrecorded-session-preset\guide.zh.md:12-22` | **是**（builder 的“预设名单/会话预设”展示依赖这套记录与投影语义） |
| 20 | 实验 rewind bundle | `@deepseek-ai/dsh-client-ui-rewind`、`ctx.rewind`、`rewind` Remote、消息撤回按钮 | 全部移除；profile 若仍在 `dsh.profile.bundles` 或补丁里引用，升级后无法加载 | `U\v0.3.0-alpha.1\client-ui-rewind-removed\guide.zh.md:12-22` | 否 |
| 21 | 可选 bundle 退役 | `@deepseek-ai/dsh-personalized-recommendations`（rc.5 节）、`@deepseek-ai/dsh-deepseek-chat-import`（alpha.4 节） | 两个包从依赖表消失（`npm view @deepseek-ai/dsh@0.3.0-rc.1 dependencies` 对比可见），行由 Web 组合自行挂载 | `U\README.md:122`、`U\v0.2.3-alpha.4\deepseek-chat-import-bundle-retired\guide.zh.md` | 否 |
| 22 | Office 工具包与工具名 | `@deepseek-ai/dsh-tool-office` + `office_render/convert/recalculate` | `@deepseek-ai/dsh-tool-document` + `document_*` | `U\v0.2.3-alpha.2\office-tools-renamed-document\guide.zh.md`（`U\README.md:90`） | 间接：自定义 preset 的行名/工具名若写旧名会激活失败 |
| 23 | 模型目录读取 | 客户端/访问策略直接读模型目录与登录默认模型 | 必须走 `models` Remote namespace | `U\v0.2.3-alpha.3\models-remote\guide.zh.md`（`U\README.md:58`） | 否 |

### 2.2 逐项核查任务点名的 12 个面

1. **`dsh.client.inject` 与 client 包动态插件化**：`dsh.client` 仍是“`platform` + `immediately` + `inject`（包名边）”，浏览器产物仍是 `window.__ModuleLoader__.load({ id, factory })` 的懒工厂（`S\ui-plugin.md:5-9`，模板 `P\dsh-agent-preset\skills\dsh-doc\templates\decoration\client.js:1-21` 与 `...\decoration\package.json:13-20`）。alpha.2 只是把 `ui-slots`/`ui-primitives`/`ui-dockkit` 自身改成动态插件包，**没有改插件侧的 manifest 形状**；builder 的 `bundle\package.json` 里 `dsh.client = { platform:'web', immediately:true, inject:['@deepseek-ai/dsh-client-ui-sidebar'] }` 与模板同构，不受影响。真正的风险在“自写完整 Web `cordis.yml`”的人。
2. **Slot 标准 props（useTheme/useResponsive/useDocument\*）**：三者都在 `GlobalStandardProps` 里由框架向每个 Slot scope 发布（`P\dsh\docs\subsystems\slots.zh.md` 的“框架提供的 hooks”一节，被上述两篇 guide 引用）。注册侧组件自动拿到，**只有手搓完整 props 的测试/工具**会编译失败；插件私有主题源必须删除。builder 是纯 JS、不手搓 props、不读主题 → 免。
3. **React 19**：客户端模块表提供 React 19.3，`@deepseek-ai/dsh-client-test-runtime` peer 从 `^18.2.0` 升到 `^19.3.1`；`JSX` 全局命名空间移除、`useRef` 必须传参、回调 ref 只能返回清理函数（`U\v0.2.3-alpha.2\react-19-client-runtime\guide.zh.md:12-22`）。builder 只要求 `react` 且用 `createElement`，无 `defaultProps`/`forwardRef`/字符串 ref（`Select-String` 全文件无命中）→ 免。
4. **`ctx.slots.register` 契约**：注册 API 本身没变——指南原话“出口本身、其他 slot 类型及注册 API 均不变”（`U\v0.2.3-alpha.2\list-item-roots\guide.zh.md:12`）；变的是 **DOM 包装层**（第 4/5/6 行）与个别 slot 的 props（第 7/2/3 行）。builder 的两种注册（`sidebar.panellist` 的 list 项、`main` 的 keyed 页面）都仍是现行写法。
5. **`sidebar.panellist` / `main`**：两者都还在。`sidebar.panellist` 是 root 作用域的 list slot，条目 `id` 与 `main` 的 key 一一对应（`P\dsh-client-ui-sidebar\src\client\contract\slots.ts:50-61`）；`main` 是 root 作用域的 keyed slot，`conversation` 是会话界面保留 key（`P\dsh-client-ui-layout\README.zh.md:36`）。builder `client.js:3385-3401` 恰好按此契约注册，**窗口内无改名**。
6. **`settings.section`**：仍是设置页分区级 slot（`P\dsh-client-ui-agent-preset\src\client\AgentPresetSection.tsx:32` 用 `PropsRuntime<'settings.section'>`）。alpha.2 改的是**通用设置行** `settings.general.item` → 分组行 slot（第 13 行），不是 `settings.section`；builder 不用它。
7. **`webServer.register`**：当前契约 `register(route: WebRoute | WebResourceRoute): () => void`（`P\dsh-host-webserver\src\index.ts:520`）。**窗口内没有 webServer 条目**（鉴权默认要求来自更早的 0.2.2-rc.2 `connection-page-peer` 一节，见 `U\README.md:169`）。builder `index.js:37,50` 的 `inject = ['webServer']` + `scope.webServer` 写法有效。
8. **`configEditor`**：服务方法 `edit()/editRow()/insert()/remove()/configuration()` 与“写入后必须处于激活状态”的语义在窗口内未变（`P\dsh-config-editor\README.zh.md:33-37`）；builder 用 `configuration()`（`index.js:173-192`）。无迁移项。
9. **`ctx.loader.entries()`**：条目树迭代器仍在，条目对象带 `options.{id,name,group,config}`（`P\cordis-plugin-loader\lib\index.js:436-445` 的 `EntryTree *entries()`，Loader 侧用 `ctx.loader.entries()`，同文件 `:983` 内部即这么用）。loader 版本 `~1.1.0 → ~1.2.0`、cordis `~4.1.0 → ~4.2.0`（`npm view @deepseek-ai/dsh@0.2.2-rc.5|@0.3.0-rc.1 dependencies` 对比），但窗口内没有 entries 形状类指南条目；4.2 的行为变化就是上面第 17/18 行两条。builder `index.js:565-600` 按 `entry.options` 读条目 → 免。
10. **`agentPresets` registry（list/readDocument/register/resolve）**：方法签名与 Remote 名未变，实际是 `register(definition)`、`list()`、`resolve(id)`、`readDocument(preset)`、以及 Remote `list`/`read`/`composed`/`select`（`P\dsh-agent-preset-registry\src\index.ts:123,219,247,261` 与同文件 `:236,260,366,403`）。窗口内变的是**投影与记录语义**（第 19 行），不是 API 形状（`not-found` 错误附 `available` 列表见 `index.ts:249-251`，无法从现有证据断定是本次新增）；builder 的 `list()/register()/resolve()` 探针（`index.js:489-520`）仍成立。
11. **`engines.dsh` 与 peer 依赖检查**：规则是“`engines.dsh` 存在则**它单独决定**，此时 `@deepseek-ai/dsh*` peer 依赖被忽略；不存在则每个 `@deepseek-ai/dsh`/`@deepseek-ai/dsh-*` 的 `peerDependencies` range 都必须匹配；预发布参与匹配（`^0.2.2-alpha.2` 接受 rc 但不接受 0.3.0）；空/非法/`workspace:` range 拒绝一切版本；两样都没有则任何版本都能装。拒绝返回 `incompatible-version` 并带 `runtimeVersion` 与未满足的 `requirements`（`S\dsh-version.md:5-11`；错误码枚举见 `P\dsh-plugin-manager\src\diagnostic.ts:58`）。**builder 的 `package.json` 既无 `engines.dsh` 也无 DSH peer 依赖 → 安装期不做版本校验**，0.3.0 下靠运行时暴露问题。
12. **`client:attach` 诊断**：它不是 DSH 的接口/事件，而是插件侧自报约定——客户端把带 `pluginVersion` 的事件 POST 到自己的 `/plugins/<name>/diagnostics` 路由，落到 `<profile>/.<name>/diagnostics.jsonl`；工具靠最后一条 `client:attach` 判断“页面跑的是哪一版”（`tools\plugin-state.mjs:11-16,65,82-91,113`）。窗口内无变化。**builder 未接入**：`Select-String` 在 `client.js`/`index.js` 里搜不到 `attach`/`diagnostic` 上报 → 用 `plugin-state.mjs dsh-preset-builder` 只会得到“无法判断页面版本”，这属于工具局限，不代表页面没加载。

---

## 三、Agent 预设（preset）本身的变化：0.2.2-rc.5 → 0.3.0-rc.1

### 3.1 内置预设清单与声明格式

- 内置（随包）预设共 **5 个**：`standard / chat / ptc / minimal / cordis`，来自 `@deepseek-ai/dsh-web-app` bundle 的 `presets/<id>.patch.yml`（`P\dsh-web-app\presets\` 下 5 个文件；`S\compositions.md:7`）。桌面端 Web 组合就是这五条，`sdk-preset` profile 挂的是它们的生成拷贝（`P\dsh-agent-preset-registry\README.zh.md:46`）。
- 声明格式（**窗口内未变**）：一行 `name: '@deepseek-ai/dsh-agent-preset'` + `config`，字段 `id`（必填，小写字母/数字/连字符）、`plugins`（必填 Cordis 条目列表）、可选 `name`/`description`/`order`（`P\dsh-agent-preset\README.zh.md:40-48`、`S\compositions.md:9`）。Loader 行 id 约定 `preset-<id>`（`P\dsh-web-app\presets\standard.patch.yml:4-9`）。
- 随包声明**只写 `config.id` 与 `order`，不写 `name`/`description`**——界面上的名字与描述来自 registry 的 display 映射 + 客户端 locale（`D:\Work\Plugin-DSH\dsh-agent-presets\README.md:7` 与 `P\dsh-agent-preset-registry\src\display.ts` 互相印证）。这条是理解下面分组规则的关键。
- 窗口内六节指南**没有任何“preset 声明格式变化”条目**；变化集中在“会话如何记录/选择预设”（3.5）。

### 3.2 设置页「Agent 预设」的分组规则与 `isBuiltInPreset`

- 判定函数只有一行逻辑：`isBuiltInPreset(preset) = preset.name === undefined && BUILT_IN_PRESET_KEYS[preset.id] !== undefined`，`BUILT_IN_PRESET_KEYS` 恰是 `standard/chat/ptc/minimal/cordis` 五个 id（`P\dsh-agent-preset-registry\src\display.ts:20-31`），并从 `@deepseek-ai/dsh-agent-preset-registry/display` 导出（`P\dsh-client-ui-agent-preset\src\client\locales.ts:147`）。
- 设置页按该谓词分两组渲染：`([true,false])` 循环过滤出“内置/自定义”，**自定义分组带创造入口，内置分组没有**；没有条目的分组不显示（`P\dsh-client-ui-agent-preset\src\client\AgentPresetSection.tsx:137-147`）。显示文案：内置走 locale 字典，自定义用声明里的 `name ?? id` / `description`（`display.ts:33-46`）。
- 推论（对第三方作者最重要）：**只要自定义 preset 用了这五个 id、又没写 `name`，它就会被当成“内置”，显示名也走系统 locale**；反过来写了 `name` 覆盖 `preset-standard` 行，就显示为自定义。`code-work` 开关只对内置 `ptc`/`minimal` 做特殊处理（`P\dsh-client-ui-agent-preset\src\client\settings-store.ts:50-54`）。
- 设置页本身**只读**：卡片提供“查看配置”，用 Loader 自己的 YAML 方言（含 `!!js` 条件）展示声明；创建/修改一律引导到创造模式（以 bundle 形式）（`P\dsh-client-ui-agent-preset\README.zh.md:30,84`）。

### 3.3 覆盖内置预设的官方说法

- 官方说法：**按 Loader 行 id 覆盖，不做插入**；覆盖会替换整个 `config`，因此必须把 `id`、`plugins` 以及随包文件里的其它字段全部重述（`S\compositions.md:49-61`）：

  ```yaml
  - id: preset-standard
    name: '@deepseek-ai/dsh-agent-preset'
    config:
      id: standard
      order: 1
      plugins: [...]   # 随包列表 + 你的修改
  ```

- registry README 用同一句话表述：“新建 preset 或覆盖内置 preset 都是 bundle 补丁：插入一行 `@deepseek-ai/dsh-agent-preset`，或按该行 id 写覆盖补丁”（`P\dsh-agent-preset-registry\README.zh.md:48`）；已知限制里另有一条：用户覆盖**不会**自动合并内置列表的未来更新（同文件 `:101`）。
- Web 端不提供写回：没有任何接口接受 YAML 写回（同文件 `:48`；`P\dsh-client-ui-agent-preset\README.zh.md:84`）。

### 3.4 预设 id 唯一性与重复注册

- 同一 id 第二次 `register` 抛错：`if (this.definitions.has(definition.id)) throw new Error('Duplicate agent preset: ' + definition.id)`（`P\dsh-agent-preset-registry\src\index.ts:126`）。`P\dsh-agent-preset\README.zh.md:84` 的已知限制也写“重复的 preset ID 会导致声明加载失败”。
- 后果：重复声明的**两行都在 Loader 树里**，其中一行注册失败、在名单上带诊断，而不是覆盖合并——builder 的探针逻辑正是利用这一点（`dsh-preset-builder\bundle\index.js:560-566` 注释“that is a duplicate declaration, and one of the rows fails to register (`Duplicate agent preset: <id>`), so the list keeps all of them”）。
- 失败的定义仍出现在名单里（`list()` 返回带 `broken` 的行，`P\dsh-agent-preset-registry\src\index.ts:219-233`），客户端可读它的 YAML 以定位问题。

### 3.5 窗口内的行为变化（不是格式变化）

- `v0.2.3-alpha.2\headless-session-preset`：`--session-id` 恢复会话现在要通过 `agentPresets` 服务读已保存预设，自定义 headless profile 若直接挂 runner 需启用 `agent-preset-registry` 行（`U\v0.2.3-alpha.2\headless-session-preset\guide.zh.md:12-23`）。
- `v0.2.3-alpha.4\unrecorded-session-preset`：无预设记录的会话在 Web/桌面首轮时自动记录 `agent-preset/selected`；`agentPresetSelectable` 投影取代 `agent-preset/locked` 作为“能不能换”的判据；此后 headless 一次性运行拒绝接管（`U\v0.2.3-alpha.4\unrecorded-session-preset\guide.zh.md:12-22`）。registry README 对“可换/锁定”的整体语义有完整描述（`P\dsh-agent-preset-registry\README.zh.md:60-62`）。
- 旁证：随包声明里 `order` 仍是列表排序，`list()` 按 `order ?? Infinity` 再按 id 排序（`P\dsh-agent-preset-registry\src\index.ts:219-233`）。

### 3.6 与 `dsh-preset-builder` 直接相关的三条

1. 它管的“自定义预设”如果恰好用了 `standard/chat/ptc/minimal/cordis` 之一且没写 `name`，设置页会把它显示成**内置项**（3.2 的判定）——写名单/UI 时要按 `isBuiltInPreset` 的同一规则判断，别只看行 id。
2. 它按行 id 覆盖随包声明（`preset-<id>`）来“接管/编辑”预设；窗口内官方说法未变（3.3），但覆盖是**整体替换**、且不会合并内置列表的未来更新。
3. 它用 `ctx.loader.entries()` + `agentPresets.list/register/resolve` 做“列声明→试挂探针→诊断”，这些接口在窗口内形状未变；行为上新增的只有“未记录会话首轮写 preset”和 `agentPresetSelectable` 投影（3.5），builder 若展示会话可否换预设，应改用该投影。

---

## 附：本报告读过的主要证据文件

- 索引与指南：`U\README.md`（六节 + 全部条目摘要）；`U\v0.2.3-alpha.2\{react-19-client-runtime,theme-standard-prop,responsive-standard-props,list-item-roots,general-settings-group-slots,headless-session-preset,bundle-row-package-selection,slot-class-name-props,client-packages-dynamic-plugins}\guide.zh.md`；`U\v0.2.3-alpha.3\{chat-node-presentation-hook,session-panel-indicator-removed,session-data-package,cordis-emit-error-isolation}\guide.zh.md`；`U\v0.2.3-alpha.4\{agent-creation-registry,declarative-agent-config,exec-host-rename,session-panel-activities-api,unrecorded-session-preset}\guide.zh.md`；`U\v0.3.0-alpha.1\client-ui-rewind-removed\guide.zh.md`
- 运行时清单：`P\dsh\package.json`、`resources\app-update.yml`、`npm view @deepseek-ai/dsh dist-tags|versions|dependencies`
- 预设：`P\dsh-agent-preset\README.zh.md`、`P\dsh-agent-preset-registry\{README.zh.md,src\index.ts,src\display.ts}`、`P\dsh-client-ui-agent-preset\{README.zh.md,src\client\{AgentPresetSection.tsx,locales.ts,settings-store.ts,index.ts}}`、`P\dsh-web-app\{package.json,presets\standard.patch.yml}`
- 插槽/服务：`P\dsh\docs\subsystems\slots.zh.md`、`P\dsh-client-ui-sidebar\src\client\contract\slots.ts`、`P\dsh-client-ui-layout\README.zh.md`、`P\dsh-host-webserver\src\index.ts`、`P\dsh-config-editor\{README.zh.md,src\index.ts}`、`P\cordis-plugin-loader\lib\index.js`、`P\dsh-plugin-manager\src\{versions.ts,diagnostic.ts}`、`P\dsh-client-ui-slots\src\client\index.ts`
- 技能文档与模板：`S\{ui-plugin.md,compositions.md,dsh-version.md,upgrading.md}`、`P\dsh-agent-preset\skills\dsh-doc\templates\decoration\{client.js,package.json}`
- 本地被调研插件：`D:\Work\Plugin-DSH\dsh-preset-builder\bundle\{package.json,cordis.patch.yml,client.js,index.js,README.md}`、`D:\Work\Plugin-DSH\tools\plugin-state.mjs`
- 交叉印证：`D:\Work\Plugin-DSH\dsh-agent-presets\README.md`（随包声明只写 id/order，显示名来自 display 映射）
