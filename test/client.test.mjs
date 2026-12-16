import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { loadClient } from './helpers.mjs'

const api = await loadClient()
const {
  zh, en, STATE_ORDER, REQUEST_TIMEOUT_MS, translate, clip, formatAge, reasonText,
  todoSummary, jobSummary, summaryView, filterTasks, groupTasks, mergeRefresh, applyServerEvent,
  copyText, createClientApi, TaskCard, hasCardDetails, mount, CSS, StateIcon, TodoStatusIcon,
  pickerPopoverWidth, clampPickerPopoverLeft,
} = api

function summary(headline = 'Building the board') {
  return {
    headline, progress: 'Reducer is done; client is next.',
    currentAction: 'Writing tests.', risk: 'Client is untested.',
    nextStep: 'Run the suite.', confidence: 'high',
    generatedAt: 2_000, basedOnEventSeq: 4,
  }
}

function task(overrides = {}) {
  return {
    sessionId: 'session-alpha',
    title: 'Task board MVP',
    projectPath: 'E:\\workspaces\\demo',
    agentId: 'default',
    state: 'running',
    stateReason: { code: 'tool_running', tool: 'bash', turn: 2 },
    startedAt: 1_000,
    lastActiveAt: 4_000,
    activeTurn: true,
    turn: 2,
    step: 1,
    currentTool: { name: 'bash', callId: 'c1', startedAt: 3_000, argumentsSummary: 'npm test' },
    lastTool: null,
    todos: [
      { content: 'read the spec', status: 'completed' },
      { content: 'build the board', status: 'in_progress' },
      { content: 'write docs', status: 'pending' },
    ],
    jobs: [
      { id: 'j1', kind: 'bash', label: 'vite preview', status: 'running', settled: false, startedAt: 3_500 },
    ],
    deterministicSummary: 'tool bash running: npm test · todos 1/3 · 1 job running',
    semanticSummary: summary(),
    summaryStatus: 'ready',
    freshness: { lastEventSeq: 4, historyIncomplete: false, stale: false },
    live: true,
    ...overrides,
  }
}

const t = (key, params) => translate(zh, key, params)

test('five columns render in the required order with counts and empty states', () => {
  const tasks = [
    task({ sessionId: 'a', state: 'running' }),
    task({ sessionId: 'b', state: 'attention' }),
    task({ sessionId: 'c', state: 'background' }),
    task({ sessionId: 'd', state: 'continuable' }),
    task({ sessionId: 'e', state: 'ended' }),
  ]
  const view = groupTasks(tasks, '')
  assert.deepEqual(Array.from(view.columns.map((column) => column.state)), Array.from(STATE_ORDER))
  assert.deepEqual(Array.from(view.columns.map((column) => column.count)), [1, 1, 1, 1, 1])
  assert.deepEqual(JSON.parse(JSON.stringify(view.counts)), { running: 1, attention: 1, background: 1, continuable: 1, ended: 1 })
  const empty = groupTasks([], '')
  assert.deepEqual(Array.from(empty.columns.map((column) => column.count)), [0, 0, 0, 0, 0])
  assert.equal(empty.total, 0)
})

test('status icons use distinct decorative SVG shapes across the five states', () => {
  const icons = STATE_ORDER.map((state) => StateIcon({ state, size: 14 }))
  for (const [index, icon] of icons.entries()) {
    assert.equal(icon.type, 'svg')
    assert.equal(icon.props.width, 14)
    assert.equal(icon.props['aria-hidden'], true)
    assert.equal(icon.props.focusable, false)
    assert.equal(icon.props['data-state-icon'], STATE_ORDER[index])
    assert.ok(icon.children.some((child) => child.type === 'circle'))
  }
  const shapes = icons.map((icon) => JSON.stringify(icon.children.map((child) => child.props)))
  assert.equal(new Set(shapes).size, STATE_ORDER.length)
})

