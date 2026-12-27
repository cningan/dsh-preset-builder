# 隔离 UI 冒烟检查

CI 只跑纯函数和 HTTP 契约；界面行为用隔离实例验证，避免污染桌面 profile。结构/布局问题优先跑脚本，密度和美观仍要人看截图。

## 自动冒烟（推荐）

前置条件：

- Windows，PATH 里有 `dsh`、`pnpm`、`ego-browser`。`dsh` 可以是 `.ps1`、`.cmd` 或 `.exe`；脚本用调用运算符启动它，路径里带空格也没问题。
- `ego-browser` 需要 **full access / danger-full-access** 终端；默认文件沙箱下它无法连接 bootstrap。
- 脚本会在仓库下建 `.tmp-ui-smoke`、选空闲端口、建临时 profile，正常结束后清理。

```powershell
pwsh test/ui-smoke.ps1                 # 结构断言
pwsh test/ui-smoke.ps1 -Screenshots    # 另存 compare.png / simple.png
pwsh test/ui-smoke.ps1 -Keep           # 保留日志与截图，便于失败排查
```

脚本当前断言：

- 1366×839 视口下，侧栏展开与折叠时 `document.documentElement.scrollWidth === innerWidth`（无横向溢出）。
- 对比页标准 vs 修改过 persona 的草稿：至少 20 行、配置摘要 > 0、配置 diffbar > 0；展开后字段值出现；折叠侧栏后表格宽度 ≥ 1100。
- 简易页复制 → 清空 ID：输入框保持为空、placeholder 含「留空自动生成」、提示含「当前将使用」、保存按钮可用。
- 非法 ID 显示错误并禁用保存；保存成功后真实 ID 回填且输入框只读。
- 界面记忆：切到另一个侧栏面板后工作台确实卸载；回来后仍在对比页，A/B 与「只看差异」保持，标准页的选中预设也不变。
- 滚动位置：对比页滚向目标值 900（0.4 下实际最大约 880），阈值与实际比较都以 `scrolled.top` 为准、不硬编码 900；切面板再回来仍在记录位置且首帧即就位；包抽屉在切页后回到原处；渲染过程中的自动归零不会把记录清成 0。
- 序号：新建空白预设得到「现有最大号 + 1」（官方占 1–4 时是 `#5`）。
- 复制官方 Creator：菜单里点「创造模式」（也接受 id `cordis`）生成的副本在 YAML 预览里带 `customSkillDirs` 与 `dsh-agent-preset` 路径；点「保存」出现「已保存」、没有「保存失败」。
- 健康检查：顶栏「检查」打开报告；空 profile 显示「没有发现问题」（出现报错即模块存在性误判），报告能关闭。
- 官方内置 `chat` 不误报（0.11.1 回归）：选中内置 `chat` 后 `tool-registry-native` 行仍显示在编辑器里，页面不出现 `Host 冲突` / `Host 已启用行同 id` / `可能重复注册`，行上没有 `Host 冲突` 徽标。
- 按包对比：对比页「按包」后出现包分组、展开出具体行；随后切回「按行」，原有 row-id 断言照常。
- 包抽屉折叠：点顶栏「包抽屉」后编辑区宽度增加 > 250px、`.ps-search` 消失；再点回来宽度还原（切面板/刷新后仍是上次的状态）。
- 新建预设菜单与左栏是同一份名单：菜单「复制自定义预设」小节的条目数等于左栏自建行数，且菜单文案无重复。断言按结构定位（菜单根 = 「空白预设」按钮的父节点，按小节标题切分），不用样式类；0.10.1 之前每个自建预设会列两次（隔离实例里 3 行变 6 条），这两条就是卡这个差。
- 清理旧预设：先通过 `/save` 种入两个带失效模块引用（`disabled: true`）的旧预设 `legacy-cleanup`、`legacy-delete`，刷新后顶栏出现「清理旧预设」入口且 1366px 下无横向溢出；打开 `.ps-cleanup` 面板后列出两个预设与各自失效模块，未锁定候选默认选中。
- 清理旧预设（剪除）：只选 `legacy-cleanup` 执行「清理所选失效行」，验证只删除该预设的失效行、其 `persona` 行与另一个预设保持、该预设离开候选列表、结果区显示「已清理」与数量；面板保持打开（若关闭则重新打开）。
- 清理旧预设（删除）：只选 `legacy-delete`，第一次点击「删除所选预设」只切换为「确认删除所选预设」且不删除，第二次点击才执行；随后该预设从 `/state` 消失、健康检查 `errors: 0`、候选清空、顶栏入口消失、面板可关闭、结果区显示「已处理」。
- 清理相关错误捕获：清理流程结束后 `window.__uiSmokeErrors`（窗口 `error` / `unhandledrejection` 与 `console.error`）为空。
- 整页刷新后仍落在同一页、同一预设与同一对比组合；断言里用一个旧文档标记消失来确认页面真的重载了。
- 捕获窗口 `error` / `unhandledrejection` 与 `console.error`（刷新后再捕获一次）：DSH 的 slot 崩溃只走 `console.error`，不会触发窗口错误。

