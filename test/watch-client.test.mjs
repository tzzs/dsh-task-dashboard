import assert from 'node:assert/strict'
import test from 'node:test'
import { loadClient } from './helpers.mjs'

const api = await loadClient()
const {
  zh, en, translate, parseWatchQuery, tokenizeQuery, queryTabFor, activeFilterCount,
  filterWatchIssues, filterWatchPrs, matchesIssueQuery, matchesPrQuery, ISSUE_FILTER_DEFAULTS,
  PR_FILTER_DEFAULTS, latestClaims, claimForTarget, claimForSession, issueChain, prChain,
  taskStateValue, projectRunningCount, projectRows, visibleBoardTasks, boardSource,
  boardRows, visibleRepos, repoMatchesSearch, selectionLabel, toggleRepoSelection, pickerSelection,
  createClientApi, IssueRow, PrRow, ProjectRow, BoardList, Reviewers, ChecksChip,
  MergeChip, TaskStateChip, failureCategory, failureDetail, FailureBanner, InvalidReposPanel,
  WatchSettingsPanel, startErrorMessageKey, CSS, WATCH_ROUTE, WATCH_REFRESH_ROUTE, WATCH_REPOS_ROUTE, WATCH_START_ROUTE,
  WATCH_VERIFY_ROUTE, WATCH_SETTINGS_ROUTE, settingsErrorKey, createSettingsDraft, settingsReducer,
  settingsFlags, readStoredGroupBy, persistGroupBy,
  readCollapsedGroups, persistCollapsedGroups, groupCollapseKey, toggleCollapsedGroup,
  boardGroupId, groupBoardTasks, groupLabel, GROUP_MODES,
} = api

const t = (key, params) => translate(zh, key, params)

function issue(overrides = {}) {
  return {
    id: 'tzzs/demo#2', repoId: 'tzzs/demo', number: 2, title: 'Add PR comment export',
    state: 'open', author: 'tzzs', labels: ['enhancement'], assignees: ['tzzs'],
    updatedAt: 10_000, url: 'https://github.com/tzzs/demo/issues/2', repo: { id: 'tzzs/demo', name: 'demo' },
    ...overrides,
  }
}

function pr(overrides = {}) {
  return {
    id: 'tzzs/demo#12', repoId: 'tzzs/demo', number: 12, title: 'Draw status icons',
    state: 'open', isDraft: false, author: 'tzzs', labels: ['client'], assignees: [],
    reviewers: [{ login: 'reviewer-a', state: 'approved' }, { login: 'reviewer-b', state: 'pending' }],
    checks: { status: 'success', total: 8, passing: 8, failing: 0, pending: 0, skipped: 0 },
    merge: { state: 'ready' }, linkedIssues: [2], updatedAt: 20_000,
    url: 'https://github.com/tzzs/demo/pull/12', repo: { id: 'tzzs/demo', name: 'demo' },
    ...overrides,
  }
}

function claim(overrides = {}) {
  return {
    repoId: 'tzzs/demo', kind: 'issue', number: 2, sessionId: 'session-a',
    trigger: 'auto', title: 'Add PR comment export', at: 5_000, ...overrides,
  }
}

function task(overrides = {}) {
  return {
    sessionId: 'session-a', title: 'Work on issue 2', state: 'running', projectPath: 'E:\\workspaces\\demo',
    semanticSummary: { headline: 'Implementing the export' }, deterministicSummary: 'tool bash running',
    lastActiveAt: 9_000, ...overrides,
  }
}

test('the client query grammar mirrors the host grammar', () => {
  assert.deepEqual(Array.from(tokenizeQuery('label:"two words" is:pr')), ['label:two words', 'is:pr'])
  const parsed = parseWatchQuery('is:issue is:open author:@me label:"good first issue" crash', { login: 'TZZS' })
  assert.equal(parsed.type, 'issue')
  assert.equal(parsed.state, 'open')
  assert.deepEqual(Array.from(parsed.author), ['tzzs'])
  assert.deepEqual(Array.from(parsed.label), ['good first issue'])
  assert.deepEqual(Array.from(parsed.text), ['crash'])
  assert.equal(queryTabFor('is:pr is:merged'), 'prs')
  assert.equal(queryTabFor('is:issue'), 'issues')
  assert.equal(queryTabFor('plain words'), null)
  assert.equal(queryTabFor('review:@me'), 'prs')
})

test('client issue and PR filters match the host behaviour', () => {
  const issues = [issue({ number: 1 }), issue({ number: 2, state: 'closed' })]
  assert.deepEqual(filterWatchIssues(issues, { viewer: 'tzzs' }).map((row) => row.number), [1])
  assert.deepEqual(filterWatchIssues(issues, { filters: { state: 'any' } }).map((row) => row.number), [1, 2])
  assert.deepEqual(filterWatchIssues(issues, { viewer: 'nobody', filters: { state: 'any', preset: 'assigned' } }), [])
  assert.deepEqual(filterWatchIssues(issues, {
    viewer: 'tzzs', filters: { state: 'any', preset: 'assigned' },
  }).map((row) => row.number), [1])
  assert.equal(activeFilterCount({ ...ISSUE_FILTER_DEFAULTS, state: 'closed' }, ISSUE_FILTER_DEFAULTS), 1)
  assert.equal(activeFilterCount({ ...ISSUE_FILTER_DEFAULTS, author: 'x' }, ISSUE_FILTER_DEFAULTS), 1)
  assert.equal(activeFilterCount(ISSUE_FILTER_DEFAULTS, ISSUE_FILTER_DEFAULTS), 0)

  const prs = [pr({ number: 1 }), pr({ number: 2, state: 'merged' }), pr({ number: 3, isDraft: true })]
  assert.deepEqual(filterWatchPrs(prs, { viewer: 'tzzs' }).map((row) => row.number), [1, 3])
  assert.deepEqual(filterWatchPrs(prs, { filters: { status: 'merged' } }).map((row) => row.number), [2])
  assert.deepEqual(filterWatchPrs(prs, { filters: { status: 'all', draftOnly: true } }).map((row) => row.number), [3])
  assert.deepEqual(filterWatchPrs(prs, {
    viewer: 'reviewer-b', filters: { status: 'all', show: 'review' },
  }).map((row) => row.number), [1, 2, 3])
  assert.equal(activeFilterCount({ ...PR_FILTER_DEFAULTS, draftOnly: true }, PR_FILTER_DEFAULTS), 1)
  assert.deepEqual(filterWatchPrs(prs, { filters: { status: 'all' }, query: 'is:merged' }).map((row) => row.number), [2])
})

