/**
 * UI smoke for the Preset Workshop.
 *
 * Run through the PowerShell wrapper (recommended):
 *   pwsh test/ui-smoke.ps1 [-Screenshots] [-Keep]
 *
 * Direct run against an already-running isolated instance:
 *   $config = @{ url = 'http://127.0.0.1:<port>/?token=...' } | ConvertTo-Json -Compress
 *   $source = "globalThis.__UI_SMOKE_CONFIG__ = $config`n" + (Get-Content test/ui-smoke.mjs -Raw)
 *   $source | ego-browser nodejs
 *
 * ego-browser does not inherit arbitrary environment variables; the config
 * global above is how the URL and screenshot directory reach this script.
 */

const config = globalThis.__UI_SMOKE_CONFIG__ || {}
const url = config.url || process.env.UI_SMOKE_URL
const outDir = config.outDir || process.env.UI_SMOKE_OUT || null

if (!url) {
  console.error('UI_SMOKE_FAIL: UI_SMOKE_URL is not set')
  process.exit(2)
}

const checks = []
const warnings = []
let page = null

function expect(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) })
  if (!ok) throw new Error(name)
}

async function wait(ms) {
  await page.waitForTimeout(ms)
}

/**
 * Poll a page read until it satisfies `ready`. Returns the last value read
 * either way, so failing assertions can carry useful diagnostics.
 */
async function waitForValue(read, ready = (value) => Boolean(value), attempts = 40, interval = 250) {
  let value = null
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    value = await read()
    if (ready(value)) return value
    await wait(interval)
  }
  return value
}

async function studioState() {
  return page.evaluate(async () => {
    const response = await fetch('/plugins/preset-studio/state', { headers: { accept: 'application/json' } })
    const body = await response.json().catch(() => null)
    return { ok: response.ok && body?.ok === true, status: response.status, body }
  })
}

async function capture(name) {
  if (!outDir) return
  try {
    await page.screenshot({ path: `${outDir}/${name}.png` })
  } catch (error) {
    warnings.push(`screenshot ${name} failed: ${error && error.message ? error.message : String(error)}`)
  }
}

/**
 * Close the first-run gate dialog.
 *
 * A fresh profile shows the "开始使用 / 登录 DeepSeek 账号，或添加 API Key"
 * dialog whose full-screen mask intercepts every pointer click, so it must be
 * dismissed before driving the panel. It can mount several seconds after the
 * document loads, so `minWaitMs` keeps sampling long enough to catch it; a few
 * consecutive empty samples then mean the dialog stack is really gone.
 */
async function dismissDialogs({ minWaitMs = 0 } = {}) {
  const start = Date.now()
  let clean = 0
  for (let i = 0; i < 100; i += 1) {
    const action = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      if (!dialog) return null
      const close = dialog.querySelector('button[aria-label="关闭"]')
      if (close) {
        close.click()
        return 'close'
      }
      const buttons = [...dialog.querySelectorAll('button')]
      const target = buttons.find((button) => /继续|开始使用|知道了|确定/.test(button.textContent || '')) || buttons[0]
      if (target) {
        target.click()
        return 'button'
      }
      return null
    })
    clean = action === null ? clean + 1 : 0
    if (clean >= 3 && Date.now() - start >= minWaitMs) return
    await wait(400)
  }
  throw new Error('a modal dialog stayed open')
}

async function setSelect(label, value) {
  return page.evaluate(({ label, value }) => {
    const select = document.querySelector(`select[aria-label="${label}"]`)
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    setter.call(select, value)
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }, { label, value })
}

/**
 * Open the workshop, tolerating a client re-registration.
 *
 * The first page load writes the app's own settings row into the profile
 * patch; DSH reconciles the profile and re-registers this plugin's client,
 * which unmounts the panel. That is expected once per fresh profile, so the
 * smoke re-opens the entry instead of racing it.
 */
async function openWorkshop() {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (await page.evaluate(() => Boolean(document.querySelector('.ps-root')))) return true
    const entry = await page.evaluate(() => Boolean(document.querySelector('button[aria-label="预设工坊"]')))
    if (!entry) {
      await wait(500)
      continue
    }
    await clickSidebarEntry()
  }
  return Boolean(await page.evaluate(() => Boolean(document.querySelector('.ps-root'))))
}

/**
 * Click the sidebar entry through the DOM.
 *
 * The shell keeps transient overlays (the new-session splash, tooltips) over the
 * sidebar while the page settles; a pointer click can land on them and never
 * reach the button. A DOM click fires the same React handler and is stable
 * across those overlays.
 */
async function clickSidebarEntry() {
  const clicked = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="预设工坊"]')
    if (!button) return false
    button.click()
    return true
  })
  if (clicked) await wait(1200)
  return clicked
}