test('todo status icons use distinct shapes instead of font glyphs', () => {
  const icons = ['completed', 'in_progress', 'pending'].map((status) => TodoStatusIcon({ status, size: 12 }))
  for (const [index, icon] of icons.entries()) {
    assert.equal(icon.type, 'svg')
    assert.equal(icon.props['aria-hidden'], true)
    assert.equal(icon.props['data-todo-icon'], ['completed', 'in_progress', 'pending'][index])
  }
  assert.equal(new Set(icons.map((icon) => JSON.stringify(icon.children.map((child) => child.props)))).size, 3)
})

test('search covers title, path, session id, semantic summary, and todos', () => {
  const tasks = [
    task({ sessionId: 'session-alpha', title: 'Alpha work' }),
    task({ sessionId: 'session-beta', title: 'Beta work', projectPath: 'E:\\other' }),
    task({ sessionId: 'session-gamma', title: 'Gamma work', semanticSummary: summary('unique summary needle'), todos: [] }),
    task({ sessionId: 'session-delta', title: 'Delta work', semanticSummary: null, todos: [{ content: 'unique todo needle', status: 'pending' }] }),
  ]
  assert.deepEqual(Array.from(filterTasks(tasks, 'alpha').map((item) => item.sessionId)), ['session-alpha'])
  assert.deepEqual(Array.from(filterTasks(tasks, 'other').map((item) => item.sessionId)), ['session-beta'])
  assert.deepEqual(Array.from(filterTasks(tasks, 'session-gamma').map((item) => item.sessionId)), ['session-gamma'])
  assert.deepEqual(Array.from(filterTasks(tasks, 'summary needle').map((item) => item.sessionId)), ['session-gamma'])
  assert.deepEqual(Array.from(filterTasks(tasks, 'todo needle').map((item) => item.sessionId)), ['session-delta'])
  assert.equal(filterTasks(tasks, 'missing').length, 0)
  assert.equal(filterTasks(tasks, '  ').length, 4)
})

test('summary statuses drive the badge, retry affordance, and old-summary retention', () => {
  const idle = summaryView(task({ semanticSummary: null, summaryStatus: 'idle' }), t)
  assert.equal(idle.showSummary, false)
  assert.equal(idle.canRequest, true)
  assert.equal(idle.requestLabel, '生成摘要')
  assert.equal(idle.statusLabel, '未生成')

  const queued = summaryView(task({ summaryStatus: 'queued' }), t)
  assert.equal(queued.busy, true)
  assert.equal(queued.canRequest, false)
  assert.equal(queued.statusLabel, '排队中')

  const generating = summaryView(task({ summaryStatus: 'generating' }), t)
  assert.equal(generating.showSummary, true)
  assert.equal(generating.current.headline, 'Building the board')
  assert.equal(generating.hint, '更新中，当前展示上一份摘要。')
  assert.equal(generating.busy, true)

  const failed = summaryView(task({ summaryStatus: 'failed' }), t)
  assert.equal(failed.showSummary, true)
  assert.equal(failed.tone, 'error')
  assert.equal(failed.canRequest, true)
  assert.equal(failed.requestLabel, '重试')
  assert.equal(failed.hint, '最新一次生成失败，当前展示上一份摘要。')

  const failedEmpty = summaryView(task({ semanticSummary: null, summaryStatus: 'failed' }), t)
  assert.equal(failedEmpty.showSummary, false)
  assert.equal(failedEmpty.emptyText, '摘要生成失败，可重试。')
})

test('card facts expose todo progress, running jobs, and a visible current tool', () => {
  const item = task()
  const todos = todoSummary(item, t)
  assert.equal(todos.label, '1/3')
  assert.equal(todos.inProgress, 'build the board')
  const jobs = jobSummary(item, t)
  assert.equal(jobs.running, 1)
  assert.equal(jobs.failed, 0)
  assert.equal(jobs.label, '1 运行 · 0 失败 · 共 1')
  assert.equal(jobs.jobs[0].label, 'vite preview')
  assert.equal(reasonText(item, t), 'bash 正在执行')
  assert.equal(reasonText(task({ stateReason: { code: 'turn_error', turn: 3 } }), t), 'Turn 3 失败')
  assert.equal(reasonText(task({ stateReason: { code: 'job_failed', jobLabel: 'build' } }), t), '后台任务失败：build')
  assert.equal(reasonText(task({ stateReason: null }), t), '状态未知')
})