test('the issue chain joins issue state, linked PR state, and the DSH task state', () => {
  const tasks = [task({ state: 'running' })]
  const chain = issueChain(issue(), [pr({ state: 'merged', checks: { status: 'success', total: 3, passing: 3 } })], [claim()], tasks)
  assert.equal(chain.issue, 'open')
  assert.equal(chain.pr.state, 'merged')
  assert.equal(chain.pr.checks.status, 'success')
  assert.equal(chain.state, 'running')
  assert.equal(chain.task.sessionId, 'session-a')

  const noPr = issueChain(issue(), [], [], [])
  assert.equal(noPr.pr, null)
  assert.equal(noPr.task, null)
  assert.equal(noPr.state, null)

  const mergedWins = issueChain(issue(), [
    pr({ number: 1, state: 'open', updatedAt: 30_000 }),
    pr({ number: 2, state: 'merged', updatedAt: 20_000 }),
  ], [], [])
  assert.equal(mergedWins.pr.state, 'merged')
})

test('the PR chain joins the linked issue and the PR task state', () => {
  const tasks = [task({ state: 'background', sessionId: 'session-b' })]
  const chain = prChain(pr(), [issue({ state: 'closed', number: 2 })],
    [claim({ kind: 'pr', number: 12, sessionId: 'session-b' })], tasks)
  assert.equal(chain.pr.state, 'open')
  assert.equal(chain.issue.number, 2)
  assert.equal(chain.state, 'background')
  assert.equal(chain.task.sessionId, 'session-b')

  const loose = prChain(pr({ linkedIssues: [] }), [], [], [])
  assert.equal(loose.issue, null)
  assert.equal(loose.task, null)
})

test('claims resolve per target and per session, newest first', () => {
  const claims = [
    claim({ sessionId: 'session-new', at: 9_000 }),
    claim({ sessionId: 'session-old', at: 1_000 }),
    claim({ kind: 'pr', number: 12, sessionId: 'session-pr', at: 8_000 }),
  ]
  assert.equal(latestClaims(claims).size, 2)
  assert.equal(claimForTarget(claims, 'tzzs/demo', 'issue', 2).sessionId, 'session-new')
  assert.equal(claimForTarget(claims, 'tzzs/demo', 'pr', 12).sessionId, 'session-pr')
  assert.equal(claimForSession(claims, 'session-old').sessionId, 'session-old')
  assert.equal(claimForSession(claims, 'missing'), null)
  assert.equal(taskStateValue(null), null)
  assert.equal(taskStateValue(task({ state: 'mystery' })), 'continuable')
})

test('project rows count only the latest claim per target and only live tasks', () => {
  const claims = [
    claim({ sessionId: 'session-running', kind: 'issue', number: 2, at: 9_000 }),
    claim({ sessionId: 'session-ended', kind: 'issue', number: 2, at: 1_000 }),
    claim({ sessionId: 'session-bg', kind: 'pr', number: 12, at: 8_000 }),
    claim({ sessionId: 'session-ended', kind: 'pr', number: 13, at: 7_000 }),
  ]
  const tasks = [
    task({ sessionId: 'session-running', state: 'running' }),
    task({ sessionId: 'session-bg', state: 'background' }),
    task({ sessionId: 'session-ended', state: 'ended' }),
  ]
  assert.equal(projectRunningCount('tzzs/demo', claims, tasks), 2)
  const rows = projectRows([{
    id: 'tzzs/demo', name: 'demo', counts: { issues: 5, openIssues: 2, prs: 3, openPrs: 1 },
  }], claims, tasks)
  assert.deepEqual(JSON.parse(JSON.stringify(rows[0])), {
    repo: { id: 'tzzs/demo', name: 'demo', counts: { issues: 5, openIssues: 2, prs: 3, openPrs: 1 } },
    running: 2, issuesOpen: 2, issuesTotal: 5, prsOpen: 1, prsTotal: 3,
  })
})

test('the board joins GitHub links and project paths, with a path boundary', () => {
  const repos = [
    { id: 'tzzs/demo', path: 'E:\\workspaces\\demo' },
    { id: 'tzzs/other', path: '/home/me/other' },
  ]
  const linked = task({ sessionId: 'session-linked', projectPath: 'E:\\elsewhere' })
  const byPath = task({ sessionId: 'session-path', projectPath: 'E:\\workspaces\\demo\\sub' })
  const boundary = task({ sessionId: 'session-boundary', projectPath: 'E:\\workspaces\\demo-extra' })
  const other = task({ sessionId: 'session-other', projectPath: 'E:\\misc' })
  const claims = [claim({ repoId: 'tzzs/demo', sessionId: 'session-linked' })]
  assert.equal(visibleBoardTasks([linked, byPath, boundary, other], null, repos, claims).length, 4)
  assert.deepEqual(
    visibleBoardTasks([linked, byPath, boundary, other], new Set(['tzzs/demo']), repos, claims)
      .map((item) => item.sessionId),
    ['session-linked', 'session-path'],
  )
  assert.equal(visibleRepos(repos, new Set(['tzzs/other'])).length, 1)
  assert.equal(visibleRepos(repos, null).length, 2)
  assert.equal(repoMatchesSearch(repos[0], 'demo'), true)
  assert.equal(repoMatchesSearch(repos[0], 'missing'), false)
  assert.equal(selectionLabel(null, repos, t), '全部项目')
  assert.equal(selectionLabel(new Set(['tzzs/demo']), repos, t), '1 个项目')
  assert.equal(selectionLabel(new Set(), repos, t), '0 个项目')
  assert.deepEqual([...toggleRepoSelection(null, repos, 'tzzs/demo')], ['tzzs/other'])
  assert.deepEqual([...toggleRepoSelection(new Set(['tzzs/demo']), repos, 'tzzs/other')].sort(), ['tzzs/demo', 'tzzs/other'])

  const allPicked = pickerSelection(null, repos)
  assert.equal(allPicked.all, true)
  assert.equal(allPicked.partial, false)
  assert.equal(allPicked.selectedCount, 2)
  const somePicked = pickerSelection(new Set(['tzzs/demo']), repos)
  assert.equal(somePicked.all, false)
  assert.equal(somePicked.partial, true)
  assert.equal(somePicked.selectedCount, 1)
  const nonePicked = pickerSelection(new Set(), repos)
  assert.equal(nonePicked.all, false)
  assert.equal(nonePicked.partial, false)
  assert.equal(nonePicked.selectedCount, 0)

  const rows = boardRows([linked, other], claims, null, repos, '')
  assert.equal(rows.length, 2)
  const linkedSource = boardSource(linked, claims)
  assert.equal(linkedSource.kind, 'github')
  assert.equal(linkedSource.number, 2)
  assert.equal(linkedSource.target, 'issue')
  assert.equal(linkedSource.repoId, 'tzzs/demo')
  assert.equal(boardSource(other, claims).kind, 'session')
  assert.equal(rows.find((row) => row.task.sessionId === 'session-linked').source.kind, 'github')
  assert.equal(rows[0].summary, 'Implementing the export')
})