`ego-browser` 不继承任意环境变量，所以 wrapper 把 URL 通过 `globalThis.__UI_SMOKE_CONFIG__` 注入脚本，而不是依赖 `$env:UI_SMOKE_URL`。手工直跑时：

```powershell
$config = @{ url = 'http://127.0.0.1:<port>/?token=...' } | ConvertTo-Json -Compress
$source = "globalThis.__UI_SMOKE_CONFIG__ = $config`n" + (Get-Content test/ui-smoke.mjs -Raw)
$source | ego-browser nodejs
```

## 视觉评审（脚本兜不住）

用 `-Screenshots` 后在 `.tmp-ui-smoke/screenshots/` 查看 `compare.png` 和 `simple.png`，逐项看：

- 对比页是否真正用满可用宽度，而不是把内容挤在中间一条；行高、字号、留白是否适合连续看 30 行。
- 简易页的空 ID 是否以浅色 placeholder 呈现，hint 是否给出实际将使用的 ID；保存后是否显示真实 ID。
- 顶栏三页胶囊是否居中，副标题是否在放不下时省略，右侧操作是否被挤出。
- 1366×839 下侧栏展开/折叠两种状态都看一遍；窗口最小化时截图会失败，先恢复窗口。

## 手动回归（脚本之外）

1. 选中官方内置 `chat`：`tool-registry-native` 行（与 Host 同 id、同模块）不出现红框/红边或「Host 冲突」徽标——跨作用域同 id 不冲突。
2. 新建空白预设，在草稿里同时启用 `tool-registry-native` 与 `tool-registry-ptc`：编辑器出现「同一预设启用了 2 个根工具注册表…」红色框并列出两行 id 与模块名；禁用其中一个后红色框消失。不要保存（预挂载校验会拒绝）。
3. 服务提供者泄漏（未 isolate）：保存时仍被 `/verify` / `/save` 拒绝（预挂载校验沿用原说明；含宿主服务提供者的候选预设被拒绝且文件不变）。
4. 从官方 `standard` 复制一份；该副本可正常编辑与保存（旧的 `skill-filesystem` 标红判据已删除）。
5. 在临时 profile 的依赖里加一个未启用 bundle（声明了 `dsh.bundle.patch`），刷新后：
   - 抽屉出现「未开 Bundle」组；
   - 收录其中默认启用的行 → 编辑器出现黄色框、黄边行和「未开 Bundle」；
   - 保存不阻断，但刷新后再次显示黄色提示。
6. 深浅色主题：红/黄警告的正文、徽标仍可读；宿主 token 缺失时回退色仍可读。
7. 对比页勾选「只看差异」只剩差异行；交换 A/B 后左右互换且草稿标识跟随；`?` 气泡不被抽屉裁切。
8. 详情页锁定/解锁、放弃改动、删除预设后选择框回到可用状态。

脚本已覆盖导航、对比页、简易页与清理旧预设的结构部分；改动 UI 布局、简易页字段或清理面板时，优先跑脚本，再按上面的视觉清单抽查。

## 排查

- `ElementResolutionError` / 元素被遮挡：新 profile 的首次运行门（「开始使用 / 登录 DeepSeek 账号，或添加 API Key」）有一层全屏遮罩，且它可能比文档晚几秒挂载；脚本会等它并关闭。其它弹窗先关，侧栏先展开；定位用 `aria-label`、`.ps-topnav button:nth-child(n)`、`role`，不要用 `text=中文`（「简易」会同时匹配预设名）。
- `Cannot capture a screenshot while the window is minimized`：恢复 ego 窗口，或先不带 `-Screenshots` 跑断言。
- `ego-browser` 报无法连接 bootstrap：换 full access 终端；这是沙箱边界，不是脚本问题。
- 本机没装 `ego-browser` 时脚本无法启动；可临时用 Edge `--headless=new --remote-debugging-port` + CDP 手工执行同一组断言（2026-11 的界面记忆验证即如此），但不要为此替换仓库里的脚本。
- 失败时加 `-Keep`，看 `.tmp-ui-smoke/dsh.out.log`、`dsh.err.log`；确认端口进程已清理。

不要用桌面 profile 做破坏性检查；不要删除 `~/.dsh/profiles` 下的已有配置。