test('copy text names the summary and deterministic action without inventing a percentage', () => {
  const text = copyText(task(), t)
  assert.match(text, /Task board MVP/)
  assert.match(text, /语义摘要/)
  assert.match(text, /Building the board/)
  assert.match(text, /当前动作: Writing tests\./)
  assert.match(text, /下一步: Run the suite\./)
  assert.match(text, /最近确定性动作/)
  assert.equal(text.includes('%'), false)
  assert.ok(Array.from(text).length <= 4_000)
})

test('long text is clipped by code point and ages are localized', () => {
  assert.equal(Array.from(clip('x'.repeat(100), 10)).length, 10)
  assert.equal(clip('short', 10), 'short')
  assert.equal(formatAge(10_000, 10_000, t), '刚刚')
  assert.equal(formatAge(10_000, 40_000, t), '30 秒前')
  assert.equal(formatAge(10_000, 10_000 + 120_000, t), '2 分钟前')
  assert.equal(formatAge(10_000, 10_000 + 2 * 3600_000, t), '2 小时前')
  assert.equal(formatAge(0, 10_000, t), '未知')
})

test('server frames merge task and summary state without dropping the other half', () => {
  const initial = [task()]
  const upsert = applyServerEvent(initial, { type: 'upsert', task: task({ sessionId: 'session-beta', title: 'Beta' }) })
  assert.equal(upsert.length, 2)
  const patched = applyServerEvent(upsert, {
    type: 'patch', sessionId: 'session-alpha',
    patch: { currentTool: null, lastTool: { name: 'bash', ok: true, summary: 'ok' } },
  })
  assert.equal(patched[0].currentTool, null)
  assert.equal(patched[0].semanticSummary.headline, 'Building the board')
  const generating = applyServerEvent(patched, {
    type: 'summary', sessionId: 'session-alpha',
    semanticSummary: summary('still old'), summaryStatus: 'generating',
  })
  assert.equal(generating[0].semanticSummary.headline, 'still old')
  assert.equal(generating[0].summaryStatus, 'generating')
  const removed = applyServerEvent(generating, { type: 'remove', sessionId: 'session-beta' })
  assert.equal(removed.length, 1)
  const snapshot = applyServerEvent(removed, { type: 'snapshot', tasks: [] })
  assert.equal(snapshot.length, 0)
  assert.equal(applyServerEvent(initial, { type: 'unknown' }), initial)
})

test('the client API fetches state and posts a manual summary request', async () => {
  const calls = []
  const client = createClientApi(async (url, options) => {
    calls.push({ url, options })
    if (url === api.STATE_ROUTE) {
      return { ok: true, status: 200, json: async () => ({ ok: true, tasks: [task()] }) }
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, sessionId: 'session-alpha', summaryStatus: 'queued' }) }
  })
  assert.equal((await client.refresh())[0].sessionId, 'session-alpha')
  assert.equal((await client.requestSummary('session-alpha')).summaryStatus, 'queued')
  assert.equal(calls[0].url, '/task-dashboard/state')
  assert.equal(calls[0].options.credentials, 'same-origin')
  assert.equal(calls[1].url, '/task-dashboard/summary')
  assert.equal(calls[1].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[1].options.body), { sessionId: 'session-alpha' })
  assert.equal(typeof calls[0].options.signal.aborted, 'boolean')
  assert.equal(REQUEST_TIMEOUT_MS, 10_000)
})

test('the client API rejects HTTP failures and invalid payloads', async () => {
  const badStatus = createClientApi(async () => ({ ok: false, status: 500, json: async () => ({}) }))
  await assert.rejects(badStatus.refresh())
  const badPayload = createClientApi(async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }))
  await assert.rejects(badPayload.refresh())
})