function walk(node, result = []) {
  if (node === null || node === undefined) return result
  if (Array.isArray(node)) {
    for (const child of node) walk(child, result)
    return result
  }
  if (typeof node === 'object' && node.type !== undefined) {
    result.push(node)
    if (typeof node.type === 'function') walk(node.type(node.props), result)
    else walk(node.children, result)
  }
  return result
}

function strings(node, result = []) {
  if (typeof node === 'string') result.push(node)
  else if (typeof node === 'number') result.push(String(node))
  else if (Array.isArray(node)) for (const child of node) strings(child, result)
  else if (node !== null && typeof node === 'object' && node.type !== undefined) {
    if (typeof node.type === 'function') strings(node.type(node.props), result)
    else strings(node.children, result)
  }
  return result
}

function byClass(node, name) {
  return walk(node).filter((entry) => typeof entry.props?.className === 'string'
    && entry.props.className.split(' ').includes(name))
}

test('an issue row shows Issue, PR, and task state with an inline Start', () => {
  let started = 0
  const tree = IssueRow({
    issue: issue(), repo: { id: 'tzzs/demo', name: 'demo' },
    chain: issueChain(issue(), [pr()], [], []), t,
    onStart: () => { started += 1; },
    onOpenSession: () => {},
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /Add PR comment export/)
  assert.match(text, /#2/)
  assert.match(text, /Open/)
  assert.match(text, /通过/)
  assert.match(text, /Start/)
  const start = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('').includes('Start'))
  start.props.onClick()
  assert.equal(started, 1)
})

test('a live issue task replaces Start with an open-session action', () => {
  let opened = 0
  const tree = IssueRow({
    issue: issue(), repo: { id: 'tzzs/demo', name: 'demo' },
    chain: issueChain(issue(), [], [claim()], [task({ state: 'running' })]), t,
    onStart: () => {},
    onOpenSession: () => { opened += 1; },
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /执行中/)
  assert.match(text, /打开会话/)
  const button = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('').includes('打开会话'))
  button.props.onClick()
  assert.equal(opened, 1)
})

test('a PR row shows reviewers, checks, merge, linked issue, and the Start menu', () => {
  let mode = null
  const tree = PrRow({
    pr: pr(), repo: { id: 'tzzs/demo', name: 'demo' },
    chain: prChain(pr(), [issue()], [], []), t,
    menuOpen: true, onToggleMenu: () => {},
    onStart: (value) => { mode = value; }, onOpenSession: () => {},
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /Draw status icons/)
  assert.match(text, /RE|RV|reviewer/i)
  assert.match(text, /通过/)
  assert.match(text, /可合并/)
  assert.match(text, /Issue #2/)
  assert.match(text, /审查 PR/)
  const review = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('').includes('审查 PR'))
  review.props.onClick()
  assert.equal(mode, 'review')
})

test('project rows show counts, running tasks, connection errors, and auto-claim', () => {
  let retried = 0
  let toggled = 0
  const row = {
    repo: {
      id: 'tzzs/demo', name: 'demo', path: 'E:\\workspaces\\demo', autoClaim: false,
      connection: 'error', error: 'gh-auth', platform: 'win32', counts: { issues: 2, openIssues: 1, prs: 1, openPrs: 1 },
    },
    running: 1, issuesOpen: 1, issuesTotal: 2, prsOpen: 1, prsTotal: 1,
  }
  const tree = ProjectRow({
    row, t, confirming: false, highlighted: true,
    onToggleAutoClaim: () => { toggled += 1; },
    onRemove: () => {},
    onRetry: () => { retried += 1; },
  })
  const rowNode = walk(tree).find((node) => node.type === 'div' && node.props.className === 'tb-trow')
  assert.equal(rowNode.props['data-highlight'], true)
  assert.equal(rowNode.props.id, 'tb-project-tzzs/demo')
  const text = strings(tree).join('')
  assert.match(text, /demo/)
  assert.match(text, /1 \/ 2/)
  assert.match(text, /未连接/)
  assert.match(text, /gh 未登录/)
  const retry = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('').includes('重试'))
  retry.props.onClick()
  assert.equal(retried, 1)
  const toggle = walk(tree).find((node) => node.type === 'button' && node.props.className === 'tb-toggle')
  toggle.props.onClick()
  assert.equal(toggled, 1)
})

test('board list rows expose source, summary, state, and open the session', () => {
  let opened = null
  const rows = boardRows([task({ sessionId: 'session-2', title: 'Beta', semanticSummary: null })],
    [], null, [], '')
  const tree = BoardList({
    rows: [
      ...rows,
      ...boardRows([task({ sessionId: 'session-1', title: 'Alpha' })], [], null, [], ''),
    ],
    t,
    onOpen: (sessionId) => { opened = sessionId; },
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /Alpha/)
  assert.match(text, /Beta/)
  assert.match(text, /会话/)
  assert.match(text, /执行中/)
  const button = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('').includes('Alpha'))
  button.props.onClick()
  assert.equal(opened, 'session-1')
})

test('task, checks, merge, and reviewer chips degrade without data', () => {
  assert.deepEqual(strings(TaskStateChip({ task: null, t })).join(''), '—')
  assert.match(strings(ChecksChip({ checks: { status: 'none', total: 0 }, t })).join(' '), /无检查/)
  assert.match(strings(MergeChip({ merge: { state: 'conflict' }, t })).join(' '), /有冲突/)
  assert.match(strings(Reviewers({ reviewers: [], t })).join(' '), /无人审查/)
  const reviewers = strings(Reviewers({
    reviewers: [{ login: 'alice', state: 'approved' }, { login: 'bob', state: 'pending' }], t,
  })).join(' ')
  assert.match(reviewers, /AL/)
  assert.match(reviewers, /BO/)
})

test('the watch API hits the five exact routes with JSON bodies', async () => {
  const calls = []
  const client = createClientApi(async (url, options) => {
    calls.push({ url, options })
    if (url === WATCH_ROUTE) {
      return { ok: true, status: 200, json: async () => ({ ok: true, repos: [] }) }
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) }
  })
  assert.deepEqual(await client.watch(), { ok: true, repos: [] })
  await client.requestWatchRefresh('tzzs/demo')
  await client.updateWatchRepo({ action: 'remove', repoId: 'tzzs/demo' })
  await client.startWatchTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2, mode: 'work' })
  await client.verifyWatch()
  await client.watchSettings()
  await client.saveWatchSettings({ projectRoot: 'E:\projects' })
  assert.deepEqual(calls.map((call) => call.url), [
    WATCH_ROUTE, WATCH_REFRESH_ROUTE, WATCH_REPOS_ROUTE, WATCH_START_ROUTE, WATCH_VERIFY_ROUTE,
    WATCH_SETTINGS_ROUTE, WATCH_SETTINGS_ROUTE,
  ])
  assert.deepEqual(JSON.parse(calls[1].options.body), { repoId: 'tzzs/demo' })
  assert.deepEqual(JSON.parse(calls[2].options.body), { action: 'remove', repoId: 'tzzs/demo' })
  assert.deepEqual(JSON.parse(calls[3].options.body), {
    repoId: 'tzzs/demo', kind: 'issue', number: 2, mode: 'work',
  })
  assert.equal(calls[3].options.credentials, 'same-origin')
  assert.equal(calls[4].options.method, 'POST')
  assert.equal(calls[5].options.method, undefined)
  assert.deepEqual(JSON.parse(calls[6].options.body), { projectRoot: 'E:\projects' })
})