async function compareMetrics() {
  return page.evaluate(() => {
    const table = document.querySelector('.ps-cmp-body')
    return {
      viewport: { width: innerWidth, height: innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      rows: document.querySelectorAll('.ps-cmp-row').length,
      previews: document.querySelectorAll('.ps-cmp-preview').length,
      diffbars: document.querySelectorAll('.ps-cmp-diffbar').length,
      tableWidth: table ? Math.round(table.getBoundingClientRect().width) : 0,
    }
  })
}

try {
  // A fresh task space per run: reusing one lets a previous run's stalled
  // navigation or open dialog leak into the next run.
  const task = await taskSpace(`preset-builder-ui-smoke-${Date.now()}`)
  page = task.page('p1')
  await page.goto(url)
  await wait(2500)

  await dismissDialogs({ minWaitMs: 6000 })
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 839, deviceScaleFactor: 1, mobile: false })
  // Dismissing the welcome dialog writes the app's first-run settings row into
  // the profile; DSH then reconciles the profile and re-registers this plugin's
  // client (the panel unmounts, possibly with a reload). Settle that cycle
  // before installing probes or opening the workshop, or the probe state and
  // the panel itself disappear mid-test.
  await wait(4000)

  await page.evaluate(() => {
    window.__uiSmokeErrors = []
    addEventListener('error', (event) => window.__uiSmokeErrors.push(String(event.message || event.error || 'error')))
    addEventListener('unhandledrejection', (event) => window.__uiSmokeErrors.push('unhandledrejection: ' + String(event.reason)))
    // A crashing slot entry is reported through console.error while DSH unmounts
    // the panel; the window 'error' event never sees it, so the smoke must.
    const originalError = console.error.bind(console)
    console.error = (...args) => {
      window.__uiSmokeErrors.push('console.error: ' + args
        .map((argument) => String(argument && argument.stack ? argument.stack : argument))
        .join(' ')
        .slice(0, 400))
      originalError(...args)
    }
    // 打开工作台只应读一次状态：依赖环会让它每秒重读十几次并导致页面闪动。
    window.__uiSmokeFetches = []
    const originalFetch = window.fetch
    window.fetch = function (input) {
      const url = typeof input === 'string' ? input : (input && input.url) || ''
      window.__uiSmokeFetches.push(url)
      return originalFetch.apply(this, arguments)
    }
  })

  if (await page.evaluate(() => Boolean(document.querySelector('button[aria-label="打开侧边栏"]')))) {
    await page.click('css=button[aria-label="打开侧边栏"]')
    await wait(300)
  }
  await openWorkshop()
  // The first-run settings write lands right after the welcome dialog is
  // dismissed and makes DSH reconcile the profile (the panel remounts). Give
  // that cycle time to finish before driving the panel.
  await wait(2500)
  expect('workshop opens', await page.evaluate(() => Boolean(document.querySelector('.ps-topnav'))))
  await wait(1200)
  // The fresh profile reconciles once right after the welcome dialog, which can
  // legitimately cause a second read (the panel remounts). The guard is against a
  // dependency loop reading ten times a second, so allow that one-cycle tolerance.
  const stateReads = await page.evaluate(() => (window.__uiSmokeFetches ?? []).filter((url) => url.includes('/preset-studio/state')).length)
  expect('opening the workshop does not re-read state in a loop', stateReads >= 1 && stateReads <= 3, stateReads)

  const emptyCta = await page.evaluate(() => [...document.querySelectorAll('button')]
    .some((node) => (node.textContent || '').trim() === '新建空白预设'))
  expect('an empty workshop offers a create button', emptyCta)

  // 包抽屉占 332px：1366 宽屏幕上，收不收它就是编辑器局促与否的差别。
  const editorWidth = () => page.evaluate(() => Math.round(
    document.querySelector('main[data-ps-scroll="editor"]')?.getBoundingClientRect().width ?? 0))
  const toggleDrawer = () => page.evaluate(() => {
    const button = document.querySelector('button[aria-label="包抽屉"]')
    if (!button) return false
    button.click()
    return true
  })
  const widthWithDrawer = await editorWidth()
  expect('the package drawer can be folded away', await toggleDrawer())
  await wait(500)
  const widthWithoutDrawer = await editorWidth()
  expect('folding the drawer hands its width to the editor', widthWithoutDrawer > widthWithDrawer + 250,
    { widthWithDrawer, widthWithoutDrawer })
  expect('the folded drawer removes the package list', await page.evaluate(() => document.querySelector('.ps-search') === null))
  await toggleDrawer()
  await wait(500)
  const widthRestored = await editorWidth()
  expect('the drawer comes back', Math.abs(widthRestored - widthWithDrawer) <= 1, { widthWithDrawer, widthRestored })

  // 健康检查：报告要能打开，且一个全新 profile 不应有引用问题——有就说明
  // 模块存在性判断误报，必须在发布前修掉。
  const healthOpened = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="检查"]')
    if (!button) return false
    button.click()
    return true
  })
  expect('the health check opens a report', healthOpened)
  await wait(500)
  const healthText = await page.evaluate(() => document.querySelector('.ps-health')?.innerText ?? '')
  expect('a fresh profile reports no health problems', healthText.includes('没有发现问题'), healthText.slice(0, 300))
  const healthClosed = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.ps-health button')]
      .find((node) => (node.textContent || '').trim() === '关闭')
    if (!button) return false
    button.click()
    return true
  })
  expect('the health report can be closed', healthClosed)
  await wait(300)

  // 官方内置 chat 在自己的预设作用域声明 tool-registry-native，与 Host 同名行不冲突。
  const chatClicked = await page.evaluate(() => {
    const item = [...document.querySelectorAll('.ps-preset')]
      .find((node) => node.querySelector('code')?.textContent?.trim() === 'chat')
    if (!item) return false
    item.click()
    return true
  })
  expect('the built-in chat preset can be selected', chatClicked)
  await wait(800)
  await waitForValue(() => page.evaluate(() => [...document.querySelectorAll('.ps-row')]
    .some((row) => row.innerText.includes('@deepseek-ai/dsh-tool-registry-native'))))
  const chatView = await page.evaluate(() => {
    const root = document.querySelector('.ps-root')
    const text = root?.innerText ?? ''
    const rows = [...document.querySelectorAll('.ps-row')].map((row) => row.innerText)
    return {
      hasConflictText: /Host 冲突|Host 已启用行同 id|可能重复注册/.test(text),
      hasNativeRow: rows.some((line) => line.includes('@deepseek-ai/dsh-tool-registry-native')),
      nativeFlagged: rows.some((line) => line.includes('@deepseek-ai/dsh-tool-registry-native') && line.includes('Host 冲突')),
    }
  })
  expect('the built-in chat preset keeps its scoped tool-registry-native row without a Host conflict',
    chatView.hasNativeRow && !chatView.hasConflictText && !chatView.nativeFlagged, chatView)

  // A freshly created preset is the editable baseline: the simple page edits any
  // preset in place now, and only an unsaved preset exposes an editable ID.
  await page.click('css=.ps-new')
  await wait(300)
  await page.click('loc=role:button[name="空白预设"]')
  await wait(900)
  const createdId = await page.evaluate(() => document.querySelector('.ps-preset-active code')?.textContent?.trim() ?? '')
  expect('a blank preset is created and selected', createdId.length > 0, createdId)
  await capture('standard')

  await openWorkshop()
  await page.click('css=.ps-topnav button:nth-child(1)')
  await wait(900)
  // The simple page mounts after the Host state read; retry instead of racing it.
  let simpleReady = false
  for (let attempt = 0; attempt < 10 && !simpleReady; attempt += 1) {
    simpleReady = await setSelect('基础预设', createdId)
    if (simpleReady) break
    if (!(await page.evaluate(() => Boolean(document.querySelector('.ps-root'))))) await openWorkshop()
    // A re-registration can remount the panel between the tab click and the
    // picker mounting, and the click is then lost on the dead DOM; click again
    // instead of only retrying the read.
    if (await page.evaluate(() => Boolean(document.querySelector('.ps-topnav')))) {
      await page.click('css=.ps-topnav button:nth-child(1)')
    }
    await wait(400)
  }
  const simpleDiag = simpleReady ? null : await page.evaluate(() => ({
    selects: [...document.querySelectorAll('select')].map((node) => node.getAttribute('aria-label')),
    text: (document.querySelector('.ps-root')?.innerText ?? '').slice(0, 300),
    root: Boolean(document.querySelector('.ps-root')),
    main: (document.querySelector('main')?.innerText ?? '').slice(0, 200),
    href: location.href,
    errors: (window.__uiSmokeErrors ?? []).slice(0, 5),
  }))
  expect('simple base picker', simpleReady, simpleDiag)
  await wait(400)
  if (await page.evaluate(() => Boolean([...document.querySelectorAll('button')].find((button) => button.textContent.trim() === '复制并编辑')))) {
    await page.click('loc=role:button[name="复制并编辑"]')
    await wait(800)
  }
  expect('simple ID field appears', await page.evaluate(() => Boolean(document.querySelector('#ps-simple-id'))))
  const draftId = await page.evaluate(() => document.querySelector('#ps-simple-id').value)
  expect('the created preset has a draft ID', draftId.length > 0, draftId)
  await page.fill('css=#ps-simple-persona', 'UI smoke persona')
  await wait(500)

  await page.click('css=.ps-topnav button:nth-child(3)')
  await wait(800)
  expect('compare A picker', await setSelect('预设 A', draftId))
  expect('compare B picker', await setSelect('预设 B', 'standard'))
  await wait(1400)

  const wide = await compareMetrics()
  expect('compare rows rendered', wide.rows >= 20, wide.rows)
  expect('config previews rendered', wide.previews > 0, wide.previews)
  expect('field diffbars rendered', wide.diffbars > 0, wide.diffbars)
  expect('no horizontal overflow (sidebar open)', wide.scrollWidth <= wide.viewport.width, wide)

  if (await page.evaluate(() => Boolean(document.querySelector('button[aria-label="收起侧边栏"]')))) {
    await page.click('css=button[aria-label="收起侧边栏"]')
    await wait(400)
  }
  const collapsed = await compareMetrics()
  expect('no horizontal overflow (sidebar collapsed)', collapsed.scrollWidth <= collapsed.viewport.width, collapsed)
  expect('wide table uses the available width', collapsed.tableWidth >= 1100, collapsed)

  await page.click('css=.ps-cmp-diffbar')
  await wait(400)
  const expanded = await page.evaluate(() => ({
    expanded: document.querySelector('.ps-cmp-diffbar')?.getAttribute('aria-expanded'),
    fields: document.querySelectorAll('.ps-cmp-field').length,
  }))
  // 按包视图回答的是「换过去之后，哪个包多/少了行」，不需要先认 row id。
  const packageMode = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.ps-cmp-toolbar .ps-seg button')]
      .find((node) => (node.textContent || '').trim() === '按包')
    if (!button) return false
    button.click()
    return true
  })
  expect('the compare page offers a by-package view', packageMode)
  await wait(600)
  const packageGroups = await page.evaluate(() => document.querySelectorAll('.ps-cmp-pkg').length)
  expect('the by-package view groups rows per package', packageGroups > 0, packageGroups)
  const packageExpanded = await page.evaluate(() => {
    const head = document.querySelector('.ps-cmp-pkg-head')
    if (!head) return false
    head.click()
    return true
  })
  expect('a package expands to its rows', packageExpanded)
  await wait(400)
  expect('the expanded package lists its rows',
    await page.evaluate(() => document.querySelectorAll('.ps-cmp-pkg-row').length > 0))
  // 后续断言仍按 row-id 视图进行。
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.ps-cmp-toolbar .ps-seg button')]
      .find((node) => (node.textContent || '').trim() === '按行')
    if (button) button.click()
  })
  await wait(400)
  expect('diffbar expands to field values', expanded.expanded === 'true' && expanded.fields > 0, expanded)
  await capture('compare')

  await page.click('css=.ps-topnav button:nth-child(1)')
  await wait(700)
  if (!(await page.evaluate(() => Boolean(document.querySelector('#ps-simple-id'))))) {
    expect('simple draft reselect', await setSelect('基础预设', draftId))
    await wait(600)
  }
  expect('simple draft is editable', await page.evaluate(() => {
    const input = document.querySelector('#ps-simple-id')
    return Boolean(input) && input.disabled === false
  }))

  const initial = await page.evaluate(() => ({
    value: document.querySelector('#ps-simple-id').value,
    disabled: document.querySelector('#ps-simple-id').disabled,
  }))
  expect('a created preset exposes an editable ID', initial.value.length > 0 && initial.disabled === false, initial)

  await page.fill('css=#ps-simple-id', '')
  await wait(300)
  const cleared = await page.evaluate(() => ({
    value: document.querySelector('#ps-simple-id').value,
    placeholder: document.querySelector('#ps-simple-id').placeholder,
    hint: [...document.querySelectorAll('.ps-simple-hint')].map((node) => node.textContent).join(' | '),
    saveDisabled: [...document.querySelectorAll('button')].find((button) => button.textContent === '保存')?.disabled,
  }))
  expect('blank ID stays empty', cleared.value === '', cleared)
  expect('blank ID shows the auto placeholder', cleared.placeholder.includes('留空自动生成'), cleared)
  expect('blank ID hint shows the effective ID', cleared.hint.includes('当前将使用'), cleared)
  expect('blank ID can be saved', cleared.saveDisabled === false, cleared)

  await page.fill('css=#ps-simple-id', 'Bad_ID')
  await page.click('css=#ps-simple-name')
  await wait(300)
  const invalid = await page.evaluate(() => ({
    error: [...document.querySelectorAll('.ps-simple-error')].map((node) => node.textContent).join(' | '),
    saveDisabled: [...document.querySelectorAll('button')].find((button) => button.textContent === '保存')?.disabled,
  }))
  expect('invalid ID reports an error', invalid.error.length > 0, invalid)
  expect('invalid ID blocks save', invalid.saveDisabled === true, invalid)

  await page.fill('css=#ps-simple-id', '')
  await wait(200)
  await page.fill('css=#ps-simple-persona', 'UI smoke persona')
  await page.fill('css=#ps-simple-description', 'UI smoke description')
  await wait(300)
  await page.click('loc=role:button[name="保存"]')
  await wait(1800)
  const saved = await page.evaluate(() => ({
    value: document.querySelector('#ps-simple-id').value,
    disabled: document.querySelector('#ps-simple-id').disabled,
  }))
  expect('save fills the real ID and locks it', saved.value.length > 0 && saved.disabled === true, saved)
  await capture('simple')

  // ---- 界面记忆：离开预设工坊再回来，页面与选择仍在原位 ----
  await page.click('css=.ps-topnav button:nth-child(3)')
  await wait(1400)
  const compareBefore = await page.evaluate(() => ({
    a: document.querySelector('select[aria-label="预设 A"]')?.value ?? null,
    b: document.querySelector('select[aria-label="预设 B"]')?.value ?? null,
  }))
  await page.evaluate(() => document.querySelector('.ps-cmp-toolbar input[type="checkbox"]')?.click())
  await wait(500)

  await page.click('css=.ps-topnav button:nth-child(2)')
  await wait(700)
  const pickedInList = await page.evaluate((id) => {
    const target = [...document.querySelectorAll('.ps-preset code')].find((code) => code.textContent.trim() === id)
    if (!target) return false
    target.closest('.ps-preset').click()
    return true
  }, saved.value)
  expect('saved preset is selectable in the list', pickedInList)
  await wait(400)

  const otherPanel = await page.evaluate(() => {
    const nav = [...document.querySelectorAll('nav')].find((node) => node.querySelector('button[aria-label="预设工坊"]'))
    if (!nav) return null
    return [...nav.querySelectorAll('button[aria-label]')]
      .filter((button) => !button.hasAttribute('aria-haspopup'))
      .map((button) => button.getAttribute('aria-label'))
      .find((label) => label !== '预设工坊') ?? null
  })

  if (otherPanel !== null) {
    await page.evaluate((label) => {
      const button = [...document.querySelectorAll('nav button[aria-label]')]
        .find((node) => node.getAttribute('aria-label') === label)
      if (button) button.click()
    }, otherPanel)
    await wait(1200)
    expect('the workshop unmounts when another panel takes the main slot',
      await page.evaluate(() => !document.querySelector('.ps-topnav')))
  await clickSidebarEntry()
  } else {
    warnings.push('no second sidebar panel to switch to; the in-session switch check was skipped')
  }

  const afterReturn = await page.evaluate(() => ({
    page: [...document.querySelectorAll('.ps-topnav button')].findIndex((button) => button.dataset.active === 'true'),
    preset: document.querySelector('.ps-preset-active code')?.textContent?.trim() ?? null,
  }))
  expect('returning keeps the standard page', afterReturn.page === 1, afterReturn)
  expect('returning keeps the selected preset', afterReturn.preset === saved.value, afterReturn)

  await page.click('css=.ps-topnav button:nth-child(3)')
  await wait(1400)
  const compareAfter = await page.evaluate(() => ({
    a: document.querySelector('select[aria-label="预设 A"]')?.value ?? null,
    b: document.querySelector('select[aria-label="预设 B"]')?.value ?? null,
    onlyDiff: document.querySelector('.ps-cmp-toolbar input[type="checkbox"]')?.checked === true,
  }))
  expect('the compare pair survives the round trip',
    compareAfter.a === compareBefore.a && compareAfter.b === compareBefore.b, { compareBefore, compareAfter })
  expect('the compare filter survives the round trip', compareAfter.onlyDiff === true, compareAfter)
  // 滚动位置：对比页与其他滚动列在换面板后回到原处。
  const PAGE_SCROLL = 900
  const scrolled = await page.evaluate((top) => {
    const node = document.querySelector('[data-ps-scroll="page"]')
    if (!node) return null
    node.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 1 }))
    node.scrollTop = top
    return { top: Math.round(node.scrollTop), max: Math.round(node.scrollHeight - node.clientHeight) }
  }, PAGE_SCROLL)
  expect('the compare page scrolls', scrolled !== null && scrolled.top > 200, scrolled)
  await wait(700)
  const storedScroll = await page.evaluate(() => JSON.parse(localStorage.getItem('dsh.preset-studio.view.v1') ?? 'null')?.scroll ?? null)
  expect('the compare scroll offset is remembered', storedScroll?.page === scrolled?.top, { storedScroll, scrolled })

  if (otherPanel !== null && scrolled !== null) {
    // 还原应当「本来就在」：内容出现的那一帧就已经在记录位置，不先闪 0。
    await page.evaluate(() => {
      window.__psFrames = []
      const sample = () => {
        const node = document.querySelector('[data-ps-scroll="page"]')
        if (node) window.__psFrames.push([Math.round(node.scrollTop), Math.round(node.scrollHeight - node.clientHeight)])
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await page.evaluate((label) => {
      const button = [...document.querySelectorAll('nav button[aria-label]')]
        .find((node) => node.getAttribute('aria-label') === label)
      if (button) button.click()
    }, otherPanel)
    await wait(1200)
    await clickSidebarEntry()
    await wait(800)
    const frames = await page.evaluate(() => window.__psFrames ?? [])
    const reachable = frames.filter(([, max]) => max >= scrolled.top)
    expect('the remembered offset is in place on the first painted frame',
      reachable.length > 5 && reachable.every(([top]) => top > 0), { frames: frames.length, reachable: reachable.length, atZero: reachable.filter(([top]) => top === 0).length })
    const restoredScroll = await page.evaluate(() => {
      const node = document.querySelector('[data-ps-scroll="page"]')
      return node === null ? null : Math.round(node.scrollTop)
    })
    expect('the compare page keeps its scroll offset after a panel switch',
      restoredScroll !== null && Math.abs(restoredScroll - scrolled.top) <= 2, { restoredScroll, target: scrolled.top })
  }

  // 归零分两种：用户自己滚到顶部要记住，页面重排归零不能覆盖记录。
  if (scrolled !== null) {
    const topScroll = await page.evaluate(() => {
      const node = document.querySelector('[data-ps-scroll="page"]')
      if (!node) return null
      node.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 1 }))
      node.scrollTop = 0
      return Math.round(node.scrollTop)
    })
    await wait(700)
    const storedTop = await page.evaluate(() => JSON.parse(localStorage.getItem('dsh.preset-studio.view.v1') ?? 'null')?.scroll ?? null)
    expect('scrolling to the top is remembered', topScroll === 0 && storedTop?.page === 0, { topScroll, storedTop })

    const restoredAgain = await page.evaluate((top) => {
      const node = document.querySelector('[data-ps-scroll="page"]')
      if (!node) return null
      node.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 1 }))
      node.scrollTop = top
      return Math.round(node.scrollTop)
    }, scrolled.top)
    await wait(700)
    await page.evaluate(() => {
      const node = document.querySelector('[data-ps-scroll="page"]')
      if (node) node.scrollTop = 0
    })
    await wait(400)
    const storedAfterReset = await page.evaluate(() => JSON.parse(localStorage.getItem('dsh.preset-studio.view.v1') ?? 'null')?.scroll ?? null)
    expect('a re-render reset does not overwrite the remembered offset',
      restoredAgain === scrolled.top && storedAfterReset?.page === scrolled.top, { restoredAgain, storedAfterReset, target: scrolled.top })
  }

  // 序号：新预设接在已有预设之后，而不是又从 1 开始。
  await page.click('css=.ps-topnav button:nth-child(2)')
  // 滚动列没有「死区」：内容滚动到列顶，粘性头部贴着列的边缘。
  const layout = await page.evaluate(() => {
    const editor = document.querySelector('[data-ps-scroll="editor"]')
    const left = document.querySelector('[data-ps-scroll="left"]')
    const sticky = left ? left.querySelector('.ps-sticky') : null
    const out = { editorGap: null, stickyGap: null }
    if (editor !== null && editor.scrollHeight > editor.clientHeight + 220) {
      editor.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 1 }))
      editor.scrollTop = 200
      const card = editor.firstElementChild
      if (card !== null && editor.scrollTop > 0) out.editorGap = Math.round(card.getBoundingClientRect().top - editor.getBoundingClientRect().top)
    }
    if (left !== null && sticky !== null && left.scrollHeight > left.clientHeight + 140) {
      left.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 1 }))
      left.scrollTop = 120
      if (left.scrollTop > 0) out.stickyGap = Math.round(sticky.getBoundingClientRect().top - left.getBoundingClientRect().top)
    }
    return out
  })
  if (layout.editorGap !== null) expect('a scrolled column paints against its top edge', layout.editorGap <= 0, layout)
  if (layout.stickyGap !== null) expect('the sticky preset header pins to the column edge', Math.abs(layout.stickyGap) <= 1, layout)

  await wait(900)
  const orderBefore = await page.evaluate(() => {
    const numbers = [...document.querySelectorAll('.ps-preset')]
      .map((node) => Number((/#(\d+)/.exec(node.textContent || '') ?? [])[1]))
      .filter((value) => Number.isFinite(value))
    return numbers.length === 0 ? 0 : Math.max(...numbers)
  })
  await page.click('css=.ps-new')
  await wait(400)
  const blankCreated = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')]
      .find((node) => (node.textContent || '').trim() === '空白预设')
    if (!button) return false
    button.click()
    return true
  })
  expect('the new-preset menu offers a blank preset', blankCreated)
  await wait(700)
  const newOrder = await page.evaluate(() => {
    const text = document.querySelector('.ps-preset-active')?.textContent ?? ''
    return Number((/#(\d+)/.exec(text) ?? [])[1])
  })
  expect('a new preset takes the number after the shipped presets', newOrder === orderBefore + 1, { orderBefore, newOrder })

  // 复制官方预设：配置里的 `!!js` 在复制时落成具体值，保存不再被插件 schema 拒绝。
  await page.click('css=.ps-new')
  await wait(400)
  const creatorCopied = await page.evaluate(() => {
    // The menu shows shipped presets under their localized names; accept the
    // id as well so the check survives a locale change.
    const labels = ['创造模式', 'Creator mode', 'cordis']
    const button = [...document.querySelectorAll('button')]
      .find((node) => labels.includes((node.textContent || '').trim()))
    if (!button) return false
    button.click()
    return true
  })
  expect('the Creator preset can be copied from the menu', creatorCopied)
  await wait(2500)
  // The YAML tab renders the whole preset through the Host, so the copied row's
  // `customSkillDirs` is visible no matter which groups are collapsed.
  const yamlTab = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')]
      .find((node) => (node.textContent || '').trim() === 'YAML')
    if (!button) return false
    button.click()
    return true
  })
  let copySkillPath = null
  for (let attempt = 0; attempt < 12 && copySkillPath === null; attempt += 1) {
    await wait(350)
    copySkillPath = await page.evaluate(() => {
      const node = [...document.querySelectorAll('div, pre, code')]
        .find((element) => element.children.length === 0 && /customSkillDirs/.test(element.textContent || '')) ?? null
      return node === null ? null : node.textContent
    })
  }
  expect('the copied row points at the preset skill directory', /dsh-agent-preset/.test(String(copySkillPath)),
    yamlTab ? String(copySkillPath).slice(0, 300) : 'the YAML tab is missing')
  const saveClicked = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')]
      .find((node) => (node.textContent || '').trim() === '保存' && !node.disabled)
    if (!button) return false
    button.click()
    return true
  })
  expect('the copied preset can be saved', saveClicked)
  await wait(2600)
  const saveFailure = await page.evaluate(() => {
    const node = [...document.querySelectorAll('*')]
      .find((element) => element.children.length === 0 && /保存失败/.test(element.textContent || '')) ?? null
    return node === null ? null : node.textContent
  })
  expect('saving the copy reports no failure', saveFailure === null, saveFailure)
  expect('saving the copy reports success',
    await page.evaluate(() => [...document.querySelectorAll('*')]
      .some((node) => node.children.length === 0 && (node.textContent || '').trim() === '已保存')))

  // 新建预设菜单与左栏是同一份名单：一个预设一条。左栏早已按 id 合并，菜单
  // 却把「本地草稿」和「Host 名单」直接拼接——自建预设在两边都有，于是每一条
  // 都出现两次（0.10.0 在真实 profile 上就是这样）。菜单项按结构定位（菜单根 =
  // 「空白预设」按钮的父节点，按小节标题切分），不依赖样式类，才能在修复前的
  // 构建上复现同一个差。
  await page.click('css=.ps-new')
  await wait(400)
  const copyMenu = await page.evaluate(() => {
    const blank = [...document.querySelectorAll('button')]
      .find((node) => (node.textContent || '').trim() === '空白预设')
    const root = blank === undefined ? null : blank.parentElement
    const children = root === null ? [] : [...root.children]
    const titleAt = (pattern) => children
      .findIndex((node) => node.tagName !== 'BUTTON' && pattern.test(node.textContent || ''))
    const officialAt = titleAt(/复制官方预设|Copy an official preset/)
    const customAt = titleAt(/复制自定义预设|Copy a custom preset/)
    const buttonsFrom = (index) => {
      if (index < 0) return []
      const end = [officialAt, customAt].filter((value) => value > index).sort((a, b) => a - b)[0] ?? children.length
      return children.slice(index + 1, end).filter((node) => node.tagName === 'BUTTON')
    }
    const text = (node) => (node.textContent || '').trim()
    const officialLabels = buttonsFrom(officialAt).map(text)
    const customLabels = buttonsFrom(customAt).map(text)
    const labels = [blank, ...buttonsFrom(officialAt), ...buttonsFrom(customAt)].map(text)
    return {
      labels, officialLabels, customLabels,
      official: officialLabels.length,
      custom: customLabels.length,
      column: document.querySelectorAll('.ps-preset').length,
      duplicates: labels.filter((label, index) => labels.indexOf(label) !== index),
    }
  })
  expect('the copy menu lists one entry per preset', copyMenu.custom === copyMenu.column - copyMenu.official, copyMenu)
  expect('the copy menu repeats no entry', copyMenu.duplicates.length === 0, copyMenu)
  await page.click('css=.ps-new')
  await wait(300)

  const jsErrors = await page.evaluate(() => window.__uiSmokeErrors || [])
  checks.push({ name: 'page errors', ok: jsErrors.length === 0, detail: jsErrors })
  if (jsErrors.length > 0) throw new Error('page errors')

  // 整页刷新后同样回到原位（localStorage 支撑，与进程内切页无关）。
  // 先把对比页重新打开一次：记录只在「标准页选中的预设与写入时相同」时才沿用，
  // 而复制/保存已经换过选中预设，这一步让随后的刷新检查验证真正的持久化。
  await page.click('css=.ps-topnav button:nth-child(3)')
  await wait(1200)
  const rememberedBeforeReload = await page.evaluate(() => {
    const memory = JSON.parse(localStorage.getItem('dsh.preset-studio.view.v1') ?? 'null')
    return { page: memory?.page ?? null, selectedId: memory?.selectedId ?? null, compare: memory?.compare ?? null }
  })
  await page.goto(url)
  await page.evaluate(() => {
    window.__uiSmokeErrors = []
    addEventListener('error', (event) => window.__uiSmokeErrors.push(String(event.message || event.error || 'error')))
    addEventListener('unhandledrejection', (event) => window.__uiSmokeErrors.push('unhandledrejection: ' + String(event.reason)))
    const originalError = console.error.bind(console)
    console.error = (...args) => {
      window.__uiSmokeErrors.push('console.error: ' + args
        .map((argument) => String(argument && argument.stack ? argument.stack : argument))
        .join(' ')
        .slice(0, 400))
      originalError(...args)
    }
    // 打开工作台只应读一次状态：依赖环会让它每秒重读十几次并导致页面闪动。
    window.__uiSmokeFetches = []
    const originalFetch = window.fetch
    window.fetch = function (input) {
      const url = typeof input === 'string' ? input : (input && input.url) || ''
      window.__uiSmokeFetches.push(url)
      return originalFetch.apply(this, arguments)
    }
  })
  await wait(2600)
  await dismissDialogs()
  if (await page.evaluate(() => Boolean(document.querySelector('button[aria-label="打开侧边栏"]')))) {
    await page.click('css=button[aria-label="打开侧边栏"]')
    await wait(400)
  }
  await clickSidebarEntry()
  await wait(400)
  const afterReload = await page.evaluate(() => ({
    page: [...document.querySelectorAll('.ps-topnav button')].findIndex((button) => button.dataset.active === 'true'),
  }))
  const PAGE_INDEX = { simple: 0, standard: 1, compare: 2 }
  expect('a page reload lands on the same page', afterReload.page === PAGE_INDEX[rememberedBeforeReload.page],
    { rememberedBeforeReload, afterReload })

  await page.click('css=.ps-topnav button:nth-child(3)')
  await wait(1200)
  const pairAfterReload = await page.evaluate(() => ({
    a: document.querySelector('select[aria-label="预设 A"]')?.value ?? null,
    b: document.querySelector('select[aria-label="预设 B"]')?.value ?? null,
  }))
  expect('a page reload keeps the compare pair',
    pairAfterReload.a === rememberedBeforeReload.compare?.leftId
      && pairAfterReload.b === rememberedBeforeReload.compare?.rightId,
    { rememberedBeforeReload, pairAfterReload })

  await page.click('css=.ps-topnav button:nth-child(2)')
  await wait(900)
  const selectedAfterReload = await page.evaluate(() => document.querySelector('.ps-preset-active code')?.textContent?.trim() ?? null)
  expect('a page reload keeps the selected preset', selectedAfterReload === rememberedBeforeReload.selectedId, {
    rememberedBeforeReload, selectedAfterReload,
  })

  const jsErrorsAfterReload = await page.evaluate(() => window.__uiSmokeErrors || [])
  checks.push({ name: 'page errors after reload', ok: jsErrorsAfterReload.length === 0, detail: jsErrorsAfterReload })
  if (jsErrorsAfterReload.length > 0) throw new Error('page errors after reload')

  // ---- 清理旧预设：种入两个带失效引用的旧预设，再通过面板清理与删除 ----
  const seeded = await page.evaluate(async () => {
    const stateResponse = await fetch('/plugins/preset-studio/state', { headers: { accept: 'application/json' } })
    const state = await stateResponse.json().catch(() => null)
    if (!stateResponse.ok || state === null || state.ok === false) {
      return { ok: false, stage: 'state', status: stateResponse.status, body: state }
    }
    const managed = (state.presets ?? []).filter((preset) => preset.managed === true)
    const payloadOf = (preset) => ({
      id: preset.id,
      name: preset.name ?? '',
      description: preset.description ?? '',
      order: typeof preset.order === 'number' ? preset.order : undefined,
      plugins: Array.isArray(preset.plugins) ? preset.plugins : [],
      ...(preset.kind !== 'created' && typeof preset.rowId === 'string' && preset.rowId.length > 0
        ? { overrideRowId: preset.rowId }
        : {}),
    })
    const legacyPrune = {
      id: 'legacy-cleanup',
      name: '旧预设清理测试',
      order: 90,
      plugins: [
        { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'legacy' } },
        { id: 'tool-legacy', name: '@deepseek-ai/dsh-legacy-removed', disabled: true },
      ],
    }
    const legacyDelete = {
      id: 'legacy-delete',
      name: '旧预设删除测试',
      order: 91,
      plugins: [
        { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'legacy-delete' } },
        { id: 'tool-legacy-2', name: '@deepseek-ai/dsh-legacy-removed-2', disabled: true },
      ],
    }
    const response = await fetch('/plugins/preset-studio/save', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        revision: state.revision ?? '',
        presets: [...managed.map(payloadOf), legacyPrune, legacyDelete],
      }),
    })
    const body = await response.json().catch(() => null)
    return {
      ok: response.ok && body?.ok === true,
      stage: 'save',
      status: response.status,
      problems: Array.isArray(body?.problems) ? body.problems : [],
      body,
    }
  })
  if (!seeded.ok) {
    console.error('legacy cleanup seed failed:', JSON.stringify(seeded.problems.length > 0 ? seeded.problems : seeded.body ?? seeded))
  }
  expect('legacy presets are seeded for cleanup', seeded.ok, seeded)
  await wait(1200)

  // 保存会触发 profile reconcile；若页面重载，补装一次错误采集探针。
  await page.evaluate(() => {
    if (Array.isArray(window.__uiSmokeErrors)) return
    window.__uiSmokeErrors = []
    addEventListener('error', (event) => window.__uiSmokeErrors.push(String(event.message || event.error || 'error')))
    addEventListener('unhandledrejection', (event) => window.__uiSmokeErrors.push('unhandledrejection: ' + String(event.reason)))
    const originalError = console.error.bind(console)
    console.error = (...args) => {
      window.__uiSmokeErrors.push('console.error: ' + args
        .map((argument) => String(argument && argument.stack ? argument.stack : argument))
        .join(' ')
        .slice(0, 400))
      originalError(...args)
    }
  })

  let refreshed = false
  for (let attempt = 0; attempt < 16 && !refreshed; attempt += 1) {
    if (!(await page.evaluate(() => Boolean(document.querySelector('.ps-root'))))) {
      await wait(500)
      await openWorkshop()
    }
    refreshed = await page.evaluate(() => {
      const button = document.querySelector('button[aria-label="刷新"]')
      if (!button) return false
      button.click()
      return true
    })
    if (!refreshed) await wait(300)
  }
  expect('the workshop refreshes after seeding legacy presets', refreshed)

  const cleanupButtonVisible = await waitForValue(
    () => page.evaluate(() => Boolean(document.querySelector('button[aria-label="清理旧预设"]'))),
  )
  expect('the cleanup entry appears for legacy presets', cleanupButtonVisible === true, cleanupButtonVisible)
  const cleanupTopbar = await page.evaluate(() => ({
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    cleanupVisible: Boolean(document.querySelector('button[aria-label="清理旧预设"]')),
  }))
  expect('the cleanup entry does not overflow the top bar at 1366px',
    cleanupTopbar.cleanupVisible === true && cleanupTopbar.scrollWidth <= cleanupTopbar.width, cleanupTopbar)

  const cleanupOpened = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="清理旧预设"]')
    if (!button) return false
    button.click()
    return true
  })
  expect('the cleanup panel opens', cleanupOpened)
  await wait(400)
  const cleanupPanel = await page.evaluate(() => {
    const panel = document.querySelector('.ps-cleanup')
    if (!panel) return null
    return {
      text: panel.innerText,
      items: [...panel.querySelectorAll('.ps-cleanup-item')].map((item) => {
        const checkbox = item.querySelector('input[type="checkbox"]')
        return {
          id: item.getAttribute('data-preset-id'),
          text: item.innerText,
          checked: checkbox?.checked === true,
          disabled: checkbox?.disabled === true,
        }
      }),
      dirtyWarning: document.querySelector('.ps-cleanup-dirty')?.innerText ?? null,
      result: document.querySelector('.ps-cleanup-result')?.innerText ?? null,
    }
  })
  expect('the cleanup panel lists both legacy presets',
    cleanupPanel !== null
      && cleanupPanel.text.includes('旧预设清理测试')
      && cleanupPanel.text.includes('旧预设删除测试'), cleanupPanel)
  expect('the cleanup panel names the stale modules',
    cleanupPanel !== null
      && /dsh-legacy-removed-2/.test(cleanupPanel.text)
      && /dsh-legacy-removed(?!-2)/.test(cleanupPanel.text), cleanupPanel?.text?.slice(0, 600))
  expect('unlocked cleanup candidates start selected',
    cleanupPanel !== null
      && cleanupPanel.items.some((item) => item.id === 'legacy-cleanup' && item.checked === true && item.disabled === false)
      && cleanupPanel.items.some((item) => item.id === 'legacy-delete' && item.checked === true && item.disabled === false),
    cleanupPanel?.items)

  const selectCleanup = async (wanted) => {
    await page.evaluate((ids) => {
      for (const item of document.querySelectorAll('.ps-cleanup-item')) {
        const id = item.getAttribute('data-preset-id')
        const checkbox = item.querySelector('input[type="checkbox"]')
        if (!id || !checkbox || checkbox.disabled) continue
        const want = ids.includes(id)
        if (checkbox.checked !== want) checkbox.click()
      }
    }, wanted)
    await wait(300)
  }

  await selectCleanup(['legacy-cleanup'])
  const pruneReady = await waitForValue(() => page.evaluate(() => {
    const prune = document.querySelector('.ps-cleanup-prune')
    const del = document.querySelector('.ps-cleanup-delete')
    const keep = document.querySelector('.ps-cleanup-item[data-preset-id="legacy-cleanup"] input[type="checkbox"]')
    const drop = document.querySelector('.ps-cleanup-item[data-preset-id="legacy-delete"] input[type="checkbox"]')
    return Boolean(prune && del && !prune.disabled && !del.disabled
      && keep?.checked === true && drop?.checked === false)
  }))
  expect('selecting one candidate enables the prune action', pruneReady === true)

  const pruneClicked = await page.evaluate(() => {
    const button = document.querySelector('.ps-cleanup-prune')
    if (!button || button.disabled) return false
    button.click()
    return true
  })
  expect('the prune action runs', pruneClicked)

  const afterPrune = await waitForValue(async () => {
    const state = await studioState()
    const presets = state.body?.presets ?? []
    const kept = presets.find((preset) => preset.id === 'legacy-cleanup')
    const other = presets.find((preset) => preset.id === 'legacy-delete')
    const leafModules = (plugins) => {
      const modules = []
      const walk = (list) => {
        for (const row of Array.isArray(list) ? list : []) {
          if (row === null || typeof row !== 'object') continue
          if (row.group === true && Array.isArray(row.config)) walk(row.config)
          else if (typeof row.name === 'string') modules.push(row.name)
        }
      }
      walk(plugins)
      return modules
    }
    const keptModules = kept ? leafModules(kept.plugins) : []
    const otherModules = other ? leafModules(other.plugins) : []
    const candidateIds = (state.body?.cleanup?.candidates ?? []).map((candidate) => candidate.id)
    const ok = kept !== undefined
      && !keptModules.includes('@deepseek-ai/dsh-legacy-removed')
      && keptModules.includes('@deepseek-ai/dsh-persona')
      && other !== undefined
      && otherModules.includes('@deepseek-ai/dsh-legacy-removed-2')
      && candidateIds.includes('legacy-delete')
      && !candidateIds.includes('legacy-cleanup')
    return { ok, keptModules, otherModules, candidateIds, healthErrors: state.body?.health?.errors ?? null }
  }, (value) => value?.ok === true)
  expect('pruning removes only the selected preset stale rows', afterPrune?.ok === true, afterPrune)

  const pruneResult = await waitForValue(
    () => page.evaluate(() => document.querySelector('.ps-cleanup-result')?.innerText?.trim() ?? ''),
    (text) => typeof text === 'string' && text.includes('已清理'),
  )
  expect('prune reports how many presets and rows were cleaned',
    typeof pruneResult === 'string' && pruneResult.includes('已清理') && pruneResult.includes('1'), pruneResult)

  const panelAfterPrune = await waitForValue(
    () => page.evaluate(() => {
      const panel = document.querySelector('.ps-cleanup')
      if (!panel) return { open: false }
      return {
        open: true,
        ids: [...panel.querySelectorAll('.ps-cleanup-item')].map((item) => item.getAttribute('data-preset-id')),
      }
    }),
    (value) => value?.open === false
      || (Array.isArray(value?.ids) && !value.ids.includes('legacy-cleanup') && value.ids.includes('legacy-delete')),
  )
  expect('the cleaned preset leaves the cleanup candidate list',
    panelAfterPrune?.open === false
      || (!panelAfterPrune?.ids?.includes('legacy-cleanup') && panelAfterPrune?.ids?.includes('legacy-delete')),
    panelAfterPrune)

  if (panelAfterPrune?.open === false) {
    const reopened = await page.evaluate(() => {
      const button = document.querySelector('button[aria-label="清理旧预设"]')
      if (!button) return false
      button.click()
      return true
    })
    expect('the cleanup panel can be reopened after pruning', reopened)
    await wait(350)
  }

  await selectCleanup(['legacy-delete'])
  const deleteReady = await waitForValue(() => page.evaluate(() => {
    const button = document.querySelector('.ps-cleanup-delete')
    const checked = [...document.querySelectorAll('.ps-cleanup-item')]
      .filter((item) => item.querySelector('input[type="checkbox"]')?.checked === true)
      .map((item) => item.getAttribute('data-preset-id'))
    return Boolean(button && !button.disabled && checked.length === 1 && checked[0] === 'legacy-delete')
  }))
  expect('selecting only the delete candidate enables the delete action', deleteReady === true)

  const deleteLabelBefore = await page.evaluate(() => document.querySelector('.ps-cleanup-delete')?.innerText?.trim() ?? null)
  const deleteFirstClick = await page.evaluate(() => {
    const button = document.querySelector('.ps-cleanup-delete')
    if (!button || button.disabled) return false
    button.click()
    return true
  })
  expect('the first delete click asks for confirmation', deleteFirstClick)
  const confirmState = await waitForValue(() => page.evaluate(() => {
    const button = document.querySelector('.ps-cleanup-delete')
    return button === null ? null : {
      text: button.innerText.trim(),
      disabled: button.disabled,
      confirm: button.getAttribute('data-confirm'),
    }
  }), (value) => value !== null && value.confirm === 'true')
  expect('the delete action switches to a confirmation label without deleting yet',
    confirmState !== null && confirmState.confirm === 'true' && confirmState.disabled === false
      && confirmState.text !== deleteLabelBefore, { deleteLabelBefore, confirmState })
  const stillThereAfterFirstClick = (await studioState()).body?.presets?.some((preset) => preset.id === 'legacy-delete') === true
  expect('the first delete click does not delete the preset yet', stillThereAfterFirstClick)

  const deleteSecondClick = await page.evaluate(() => {
    const button = document.querySelector('.ps-cleanup-delete')
    if (!button || button.disabled || button.getAttribute('data-confirm') !== 'true') return false
    button.click()
    return true
  })
  expect('the confirmation click executes the delete', deleteSecondClick)

  const afterDelete = await waitForValue(async () => {
    const state = await studioState()
    const presets = state.body?.presets ?? []
    const deleted = presets.find((preset) => preset.id === 'legacy-delete')
    const kept = presets.find((preset) => preset.id === 'legacy-cleanup')
    const leafModules = (plugins) => {
      const modules = []
      const walk = (list) => {
        for (const row of Array.isArray(list) ? list : []) {
          if (row === null || typeof row !== 'object') continue
          if (row.group === true && Array.isArray(row.config)) walk(row.config)
          else if (typeof row.name === 'string') modules.push(row.name)
        }
      }
      walk(plugins)
      return modules
    }
    const keptModules = kept ? leafModules(kept.plugins) : []
    const candidateIds = (state.body?.cleanup?.candidates ?? []).map((candidate) => candidate.id)
    const healthErrors = state.body?.health?.errors ?? null
    const healthIssues = (state.body?.health?.entries ?? []).filter((entry) => Array.isArray(entry.issues) && entry.issues.length > 0)
    const ok = deleted === undefined
      && kept !== undefined
      && keptModules.includes('@deepseek-ai/dsh-persona')
      && !keptModules.includes('@deepseek-ai/dsh-legacy-removed')
      && candidateIds.length === 0
      && healthErrors === 0
    return { ok, removed: deleted === undefined, stillPresent: deleted !== undefined, keptModules, candidateIds, healthErrors, healthIssues }
  }, (value) => value?.ok === true)
  expect('deleting removes the created legacy preset and leaves the cleaned one healthy',
    afterDelete?.ok === true, afterDelete)

  const deleteResult = await waitForValue(
    () => page.evaluate(() => document.querySelector('.ps-cleanup-result')?.innerText?.trim() ?? ''),
    (text) => typeof text === 'string' && text.includes('已处理'),
  )
  expect('delete reports how many presets were processed',
    typeof deleteResult === 'string' && deleteResult.includes('已处理') && deleteResult.includes('1'), deleteResult)

  const cleanupButtonGone = await waitForValue(
    () => page.evaluate(() => document.querySelector('button[aria-label="清理旧预设"]') === null),
  )
  expect('the cleanup entry disappears when no candidates remain', cleanupButtonGone === true)

  const cleanupClosed = await page.evaluate(() => {
    const panel = document.querySelector('.ps-cleanup')
    if (!panel) return true
    const button = panel.querySelector('.ps-cleanup-close')
    if (!button) return false
    button.click()
    return true
  })
  expect('the cleanup panel can be closed', cleanupClosed)
  await wait(300)
  expect('closing removes the cleanup panel', await page.evaluate(() => !document.querySelector('.ps-cleanup')))

  const jsErrorsAfterCleanup = await page.evaluate(() => window.__uiSmokeErrors || [])
  checks.push({ name: 'page errors after cleanup', ok: jsErrorsAfterCleanup.length === 0, detail: jsErrorsAfterCleanup })
  if (jsErrorsAfterCleanup.length > 0) throw new Error('page errors after cleanup')

  console.log(JSON.stringify({
    ok: true,
    checks,
    warnings,
    metrics: {
      wide, collapsed, expanded, initial, cleared, invalid, saved, compareBefore, afterReturn, compareAfter, afterReload, pairAfterReload, selectedAfterReload,
      cleanup: { afterPrune, afterDelete, pruneResult, deleteResult },
    },
  }, null, 2))
} catch (error) {
  console.error('UI_SMOKE_FAIL:', error && error.stack ? error.stack : String(error))
  console.error(JSON.stringify({ ok: false, checks, warnings }, null, 2))
  if (outDir && page !== null) {
    try {
      await page.screenshot({ path: `${outDir}/failure.png` })
    } catch {
      // A minimized window can make failure screenshots impossible; the JSON above still has the failing check.
    }
  }
  process.exit(1)
}