test('the mount registers the main panel, the sidebar launcher at order 30, and both dictionaries', () => {
  const registrations = []
  const locales = []
  const effects = []
  const opened = []
  let css = ''
  const ctx = {
    styles: { insert: (value) => { css = value; return () => {} } },
    locale: {
      register: (ns, dictionaries) => { locales.push({ ns, dictionaries }); return () => {} },
      bind: () => t,
    },
    effect: (fn) => { const dispose = fn(); effects.push(dispose); return dispose },
    slots: {
      inject: (_name, fn) => fn(),
      register: (meta, component) => { registrations.push({ meta, component }); return () => {} },
    },
    uiWorkspace: { openSession: (id) => opened.push(id) },
  }
  mount.apply(ctx)
  assert.deepEqual(Array.from(mount.inject), ['slots', 'locale', 'uiWorkspace'])
  assert.equal(registrations.length, 2)
  const main = registrations.find((entry) => entry.meta.name === 'main')
  const sidebar = registrations.find((entry) => entry.meta.name === 'sidebar.panellist')
  assert.equal(main.meta.key, 'task-dashboard')
  assert.equal(sidebar.meta.id, 'task-dashboard')
  assert.equal(sidebar.meta.order, 30)
  assert.equal(sidebar.meta.label(), '任务')
  const injected = main.meta.inject()
  injected.openSession('session-alpha')
  assert.deepEqual(opened, ['session-alpha'])
  assert.equal(locales[0].ns, 'task-dashboard')
  assert.ok(locales[0].dictionaries.zh)
  assert.ok(locales[0].dictionaries.en)
  assert.match(css, /--dsw-alias-/)
  assert.equal(effects.length, 2)
})

test('the shipped dictionaries and locale files stay identical in both directions', async () => {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  for (const lang of ['zh', 'en']) {
    const disk = JSON.parse(await readFile(new URL(`../locale/${lang}.json`, import.meta.url), 'utf8'))
    assert.deepEqual(Object.keys(disk).sort(), Object.keys(api[lang]).sort())
    for (const [key, value] of Object.entries(api[lang])) assert.equal(disk[key], value, `${lang}:${key}`)
  }
  const missing = Object.keys(zh).filter((key) => translate(en, key) === key)
  assert.deepEqual(missing, [])
})

test('the stylesheet uses DSH theme variables and no literal colors', () => {
  assert.match(CSS, /var\(--dsw-alias-bg-base\)/)
  assert.match(CSS, /var\(--dsw-alias-label-primary\)/)
  assert.match(CSS, /var\(--dsw-alias-state-error-primary\)/)
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(CSS), false)
  assert.match(CSS, /@media \(max-width:\s*760px\)/)
  assert.match(CSS, /grid-template-columns:\s*1fr/)
})

function cssRule(selector) {
  const start = CSS.indexOf(selector + '{')
  if (start < 0) return ''
  const end = CSS.indexOf('}', start)
  return CSS.slice(start + selector.length + 1, end)
}

function cssRuleBody(selector) {
  for (const [, selectors, body] of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.split(',').map((part) => part.trim()).includes(selector)) return body
  }
  return ''
}

test('boxed inputs defer the focus ring to their focus-within container', () => {
  for (const container of ['.tb-search', '.tb-watchSearch', '.tb-pathField', '.tb-popoverSearch']) {
    assert.match(cssRule(`${container}:focus-within`), /box-shadow:/, `${container} draws the only ring`)
    assert.match(cssRuleBody(`${container} input:focus-visible`), /outline:\s*0/, `${container} input suppresses its own outline`)
  }
})

test('spacing tokens keep cards content-sized with flow actions and full bottom padding', () => {
  const page = cssRule('.tb-page')
  assert.match(page, /--tb-space-1:\s*4px/)
  assert.match(page, /--tb-space-2:\s*8px/)
  assert.match(page, /--tb-space-3:\s*12px/)
  assert.match(page, /--tb-space-4:\s*16px/)

  const body = cssRule('.tb-columnBody')
  assert.match(body, /gap:var\(--tb-space-3\)/)
  assert.match(body, /padding:var\(--tb-space-3\)/)

  const card = cssRule('.tb-card')
  assert.match(card, /padding:var\(--tb-space-3\)/)
  assert.match(card, /gap:var\(--tb-space-2\)/)
  assert.match(card, /flex:0 0 auto/)
  assert.doesNotMatch(card, /overflow:hidden/)

  const actions = cssRule('.tb-cardActions')
  assert.match(actions, /padding-top:var\(--tb-space-1\)/)
  assert.doesNotMatch(actions, /position:\s*absolute/)
  assert.doesNotMatch(actions, /margin[^;]*:\s*-/)
})