test('the page shell renders the module switch, project picker, and board tools', () => {
  const { TaskDashboardPage } = api
  const tree = TaskDashboardPage({ t, openSession: () => {} })
  const text = strings(tree).join(' | ')
  assert.match(text, /任务看板/)
  assert.match(text, /任务监听/)
  assert.match(text, /全部项目/)
  assert.match(text, /GitHub · 检查中/)
  assert.match(text, /看板/)
  assert.match(text, /列表/)

  const page = walk(tree).find((node) => node.type === 'section' && node.props?.className === 'tb-page')
  assert.equal(page.props['data-settings'], undefined, 'opening settings never reflows the page')
  const gear = walk(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '打开任务监听设置')
  assert.equal(gear.props['aria-haspopup'], 'dialog')
})

test('the project picker has one selection checkbox and a flat, business-accented list', () => {
  assert.equal(CSS.includes('tb-pickerIcon'), false)
  assert.match(CSS, /\.tb-check\[data-checked=true\],\.tb-check\[data-indeterminate=true\]\{border-color:var\(--dsw-alias-state-business-primary\);background:var\(--dsw-alias-state-business-primary\)\}/)
  assert.match(CSS, /\.tb-checkDash\{/)
  assert.match(CSS, /\.tb-popoverSearch:focus-within\{/)
  assert.match(CSS, /\.tb-pickerPop \.tb-popoverFoot\{background:transparent\}/)
})

test('every new watch string exists in both dictionaries', () => {
  const required = [
    'module.watch', 'project.all', 'project.add', 'project.selectedOf', 'project.noMatch',
    'watch.tab.issues', 'watch.tab.prs', 'watch.tab.projects', 'watch.filters', 'watch.query.placeholder', 'watch.failed',
    'watch.empty.issues', 'watch.empty.prs', 'watch.empty.projects', 'watch.column.id',
    'watch.column.reviewers', 'watch.column.checks', 'watch.column.merge', 'watch.column.project',
    'watch.issue.open', 'watch.issue.closed', 'watch.pr.none', 'watch.pr.merged',
    'watch.checks.success', 'watch.checks.failure', 'watch.merge.ready', 'watch.review.none',
    'watch.audit.title', 'watch.filter.state', 'watch.filter.status', 'watch.add.added',
    'watch.failure.gh-auth', 'board.list.aria', 'board.sourceAria',
  ]
  for (const key of required) {
    assert.equal(typeof zh[key], 'string', `zh:${key}`)
    assert.equal(typeof en[key], 'string', `en:${key}`)
  }
  assert.equal(zh['watch.failed'], '{failed} / {total} 个项目加载失败')
  assert.equal(en['watch.failed'], '{failed} of {total} projects failed to load')
})

test('the PR filters panel emits the show value the filter understands', () => {
  const { FiltersPanel } = api
  let next = null
  const tree = FiltersPanel({
    tab: 'prs',
    filters: { ...PR_FILTER_DEFAULTS },
    onChange: (value) => { next = value },
    onClear: () => {},
    onClose: () => {},
    t,
  })
  const select = walk(tree).find((node) => node.type === 'select' && node.props['aria-label'] === 'Show')
  assert.ok(select)
  select.props.onChange({ target: { value: 'review' } })
  assert.equal(next.show, 'review')
  const prs = [
    pr({ number: 1, reviewers: [{ login: 'viewer', state: 'pending' }] }),
    pr({ number: 2, reviewers: [{ login: 'someone', state: 'approved' }] }),
  ]
  assert.deepEqual(
    filterWatchPrs(prs, { viewer: 'viewer', filters: { status: 'all', show: next.show } }).map((row) => row.number),
    [1],
  )
})

test('the watch API keeps the Host error code on a rejected action', async () => {
  const client = createClientApi(async () => ({
    ok: false,
    status: 409,
    json: async () => ({ ok: false, error: { code: 'path-missing' } }),
  }))
  await assert.rejects(
    () => client.startWatchTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2, mode: 'work' }),
    (error) => error.code === 'path-missing' && error.status === 409,
  )
})

test('failure codes map to the nine UI reasons in both languages', () => {
  const mapping = {
    'host-disconnected': 'host-disconnected',
    'path-missing': 'host-disconnected',
    'gh-not-found': 'gh-missing',
    'gh-missing': 'gh-missing',
    'no-remote': 'no-remote',
    'remote-mismatch': 'no-remote',
    'gh-auth': 'gh-auth',
    'repo-not-found': 'repo-not-found',
    'not-found': 'repo-not-found',
    'gh-permission': 'gh-permission',
    forbidden: 'gh-permission',
    timeout: 'timeout',
    'rate-limited': 'rate-limited',
    'gh-failed': 'unknown',
    mystery: 'unknown',
  }
  for (const [code, category] of Object.entries(mapping)) {
    assert.equal(failureCategory(code), category, code)
  }
  for (const dictionary of [zh, en]) {
    for (const category of ['host-disconnected', 'no-remote', 'repo-not-found', 'gh-permission', 'gh-auth', 'gh-missing', 'timeout', 'rate-limited', 'unknown']) {
      assert.equal(typeof dictionary['watch.failure.category.' + category], 'string')
      assert.equal(typeof dictionary['watch.failure.next.' + category], 'string')
    }
    assert.equal(typeof dictionary['watch.failure.viewAll'], 'string')
    assert.equal(typeof dictionary['watch.failure.failedSuffix'], 'string')
  }
  const detail = failureDetail({ repoId: 'tzzs/demo', repoName: 'demo', error: 'gh-auth' }, t)
  assert.equal(detail.category, 'gh-auth')
  assert.equal(detail.name, 'demo')
  assert.equal(detail.reason, 'gh 未登录或凭据失效')
  assert.equal(detail.next, '重新登录 gh')
})

function failure(repoName, error = 'gh-auth') {
  return { repoId: `tzzs/${repoName}`, repoName, error, category: failureCategory(error), retryable: true }
}