test('the project picker matches the app bar rhythm and anchors its popover', () => {
  const picker = cssRule('.tb-picker')
  assert.match(picker, /position:relative/)
  assert.match(picker, /min-width:0/)
  assert.match(picker, /max-width:100%/)

  const button = cssRule('.tb-pickerButton')
  assert.match(button, /height:32px/)
  assert.match(button, /gap:var\(--tb-space-2\)/)
  assert.match(button, /padding:0 var\(--tb-space-3\)/)
  assert.match(button, /border:1px solid var\(--dsw-alias-border-l1\)/)
  assert.match(button, /border-radius:var\(--dsw-radius-md\)/)
  assert.match(button, /max-width:min\(320px,60vw\)/)
  assert.match(button, /font-size:12px/)

  const label = cssRule('.tb-pickerButtonLabel')
  assert.match(label, /flex:1 1 auto/)
  assert.match(label, /min-width:0/)
  assert.match(label, /text-overflow:ellipsis/)

  const chevron = cssRule('.tb-chevron')
  assert.match(chevron, /align-items:center/)
  assert.match(chevron, /color:var\(--dsw-alias-label-tertiary\)/)

  const popover = cssRule('.tb-pickerPop')
  assert.match(popover, /position:absolute/)
  assert.match(popover, /top:calc\(100% \+ var\(--tb-space-2\)\)/)
  assert.match(popover, /right:0/)
  assert.match(popover, /left:auto/)
  assert.match(popover, /max-width:calc\(100vw - 2 \* var\(--tb-space-4\)\)/)

  const appbar = cssRule('.tb-appbar')
  assert.match(appbar, /position:relative/)
  assert.match(appbar, /z-index:32/)
})

test('the project picker list scrolls under pinned chrome and keeps rows readable', () => {
  const list = cssRule('.tb-pickerList')
  assert.match(list, /min-height:0/)
  assert.match(list, /overflow-y:auto/)

  const row = cssRule('.tb-pickerRow')
  assert.match(row, /padding:var\(--tb-space-2\) var\(--tb-space-3\)/)

  const selected = cssRule('.tb-pickerRow[data-selected=true]')
  assert.match(selected, /background:var\(--dsw-alias-bg-layer-2\)/)
  assert.match(selected, /box-shadow:inset 0 0 0 1px var\(--dsw-alias-border-l2\)/)

  const all = cssRule('.tb-pickerAll')
  assert.doesNotMatch(all, /border-radius:0/)
  assert.doesNotMatch(all, /border-bottom/)
  assert.match(all, /box-shadow:inset 0 -1px 0 var\(--dsw-alias-border-l1\)/)

  const mobile = CSS.slice(CSS.lastIndexOf('@media (max-width:760px){'))
  assert.match(mobile, /\.tb-picker\{flex:1 1 260px;min-width:0\}/)
  assert.match(mobile, /\.tb-pickerButton\{width:100%;max-width:none\}/)
  assert.match(mobile, /\.tb-pickerPop\{width:min\(380px,calc\(100vw - 2 \* var\(--tb-space-4\)\)\)\}/)
})

test('the project picker popover clamps to the viewport gutter at every measured width', () => {
  const measured = [
    { viewport: 390, triggerRight: 374 },
    { viewport: 440, triggerRight: 424 },
    { viewport: 500, triggerRight: 331 },
    { viewport: 600, triggerRight: 429 },
    { viewport: 760, triggerRight: 584 },
    { viewport: 800, triggerRight: 623 },
  ];
  for (const { viewport, triggerRight } of measured) {
    const width = pickerPopoverWidth(viewport);
    const left = clampPickerPopoverLeft(triggerRight, width, viewport);
    assert.ok(left >= 16, `left ${left} at ${viewport}px`);
    assert.ok(left + width <= viewport - 16, `right ${left + width} at ${viewport}px`);
  }
  assert.equal(pickerPopoverWidth(500), 380);
  assert.equal(clampPickerPopoverLeft(331, 380, 500), 16);
  assert.equal(clampPickerPopoverLeft(484, 380, 500), 104);
  assert.equal(clampPickerPopoverLeft(300, 200, 800), 100);
});