test('the banner names each failed project, reason, next step, and retry target', () => {
  let retried = null
  let focused = null
  const tree = FailureBanner({
    failures: [failure('ModUI'), failure('tzzs.github.io', 'no-remote')],
    total: 4, expanded: false,
    onToggleExpand: () => {},
    onRetry: (repoId) => { retried = repoId; },
    onFocus: (repoId) => { focused = repoId; },
    t,
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /2 \/ 4 个项目加载失败/)
  assert.match(text, /ModUI/)
  assert.match(text, /加载失败 · gh 未登录或凭据失效/)
  assert.match(text, /重新登录 gh/)
  assert.match(text, /tzzs\.github\.io/)
  assert.match(text, /加载失败 · 未找到 GitHub remote/)
  assert.equal(text.includes('查看全部'), false)

  const name = walk(tree).find((node) => node.type === 'button' && node.props.className === 'tb-failureName' && strings(node.children).join('') === 'ModUI')
  name.props.onClick()
  assert.equal(focused, 'tzzs/ModUI')

  const retry = walk(tree).find((node) => node.type === 'button' && String(node.props['aria-label']).includes('重试 ModUI'))
  retry.props.onClick()
  assert.equal(retried, 'tzzs/ModUI')
})

test('more than three failures fold and expand', () => {
  const failures = [failure('a'), failure('b'), failure('c'), failure('d')]
  let expanded = false
  let toggled = 0
  const tree = FailureBanner({
    failures, total: 4, expanded,
    onToggleExpand: () => { toggled += 1; },
    onRetry: () => {}, onFocus: () => {}, t,
  })
  assert.equal(walk(tree).filter((node) => node.type === 'li').length, 3)
  const toggle = walk(tree).find((node) => node.type === 'button' && strings(node.children).join('') === '查看全部 4 条')
  assert.ok(toggle)
  toggle.props.onClick()
  assert.equal(toggled, 1)

  expanded = true
  const full = FailureBanner({
    failures, total: 4, expanded,
    onToggleExpand: () => {}, onRetry: () => {}, onFocus: () => {}, t,
  })
  assert.equal(walk(full).filter((node) => node.type === 'li').length, 4)
  assert.ok(walk(full).find((node) => node.type === 'button' && strings(node.children).join('') === '收起'))
})

test('an empty failure list renders no banner', () => {
  assert.equal(FailureBanner({ failures: [], total: 4, expanded: false, onToggleExpand: () => {}, onRetry: () => {}, onFocus: () => {}, t }), null)
})

test('repo-not-found is not auth, and the raw reason is expandable only for unknown', () => {
  assert.equal(failureCategory('repo-not-found'), 'repo-not-found')
  assert.equal(failureCategory('gh-permission'), 'gh-permission')
  const notFound = failureDetail({ repoId: 'tzzs/gone', repoName: 'gone', error: 'repo-not-found' }, t)
  assert.equal(notFound.reason, '仓库不存在')
  assert.equal(notFound.next, '检查仓库名，或移除该监听项')

  const known = FailureBanner({
    failures: [{ repoId: 'tzzs/gone', repoName: 'gone', error: 'repo-not-found', category: 'repo-not-found', retryable: true }],
    total: 1, expanded: false, onToggleExpand: () => {}, onRetry: () => {}, onFocus: () => {}, t,
  })
  assert.equal(walk(known).some((node) => node.type === 'details'), false)

  const unknown = FailureBanner({
    failures: [{ repoId: 'tzzs/odd', repoName: 'odd', error: 'gh-failed', category: 'unknown', retryable: true, detail: 'weird stderr' }],
    total: 1, expanded: false, onToggleExpand: () => {}, onRetry: () => {}, onFocus: () => {}, t,
  })
  const details = walk(unknown).find((node) => node.type === 'details')
  assert.ok(details)
  assert.match(strings(details).join(' '), /展开原始原因/)
  assert.match(strings(details).join(' '), /weird stderr/)
})

test('the invalid-items panel lists the reason and removes one item', () => {
  let removed = null
  let closed = 0
  const tree = InvalidReposPanel({
    invalid: [
      { repoId: 'tzzs/gone', repoName: 'gone', error: 'repo-not-found', category: 'repo-not-found' },
      { repoId: 'tzzs/demo', repoName: 'demo', error: 'no-remote', category: 'no-remote' },
    ],
    onRemove: (repoId) => { removed = repoId; },
    onClose: () => { closed += 1; },
    t,
  })
  const text = strings(tree).join(' | ')
  assert.match(text, /无效监听项/)
  assert.match(text, /gone/)
  assert.match(text, /仓库不存在/)
  assert.match(text, /检查仓库名，或移除该监听项/)
  assert.match(text, /demo/)
  assert.match(text, /未找到 GitHub remote/)
  const remove = walk(tree).find((node) => node.type === 'button' && String(node.props['aria-label']).includes('移除 gone'))
  remove.props.onClick()
  assert.equal(removed, 'tzzs/gone')
  const close = walk(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '关闭')
  close.props.onClick()
  assert.equal(closed, 1)

  const empty = InvalidReposPanel({ invalid: [], onRemove: () => {}, onClose: () => {}, t })
  assert.match(strings(empty).join(' '), /没有发现无效的监听项/)
})

test('the settings dialog shows the effective path and reports a save in place', async () => {
  let saved = null
  let closed = 0
  let stopped = 0
  const settings = {
    projectRoot: null,
    defaultProjectRoot: 'C:/Users/me/Documents/deepseek-harness/default-workspace',
    effectiveProjectRoot: 'C:/Users/me/Documents/deepseek-harness/default-workspace',
  }
  const tree = WatchSettingsPanel({
    settings, t,
    onClose: () => { closed += 1; },
    onSave: async (payload) => { saved = payload; return { ok: true, settings }; },
  })
  const dialog = walk(tree).find((node) => node.type === 'form')
  assert.equal(dialog.props.className, 'tb-settingsDialog')
  assert.equal(dialog.props.role, 'dialog')
  assert.equal(dialog.props['aria-modal'], 'true', 'the dialog is modal')
  assert.equal(dialog.props['aria-labelledby'], 'tb-settings-title')
  assert.equal(dialog.props['aria-describedby'], 'tb-settings-desc')
  assert.equal(dialog.props['data-panel'], 'watch-settings')

  const scrim = walk(tree).find((node) => node.props?.className === 'tb-scrim')
  assert.ok(scrim, 'the dialog sits over a scrim')
  assert.equal(scrim.props['aria-hidden'], true)

  const input = walk(tree).find((node) => node.type === 'input')
  assert.equal(input.props.value, '')
  assert.equal(input.props.placeholder, settings.defaultProjectRoot)
  assert.equal(input.props.autoComplete, 'off')
  assert.equal(input.props.spellCheck, false)
  assert.equal(input.props['aria-invalid'], undefined)
  assert.equal(input.props['aria-describedby'], undefined)

  const effective = walk(tree).find((node) => node.props?.['data-settings-effective'] !== undefined)
  assert.equal(effective.type, 'code')
  assert.equal(effective.props['data-settings-effective'], settings.effectiveProjectRoot)
  assert.equal(strings(effective).join(''), settings.effectiveProjectRoot)

  const text = strings(tree).join(' | ')
  assert.match(text, /任务监听/)
  assert.match(text, /任务监听设置/)
  assert.match(text, /项目根目录/)
  assert.match(text, /当前生效路径/)
  assert.match(text, /使用默认路径/)
  assert.match(text, /恢复默认/)
  assert.match(text, /取消/)
  assert.match(text, /保存/)

  const saveButton = byClass(tree, 'tb-buttonPrimary').find((node) => node.type === 'button')
  assert.equal(saveButton.props.disabled, true, 'save waits for a change')

  dialog.props.onSubmit({ preventDefault() {} })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { projectRoot: null, create: false })
  assert.equal(closed, 0, 'a successful save keeps the dialog open so the effective path is visible')

  saved = null
  byClass(tree, 'tb-settingsReset')[0].props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { projectRoot: null })
  assert.equal(closed, 0)

  dialog.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped += 1; } })
  assert.equal(stopped, 1, 'Escape does not reach the page shortcuts')
  assert.equal(closed, 1)

  const close = walk(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '关闭')
  close.props.onClick()
  assert.equal(closed, 2)

  scrim.props.onClick()
  assert.equal(closed, 3)
})

test('the dialog traps Tab inside its focusable controls', () => {
  const tree = WatchSettingsPanel({
    settings: {
      projectRoot: null,
      defaultProjectRoot: 'C:/Users/me/Documents/deepseek-harness/default-workspace',
      effectiveProjectRoot: 'C:/Users/me/Documents/deepseek-harness/default-workspace',
    },
    t,
    onClose: () => {},
    onSave: async () => ({ ok: true }),
  })
  const dialog = walk(tree).find((node) => node.type === 'form')
  const focused = []
  const first = { focus: () => focused.push('first') }
  const last = { focus: () => focused.push('last') }
  const currentTarget = { querySelectorAll: () => [first, last] }
  let prevented = 0
  const tab = (overrides) => ({ key: 'Tab', currentTarget, preventDefault: () => { prevented += 1; }, ...overrides })

  dialog.props.onKeyDown(tab({ target: first }))
  assert.equal(prevented, 0, 'Tab from the first control keeps the browser order')

  dialog.props.onKeyDown(tab({ target: last }))
  assert.equal(prevented, 1)
  assert.deepEqual(focused, ['first'])

  dialog.props.onKeyDown(tab({ target: first, shiftKey: true }))
  assert.equal(prevented, 2)
  assert.deepEqual(focused, ['first', 'last'])

  dialog.props.onKeyDown(tab({ target: last, shiftKey: true }))
  assert.equal(prevented, 2, 'Shift+Tab in the middle keeps the browser order')
})

test('a configured root offers a clear control and a path back to the default', () => {
  const settings = {
    projectRoot: 'E:\\workspaces\\task-roots',
    defaultProjectRoot: 'C:/Users/me/Documents/deepseek-harness/default-workspace',
    effectiveProjectRoot: 'E:\\workspaces\\task-roots',
  }
  const tree = WatchSettingsPanel({ settings, t, onClose: () => {}, onSave: async () => ({ ok: true }) })
  const input = walk(tree).find((node) => node.type === 'input')
  assert.equal(input.props.value, 'E:\\workspaces\\task-roots')
  const clear = walk(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '清除路径')
  assert.ok(clear, 'a non-empty value gets a clear control')
  const useDefault = byClass(tree, 'tb-linkButton')[0]
  assert.equal(strings(useDefault).join(''), '使用默认路径')

  const empty = WatchSettingsPanel({
    settings: { ...settings, projectRoot: null },
    t,
    onClose: () => {},
    onSave: async () => ({ ok: true }),
  })
  assert.equal(walk(empty).some((node) => node.props?.['aria-label'] === '清除路径'), false)
  assert.equal(byClass(empty, 'tb-linkButton').length, 1)
})

test('a dialog without a DSH default explains the missing fallback', () => {
  const tree = WatchSettingsPanel({
    settings: { projectRoot: null, effectiveProjectRoot: null },
    t,
    onClose: () => {},
    onSave: async () => ({ ok: true }),
  })
  const error = walk(tree).find((node) => node.props?.role === 'alert')
  assert.equal(error.type, 'p')
  assert.match(strings(error).join(''), /DSH 默认工作区不可用/)
  assert.equal(byClass(tree, 'tb-linkButton').length, 0, 'no default means nothing to restore')
  const effective = walk(tree).find((node) => node.props?.['data-settings-effective'] !== undefined)
  assert.equal(effective.props['data-settings-effective'], '')
  assert.equal(strings(effective).join(''), '—')
})

test('the settings draft reducer gates save on a change and reports the host error code', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value))
  const start = createSettingsDraft({ projectRoot: null })
  assert.deepEqual(plain(start), { value: '', savedValue: '', status: 'idle', errorCode: null })
  assert.deepEqual(plain(settingsFlags(start)), { dirty: false, busy: false, canSave: false, canCreate: false })

  const empty = createSettingsDraft(null)
  assert.deepEqual(plain(empty), plain(start))

  const dirty = settingsReducer(start, { type: 'edit', value: 'E:\\roots' })
  assert.equal(dirty.value, 'E:\\roots')
  assert.equal(dirty.savedValue, '')
  assert.equal(settingsFlags(dirty).dirty, true)
  assert.equal(settingsFlags(dirty).canSave, true)

  const saving = settingsReducer(dirty, { type: 'save-start' })
  assert.equal(saving.status, 'saving')
  assert.deepEqual(plain(settingsFlags(saving)), { dirty: true, busy: true, canSave: false, canCreate: false })

  const missing = settingsReducer(saving, { type: 'save-fail', code: 'path-missing' })
  assert.equal(missing.status, 'error')
  assert.equal(missing.errorCode, 'path-missing')
  assert.equal(settingsFlags(missing).canCreate, true)
  assert.equal(settingsFlags(missing).canSave, true)
  assert.equal(settingsErrorKey(missing.errorCode), 'settings.pathMissing')
  assert.equal(settingsFlags(settingsReducer(saving, { type: 'save-fail', code: 'not-writable' })).canCreate, false)

  const saved = settingsReducer(missing, { type: 'save-ok', settings: { projectRoot: 'E:\\roots' } })
  assert.deepEqual(plain(saved), { value: 'E:\\roots', savedValue: 'E:\\roots', status: 'saved', errorCode: null })
  assert.equal(settingsFlags(saved).dirty, false)
  assert.equal(settingsFlags(saved).canSave, false)

  const editedAgain = settingsReducer(saved, { type: 'edit', value: 'E:\\other' })
  assert.equal(editedAgain.status, 'idle')
  assert.equal(editedAgain.errorCode, null)
  assert.equal(settingsFlags(editedAgain).dirty, true)

  const reset = settingsReducer(saved, { type: 'reset-start' })
  assert.equal(reset.value, '')
  assert.equal(reset.status, 'saving')
  assert.equal(settingsFlags(reset).busy, true)

  const cleared = settingsReducer(saved, { type: 'save-ok', settings: null })
  assert.deepEqual(plain(cleared), { value: '', savedValue: '', status: 'saved', errorCode: null })

  assert.equal(settingsReducer(saved, { type: 'unknown' }), saved)
})

test('the settings errors map every host code to a specific message', () => {
  const cases = {
    'path-missing': 'settings.pathMissing',
    'invalid-path': 'settings.invalidPath',
    'not-a-directory': 'settings.notDirectory',
    'not-writable': 'settings.notWritable',
    'create-failed': 'settings.createFailed',
    'persist-failed': 'settings.saveFailed',
  }
  for (const [code, key] of Object.entries(cases)) assert.equal(settingsErrorKey(code), key)
  assert.equal(settingsErrorKey('unexpected'), 'settings.saveFailed')
  assert.equal(settingsErrorKey(undefined), 'settings.saveFailed')
  for (const dictionary of [zh, en]) {
    for (const key of Object.keys(cases).map((code) => cases[code])) {
      assert.equal(typeof dictionary[key], 'string', key)
    }
  }
  assert.notEqual(translate(zh, 'settings.pathMissing'), translate(zh, 'settings.saveFailed'))
  assert.notEqual(translate(zh, 'settings.notWritable'), translate(zh, 'settings.saveFailed'))
})