test('the picker footer stays in flow inside the popover border box', () => {
  const popover = cssRule('.tb-popover');
  assert.match(popover, /border:1px solid/);
  assert.match(popover, /overflow:hidden/);
  const foot = cssRule('.tb-popoverFoot');
  assert.doesNotMatch(foot, /position:\s*(absolute|fixed)/);
  assert.doesNotMatch(foot, /margin[^;]*:\s*-/);
});

function mediaBlock(query, marker) {
  const blocks = [];
  let from = 0;
  while (true) {
    const start = CSS.indexOf(`@media (${query})`, from);
    if (start < 0) break;
    const open = CSS.indexOf('{', start);
    let depth = 0;
    let end = -1;
    for (let i = open; i < CSS.length; i += 1) {
      if (CSS[i] === '{') depth += 1;
      else if (CSS[i] === '}' && --depth === 0) { end = i; break; }
    }
    if (end < 0) break;
    blocks.push(CSS.slice(open + 1, end));
    from = end + 1;
  }
  if (marker === undefined) return blocks.join('\n');
  return blocks.find((block) => block.includes(marker)) || '';
}

test('the board list stacks into blocks at narrow widths', () => {
  const stack = mediaBlock('max-width:640px', '.tb-boardList');
  assert.ok(stack, 'a 640px block restyles the board list');
  assert.match(stack, /\.tb-boardList\{--tb-min:0\}/);
  assert.match(stack, /\.tb-boardList \.tb-thead\{display:none\}/);
  assert.match(stack, /\.tb-boardList \.tb-listRow\{[^}]*display:grid/);
  assert.match(stack, /\.tb-boardList \.tb-listRow\{[^}]*grid-template-columns:16px minmax\(0,1fr\) auto/);
  assert.match(stack, /\.tb-boardList \.tb-listDot\{grid-area:dot/);
  assert.match(stack, /\.tb-boardList \.tb-colTitle\{grid-area:title/);
  assert.match(stack, /\.tb-boardList \.tb-colSource\{grid-area:source/);
  assert.match(stack, /\.tb-boardList \.tb-colState\{grid-area:state/);
  assert.match(stack, /\.tb-boardList \.tb-colTime\{grid-area:time[^}]*text-align:right/);
  assert.match(stack, /\.tb-boardList \.tb-listSummary\{[^}]*display:-webkit-box[^}]*-webkit-line-clamp:2/);
  assert.match(stack, /\.tb-boardList \.tb-td\{min-width:0;padding:0;overflow:visible\}/);
  assert.match(stack, /\.tb-boardList \.tb-rowTitle,\.tb-boardList \.tb-rowContextText\{[^}]*-webkit-line-clamp:2/);
  assert.match(stack, /\.tb-boardList \.tb-rowTitle,\.tb-boardList \.tb-rowContextText\{[^}]*white-space:normal/);
});

test('the watch tables stack into wrapping rows at narrow widths', () => {
  const stack = mediaBlock('max-width:640px', '.tb-watchTable');
  assert.ok(stack, 'a 640px block restyles the watch tables');
  assert.match(stack, /\.tb-watchTable\{--tb-min:0\}/);
  assert.match(stack, /\.tb-watchTable \.tb-thead\{display:none\}/);
  assert.match(stack, /\.tb-watchTable \.tb-trow\{[^}]*display:flex/);
  assert.match(stack, /\.tb-watchTable \.tb-trow\{[^}]*flex-wrap:wrap/);
  assert.match(stack, /\.tb-watchTable \.tb-td\{min-width:0;padding:0;overflow:visible\}/);
  assert.match(stack, /\.tb-watchTable \.tb-colTitle\{flex:1 1 100%\}/);
  assert.match(stack, /\.tb-watchTable \.tb-colAction\{[^}]*margin-left:auto/);
});

test('the narrowest text wraps instead of clipping to one line', () => {
  const wrap = mediaBlock('max-width:480px');
  assert.ok(wrap, 'a 480px block wraps secondary text');
  assert.match(wrap, /\.tb-inProgress,\.tb-deterministic\{[^}]*display:-webkit-box/);
  assert.match(wrap, /\.tb-inProgress,\.tb-deterministic\{[^}]*-webkit-line-clamp:2/);
  assert.match(wrap, /\.tb-inProgress,\.tb-deterministic\{[^}]*-webkit-box-orient:vertical/);
  assert.match(wrap, /\.tb-inProgress,\.tb-deterministic\{[^}]*white-space:normal/);
  assert.match(wrap, /\.tb-inProgress,\.tb-deterministic\{[^}]*overflow-wrap:anywhere/);
  assert.match(wrap, /\.tb-metaPath\{[^}]*white-space:normal/);
  assert.match(wrap, /\.tb-metaPath\{[^}]*overflow-wrap:anywhere/);
  assert.match(wrap, /\.tb-metaPath\{[^}]*direction:ltr/);
  assert.match(wrap, /\.tb-metaPath\{[^}]*text-align:left/);
});

test('the board keeps one column and the wide page is capped', () => {
  const column = mediaBlock('max-width:760px', '.tb-board{grid-template-columns:1fr');
  assert.ok(column, 'the 760px block still collapses the board');
  assert.match(column, /\.tb-board\{grid-template-columns:1fr;overflow-x:visible\}/);
  assert.match(column, /\.tb-columnBody\{max-height:none\}/);
  assert.match(column, /\.tb-metaPath\{direction:ltr\}/);

  const cap = mediaBlock('min-width:1800px');
  assert.ok(cap, 'a 1800px block caps the page');
  assert.match(cap, /\.tb-page\{max-width:1800px;margin-inline:auto\}/);
});

test('the title keeps a touch-sized target and wide tables show their scrollbar', () => {
  assert.match(cssRule('.tb-title'), /min-height:24px/);
  for (const selector of ['.tb-board', '.tb-table']) {
    assert.match(cssRule(selector), /scrollbar-width:thin/, `${selector} asks for a thin scrollbar`);
    assert.match(CSS, new RegExp(`${selector.replace('.', '\\.')}::-webkit-scrollbar\\{height:8px\\}`));
    assert.match(CSS, new RegExp(`${selector.replace('.', '\\.')}::-webkit-scrollbar-thumb\\{background:var\\(--dsw-alias-border-l2\\);border-radius:999px\\}`));
  }
});

test('both locales name every board state and summary status', () => {
  for (const dictionary of [zh, en]) {
    for (const state of STATE_ORDER) assert.equal(typeof dictionary['state.' + state], 'string')
    for (const status of ['idle', 'queued', 'generating', 'ready', 'failed']) {
      assert.equal(typeof dictionary['summary.status.' + status], 'string')
    }
  }
})


function walk(node, result = []) {
  if (node === null || node === undefined) return result;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, result);
    return result;
  }
  if (typeof node === 'object' && node.type !== undefined) {
    result.push(node);
    if (typeof node.type === 'function') walk(node.type(node.props), result);
    else walk(node.children, result);
  }
  return result;
}

function strings(node, result = []) {
  if (typeof node === 'string') result.push(node);
  else if (Array.isArray(node)) for (const child of node) strings(child, result);
  else if (node !== null && typeof node === 'object' && node.type !== undefined) {
    if (typeof node.type === 'function') strings(node.type(node.props), result);
    else strings(node.children, result);
  }
  return result;
}

function buttonText(node) {
  return strings(node.children).join('');
}

test('a card without a summary still exposes job details and the incomplete marker', () => {
  assert.equal(hasCardDetails(task({ semanticSummary: null, jobs: task().jobs })), true);
  assert.equal(hasCardDetails(task({ semanticSummary: null, jobs: [], todos: [] })), false);
  let retried = 0;
  let opened = 0;
  let toggled = 0;
  const card = task({
    state: 'attention',
    stateReason: { code: 'job_failed', jobLabel: 'sleep 2; exit 1' },
    semanticSummary: null,
    summaryStatus: 'failed',
    jobs: [{ id: 'j1', kind: 'pwsh', label: 'sleep 2; exit 1', status: 'failed', settled: true, startedAt: 1, finishedAt: 2 }],
  });
  const tree = TaskCard({
    task: card, t, expanded: false, busy: false,
    onToggle: () => { toggled += 1; },
    onOpen: () => { opened += 1; },
    onCopy: () => {},
    onRequest: () => { retried += 1; },
    onRefresh: () => {},
  });
  const nodes = walk(tree);
  const article = nodes.find((node) => node.type === 'article');
  assert.match(article.props['aria-label'], /需要关注/);
  const open = nodes.find((node) => node.type === 'button' && String(node.props['aria-label']).startsWith('打开会话'));
  assert.ok(open);
  open.props.onClick();
  assert.equal(opened, 1);
  const retry = nodes.find((node) => node.type === 'button' && buttonText(node).includes('重试'));
  assert.ok(retry, 'a failed empty summary offers retry');
  retry.props.onClick({ stopPropagation() {} });
  assert.equal(retried, 1);
  const expand = nodes.find((node) => node.type === 'button' && String(node.props['aria-label']).startsWith('展开'));
  assert.ok(expand, 'job details are reachable without a summary');
  expand.props.onClick({ stopPropagation() {} });
  assert.equal(toggled, 1);
  const text = strings(tree).join(' | ');
  assert.match(text, /摘要生成失败，可重试。/);
  assert.match(text, /sleep 2; exit 1/);
});

test('a ready summary offers a manual regenerate action and marks a stale basis', () => {
  const ready = summaryView(task(), t);
  assert.equal(ready.canRequest, true);
  assert.equal(ready.requestLabel, '重新生成摘要');
  assert.equal(ready.stale, false);
  const staleTask = task({ freshness: { lastEventSeq: 9, historyIncomplete: false, stale: false } });
  assert.equal(summaryView(staleTask, t).stale, true);
  assert.equal(summaryView(task({ summaryStatus: 'generating' }), t).stale, false);
  let requested = 0;
  const tree = TaskCard({
    task: task({ freshness: { lastEventSeq: 9, historyIncomplete: false, stale: false } }),
    t, expanded: true, busy: false,
    onToggle: () => {}, onOpen: () => {}, onCopy: () => {},
    onRequest: () => { requested += 1; },
    onRefresh: () => {},
  });
  const button = walk(tree).find((node) => node.type === 'button' && buttonText(node).includes('重新生成摘要'));
  assert.ok(button);
  button.props.onClick({ stopPropagation() {} });
  assert.equal(requested, 1);
  assert.match(strings(tree).join(' | '), /摘要基于第 4 个事件之前的信息/);
});

test('a refresh response cannot overwrite a newer SSE task', () => {
  const current = task({ sessionId: 'session-alpha', freshness: { lastEventSeq: 9, historyIncomplete: false, stale: false }, title: 'newer' });
  const older = task({ sessionId: 'session-alpha', freshness: { lastEventSeq: 4, historyIncomplete: false, stale: false }, title: 'older' });
  const newer = task({ sessionId: 'session-alpha', freshness: { lastEventSeq: 12, historyIncomplete: false, stale: false }, title: 'newest' });
  const added = task({ sessionId: 'session-beta', title: 'beta' });
  assert.equal(Array.from(mergeRefresh([current], [older]))[0].title, 'newer');
  assert.equal(Array.from(mergeRefresh([current], [newer]))[0].title, 'newest');
  assert.deepEqual(Array.from(mergeRefresh([current], [older, added])).map((item) => item.sessionId), ['session-alpha', 'session-beta']);
});

test('an unknown state is grouped under continuable instead of disappearing', () => {
  const view = groupTasks([task({ state: 'mystery', sessionId: 'session-mystery' })], '');
  const continuation = view.columns.find((column) => column.state === 'continuable');
  assert.equal(continuation.count, 1);
  assert.equal(continuation.tasks[0].sessionId, 'session-mystery');
  assert.equal(view.counts.continuable, 1);
});