test('the board groups by state, source, and repository', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value))
  const rows = [
    {
      task: task({ sessionId: 'a', projectPath: 'E:\\workspaces\\demo' }),
      state: 'running', source: { kind: 'session' },
    },
    {
      task: task({ sessionId: 'b', projectPath: '' }),
      state: 'attention', source: { kind: 'github', repoId: 'tzzs/demo', number: 4, target: 'issue' },
    },
    {
      task: task({ sessionId: 'c', projectPath: 'E:\\elsewhere' }),
      state: 'continuable', source: { kind: 'session' },
    },
  ]
  const repos = [{ id: 'tzzs/demo', path: 'E:\\workspaces\\demo' }]
  assert.equal(groupBoardTasks(rows, 'none'), null)
  assert.equal(groupBoardTasks(rows, 'mystery'), null)

  const byState = groupBoardTasks(rows, 'state')
  assert.deepEqual(plain(byState.groups.map((group) => [group.id, group.count])), [
    ['running', 1], ['attention', 1], ['background', 0], ['continuable', 1], ['ended', 0],
  ])
  assert.equal(byState.groups[0].rows[0].task.sessionId, 'a')

  const bySource = groupBoardTasks(rows, 'source')
  assert.deepEqual(plain(bySource.groups.map((group) => [group.id, group.count])), [
    ['github', 1], ['session', 2],
  ])

  const byRepo = groupBoardTasks(rows, 'repo', { repos })
  assert.deepEqual(plain(byRepo.groups.map((group) => [group.id, group.count])), [
    ['tzzs/demo', 2], ['unassigned', 1],
  ])
  assert.equal(boardGroupId(rows[0], 'repo', repos), 'tzzs/demo')
  assert.equal(boardGroupId(rows[2], 'repo', repos), 'unassigned')
  assert.equal(groupLabel(byRepo.groups[0], t), 'tzzs/demo')
  assert.equal(groupLabel(byRepo.groups[1], t), '未关联仓库')
  assert.equal(groupLabel({ kind: 'state', id: 'attention' }, t), '需要关注')
  assert.equal(groupLabel({ kind: 'source', id: 'github' }, t), 'GitHub')
})

test('the grouping mode and collapsed groups persist across reloads', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value))
  const map = new Map()
  const storage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: (key) => { map.delete(key) },
  }
  assert.equal(readStoredGroupBy(storage), 'none')
  persistGroupBy('repo', storage)
  assert.equal(readStoredGroupBy(storage), 'repo')
  persistGroupBy('not-a-mode', storage)
  assert.equal(readStoredGroupBy(storage), 'repo')
  persistGroupBy('none', storage)
  assert.equal(readStoredGroupBy(storage), 'none')

  const collapsed = toggleCollapsedGroup({}, 'repo', 'tzzs/demo')
  assert.deepEqual(plain(collapsed), { 'repo:tzzs/demo': true })
  assert.equal(groupCollapseKey('repo', 'tzzs/demo'), 'repo:tzzs/demo')
  persistCollapsedGroups(collapsed, storage)
  assert.deepEqual(plain(readCollapsedGroups(storage)), { 'repo:tzzs/demo': true })
  assert.deepEqual(plain(toggleCollapsedGroup(collapsed, 'repo', 'tzzs/demo')), {})

  const corrupt = {
    getItem: () => '{not json',
  }
  assert.deepEqual(plain(readCollapsedGroups(corrupt)), {})
  const filtered = {
    getItem: () => JSON.stringify({ kept: true, dropped: 1, ['x'.repeat(300)]: true }),
  }
  assert.deepEqual(plain(readCollapsedGroups(filtered)), { kept: true })
  assert.deepEqual(plain(GROUP_MODES), ['none', 'repo', 'source', 'state'])
})

test('every project-root string exists in both dictionaries', () => {
  const keys = [
    'settings.title', 'settings.description', 'settings.projectRoot',
    'settings.defaultLabel', 'settings.effective', 'settings.hint',
    'settings.clear', 'settings.useDefault',
    'settings.reset', 'settings.save', 'settings.cancel', 'settings.close', 'settings.create',
    'settings.pathMissing', 'settings.invalidPath', 'settings.notDirectory',
    'settings.notWritable', 'settings.createFailed', 'settings.saved',
    'settings.saveFailed', 'settings.defaultUnavailable',
  ]
  for (const dictionary of [zh, en]) {
    for (const key of keys) assert.equal(typeof dictionary[key], 'string', key)
  }
})

test('worktree preparation failures map to specific start messages', () => {
  assert.equal(startErrorMessageKey('path-missing'), 'watch.start.pathMissing')
  assert.equal(startErrorMessageKey('project-root-missing'), 'watch.start.projectRootMissing')
  assert.equal(startErrorMessageKey('clone-failed'), 'watch.start.cloneFailed')
  assert.equal(startErrorMessageKey('checkout-conflict'), 'watch.start.checkoutConflict')
  assert.equal(startErrorMessageKey('fetch-failed'), 'watch.start.fetchFailed')
  assert.equal(startErrorMessageKey('worktree-failed'), 'watch.start.worktreeFailed')
  assert.equal(startErrorMessageKey('worktree-conflict'), 'watch.start.worktreeConflict')
  assert.equal(startErrorMessageKey('other'), 'watch.start.failed')
  for (const dictionary of [zh, en]) {
    for (const key of [
      'watch.start.projectRootMissing', 'watch.start.cloneFailed', 'watch.start.checkoutConflict',
      'watch.start.fetchFailed', 'watch.start.worktreeFailed', 'watch.start.worktreeConflict',
    ]) assert.equal(typeof dictionary[key], 'string', key)
  }
})
