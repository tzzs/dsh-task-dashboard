window.__ModuleLoader__.load({
  id: '@tanzz/dsh-task-dashboard',
  factory(require) {
    const React = require('react');
    const { useCallback, useEffect, useMemo, useRef, useState } = React;
    const h = React.createElement;
    const el = (type, props, ...children) => h(type, props, ...children.filter(
      (child) => child !== null && child !== undefined && child !== false && child !== true,
    ));

    const PACKAGE_ID = '@tanzz/dsh-task-dashboard';
    const NS = 'task-dashboard';
    const STATE_ROUTE = '/task-dashboard/state';
    const EVENTS_ROUTE = '/task-dashboard/events';
    const SUMMARY_ROUTE = '/task-dashboard/summary';
    const WATCH_ROUTE = '/task-dashboard/watch';
    const WATCH_REFRESH_ROUTE = '/task-dashboard/watch/refresh';
    const WATCH_REPOS_ROUTE = '/task-dashboard/watch/repos';
    const WATCH_START_ROUTE = '/task-dashboard/watch/start';
    const WATCH_VERIFY_ROUTE = '/task-dashboard/watch/verify';
    const WATCH_SETTINGS_ROUTE = '/task-dashboard/watch/settings';
    const REQUEST_TIMEOUT_MS = 10000;
    const WATCH_POLL_MS = 15000;
    const WATCH_REFRESH_POLL_MS = 1200;
    const STATE_ORDER = ['running', 'attention', 'background', 'continuable', 'ended'];
    const STATE_TONE = {
      running: 'business',
      attention: 'error',
      background: 'warn',
      continuable: 'success',
      ended: 'muted',
    };
    const GROUP_MODES = ['none', 'repo', 'source', 'state'];
    const GROUP_BY_STORAGE = 'dsh-task-dashboard:board-group-by';
    const GROUP_COLLAPSED_STORAGE = 'dsh-task-dashboard:board-group-collapsed';
    const SETTINGS_ERROR_KEYS = {
      'path-missing': 'settings.pathMissing',
      'invalid-path': 'settings.invalidPath',
      'not-a-directory': 'settings.notDirectory',
      'not-writable': 'settings.notWritable',
      'create-failed': 'settings.createFailed',
      'persist-failed': 'settings.saveFailed',
    };

    const zh = {
      'meta.title': '任务看板',
      'meta.description': '把多个 DSH 会话的进展、后台任务与语义摘要汇总成五列看板。',
      'panel.label': '任务',
      'panel.title': '任务看板',
      'panel.intro': '汇总多个会话的进展、后台任务与语义摘要。',
      'panel.subtitle': '{count} 个会话 · {attention} 个需要关注',
      'action.refresh': '刷新',
      'action.retry': '重试',
      'action.openSession': '打开会话',
      'action.copySummary': '复制摘要',
      'action.copied': '已复制',
      'action.regenerate': '重新生成摘要',
      'action.generate': '生成摘要',
      'action.expand': '展开详情',
      'action.collapse': '收起详情',
      'action.clearSearch': '清除搜索',
      'action.dismiss': '关闭',
      'search.label': '搜索任务',
      'search.placeholder': '搜索标题、路径、摘要或 Todo…',
      'search.results': '显示 {count} / {total} 个任务',
      'search.empty': '没有匹配的任务',
      'search.emptyBody': '换个关键词，或清除搜索。',
      'connection.connected': '实时连接',
      'connection.connecting': '正在连接…',
      'connection.reconnecting': '重新连接中…',
      'connection.offline': '离线',
      'connection.unsupported': '不支持实时推送',
      'column.running': '执行中',
      'column.attention': '需要关注',
      'column.background': '后台执行',
      'column.continuable': '可继续',
      'column.ended': '已结束',
      'column.empty': '暂无任务',
      'state.running': '执行中',
      'state.attention': '需要关注',
      'state.background': '后台执行',
      'state.continuable': '可继续',
      'state.ended': '已结束',
      'reason.turn_running': 'Turn {turn} 正在执行',
      'reason.tool_running': '{tool} 正在执行',
      'reason.turn_error': 'Turn {turn} 失败',
      'reason.turn_blocked': 'Turn {turn} 被阻塞',
      'reason.turn_max_tokens': 'Turn {turn} 达到输出上限',
      'reason.turn_interrupted': 'Turn {turn} 被中断',
      'reason.tool_failed': '{tool} 执行失败',
      'reason.job_failed': '后台任务失败：{label}',
      'reason.jobs_running': '{count} 个后台任务运行中',
      'reason.turn_cancelled': '会话已取消',
      'reason.session_forked': '会话已分叉结束',
      'reason.turn_completed': 'Turn {turn} 已完成',
      'reason.empty': '尚未开始',
      'reason.history_unavailable': '历史记录不可用',
      'reason.archived': '已归档',
      'reason.generic': '状态未知',
      'meta.project': '项目',
      'meta.agent': 'Agent',
      'meta.turn': 'Turn',
      'meta.step': 'Step',
      'meta.started': '开始',
      'meta.active': '最近活跃',
      'meta.unknown': '—',
      'todo.label': 'Todo',
      'todo.progress': '{completed}/{total}',
      'todo.none': '没有 Todo',
      'todo.inProgress': '进行中：{content}',
      'todo.listAria': 'Todo 列表',
      'job.label': '后台 Job',
      'job.summary': '{running} 运行 · {failed} 失败 · 共 {total}',
      'job.none': '没有后台 Job',
      'job.status.running': '运行中',
      'job.status.stopping': '停止中',
      'job.status.completed': '已完成',
      'job.status.failed': '失败',
      'job.status.killed': '已终止',
      'job.incomplete': '状态不完整',
      'job.unnamed': '未命名任务',
      'job.listAria': '后台任务列表',
      'tool.current': '当前工具：{tool}',
      'tool.last': '最近工具：{tool} {status}',
      'tool.ok': '成功',
      'tool.failed': '失败',
      'tool.none': '没有工具调用',
      'summary.label': '语义摘要',
      'summary.empty': '语义摘要尚未生成',
      'summary.emptyBody': '点击生成，让模型根据当前事件总结进展。',
      'summary.status.idle': '未生成',
      'summary.status.queued': '排队中',
      'summary.status.generating': '更新中',
      'summary.status.ready': '已更新',
      'summary.status.failed': '生成失败',
      'summary.failedBody': '保留上一份摘要；可手动重试。',
      'summary.failedNoSummary': '摘要生成失败，可重试。',
      'summary.updatedAt': '更新于 {time}',
      'summary.staleHint': '摘要基于第 {seq} 个事件之前的信息',
      'summary.currentAction': '当前动作',
      'summary.progress': '进展',
      'summary.risk': '风险',
      'summary.nextStep': '下一步',
      'summary.confidence': '置信度',
      'summary.confidence.high': '高',
      'summary.confidence.medium': '中',
      'summary.confidence.low': '低',
      'summary.generatedAt': '生成时间',
      'summary.basedOn': '基于事件 #{seq}',
      'summary.copyHeading': '任务摘要',
      'summary.riskNone': '未发现明确风险',
      'summary.nextNone': '没有明确下一步',
      'summary.generatingKeep': '更新中，当前展示上一份摘要。',
      'summary.failedKeep': '最新一次生成失败，当前展示上一份摘要。',
      'summary.badgeAria': '摘要状态：{status}',
      'deterministic.label': '最近确定性动作',
      'freshness.stale': '数据可能已过期',
      'freshness.incomplete': '历史不完整',
      'freshness.live': '实时同步',
      'freshness.restored': '已恢复',
      'card.aria': '{title}，{state}',
      'card.stateAria': '状态：{state}',
      'card.expandAria': '展开 {title} 的摘要详情',
      'card.openAria': '打开会话 {title}',
      'card.copyAria': '复制 {title} 的任务摘要',
      'card.regenerateAria': '重新生成 {title} 的语义摘要',
      'card.refreshAria': '刷新任务板',
      'card.jobsAria': '查看 {title} 的后台任务',
      'note.refreshed': '已刷新',
      'note.copyFailed': '复制失败',
      'note.openFailed': '无法打开该会话',
      'note.summaryFailed': '摘要请求失败',
      'note.offline': '无法连接到任务板服务。',
      'note.loading': '正在加载任务…',
      'note.retryHint': '检查插件是否启用，然后重试。',
      'note.connectionLost': '实时连接已断开，正在重连。',
      'note.noTasks': '还没有会话',
      'note.noTasksBody': '打开一个会话并开始任务后，看板会自动出现卡片。',
      'time.justNow': '刚刚',
      'time.seconds': '{count} 秒前',
      'time.minutes': '{count} 分钟前',
      'time.hours': '{count} 小时前',
      'time.days': '{count} 天前',
      'time.unknown': '未知',
      'board.aria': '任务看板，{count} 个会话',
      'board.columns': '任务状态列',
      'board.counts': '各状态数量',
      'board.groupBy': '分组方式',
      'board.group.none': '不分组',
      'board.group.repo': '仓库',
      'board.group.source': '来源',
      'board.group.state': '状态',
      'board.groupsAria': '任务分组视图',
      'board.group.expand': '展开分组 {group}',
      'board.group.collapse': '收起分组 {group}',
      'board.group.count': '{count} 个任务',
      'group.source.session': '会话',
      'group.source.github': 'GitHub',
      'group.noRepo': '未关联仓库',
      'module.switchAria': '切换模块',
      'module.board': '任务看板',
      'module.watch': '任务监听',
      'view.board': '看板',
      'view.list': '列表',
      'view.modeAria': '视图切换',
      'project.all': '全部项目',
      'project.selectedCount': '{count} 个项目',
      'project.selectedOf': '已选 {selected}/{total}',
      'project.search': '搜索项目…',
      'project.empty': '还没有监听项目',
      'project.noMatch': '没有匹配的项目',
      'project.add': '监听仓库',
      'project.addTitle': '添加监听仓库',
      'project.repo': '仓库',
      'project.repoPlaceholder': 'owner/name',
      'project.path': '本地路径',
      'project.pathPlaceholder': 'E:\\workspaces\\xxx',
      'project.pathHint': '自动认领需要一个已存在的本地目录。',
      'project.autoClaim': '自动认领新 Issue',
      'project.addAction': '添加',
      'project.cancel': '取消',
      'project.remove': '移除',
      'project.removeConfirm': '再次点击确认移除',
      'project.githubOnly': '仅 GitHub',
      'project.host.win32': '本地 Windows',
      'project.host.darwin': '本地 macOS',
      'project.host.linux': '本地 Linux',
      'project.connection.connected': '已连接',
      'project.connection.loading': '连接中…',
      'project.connection.error': '未连接',
      'project.selectAll': '全选',
      'project.noneSelected': '没有选择项目',
      'project.retry': '重试',
      'connection.github': 'GitHub',
      'connection.connected': '已连接',
      'connection.error': '未连接',
      'connection.checking': '检查中…',
      'connection.failed': '{count} 个源未连接',
      'connection.projects': '{count} 个项目',
      'watch.tab.issues': 'Issues',
      'watch.tab.prs': 'PRs',
      'watch.tab.projects': 'Projects',
      'watch.filters': 'Filters',
      'watch.filters.active': '{count} 项',
      'watch.filters.issuesTitle': 'Issue 筛选',
      'watch.filters.prsTitle': 'PR 筛选',
      'watch.query.placeholder': '搜索标题、#编号，或 is:issue is:open…',
      'watch.query.label': '查询',
      'watch.refresh': '刷新',
      'watch.refreshing': '刷新中…',
      'watch.loading': '正在加载监听项目…',
      'watch.failed': '{failed} / {total} 个项目加载失败',
      'watch.failedRetry': '重试失败的项目',
      'watch.failure.failedSuffix': '加载失败',
      'watch.failure.category.host-disconnected': '未连接 host',
      'watch.failure.category.no-remote': '未找到 GitHub remote',
      'watch.failure.category.repo-not-found': '仓库不存在',
      'watch.failure.category.gh-permission': 'gh 无访问权限',
      'watch.failure.category.gh-auth': 'gh 未登录或凭据失效',
      'watch.failure.category.gh-missing': '找不到 gh CLI',
      'watch.failure.category.timeout': '网络超时',
      'watch.failure.category.rate-limited': 'API 限流',
      'watch.failure.category.unknown': '未知错误',
      'watch.failure.next.host-disconnected': '去设置里检查仓库连接',
      'watch.failure.next.no-remote': '在项目里添加 GitHub remote',
      'watch.failure.next.repo-not-found': '检查仓库名，或移除该监听项',
      'watch.failure.next.gh-permission': '检查 gh 账号与仓库权限',
      'watch.failure.next.gh-auth': '重新登录 gh',
      'watch.failure.next.gh-missing': '安装 gh 并运行 gh auth login',
      'watch.failure.next.timeout': '检查网络后重试',
      'watch.failure.next.rate-limited': '等待额度重置后重试',
      'watch.failure.next.unknown': '查看日志后重试',
      'watch.failure.raw': '展开原始原因',
      'watch.cleanup.action': '检查无效项',
      'watch.cleanup.title': '无效监听项',
      'watch.cleanup.empty': '没有发现无效的监听项。',
      'watch.cleanup.hint': '这些项目已不存在，或本地 checkout 没有 GitHub remote，建议移除。',
      'watch.cleanup.remove': '移除 {repo}',
      'watch.cleanup.removeShort': '移除',
      'watch.cleanup.done': '已移除 {repo}',
      'watch.cleanup.failed': '检查无效项失败',
      'watch.cleanup.checked': '已检查 {count} 个项目',
      'watch.cleanup.found': '发现 {count} 个无效监听项',
      'settings.open': '打开任务监听设置',
      'settings.title': '任务监听设置',
      'settings.description': '配置自动 clone 和 worktree 使用的项目根目录。',
      'settings.projectRoot': '项目根目录',
      'settings.clear': '清除路径',
      'settings.defaultLabel': 'DSH 默认工作区',
      'settings.useDefault': '使用默认路径',
      'settings.effective': '当前生效路径',
      'settings.hint': '目标仓库目录不存在时会使用 gh 登录态 clone 到这里，然后在仓库里创建 .agents/worktrees/<task-id>。',
      'settings.reset': '恢复默认',
      'settings.save': '保存',
      'settings.cancel': '取消',
      'settings.close': '关闭',
      'settings.create': '创建目录',
      'settings.pathMissing': '目录不存在，请先创建。',
      'settings.invalidPath': '请输入合法的绝对路径。',
      'settings.notDirectory': '该路径不是目录。',
      'settings.notWritable': '该目录没有写权限。',
      'settings.createFailed': '无法创建目录，请检查父目录权限。',
      'settings.saved': '设置已保存',
      'settings.saveFailed': '无法保存设置。',
      'settings.defaultUnavailable': 'DSH 默认工作区不可用，请手动配置项目根目录。',
      'watch.failure.focus': '在 Projects 中定位 {repo}',
      'watch.failure.retry': '重试 {repo}',
      'watch.failure.viewAll': '查看全部 {count} 条',
      'watch.failure.collapse': '收起',
      'watch.offline': '无法读取监听数据。',
      'watch.offlineBody': '检查插件是否启用，然后重试。',
      'watch.empty.issues': '没有匹配的 Issue',
      'watch.empty.prs': '没有匹配的 PR',
      'watch.empty.projects': '还没有监听项目',
      'watch.empty.body': '调整筛选，或添加一个 GitHub 仓库。',
      'watch.empty.projectsBody': '监听仓库后，这里会汇总 Issue、PR 与运行中的 DSH 任务。',
      'watch.column.id': 'ID',
      'watch.column.title': '标题',
      'watch.column.issue': 'Issue',
      'watch.column.pr': 'PR',
      'watch.column.task': '任务',
      'watch.column.source': '来源',
      'watch.column.updated': '更新',
      'watch.column.actions': '操作',
      'watch.column.reviewers': 'REVIEWERS',
      'watch.column.checks': 'CHECKS',
      'watch.column.merge': 'MERGE',
      'watch.column.start': 'Start',
      'watch.column.project': '项目',
      'watch.column.issueCount': 'Issue 数',
      'watch.column.prCount': 'PR 数',
      'watch.column.running': '运行中任务',
      'watch.column.connection': '连接状态',
      'watch.column.autoClaim': '自动认领',
      'watch.issue.context': '{repo} · {author}',
      'watch.issue.open': 'Open',
      'watch.issue.closed': 'Closed',
      'watch.pr.none': '无 PR',
      'watch.pr.open': 'Open',
      'watch.pr.merged': 'Merged',
      'watch.pr.closed': 'Closed',
      'watch.pr.draft': 'Draft',
      'watch.pr.linkedIssue': 'Issue #{number}',
      'watch.checks.success': '通过',
      'watch.checks.failure': '失败',
      'watch.checks.pending': '检查中',
      'watch.checks.none': '无检查',
      'watch.checks.summary': '{passing}/{total} 通过',
      'watch.merge.ready': '可合并',
      'watch.merge.conflict': '有冲突',
      'watch.merge.blocked': '已阻塞',
      'watch.merge.draft': '草稿',
      'watch.merge.behind': '需更新',
      'watch.merge.checks': '检查未过',
      'watch.merge.unknown': '未知',
      'watch.review.approved': '已批准',
      'watch.review.changes_requested': '需修改',
      'watch.review.pending': '待审',
      'watch.review.commented': '已评论',
      'watch.review.dismissed': '已驳回',
      'watch.review.none': '无人审查',
      'watch.reviewer.more': '+{count}',
      'watch.reviewer.aria': '{login}：{state}',
      'watch.start.action': 'Start',
      'watch.start.menu': '开始菜单',
      'watch.start.work': '开始任务',
      'watch.start.review': '审查 PR',
      'watch.start.fix': '继续 PR',
      'watch.start.created': '已创建会话',
      'watch.start.reused': '已复用现有会话',
      'watch.start.failed': '无法创建任务',
      'watch.start.pathMissing': '本地路径不存在，无法自动认领。',
      'watch.start.projectRootMissing': '请先在设置里配置项目根目录。',
      'watch.start.cloneFailed': '克隆仓库失败，请检查 gh 登录与目录权限。',
      'watch.start.checkoutConflict': '本地目录已存在但不是目标 Git 仓库，请更换目录。',
      'watch.start.fetchFailed': '拉取仓库失败，请检查网络后重试。',
      'watch.start.worktreeFailed': '创建 worktree 失败，请检查仓库状态。',
      'watch.start.worktreeConflict': 'worktree 目录已被占用，请先清理或更换目录。',
      'watch.start.openSession': '打开会话',
      'watch.task.none': '—',
      'watch.task.open': '打开任务会话 {session}',
      'watch.source.session': '会话',
      'watch.source.github': 'GitHub #{number}',
      'watch.project.running': '{count} 个运行中',
      'watch.project.failed': '加载失败：{code}',
      'watch.project.lastUpdated': '更新于 {time}',
      'watch.project.issues': '{open}/{total} open',
      'watch.project.prs': '{open}/{total} open',
      'watch.autoClaim.on': '已开启',
      'watch.autoClaim.off': '已关闭',
      'watch.autoClaim.toggle': '切换 {repo} 的自动认领',
      'watch.audit.title': '认领记录',
      'watch.audit.empty': '还没有认领记录。',
      'watch.audit.trigger.auto': '自动',
      'watch.audit.trigger.manual': '手动',
      'watch.audit.row': '{repo} #{number} · {session}',
      'watch.audit.aria': '{repo} #{number}，{trigger}，会话 {session}',
      'watch.filter.state': 'State',
      'watch.filter.state.open': 'Open',
      'watch.filter.state.closed': 'Closed',
      'watch.filter.state.any': 'Any',
      'watch.filter.preset': 'Preset',
      'watch.filter.preset.open': 'Open',
      'watch.filter.preset.assigned': '分配给我',
      'watch.filter.status': 'Status',
      'watch.filter.status.open': 'Open',
      'watch.filter.status.merged': 'Merged',
      'watch.filter.status.closed': 'Closed',
      'watch.filter.status.all': 'All',
      'watch.filter.show': 'Show',
      'watch.filter.show.everyone': 'Everyone',
      'watch.filter.show.review': '待我审查',
      'watch.filter.show.authored': '我创建的',
      'watch.filter.draftOnly': 'Draft only',
      'watch.filter.author': 'Author',
      'watch.filter.label': 'Label',
      'watch.filter.assignee': 'Assignee',
      'watch.filter.review': 'Review from',
      'watch.filter.any': '任意',
      'watch.filter.clear': '清除',
      'watch.filter.close': '完成',
      'watch.filter.aria': '筛选条件',
      'watch.add.added': '已添加 {repo}',
      'watch.add.removed': '已移除 {repo}',
      'watch.add.updated': '已更新',
      'watch.add.failed': '操作失败',
      'watch.add.invalidRepo': '请输入 owner/name 形式的仓库。',
      'watch.add.pathMissing': '本地路径必须是已存在的目录。',
      'watch.add.duplicate': '该仓库已在监听列表中。',
      'watch.add.tooMany': '监听仓库数量已达上限。',
      'watch.add.persistFailed': '无法保存监听配置。',
      'watch.failure.gh-not-found': '找不到 gh CLI',
      'watch.failure.gh-auth': 'gh 未登录',
      'watch.failure.repo-not-found': '仓库不存在或无权限',
      'watch.failure.rate-limited': 'GitHub 限流',
      'watch.failure.timeout': '请求超时',
      'watch.failure.gh-failed': 'GitHub 请求失败',
      'board.list.aria': '任务列表',
      'board.listSummary': '摘要',
      'board.sourceAria': '来源：{source}',
      'board.listEmpty': '没有匹配的会话',
      'board.listEmptyBody': '调整搜索条件或切换项目。',
    };

    const en = {
      'meta.title': 'Task Dashboard',
      'meta.description': 'Progress, background jobs, and semantic summaries across DSH sessions in five columns.',
      'panel.label': 'Tasks',
      'panel.title': 'Task Dashboard',
      'panel.intro': 'Progress, background jobs, and semantic summaries across sessions.',
      'panel.subtitle': '{count} sessions · {attention} flagged',
      'action.refresh': 'Refresh',
      'action.retry': 'Retry',
      'action.openSession': 'Open session',
      'action.copySummary': 'Copy summary',
      'action.copied': 'Copied',
      'action.regenerate': 'Regenerate summary',
      'action.generate': 'Generate summary',
      'action.expand': 'Show details',
      'action.collapse': 'Hide details',
      'action.clearSearch': 'Clear search',
      'action.dismiss': 'Dismiss',
      'search.label': 'Search tasks',
      'search.placeholder': 'Search title, path, summary, or todo…',
      'search.results': 'Showing {count} of {total} tasks',
      'search.empty': 'No matching tasks',
      'search.emptyBody': 'Try another keyword or clear the search.',
      'connection.connected': 'Live',
      'connection.connecting': 'Connecting…',
      'connection.reconnecting': 'Reconnecting…',
      'connection.offline': 'Offline',
      'connection.unsupported': 'Live updates unavailable',
      'column.running': 'Running',
      'column.attention': 'Needs attention',
      'column.background': 'Background',
      'column.continuable': 'Ready to continue',
      'column.ended': 'Ended',
      'column.empty': 'No tasks',
      'state.running': 'Running',
      'state.attention': 'Needs attention',
      'state.background': 'Background',
      'state.continuable': 'Ready to continue',
      'state.ended': 'Ended',
      'reason.turn_running': 'Turn {turn} is running',
      'reason.tool_running': '{tool} is running',
      'reason.turn_error': 'Turn {turn} failed',
      'reason.turn_blocked': 'Turn {turn} is blocked',
      'reason.turn_max_tokens': 'Turn {turn} hit the output limit',
      'reason.turn_interrupted': 'Turn {turn} was interrupted',
      'reason.tool_failed': '{tool} failed',
      'reason.job_failed': 'Background job failed: {label}',
      'reason.jobs_running': '{count} background jobs running',
      'reason.turn_cancelled': 'Session cancelled',
      'reason.session_forked': 'Session ended by fork',
      'reason.turn_completed': 'Turn {turn} completed',
      'reason.empty': 'Not started',
      'reason.history_unavailable': 'History unavailable',
      'reason.archived': 'Archived',
      'reason.generic': 'Unknown state',
      'meta.project': 'Project',
      'meta.agent': 'Agent',
      'meta.turn': 'Turn',
      'meta.step': 'Step',
      'meta.started': 'Started',
      'meta.active': 'Last active',
      'meta.unknown': '—',
      'todo.label': 'Todo',
      'todo.progress': '{completed}/{total}',
      'todo.none': 'No todos',
      'todo.inProgress': 'In progress: {content}',
      'todo.listAria': 'Todo list',
      'job.label': 'Jobs',
      'job.summary': '{running} running · {failed} failed · {total} total',
      'job.none': 'No background jobs',
      'job.status.running': 'Running',
      'job.status.stopping': 'Stopping',
      'job.status.completed': 'Completed',
      'job.status.failed': 'Failed',
      'job.status.killed': 'Killed',
      'job.incomplete': 'Status incomplete',
      'job.unnamed': 'Unnamed job',
      'job.listAria': 'Background jobs',
      'tool.current': 'Current tool: {tool}',
      'tool.last': 'Last tool: {tool} {status}',
      'tool.ok': 'succeeded',
      'tool.failed': 'failed',
      'tool.none': 'No tool calls',
      'summary.label': 'Semantic summary',
      'summary.empty': 'No semantic summary yet',
      'summary.emptyBody': 'Generate one to summarize progress from the current events.',
      'summary.status.idle': 'Not generated',
      'summary.status.queued': 'Queued',
      'summary.status.generating': 'Updating',
      'summary.status.ready': 'Updated',
      'summary.status.failed': 'Generation failed',
      'summary.failedBody': 'The previous summary is kept; retry manually.',
      'summary.failedNoSummary': 'Summary generation failed; retry.',
      'summary.updatedAt': 'Updated {time}',
      'summary.staleHint': 'Summary is based on events before #{seq}',
      'summary.currentAction': 'Current action',
      'summary.progress': 'Progress',
      'summary.risk': 'Risk',
      'summary.nextStep': 'Next step',
      'summary.confidence': 'Confidence',
      'summary.confidence.high': 'High',
      'summary.confidence.medium': 'Medium',
      'summary.confidence.low': 'Low',
      'summary.generatedAt': 'Generated',
      'summary.basedOn': 'Based on event #{seq}',
      'summary.copyHeading': 'Task summary',
      'summary.riskNone': 'No explicit risk',
      'summary.nextNone': 'No explicit next step',
      'summary.generatingKeep': 'Updating; showing the previous summary.',
      'summary.failedKeep': 'Latest generation failed; showing the previous summary.',
      'summary.badgeAria': 'Summary status: {status}',
      'deterministic.label': 'Latest deterministic action',
      'freshness.stale': 'Data may be stale',
      'freshness.incomplete': 'Incomplete history',
      'freshness.live': 'Live',
      'freshness.restored': 'Restored',
      'card.aria': '{title}, {state}',
      'card.stateAria': 'State: {state}',
      'card.expandAria': 'Show summary details for {title}',
      'card.openAria': 'Open session {title}',
      'card.copyAria': 'Copy task summary for {title}',
      'card.regenerateAria': 'Regenerate semantic summary for {title}',
      'card.refreshAria': 'Refresh task board',
      'card.jobsAria': 'View background jobs for {title}',
      'note.refreshed': 'Refreshed',
      'note.copyFailed': 'Copy failed',
      'note.openFailed': 'Could not open that session',
      'note.summaryFailed': 'Summary request failed',
      'note.offline': 'Cannot reach the Task Dashboard service.',
      'note.loading': 'Loading tasks…',
      'note.retryHint': 'Check that the plugin is enabled, then retry.',
      'note.connectionLost': 'Live connection lost; reconnecting.',
      'note.noTasks': 'No sessions yet',
      'note.noTasksBody': 'Start a session and the board will show its card automatically.',
      'time.justNow': 'just now',
      'time.seconds': '{count}s ago',
      'time.minutes': '{count}m ago',
      'time.hours': '{count}h ago',
      'time.days': '{count}d ago',
      'time.unknown': 'Unknown',
      'board.aria': 'Task board, {count} sessions',
      'board.columns': 'Task state columns',
      'board.counts': 'Counts by state',
      'board.groupBy': 'Group by',
      'board.group.none': 'No grouping',
      'board.group.repo': 'Repository',
      'board.group.source': 'Source',
      'board.group.state': 'Status',
      'board.groupsAria': 'Grouped task board',
      'board.group.expand': 'Expand group {group}',
      'board.group.collapse': 'Collapse group {group}',
      'board.group.count': '{count} tasks',
      'group.source.session': 'Sessions',
      'group.source.github': 'GitHub',
      'group.noRepo': 'No repository',
      'module.switchAria': 'Switch module',
      'module.board': 'Task board',
      'module.watch': 'Task watch',
      'view.board': 'Board',
      'view.list': 'List',
      'view.modeAria': 'View switch',
      'project.all': 'All projects',
      'project.selectedCount': '{count} projects',
      'project.selectedOf': '{selected} of {total} selected',
      'project.search': 'Search projects…',
      'project.empty': 'No watched projects yet',
      'project.noMatch': 'No matching projects',
      'project.add': 'Watch repository',
      'project.addTitle': 'Add watched repository',
      'project.repo': 'Repository',
      'project.repoPlaceholder': 'owner/name',
      'project.path': 'Local path',
      'project.pathPlaceholder': 'E:\\workspaces\\xxx',
      'project.pathHint': 'Auto-claim needs an existing local checkout.',
      'project.autoClaim': 'Auto-claim new issues',
      'project.addAction': 'Add',
      'project.cancel': 'Cancel',
      'project.remove': 'Remove',
      'project.removeConfirm': 'Click again to remove',
      'project.githubOnly': 'GitHub only',
      'project.host.win32': 'Local Windows',
      'project.host.darwin': 'Local macOS',
      'project.host.linux': 'Local Linux',
      'project.connection.connected': 'Connected',
      'project.connection.loading': 'Connecting…',
      'project.connection.error': 'Disconnected',
      'project.selectAll': 'Select all',
      'project.noneSelected': 'No projects selected',
      'project.retry': 'Retry',
      'connection.github': 'GitHub',
      'connection.connected': 'Connected',
      'connection.error': 'Disconnected',
      'connection.checking': 'Checking…',
      'connection.failed': '{count} sources disconnected',
      'connection.projects': '{count} projects',
      'watch.tab.issues': 'Issues',
      'watch.tab.prs': 'PRs',
      'watch.tab.projects': 'Projects',
      'watch.filters': 'Filters',
      'watch.filters.active': '{count} active',
      'watch.filters.issuesTitle': 'Issue filters',
      'watch.filters.prsTitle': 'PR filters',
      'watch.query.placeholder': 'Search title, #number, or is:issue is:open…',
      'watch.query.label': 'Query',
      'watch.refresh': 'Refresh',
      'watch.refreshing': 'Refreshing…',
      'watch.loading': 'Loading watched projects…',
      'watch.failed': '{failed} of {total} projects failed to load',
      'watch.failedRetry': 'Retry failed projects',
      'watch.failure.failedSuffix': 'failed to load',
      'watch.failure.category.host-disconnected': 'Host not connected',
      'watch.failure.category.no-remote': 'No GitHub remote',
      'watch.failure.category.repo-not-found': 'Repository not found',
      'watch.failure.category.gh-permission': 'gh has no permission',
      'watch.failure.category.gh-auth': 'gh not signed in or credentials expired',
      'watch.failure.category.gh-missing': 'gh CLI not found',
      'watch.failure.category.timeout': 'Network timeout',
      'watch.failure.category.rate-limited': 'API rate limit',
      'watch.failure.category.unknown': 'Unknown error',
      'watch.failure.next.host-disconnected': 'Check the repository connection in settings',
      'watch.failure.next.no-remote': 'Add a GitHub remote to the project',
      'watch.failure.next.repo-not-found': 'Check the repository name, or remove this watch',
      'watch.failure.next.gh-permission': 'Check the gh account and repository permissions',
      'watch.failure.next.gh-auth': 'Run gh auth login again',
      'watch.failure.next.gh-missing': 'Install gh and run gh auth login',
      'watch.failure.next.timeout': 'Check the network and retry',
      'watch.failure.next.rate-limited': 'Wait for the quota reset and retry',
      'watch.failure.next.unknown': 'Check the logs and retry',
      'watch.failure.raw': 'Show raw reason',
      'watch.cleanup.action': 'Check watched items',
      'watch.cleanup.title': 'Invalid watched items',
      'watch.cleanup.empty': 'No invalid watched items found.',
      'watch.cleanup.hint': 'These projects no longer exist, or their checkout has no GitHub remote. Remove them.',
      'watch.cleanup.remove': 'Remove {repo}',
      'watch.cleanup.removeShort': 'Remove',
      'watch.cleanup.done': 'Removed {repo}',
      'watch.cleanup.failed': 'Could not check watched items',
      'watch.cleanup.checked': 'Checked {count} projects',
      'watch.cleanup.found': 'Found {count} invalid watched items',
      'settings.open': 'Open Task Watch settings',
      'settings.title': 'Task Watch settings',
      'settings.description': 'Configure the project root used for automatic clones and worktrees.',
      'settings.projectRoot': 'Project root',
      'settings.clear': 'Clear path',
      'settings.defaultLabel': 'DSH default workspace',
      'settings.useDefault': 'Use default path',
      'settings.effective': 'Effective path',
      'settings.hint': 'A missing checkout is cloned here with the gh login, then developed in .agents/worktrees/<task-id> inside the repository.',
      'settings.reset': 'Restore default',
      'settings.save': 'Save',
      'settings.cancel': 'Cancel',
      'settings.close': 'Close',
      'settings.create': 'Create directory',
      'settings.pathMissing': 'The directory does not exist. Create it first.',
      'settings.invalidPath': 'Enter a valid absolute path.',
      'settings.notDirectory': 'This path is not a directory.',
      'settings.notWritable': 'This directory is not writable.',
      'settings.createFailed': 'Could not create the directory. Check the parent permissions.',
      'settings.saved': 'Settings saved',
      'settings.saveFailed': 'Could not save the settings.',
      'settings.defaultUnavailable': 'The DSH default workspace is unavailable. Configure a project root manually.',
      'watch.failure.focus': 'Locate {repo} in Projects',
      'watch.failure.retry': 'Retry {repo}',
      'watch.failure.viewAll': 'View all {count}',
      'watch.failure.collapse': 'Show less',
      'watch.offline': 'Cannot read watch data.',
      'watch.offlineBody': 'Check that the plugin is enabled, then retry.',
      'watch.empty.issues': 'No matching issues',
      'watch.empty.prs': 'No matching pull requests',
      'watch.empty.projects': 'No watched projects yet',
      'watch.empty.body': 'Adjust the filters, or add a GitHub repository.',
      'watch.empty.projectsBody': 'Watch a repository to aggregate issues, PRs, and running DSH tasks.',
      'watch.column.id': 'ID',
      'watch.column.title': 'Title',
      'watch.column.issue': 'Issue',
      'watch.column.pr': 'PR',
      'watch.column.task': 'Task',
      'watch.column.source': 'Source',
      'watch.column.updated': 'Updated',
      'watch.column.actions': 'Actions',
      'watch.column.reviewers': 'REVIEWERS',
      'watch.column.checks': 'CHECKS',
      'watch.column.merge': 'MERGE',
      'watch.column.start': 'Start',
      'watch.column.project': 'Project',
      'watch.column.issueCount': 'Issues',
      'watch.column.prCount': 'PRs',
      'watch.column.running': 'Running tasks',
      'watch.column.connection': 'Connection',
      'watch.column.autoClaim': 'Auto-claim',
      'watch.issue.context': '{repo} · {author}',
      'watch.issue.open': 'Open',
      'watch.issue.closed': 'Closed',
      'watch.pr.none': 'No PR',
      'watch.pr.open': 'Open',
      'watch.pr.merged': 'Merged',
      'watch.pr.closed': 'Closed',
      'watch.pr.draft': 'Draft',
      'watch.pr.linkedIssue': 'Issue #{number}',
      'watch.checks.success': 'Passed',
      'watch.checks.failure': 'Failed',
      'watch.checks.pending': 'Pending',
      'watch.checks.none': 'No checks',
      'watch.checks.summary': '{passing}/{total} passed',
      'watch.merge.ready': 'Ready',
      'watch.merge.conflict': 'Conflicts',
      'watch.merge.blocked': 'Blocked',
      'watch.merge.draft': 'Draft',
      'watch.merge.behind': 'Behind',
      'watch.merge.checks': 'Checks failing',
      'watch.merge.unknown': 'Unknown',
      'watch.review.approved': 'Approved',
      'watch.review.changes_requested': 'Changes requested',
      'watch.review.pending': 'Pending',
      'watch.review.commented': 'Commented',
      'watch.review.dismissed': 'Dismissed',
      'watch.review.none': 'No reviewers',
      'watch.reviewer.more': '+{count}',
      'watch.reviewer.aria': '{login}: {state}',
      'watch.start.action': 'Start',
      'watch.start.menu': 'Start menu',
      'watch.start.work': 'Start task',
      'watch.start.review': 'Review PR',
      'watch.start.fix': 'Continue PR',
      'watch.start.created': 'Session created',
      'watch.start.reused': 'Reused the live session',
      'watch.start.failed': 'Could not create a task',
      'watch.start.pathMissing': 'The local checkout is missing, so auto-claim cannot start.',
      'watch.start.projectRootMissing': 'Configure a project root in settings first.',
      'watch.start.cloneFailed': 'Could not clone the repository. Check the gh login and directory permissions.',
      'watch.start.checkoutConflict': 'The local directory exists but is not the target Git repository. Choose another directory.',
      'watch.start.fetchFailed': 'Could not fetch the repository. Check the network and retry.',
      'watch.start.worktreeFailed': 'Could not create the worktree. Check the repository state.',
      'watch.start.worktreeConflict': 'The worktree directory is already occupied. Clean it up or choose another directory.',
      'watch.start.openSession': 'Open session',
      'watch.task.none': '—',
      'watch.task.open': 'Open task session {session}',
      'watch.source.session': 'Session',
      'watch.source.github': 'GitHub #{number}',
      'watch.project.running': '{count} running',
      'watch.project.failed': 'Load failed: {code}',
      'watch.project.lastUpdated': 'Updated {time}',
      'watch.project.issues': '{open}/{total} open',
      'watch.project.prs': '{open}/{total} open',
      'watch.autoClaim.on': 'On',
      'watch.autoClaim.off': 'Off',
      'watch.autoClaim.toggle': 'Toggle auto-claim for {repo}',
      'watch.audit.title': 'Claim audit',
      'watch.audit.empty': 'No claims yet.',
      'watch.audit.trigger.auto': 'Auto',
      'watch.audit.trigger.manual': 'Manual',
      'watch.audit.row': '{repo} #{number} · {session}',
      'watch.audit.aria': '{repo} #{number}, {trigger}, session {session}',
      'watch.filter.state': 'State',
      'watch.filter.state.open': 'Open',
      'watch.filter.state.closed': 'Closed',
      'watch.filter.state.any': 'Any',
      'watch.filter.preset': 'Preset',
      'watch.filter.preset.open': 'Open',
      'watch.filter.preset.assigned': 'Assigned to me',
      'watch.filter.status': 'Status',
      'watch.filter.status.open': 'Open',
      'watch.filter.status.merged': 'Merged',
      'watch.filter.status.closed': 'Closed',
      'watch.filter.status.all': 'All',
      'watch.filter.show': 'Show',
      'watch.filter.show.everyone': 'Everyone',
      'watch.filter.show.review': 'Review requested',
      'watch.filter.show.authored': 'Authored by me',
      'watch.filter.draftOnly': 'Draft only',
      'watch.filter.author': 'Author',
      'watch.filter.label': 'Label',
      'watch.filter.assignee': 'Assignee',
      'watch.filter.review': 'Review from',
      'watch.filter.any': 'Any',
      'watch.filter.clear': 'Clear',
      'watch.filter.close': 'Done',
      'watch.filter.aria': 'Filter conditions',
      'watch.add.added': 'Added {repo}',
      'watch.add.removed': 'Removed {repo}',
      'watch.add.updated': 'Updated',
      'watch.add.failed': 'Action failed',
      'watch.add.invalidRepo': 'Enter a repository as owner/name.',
      'watch.add.pathMissing': 'The local path must be an existing directory.',
      'watch.add.duplicate': 'That repository is already watched.',
      'watch.add.tooMany': 'The watched repository limit is reached.',
      'watch.add.persistFailed': 'Could not save the watch configuration.',
      'watch.failure.gh-not-found': 'gh CLI not found',
      'watch.failure.gh-auth': 'gh is not signed in',
      'watch.failure.repo-not-found': 'Repository missing or inaccessible',
      'watch.failure.rate-limited': 'GitHub rate limit',
      'watch.failure.timeout': 'Request timed out',
      'watch.failure.gh-failed': 'GitHub request failed',
      'board.list.aria': 'Task list',
      'board.listSummary': 'Summary',
      'board.sourceAria': 'Source: {source}',
      'board.listEmpty': 'No matching sessions',
      'board.listEmptyBody': 'Adjust the search or the project selection.',
    };

    function translate(dictionary, key, params) {
      const value = dictionary[key];
      if (typeof value !== 'string') return key;
      if (params === undefined || params === null) return value;
      return value.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (
        Object.hasOwn(params, name) ? String(params[name]) : match
      ));
    }

    function clip(value, maximum) {
      if (typeof value !== 'string') return '';
      const points = Array.from(value);
      if (points.length <= maximum) return value;
      return points.slice(0, Math.max(0, maximum - 1)).join('') + '…';
    }

    function formatAge(at, now, t) {
      const value = Number(at);
      if (!Number.isFinite(value) || value <= 0) return t('time.unknown');
      const seconds = Math.max(0, Math.floor((now - value) / 1000));
      if (seconds < 10) return t('time.justNow');
      if (seconds < 60) return t('time.seconds', { count: seconds });
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return t('time.minutes', { count: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return t('time.hours', { count: hours });
      return t('time.days', { count: Math.floor(hours / 24) });
    }

    function formatClock(at) {
      const value = Number(at);
      if (!Number.isFinite(value) || value <= 0) return '';
      try {
        const locale = typeof navigator !== 'undefined' && typeof navigator.language === 'string'
          ? navigator.language : undefined;
        return new Intl.DateTimeFormat(locale, {
          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }).format(new Date(value));
      } catch {
        return new Date(value).toLocaleString();
      }
    }

    function stateKey(state) {
      return STATE_ORDER.includes(state) ? state : 'continuable';
    }

    function stateLabel(state, t) {
      return t('state.' + stateKey(state));
    }

    function reasonText(task, t) {
      const reason = task.stateReason !== null && typeof task.stateReason === 'object' ? task.stateReason : {};
      const raw = typeof reason.code === 'string' && reason.code.length > 0 ? reason.code : 'generic';
      const key = 'reason.' + raw.replace(/-/g, '_');
      return t(key, {
        turn: Number.isFinite(reason.turn) ? reason.turn : '?',
        tool: typeof reason.tool === 'string' && reason.tool.length > 0 ? reason.tool : t('meta.unknown'),
        count: Number.isFinite(reason.count) ? reason.count : 0,
        label: typeof reason.jobLabel === 'string' && reason.jobLabel.length > 0
          ? reason.jobLabel : t('job.unnamed'),
      });
    }

    function todoSummary(task, t) {
      const todos = Array.isArray(task.todos) ? task.todos : [];
      const completed = todos.filter((todo) => todo.status === 'completed').length;
      const inProgress = todos.find((todo) => todo.status === 'in_progress');
      return {
        total: todos.length,
        completed,
        label: todos.length === 0 ? t('todo.none') : t('todo.progress', { completed, total: todos.length }),
        inProgress: inProgress === undefined ? null : inProgress.content,
        todos,
      };
    }

    function jobStatusLabel(job, t) {
      const key = 'job.status.' + (typeof job.status === 'string' ? job.status : 'running');
      return t(key);
    }

    function jobSummary(task, t) {
      const jobs = Array.isArray(task.jobs) ? task.jobs : [];
      const running = jobs.filter((job) => job.status === 'running' || job.status === 'stopping').length;
      const failed = jobs.filter((job) => job.status === 'failed').length;
      const ordered = [...jobs].sort((left, right) => {
        const rank = (job) => job.status === 'running' || job.status === 'stopping' ? 0 : job.status === 'failed' ? 1 : 2;
        return rank(left) - rank(right);
      });
      return {
        total: jobs.length,
        running,
        failed,
        label: jobs.length === 0 ? t('job.none') : t('job.summary', { running, failed, total: jobs.length }),
        jobs: ordered,
        incomplete: jobs.filter((job) => job.settled !== true).length,
      };
    }

    function summaryView(task, t) {
      const current = task.semanticSummary !== null && typeof task.semanticSummary === 'object'
        ? task.semanticSummary : null;
      const status = ['idle', 'queued', 'generating', 'ready', 'failed'].includes(task.summaryStatus)
        ? task.summaryStatus : (current === null ? 'idle' : 'ready');
      const tone = status === 'failed' ? 'error'
        : status === 'ready' ? 'ok'
          : status === 'generating' || status === 'queued' ? 'busy' : 'muted';
      const busy = status === 'queued' || status === 'generating';
      const stale = current !== null && current.basedOnEventSeq < (task.freshness?.lastEventSeq ?? 0) && !busy;
      return {
        status,
        tone,
        current,
        statusLabel: t('summary.status.' + status),
        showSummary: current !== null,
        emptyText: status === 'failed' ? t('summary.failedNoSummary') : t('summary.empty'),
        hint: current !== null && status === 'generating' ? t('summary.generatingKeep')
          : current !== null && status === 'failed' ? t('summary.failedKeep') : '',
        canRequest: status === 'idle' || status === 'failed' || status === 'ready',
        requestLabel: status === 'failed' ? t('action.retry') : status === 'ready' ? t('action.regenerate') : t('action.generate'),
        busy,
        stale,
      };
    }

    function hasCardDetails(task) {
      return task.semanticSummary !== null && task.semanticSummary !== undefined
        || (Array.isArray(task.jobs) && task.jobs.length > 0)
        || (Array.isArray(task.todos) && task.todos.length > 0);
    }

    function searchable(task) {
      const summary = task.semanticSummary;
      const jobs = Array.isArray(task.jobs) ? task.jobs : [];
      const todos = Array.isArray(task.todos) ? task.todos : [];
      return [
        task.title, task.projectPath, task.sessionId, task.agentId, task.deterministicSummary,
        summary?.headline, summary?.progress, summary?.currentAction, summary?.risk, summary?.nextStep,
        task.currentTool?.name, task.lastTool?.name,
        ...todos.map((todo) => todo.content),
        ...jobs.map((job) => `${job.kind} ${job.label}`),
      ].filter((value) => typeof value === 'string' && value.length > 0).join('\n').toLocaleLowerCase();
    }

    function filterTasks(tasks, query) {
      const list = Array.isArray(tasks) ? tasks : [];
      const needle = String(query ?? '').trim().toLocaleLowerCase();
      if (needle.length === 0) return list;
      return list.filter((task) => searchable(task).includes(needle));
    }

    function groupTasks(tasks, query) {
      const list = Array.isArray(tasks) ? tasks : [];
      const visible = filterTasks(list, query);
      const columns = STATE_ORDER.map((state) => {
        const items = visible.filter((task) => stateKey(task.state) === state)
          .sort((left, right) => (right.lastActiveAt ?? 0) - (left.lastActiveAt ?? 0));
        return { state, tasks: items, count: items.length };
      });
      const counts = Object.fromEntries(STATE_ORDER.map((state) => [state, 0]));
      for (const task of visible) counts[stateKey(task.state)] += 1;
      return { columns, counts, total: list.length, visible: visible.length };
    }

    const ISSUE_FILTER_DEFAULTS = Object.freeze({ state: 'open', preset: 'none', author: '', label: '', assignee: '' });
    const PR_FILTER_DEFAULTS = Object.freeze({
      status: 'open', show: 'everyone', draftOnly: false, author: '', label: '', review: '', assignee: '',
    });
    const WATCH_ACTIVE_STATES = ['running', 'background'];

    function tokenizeQuery(text) {
      const input = typeof text === 'string' ? text : '';
      const tokens = [];
      let current = '';
      let quote = null;
      for (let index = 0; index < input.length; index += 1) {
        const char = input[index];
        if (quote !== null) {
          if (char === quote) quote = null;
          else current += char;
          continue;
        }
        if (char === '"' || char === "'") { quote = char; continue; }
        if (/\s/.test(char)) {
          if (current.length > 0) { tokens.push(current); current = ''; }
          continue;
        }
        current += char;
      }
      if (current.length > 0) tokens.push(current);
      return tokens;
    }

    function viewerLogin(viewer) {
      if (typeof viewer === 'string') return viewer.toLowerCase();
      if (viewer !== null && typeof viewer === 'object' && typeof viewer.login === 'string') return viewer.login.toLowerCase();
      return '';
    }

    function resolveQueryLogin(value, viewer) {
      const raw = String(value ?? '').trim();
      if (raw.length === 0) return '';
      if (raw.toLowerCase() === '@me') return viewerLogin(viewer);
      return raw.toLowerCase();
    }

    function parseWatchQuery(text, viewer) {
      const parsed = {
        raw: typeof text === 'string' ? text : '',
        type: null, state: null, draft: null,
        author: [], label: [], assignee: [], review: [], text: [],
      };
      for (const token of tokenizeQuery(parsed.raw)) {
        const lower = token.toLowerCase();
        if (lower === 'is:issue') { parsed.type = 'issue'; continue; }
        if (lower === 'is:pr') { parsed.type = 'pr'; continue; }
        if (lower === 'is:open') { parsed.state = 'open'; continue; }
        if (lower === 'is:closed') { parsed.state = 'closed'; continue; }
        if (lower === 'is:merged') { parsed.state = 'merged'; parsed.type = parsed.type ?? 'pr'; continue; }
        if (lower === 'is:draft') { parsed.draft = true; parsed.type = parsed.type ?? 'pr'; continue; }
        const separator = token.indexOf(':');
        if (separator > 0) {
          const key = lower.slice(0, separator);
          const value = token.slice(separator + 1);
          if (key === 'author' || key === 'label' || key === 'assignee' || key === 'review') {
            const resolved = key === 'label'
              ? value.trim().toLowerCase()
              : resolveQueryLogin(value, viewer);
            if (resolved.length > 0) {
              parsed[key].push(resolved);
              if (key === 'review') parsed.type = parsed.type ?? 'pr';
            }
            continue;
          }
        }
        if (token.length > 0) parsed.text.push(lower);
      }
      return parsed;
    }

    function watchHaystack(item) {
      return [
        item.title, `#${item.number}`, String(item.number), item.author, item.repoId,
        ...(Array.isArray(item.labels) ? item.labels : []),
        ...(Array.isArray(item.assignees) ? item.assignees : []),
      ].filter((value) => typeof value === 'string' && value.length > 0).join('\n').toLowerCase();
    }

    function watchListMatches(values, wanted) {
      if (wanted.length === 0) return true;
      const list = Array.isArray(values) ? values.map((value) => String(value).toLowerCase()) : [];
      return wanted.every((value) => list.includes(value));
    }

    function watchTextMatches(item, parsed) {
      if (parsed.text.length === 0) return true;
      const hay = watchHaystack(item);
      return parsed.text.every((needle) => hay.includes(needle));
    }

    function matchesIssueQuery(issue, parsed) {
      if (parsed.type === 'pr') return false;
      if (parsed.state !== null && issue.state !== parsed.state) return false;
      if (parsed.draft === true) return false;
      if (!watchListMatches([issue.author], parsed.author)) return false;
      if (!watchListMatches(issue.labels, parsed.label)) return false;
      if (!watchListMatches(issue.assignees, parsed.assignee)) return false;
      if (parsed.review.length > 0) return false;
      return watchTextMatches(issue, parsed);
    }

    function matchesPrQuery(pr, parsed) {
      if (parsed.type === 'issue') return false;
      if (parsed.state !== null && pr.state !== parsed.state) return false;
      if (parsed.draft === true && pr.isDraft !== true) return false;
      if (!watchListMatches([pr.author], parsed.author)) return false;
      if (!watchListMatches(pr.labels, parsed.label)) return false;
      if (!watchListMatches(pr.assignees, parsed.assignee)) return false;
      if (parsed.review.length > 0) {
        const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers.map((entry) => String(entry.login).toLowerCase()) : [];
        if (!parsed.review.every((who) => reviewers.includes(who))) return false;
      }
      return watchTextMatches(pr, parsed);
    }

    function watchIncludes(value, needle) {
      const wanted = String(needle ?? '').trim().toLowerCase();
      if (wanted.length === 0) return true;
      return String(value ?? '').toLowerCase().includes(wanted);
    }

    function watchAnyIncludes(values, needle) {
      const wanted = String(needle ?? '').trim().toLowerCase();
      if (wanted.length === 0) return true;
      return (Array.isArray(values) ? values : []).some((value) => String(value).toLowerCase().includes(wanted));
    }

    function filterWatchIssues(issues, options = {}) {
      const list = Array.isArray(issues) ? issues : [];
      const filters = { ...ISSUE_FILTER_DEFAULTS, ...(options.filters ?? {}) };
      const parsed = options.parsed ?? parseWatchQuery(options.query ?? '', options.viewer);
      const viewer = viewerLogin(options.viewer);
      return list.filter((issue) => {
        if (filters.state === 'open' && issue.state !== 'open') return false;
        if (filters.state === 'closed' && issue.state !== 'closed') return false;
        if (filters.preset === 'open' && issue.state !== 'open') return false;
        if (filters.preset === 'assigned') {
          if (viewer.length === 0 || issue.state !== 'open') return false;
          if (!watchListMatches(issue.assignees, [viewer])) return false;
        }
        if (!watchIncludes(issue.author, filters.author)) return false;
        if (!watchAnyIncludes(issue.labels, filters.label)) return false;
        if (!watchAnyIncludes(issue.assignees, filters.assignee)) return false;
        return matchesIssueQuery(issue, parsed);
      });
    }

    function filterWatchPrs(prs, options = {}) {
      const list = Array.isArray(prs) ? prs : [];
      const filters = { ...PR_FILTER_DEFAULTS, ...(options.filters ?? {}) };
      const parsed = options.parsed ?? parseWatchQuery(options.query ?? '', options.viewer);
      const viewer = viewerLogin(options.viewer);
      return list.filter((pr) => {
        if (filters.status !== 'all' && pr.state !== filters.status) return false;
        if (filters.draftOnly === true && pr.isDraft !== true) return false;
        if (filters.show === 'review') {
          if (viewer.length === 0) return false;
          const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers : [];
          if (!reviewers.some((entry) => String(entry.login).toLowerCase() === viewer && entry.state === 'pending')) return false;
        }
        if (filters.show === 'authored') {
          if (viewer.length === 0 || String(pr.author).toLowerCase() !== viewer) return false;
        }
        if (!watchIncludes(pr.author, filters.author)) return false;
        if (!watchAnyIncludes(pr.labels, filters.label)) return false;
        if (String(filters.review ?? '').trim().length > 0) {
          const wanted = filters.review.toLowerCase();
          const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers : [];
          if (!reviewers.some((entry) => String(entry.login).toLowerCase().includes(wanted))) return false;
        }
        if (!watchAnyIncludes(pr.assignees, filters.assignee)) return false;
        return matchesPrQuery(pr, parsed);
      });
    }

    function queryTabFor(text) {
      let type = null;
      for (const token of tokenizeQuery(text)) {
        const lower = token.toLowerCase();
        if (lower === 'is:issue') type = 'issues';
        else if (lower === 'is:pr' || lower === 'is:merged' || lower === 'is:draft' || lower.startsWith('review:')) type = 'prs';
      }
      return type;
    }

    function activeFilterCount(filters, defaults) {
      let count = 0;
      for (const [key, value] of Object.entries(filters ?? {})) {
        const fallback = defaults[key];
        if (value !== fallback && !(typeof value === 'string' && value.trim().length === 0 && String(fallback ?? '').length === 0)) count += 1;
      }
      return count;
    }

    function latestClaims(claims) {
      const map = new Map();
      for (const claim of Array.isArray(claims) ? claims : []) {
        const key = `${claim.repoId}|${claim.kind}|${claim.number}`;
        if (!map.has(key)) map.set(key, claim);
      }
      return map;
    }

    function claimForTarget(claims, repoId, kind, number) {
      return latestClaims(claims).get(`${repoId}|${kind}|${number}`) ?? null;
    }

    function claimForSession(claims, sessionId) {
      return (Array.isArray(claims) ? claims : []).find((claim) => claim.sessionId === sessionId) ?? null;
    }

    function taskForSession(tasks, sessionId) {
      return (Array.isArray(tasks) ? tasks : []).find((task) => task.sessionId === sessionId) ?? null;
    }

    function linkedPrForIssue(issue, prs) {
      const candidates = (Array.isArray(prs) ? prs : []).filter((pr) => pr.repoId === issue.repoId
        && Array.isArray(pr.linkedIssues) && pr.linkedIssues.includes(issue.number));
      if (candidates.length === 0) return null;
      const rank = (pr) => pr.state === 'merged' ? 0 : pr.state === 'open' ? 1 : 2;
      return candidates.slice().sort((left, right) => rank(left) - rank(right)
        || (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0];
    }

    function linkedIssueForPr(pr, issues) {
      const wanted = Array.isArray(pr.linkedIssues) ? pr.linkedIssues : [];
      const candidates = (Array.isArray(issues) ? issues : []).filter((issue) => issue.repoId === pr.repoId
        && wanted.includes(issue.number));
      if (candidates.length === 0) return null;
      const rank = (issue) => issue.state === 'open' ? 0 : 1;
      return candidates.slice().sort((left, right) => rank(left) - rank(right)
        || (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0];
    }

    function taskStateValue(task) {
      return task === null || task === undefined ? null : stateKey(task.state);
    }

    function prChainState(pr) {
      if (pr === null || pr === undefined) return null;
      return {
        number: pr.number,
        state: pr.state,
        isDraft: pr.isDraft === true,
        checks: pr.checks ?? { status: 'none', total: 0, passing: 0, failing: 0, pending: 0 },
        merge: pr.merge ?? { state: 'unknown' },
      };
    }

    function issueChain(issue, prs, claims, tasks) {
      const linkedPr = linkedPrForIssue(issue, prs);
      const claim = claimForTarget(claims, issue.repoId, 'issue', issue.number);
      const task = claim === null ? null : taskForSession(tasks, claim.sessionId);
      return {
        issue: issue.state,
        pr: prChainState(linkedPr),
        task,
        state: task === null ? null : taskStateValue(task),
      };
    }

    function prChain(pr, issues, claims, tasks) {
      const linkedIssue = linkedIssueForPr(pr, issues);
      const claim = claimForTarget(claims, pr.repoId, 'pr', pr.number);
      const task = claim === null ? null : taskForSession(tasks, claim.sessionId);
      return {
        pr: prChainState(pr),
        issue: linkedIssue,
        task,
        state: task === null ? null : taskStateValue(task),
      };
    }

    function projectRunningCount(repoId, claims, tasks) {
      const seen = new Set();
      let running = 0;
      for (const claim of Array.isArray(claims) ? claims : []) {
        if (claim.repoId !== repoId) continue;
        const key = `${claim.kind}|${claim.number}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const state = taskStateValue(taskForSession(tasks, claim.sessionId));
        if (state !== null && WATCH_ACTIVE_STATES.includes(state)) running += 1;
      }
      return running;
    }

    function projectRows(repos, claims, tasks) {
      return (Array.isArray(repos) ? repos : []).map((repo) => ({
        repo,
        running: projectRunningCount(repo.id, claims, tasks),
        issuesOpen: repo.counts?.openIssues ?? 0,
        issuesTotal: repo.counts?.issues ?? 0,
        prsOpen: repo.counts?.openPrs ?? 0,
        prsTotal: repo.counts?.prs ?? 0,
      }));
    }

    function normalizePath(path) {
      return String(path ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    }

    function taskInProject(task, repo) {
      if (repo === null || repo === undefined) return false;
      if (typeof task.projectPath === 'string' && task.projectPath.length > 0 && repo.path) {
        const taskPath = normalizePath(task.projectPath);
        const repoPath = normalizePath(repo.path);
        if (taskPath === repoPath || taskPath.startsWith(`${repoPath}/`)) return true;
      }
      return false;
    }

    function visibleBoardTasks(tasks, selectedIds, repos, claims) {
      const list = Array.isArray(tasks) ? tasks : [];
      const repoList = Array.isArray(repos) ? repos : [];
      if (selectedIds === null || selectedIds === undefined) return list;
      if (repoList.length === 0) return list;
      const selected = new Set(selectedIds);
      return list.filter((task) => {
        const claim = claimForSession(claims, task.sessionId);
        if (claim !== null && selected.has(claim.repoId)) return true;
        return repoList.some((repo) => selected.has(repo.id) && taskInProject(task, repo));
      });
    }

    function boardSource(task, claims) {
      const claim = claimForSession(claims, task.sessionId);
      return claim === null
        ? { kind: 'session' }
        : { kind: 'github', number: claim.number, target: claim.kind, repoId: claim.repoId };
    }

    function boardRows(tasks, claims, selectedIds, repos, query) {
      const visible = filterTasks(visibleBoardTasks(tasks, selectedIds, repos, claims), query);
      return visible.slice().sort((left, right) => (right.lastActiveAt ?? 0) - (left.lastActiveAt ?? 0))
        .map((task) => ({
          task,
          state: stateKey(task.state),
          source: boardSource(task, claims),
          summary: task.semanticSummary?.headline || task.deterministicSummary || '',
        }));
    }

    function settingsErrorKey(code) {
      return SETTINGS_ERROR_KEYS[code] ?? 'settings.saveFailed';
    }

    function createSettingsDraft(settings) {
      const value = settings?.projectRoot ?? '';
      return { value, savedValue: value, status: 'idle', errorCode: null };
    }

    function settingsReducer(state, action) {
      switch (action?.type) {
        case 'edit':
          return { ...state, value: typeof action.value === 'string' ? action.value : '', status: 'idle', errorCode: null };
        case 'save-start':
          return { ...state, status: 'saving', errorCode: null };
        case 'save-ok': {
          const value = action.settings?.projectRoot ?? '';
          return { value, savedValue: value, status: 'saved', errorCode: null };
        }
        case 'save-fail':
          return { ...state, status: 'error', errorCode: action.code ?? null };
        case 'reset-start':
          return { ...state, value: '', status: 'saving', errorCode: null };
        default:
          return state;
      }
    }

    function settingsFlags(state) {
      const busy = state.status === 'saving';
      const dirty = state.value !== state.savedValue;
      return { dirty, busy, canSave: dirty && !busy, canCreate: state.errorCode === 'path-missing' };
    }

    function safeStorage(storage) {
      if (storage !== undefined) return storage;
      try {
        return globalThis.localStorage ?? null;
      } catch {
        return null;
      }
    }

    function readStoredGroupBy(storage) {
      const seat = safeStorage(storage);
      try {
        const value = seat?.getItem?.(GROUP_BY_STORAGE);
        return GROUP_MODES.includes(value) ? value : 'none';
      } catch {
        return 'none';
      }
    }

    function persistGroupBy(mode, storage) {
      const seat = safeStorage(storage);
      if (!GROUP_MODES.includes(mode)) return;
      try {
        if (mode === 'none') seat?.removeItem?.(GROUP_BY_STORAGE);
        else seat?.setItem?.(GROUP_BY_STORAGE, mode);
      } catch {
        // Storage can be unavailable in a private window; grouping still works.
      }
    }

    function readCollapsedGroups(storage) {
      const seat = safeStorage(storage);
      try {
        const raw = seat?.getItem?.(GROUP_COLLAPSED_STORAGE);
        if (typeof raw !== 'string' || raw.length === 0) return {};
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        const result = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (value === true && key.length <= 240) result[key] = true;
        }
        return result;
      } catch {
        return {};
      }
    }

    function persistCollapsedGroups(collapsed, storage) {
      const seat = safeStorage(storage);
      try {
        seat?.setItem?.(GROUP_COLLAPSED_STORAGE, JSON.stringify(collapsed ?? {}));
      } catch {
        // See readCollapsedGroups.
      }
    }

    function groupCollapseKey(mode, groupId) {
      return `${mode}:${groupId}`;
    }

    function toggleCollapsedGroup(collapsed, mode, groupId) {
      const key = groupCollapseKey(mode, groupId);
      const next = { ...(collapsed ?? {}) };
      if (next[key] === true) delete next[key];
      else next[key] = true;
      return next;
    }

    function boardGroupId(row, mode, repos) {
      if (mode === 'state') return row.state;
      if (mode === 'source') return row.source?.kind === 'github' ? 'github' : 'session';
      if (row.source?.kind === 'github' && typeof row.source.repoId === 'string' && row.source.repoId.length > 0) {
        return row.source.repoId;
      }
      const repo = (Array.isArray(repos) ? repos : []).find((entry) => taskInProject(row.task, entry));
      return repo?.id ?? 'unassigned';
    }

    /**
     * Group the already filtered, newest-first board rows. Status and source
     * keep a stable group list; repository groups only appear when they have
     * a visible row, and unmapped sessions collect under `unassigned` last.
     */
    function groupBoardTasks(rows, mode, { repos = [] } = {}) {
      if (mode !== 'repo' && mode !== 'source' && mode !== 'state') return null;
      const list = Array.isArray(rows) ? rows : [];
      const buckets = new Map();
      for (const row of list) {
        const id = boardGroupId(row, mode, repos);
        let bucket = buckets.get(id);
        if (bucket === undefined) {
          bucket = { id, kind: mode, rows: [] };
          buckets.set(id, bucket);
        }
        bucket.rows.push(row);
      }
      let ids;
      if (mode === 'state') ids = [...STATE_ORDER];
      else if (mode === 'source') ids = ['github', 'session'];
      else {
        ids = [...buckets.keys()].sort((left, right) => {
          if (left === 'unassigned') return 1;
          if (right === 'unassigned') return -1;
          return left.localeCompare(right);
        });
      }
      return {
        mode,
        groups: ids.map((id) => {
          const bucket = buckets.get(id);
          return {
            id,
            kind: mode,
            rows: bucket === undefined ? [] : bucket.rows,
            count: bucket === undefined ? 0 : bucket.rows.length,
          };
        }),
      };
    }

    function groupLabel(group, t) {
      if (group.kind === 'state') return t('column.' + group.id);
      if (group.kind === 'source') return t('group.source.' + group.id);
      return group.id === 'unassigned' ? t('group.noRepo') : group.id;
    }

    function visibleRepos(repos, selectedIds) {
      const list = Array.isArray(repos) ? repos : [];
      if (selectedIds === null || selectedIds === undefined) return list;
      const selected = new Set(selectedIds);
      return list.filter((repo) => selected.has(repo.id));
    }

    function repoMatchesSearch(repo, term) {
      const needle = String(term ?? '').trim().toLowerCase();
      if (needle.length === 0) return true;
      return [repo.id, repo.name, repo.path].some((value) => String(value ?? '').toLowerCase().includes(needle));
    }

    function selectionLabel(selectedIds, repos, t) {
      const list = Array.isArray(repos) ? repos : [];
      if (selectedIds === null || selectedIds === undefined) return t('project.all');
      if (selectedIds.size === list.length && list.length > 0) return t('project.all');
      return t('project.selectedCount', { count: selectedIds.size });
    }

    function toggleRepoSelection(selectedIds, repos, repoId) {
      const list = Array.isArray(repos) ? repos : [];
      if (selectedIds === null || selectedIds === undefined) {
        return new Set(list.filter((repo) => repo.id !== repoId).map((repo) => repo.id));
      }
      const next = new Set(selectedIds);
      if (next.has(repoId)) next.delete(repoId);
      else next.add(repoId);
      return next;
    }

    function pickerSelection(selectedIds, repos) {
      const list = Array.isArray(repos) ? repos : [];
      const open = selectedIds === null || selectedIds === undefined;
      const selectedCount = open ? list.length : selectedIds.size;
      const all = open || (list.length > 0 && selectedCount === list.length);
      return { all, partial: selectedCount > 0 && !all, selectedCount };
    }

    const PICKER_POPOVER_WIDTH = 380;
    const PICKER_POPOVER_GUTTER = 16;

    function pickerPopoverWidth(viewportWidth) {
      return Math.min(PICKER_POPOVER_WIDTH, Math.max(0, viewportWidth - PICKER_POPOVER_GUTTER * 2));
    }

    // The popover is right-aligned to its trigger. Keep it inside the viewport
    // gutters when the trigger's right edge sits too close to the left edge
    // (for example when the app bar wraps at a narrow width).
    function clampPickerPopoverLeft(triggerRight, width, viewportWidth, gutter = PICKER_POPOVER_GUTTER) {
      const unclamped = triggerRight - width;
      const maxLeft = Math.max(gutter, viewportWidth - gutter - width);
      return Math.min(Math.max(unclamped, gutter), maxLeft);
    }

    function connectionTone(status) {
      return status === 'connected' ? 'ok' : status === 'error' ? 'error' : status === 'loading' || status === 'checking' ? 'busy' : 'muted';
    }

    function mergeTask(current, patch) {
      if (current === null || typeof current !== 'object') return null;
      if (patch === null || typeof patch !== 'object') return current;
      return { ...current, ...patch, sessionId: current.sessionId };
    }

    function mergeRefresh(current, list) {
      const byId = new Map((Array.isArray(current) ? current : []).map((task) => [task.sessionId, task]));
      return (Array.isArray(list) ? list : []).map((next) => {
        const existing = byId.get(next.sessionId);
        if (existing === undefined) return next;
        const existingSeq = existing.freshness?.lastEventSeq ?? -1;
        const nextSeq = next.freshness?.lastEventSeq ?? -1;
        return existingSeq >= nextSeq ? existing : next;
      });
    }

    function applyServerEvent(tasks, event) {
      const list = Array.isArray(tasks) ? tasks : [];
      if (event === null || typeof event !== 'object') return list;
      switch (event.type) {
        case 'snapshot':
          return Array.isArray(event.tasks) ? event.tasks.slice() : list;
        case 'upsert': {
          const task = event.task;
          if (task === null || typeof task !== 'object' || typeof task.sessionId !== 'string') return list;
          const index = list.findIndex((item) => item.sessionId === task.sessionId);
          if (index < 0) return [...list, task];
          const next = list.slice();
          next[index] = mergeTask(list[index], task);
          return next;
        }
        case 'patch': {
          const index = list.findIndex((item) => item.sessionId === event.sessionId);
          if (index < 0) return list;
          const next = list.slice();
          next[index] = mergeTask(list[index], event.patch);
          return next;
        }
        case 'summary': {
          const index = list.findIndex((item) => item.sessionId === event.sessionId);
          if (index < 0) return list;
          const next = list.slice();
          next[index] = {
            ...list[index],
            semanticSummary: Object.hasOwn(event, 'semanticSummary') ? event.semanticSummary : list[index].semanticSummary,
            summaryStatus: typeof event.summaryStatus === 'string' ? event.summaryStatus : list[index].summaryStatus,
          };
          return next;
        }
        case 'remove':
          return list.filter((item) => item.sessionId !== event.sessionId);
        default:
          return list;
      }
    }

    function copyText(task, t) {
      const summary = summaryView(task, t);
      const todo = todoSummary(task, t);
      const jobs = jobSummary(task, t);
      const lines = [
        `${task.title}`,
        `${t('state.' + stateKey(task.state))} · ${reasonText(task, t)}`,
        `${t('meta.project')}: ${task.projectPath || t('meta.unknown')}`,
        `${t('meta.agent')}: ${task.agentId || t('meta.unknown')}`,
        `${t('todo.label')}: ${todo.label}`,
        `${t('job.label')}: ${jobs.label}`,
        `${t('deterministic.label')}: ${task.deterministicSummary}`,
      ];
      if (summary.current !== null) {
        const value = summary.current;
        lines.push('', `${t('summary.label')} · ${summary.statusLabel}`);
        lines.push(value.headline);
        lines.push(value.progress);
        if (value.currentAction) lines.push(`${t('summary.currentAction')}: ${value.currentAction}`);
        if (value.risk) lines.push(`${t('summary.risk')}: ${value.risk}`);
        if (value.nextStep) lines.push(`${t('summary.nextStep')}: ${value.nextStep}`);
      } else {
        lines.push('', `${t('summary.label')}: ${summary.emptyText}`);
      }
      return clip(lines.join('\n'), 4000);
    }

    async function copyToClipboard(text) {
      if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return;
      }
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') throw new Error('clipboard unavailable');
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy failed');
    }

    function createClientApi(fetchImpl = globalThis.fetch) {
      async function request(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
        if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
        try {
          const response = await fetchImpl(url, {
            ...options,
            credentials: 'same-origin',
            cache: 'no-store',
            signal: controller.signal,
          });
          let value = null;
          try {
            value = await response.json();
          } catch {
            value = null;
          }
          if (!response.ok) {
            const failure = new Error(`http ${response.status}`);
            failure.status = response.status;
            failure.code = value !== null && typeof value === 'object' && value.error !== undefined
              ? value.error.code ?? null
              : null;
            throw failure;
          }
          if (value === null || typeof value !== 'object') throw new Error('invalid payload');
          return value;
        } finally {
          clearTimeout(timer);
        }
      }
      return {
        async refresh() {
          const value = await request(STATE_ROUTE, { headers: { accept: 'application/json' } });
          if (value.ok !== true || !Array.isArray(value.tasks)) throw new Error('invalid state');
          return value.tasks;
        },
        async requestSummary(sessionId) {
          return request(SUMMARY_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sessionId }),
          });
        },
        async watch() {
          const value = await request(WATCH_ROUTE, { headers: { accept: 'application/json' } });
          if (value.ok !== true || !Array.isArray(value.repos)) throw new Error('invalid watch state');
          return value;
        },
        async requestWatchRefresh(repoId) {
          const body = typeof repoId === 'string' && repoId.length > 0 ? { repoId } : {};
          return request(WATCH_REFRESH_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(body),
          });
        },
        async updateWatchRepo(payload) {
          return request(WATCH_REPOS_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(payload),
          });
        },
        async startWatchTask(payload) {
          return request(WATCH_START_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(payload),
          }, 20000);
        },
        async verifyWatch() {
          return request(WATCH_VERIFY_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: '{}',
          }, 60000);
        },
        async watchSettings() {
          return request(WATCH_SETTINGS_ROUTE, { headers: { accept: 'application/json' } });
        },
        async saveWatchSettings(payload) {
          return request(WATCH_SETTINGS_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(payload),
          });
        },
      };
    }

    function Glyph({ name, size = 14, className }) {
      const common = {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false, className,
      };
      switch (name) {
        case 'refresh': return el('svg', common, el('path', { d: 'M20 11a8 8 0 1 0-2.3 6.7' }), el('path', { d: 'M20 4v7h-7' }));
        case 'search': return el('svg', common, el('circle', { cx: 11, cy: 11, r: 7 }), el('path', { d: 'm20 20-3.5-3.5' }));
        case 'close': return el('svg', common, el('path', { d: 'M6 6l12 12M18 6 6 18' }));
        case 'open': return el('svg', common, el('path', { d: 'M14 4h6v6' }), el('path', { d: 'M20 4 11 13' }), el('path', { d: 'M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4' }));
        case 'copy': return el('svg', common, el('rect', { x: 8, y: 8, width: 11, height: 12, rx: 2 }), el('path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2' }));
        case 'chevron': return el('svg', common, el('path', { d: 'm9 6 6 6-6 6' }));
        case 'alert': return el('svg', common, el('path', { d: 'M12 3 2.5 20h19L12 3Z' }), el('path', { d: 'M12 9v5' }), el('path', { d: 'M12 17h.01' }));
        case 'clock': return el('svg', common, el('circle', { cx: 12, cy: 12, r: 8 }), el('path', { d: 'M12 8v4l3 2' }));
        case 'check': return el('svg', common, el('path', { d: 'm5 12 4.5 4.5L19 7' }));
        case 'spinner': return el('svg', { ...common, className: 'tb-spin' }, el('circle', { cx: 12, cy: 12, r: 8, opacity: 0.25 }), el('path', { d: 'M20 12a8 8 0 0 0-8-8' }));
        case 'columns': return el('svg', common, el('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }), el('path', { d: 'M9 4v16M15 4v16' }));
        case 'group': return el('svg', common, el('rect', { x: 3, y: 5, width: 8, height: 5, rx: 1.5 }), el('rect', { x: 13, y: 5, width: 8, height: 5, rx: 1.5 }), el('rect', { x: 3, y: 14, width: 18, height: 5, rx: 1.5 }));
        case 'list': return el('svg', common, el('path', { d: 'M8 6h12M8 12h12M8 18h12' }), el('path', { d: 'M4 6h.01M4 12h.01M4 18h.01' }));
        case 'repo': return el('svg', common, el('path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z' }), el('path', { d: 'M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z' }));
        case 'issue': return el('svg', common, el('circle', { cx: 12, cy: 12, r: 8 }), el('circle', { cx: 12, cy: 12, r: 2.4, fill: 'currentColor', stroke: 'none' }));
        case 'pr': return el('svg', common, el('circle', { cx: 6.5, cy: 6, r: 2.2 }), el('circle', { cx: 6.5, cy: 18, r: 2.2 }), el('circle', { cx: 17.5, cy: 18, r: 2.2 }), el('path', { d: 'M6.5 8.2v7.6M17.5 15.8V9a2 2 0 0 0-2-2h-4' }), el('path', { d: 'm13.5 4-2 3 2 3' }));
        case 'filter': return el('svg', common, el('path', { d: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z' }));
        case 'plus': return el('svg', common, el('path', { d: 'M12 5v14M5 12h14' }));
        case 'chevronDown': return el('svg', common, el('path', { d: 'm6 9 6 6 6-6' }));
        case 'external': return el('svg', common, el('path', { d: 'M14 4h6v6' }), el('path', { d: 'M20 4 11 13' }), el('path', { d: 'M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4' }));
        case 'start': return el('svg', common, el('path', { d: 'M8 5.5v13l11-6.5-11-6.5Z' }));
        case 'merge': return el('svg', common, el('circle', { cx: 7, cy: 6, r: 2.2 }), el('circle', { cx: 7, cy: 18, r: 2.2 }), el('circle', { cx: 17, cy: 12, r: 2.2 }), el('path', { d: 'M7 8.2v7.6M9.2 18H11a4 4 0 0 0 4-4v-.2' }));
        case 'warning': return el('svg', common, el('circle', { cx: 12, cy: 12, r: 8 }), el('path', { d: 'M12 7.5v5M12 16h.01' }));
        case 'settings': return el('svg', common, el('circle', { cx: 12, cy: 12, r: 3 }), el('path', { d: 'M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.86 2.86-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21h-4v-.05a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-2.86-2.86.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3v-4h.05a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.86-2.86.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3h4v.05a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.86 2.86-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.55 1H21v4h-.05a1.7 1.7 0 0 0-1.55 1Z' }));
        case 'more': return el('svg', common, el('circle', { cx: 5, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }), el('circle', { cx: 12, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }), el('circle', { cx: 19, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }));
        default: return el('svg', common);
      }
    }

    function StateIcon({ state, size = 14, className }) {
      const common = {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false, className, 'data-state-icon': state,
      };
      const ring = el('circle', { cx: 10, cy: 10, r: 7.1, opacity: 0.3 });
      switch (state) {
        case 'running':
          return el('svg', common, ring, el('path', {
            d: 'M8.2 7.05 13.25 10 8.2 12.95Z',
            fill: 'currentColor', stroke: 'currentColor', strokeWidth: 1.05,
          }));
        case 'attention':
          return el('svg', common, ring,
            el('path', { d: 'M10 5.9v4.65', strokeWidth: 1.9, opacity: 0.9 }),
            el('circle', { cx: 10, cy: 13.7, r: 0.95, fill: 'currentColor', stroke: 'none' }));
        case 'background':
          return el('svg', common, ring,
            el('path', { d: 'M10 5.25v4.95l3.1 1.9', strokeWidth: 1.7 }),
            el('circle', { cx: 10, cy: 10, r: 1.05, fill: 'currentColor', stroke: 'none' }));
        case 'continuable':
          return el('svg', common, ring, el('path', { d: 'm6.1 10.2 2.65 2.65 5.2-5.55', strokeWidth: 1.8 }));
        case 'ended':
          return el('svg', common, ring, el('rect', {
            x: 6.45, y: 6.45, width: 7.1, height: 7.1, rx: 1.7,
            fill: 'currentColor', stroke: 'none',
          }));
        default:
          return el('svg', common, ring);
      }
    }

    function TodoStatusIcon({ status, size = 12, className }) {
      const common = {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false, className, 'data-todo-icon': status,
      };
      const ring = el('circle', { cx: 10, cy: 10, r: 7.1, opacity: 0.4 });
      if (status === 'completed') {
        return el('svg', common, ring, el('path', { d: 'm6.2 10.1 2.55 2.55 5.1-5.4', strokeWidth: 1.8 }));
      }
      if (status === 'in_progress') {
        return el('svg', common, ring, el('path', {
          d: 'M10 3.2a6.8 6.8 0 0 1 0 13.6V3.2Z',
          fill: 'currentColor', stroke: 'none', opacity: 0.9,
        }));
      }
      return el('svg', common, ring);
    }

    function TaskDashboardIcon({ size = 18, active }) {
      return el('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: active === true ? 2 : 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
      },
        el('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2.5 }),
        el('path', { d: 'M9 4v16M15 4v16' }),
        el('path', { d: 'M5.2 8h1.6M11.2 8h1.6M17.2 8h1.6' }),
      );
    }

    function StateBadge({ task, t }) {
      const state = stateKey(task.state);
      return el('span', {
        className: 'tb-stateBadge', 'data-state': state,
        'aria-label': t('card.stateAria', { state: stateLabel(state, t) }),
        title: stateLabel(state, t),
      },
        el(StateIcon, { state, size: 12, className: 'tb-stateGlyph' }),
        el('span', null, stateLabel(state, t)),
      );
    }

    function SummaryBlock({ task, t, busy, onRequest }) {
      const view = summaryView(task, t);
      const current = view.current;
      const updated = current === null ? '' : formatAge(current.generatedAt, Date.now(), t);
      return el('section', { className: 'tb-summary', 'data-tone': view.tone },
        el('header', { className: 'tb-summaryHead' },
          el('span', { className: 'tb-summaryLabel' }, t('summary.label')),
          el('span', {
            className: 'tb-summaryBadge', 'data-tone': view.tone,
            'aria-label': t('summary.badgeAria', { status: view.statusLabel }),
          }, view.busy ? el(Glyph, { name: 'spinner', size: 12 }) : null, view.statusLabel),
        ),
        updated.length > 0 && view.status !== 'idle'
          ? el('span', { className: 'tb-summaryUpdated' }, t('summary.updatedAt', { time: updated }))
          : null,
        view.showSummary ? el('div', { className: 'tb-summaryBody' },
          el('p', { className: 'tb-summaryHeadline', title: current.headline }, current.headline),
          el('p', { className: 'tb-summaryProgress', title: current.progress }, current.progress),
        ) : el('p', { className: 'tb-summaryEmpty' }, view.emptyText),
        view.hint.length > 0 ? el('p', { className: 'tb-summaryHint' }, view.hint) : null,
        view.stale ? el('p', { className: 'tb-summaryHint' }, t('summary.staleHint', { seq: view.current.basedOnEventSeq })) : null,
        view.canRequest ? el('button', {
          type: 'button', className: 'tb-button tb-buttonSmall',
          disabled: busy === true,
          onClick: (event) => { event.stopPropagation(); onRequest(); },
          'aria-label': t('card.regenerateAria', { title: task.title }),
        }, el(Glyph, { name: 'refresh', size: 12 }), view.requestLabel) : null,
      );
    }

    function JobRows({ task, t }) {
      const jobs = jobSummary(task, t);
      if (jobs.jobs.length === 0) return null;
      return el('ul', { className: 'tb-jobList', 'aria-label': t('job.listAria') },
        jobs.jobs.slice(0, 6).map((job) => {
          const incomplete = job.settled !== true;
          return el('li', { key: job.id, className: 'tb-jobRow', 'data-status': job.status },
            el('span', { className: 'tb-jobDot', 'aria-hidden': true }),
            el('span', { className: 'tb-jobName', title: job.label || job.kind }, job.label || job.kind),
            el('span', { className: 'tb-jobStatus' }, jobStatusLabel(job, t)),
            incomplete && task.activeTurn !== true
              ? el('span', { className: 'tb-jobIncomplete' }, t('job.incomplete'))
              : null,
          );
        }),
      );
    }

    function TodoRows({ task, t }) {
      const todos = todoSummary(task, t);
      if (todos.todos.length === 0) return null;
      return el('ul', { className: 'tb-todoList', 'aria-label': t('todo.listAria') },
        todos.todos.slice(0, 20).map((todo, index) => el('li', {
          key: `${index}:${todo.content}`,
          className: 'tb-todoRow',
          'data-status': todo.status,
        },
          el('span', { className: 'tb-todoGlyph', 'aria-hidden': true },
            el(TodoStatusIcon, { status: todo.status, size: 12 })),
          el('span', { title: todo.content }, todo.content),
        )),
      );
    }

    function Freshness({ task, t }) {
      const badges = [];
      if (task.freshness?.historyIncomplete === true) badges.push(el('span', { key: 'incomplete', className: 'tb-freshness', 'data-tone': 'warn' }, t('freshness.incomplete')));
      if (task.freshness?.stale === true) badges.push(el('span', { key: 'stale', className: 'tb-freshness', 'data-tone': 'muted' }, t('freshness.stale')));
      if (task.live === false) badges.push(el('span', { key: 'restored', className: 'tb-freshness', 'data-tone': 'muted' }, t('freshness.restored')));
      if (badges.length === 0) return null;
      return el('div', { className: 'tb-freshnessRow' }, badges);
    }

    function TaskCard({ task, t, expanded, busy, onToggle, onOpen, onCopy, onRequest, onRefresh }) {
      const summary = summaryView(task, t);
      const todo = todoSummary(task, t);
      const jobs = jobSummary(task, t);
      const state = stateKey(task.state);
      const hasDetails = hasCardDetails(task);
      const detailId = `tb-detail-${String(task.sessionId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const currentTool = task.currentTool?.name
        ?? (task.lastTool?.name
          ? t('tool.last', { tool: task.lastTool.name, status: task.lastTool.ok === true ? t('tool.ok') : t('tool.failed') })
          : t('tool.none'));
      return el('article', {
        className: 'tb-card', 'data-state': state,
        'aria-label': t('card.aria', { title: task.title, state: stateLabel(state, t) }),
      },
        el('header', { className: 'tb-cardHead' },
          el('button', {
            type: 'button', className: 'tb-title', title: task.title,
            onClick: onOpen, 'aria-label': t('card.openAria', { title: task.title }),
          }, task.title),
          el(StateBadge, { task, t }),
        ),
        el('p', { className: 'tb-reason' }, reasonText(task, t)),
        el('div', { className: 'tb-meta' },
          el('span', { className: 'tb-metaPath', title: task.projectPath || t('meta.unknown') },
            t('meta.project'), ' ', task.projectPath || t('meta.unknown')),
          el('span', null, t('meta.agent'), ' ', task.agentId || t('meta.unknown')),
          task.turn !== null ? el('span', null, t('meta.turn'), ' ', task.turn,
            task.step !== null ? ` · ${t('meta.step')} ${task.step}` : '') : null,
        ),
        el('div', { className: 'tb-facts' },
          el('span', { className: 'tb-fact', title: todo.inProgress ?? undefined },
            el('span', { className: 'tb-factKey' }, t('todo.label')),
            ' ',
            el('span', null, todo.label),
          ),
          el('span', { className: 'tb-fact', title: jobs.label },
            el('span', { className: 'tb-factKey' }, t('job.label')),
            ' ',
            el('span', null, jobs.label),
          ),
          el('span', { className: 'tb-fact', title: currentTool },
            el('span', { className: 'tb-factKey' }, task.currentTool?.name ? '▶' : '·'),
            ' ',
            el('span', { className: 'tb-factTool' }, currentTool),
          ),
        ),
        todo.inProgress !== null
          ? el('p', { className: 'tb-inProgress', title: todo.inProgress },
            t('todo.inProgress', { content: todo.inProgress }))
          : null,
        el(SummaryBlock, { task, t, busy, onRequest }),
        el('p', { className: 'tb-deterministic' },
          el('span', { className: 'tb-factKey' }, t('deterministic.label')),
          ' ',
          el('span', { title: task.deterministicSummary }, task.deterministicSummary),
        ),
        el('div', { className: 'tb-cardMeta' },
          el('span', { title: formatClock(task.startedAt) }, t('meta.started'), ' ', formatAge(task.startedAt, Date.now(), t)),
          el('span', { title: formatClock(task.lastActiveAt) }, t('meta.active'), ' ', formatAge(task.lastActiveAt, Date.now(), t)),
        ),
        el(Freshness, { task, t }),
        el('div', { className: 'tb-cardActions' },
          el('button', { type: 'button', className: 'tb-button', onClick: onOpen, 'aria-label': t('card.openAria', { title: task.title }) },
            el(Glyph, { name: 'open', size: 13 }), t('action.openSession')),
          el('button', { type: 'button', className: 'tb-button', onClick: onCopy, 'aria-label': t('card.copyAria', { title: task.title }) },
            el(Glyph, { name: 'copy', size: 13 }), t('action.copySummary')),
          el('button', { type: 'button', className: 'tb-iconButton', onClick: onRefresh, title: t('action.refresh'), 'aria-label': t('card.refreshAria') },
            el(Glyph, { name: 'refresh', size: 13 })),
          hasDetails ? el('button', {
            type: 'button', className: 'tb-iconButton', onClick: onToggle,
            'aria-expanded': expanded === true, 'aria-controls': detailId,
            title: expanded === true ? t('action.collapse') : t('action.expand'),
            'aria-label': t('card.expandAria', { title: task.title }),
          }, el(Glyph, { name: 'chevron', size: 13, className: expanded === true ? 'tb-chevronOpen' : undefined })) : null,
        ),
        hasDetails ? el('div', {
          className: 'tb-detail', id: detailId, hidden: expanded !== true,
        },
          summary.current !== null ? el('dl', { className: 'tb-detailGrid' },
            el('dt', null, t('summary.currentAction')),
            el('dd', null, summary.current.currentAction),
            el('dt', null, t('summary.risk')),
            el('dd', { 'data-risk': summary.current.risk ? 'yes' : 'no' },
              summary.current.risk || t('summary.riskNone')),
            el('dt', null, t('summary.nextStep')),
            el('dd', null, summary.current.nextStep || t('summary.nextNone')),
            el('dt', null, t('summary.confidence')),
            el('dd', null, t('summary.confidence.' + (summary.current.confidence || 'low'))),
            el('dt', null, t('summary.generatedAt')),
            el('dd', null, `${formatAge(summary.current.generatedAt, Date.now(), t)} · ${t('summary.basedOn', { seq: summary.current.basedOnEventSeq })}`),
          ) : null,
          el(JobRows, { task, t }),
          el(TodoRows, { task, t }),
        ) : null,
      );
    }

    function reviewInitials(login) {
      return Array.from(String(login ?? '')).slice(0, 2).join('').toUpperCase() || '?';
    }

    function failureCategory(code) {
      switch (code) {
        case 'host-disconnected':
        case 'path-missing':
          return 'host-disconnected';
        case 'no-remote':
        case 'remote-mismatch':
          return 'no-remote';
        case 'repo-not-found':
        case 'not-found':
          return 'repo-not-found';
        case 'gh-permission':
        case 'forbidden':
          return 'gh-permission';
        case 'gh-auth':
          return 'gh-auth';
        case 'gh-not-found':
        case 'gh-missing':
          return 'gh-missing';
        case 'timeout':
          return 'timeout';
        case 'rate-limited':
          return 'rate-limited';
        default:
          return 'unknown';
      }
    }

    function failureLabel(code, t) {
      return t('watch.failure.category.' + failureCategory(code));
    }

    function failureDetail(failure, t) {
      const category = failure.category ?? failureCategory(failure.error);
      const name = failure.repoName ?? failure.repoId;
      return {
        category,
        name,
        reason: t('watch.failure.category.' + category),
        next: t('watch.failure.next.' + category),
      };
    }

    const DIALOG_FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]';

    function trapDialogTab(event) {
      const root = event.currentTarget;
      if (root === null || root === undefined || typeof root.querySelectorAll !== 'function') return;
      const focusable = Array.from(root.querySelectorAll(DIALOG_FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = typeof document === 'undefined' ? event.target : document.activeElement;
      if (event.shiftKey === true) {
        if (active !== first && active !== root) return;
        event.preventDefault();
        last.focus?.();
        return;
      }
      if (active !== last) return;
      event.preventDefault();
      first.focus?.();
    }

    function WatchSettingsPanel({ settings, t, onClose, onSave }) {
      const [draft, setDraft] = useState(() => createSettingsDraft(settings));
      const inputRef = useRef(null);
      const flags = settingsFlags(draft);
      const dispatch = (action) => { setDraft((current) => settingsReducer(current, action)); };
      const effectiveRoot = settings?.effectiveProjectRoot ?? '';
      const defaultRoot = settings?.defaultProjectRoot ?? '';

      useEffect(() => {
        const target = inputRef.current;
        try {
          target?.focus?.();
          target?.select?.();
        } catch {
          // Focus is best effort; the dialog is still reachable by Tab.
        }
      }, []);

      const save = async ({ create = false, reset = false } = {}) => {
        if (flags.busy) return;
        dispatch(reset ? { type: 'reset-start' } : { type: 'save-start' });
        let result = null;
        try {
          result = reset
            ? await onSave({ projectRoot: null })
            : await onSave({ projectRoot: draft.value.trim().length > 0 ? draft.value.trim() : null, create });
        } catch {
          result = null;
        }
        if (result?.ok === true) {
          dispatch({ type: 'save-ok', settings: result.settings });
          return;
        }
        dispatch({ type: 'save-fail', code: typeof result?.error === 'string' ? result.error : 'saveFailed' });
      };

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          return;
        }
        if (event.key === 'Tab') trapDialogTab(event);
      };

      return el('div', null,
        el('div', { className: 'tb-scrim', onClick: onClose, 'aria-hidden': true }),
        el('form', {
          className: 'tb-settingsDialog', role: 'dialog', 'aria-modal': 'true',
          'aria-labelledby': 'tb-settings-title', 'aria-describedby': 'tb-settings-desc',
          'data-panel': 'watch-settings',
          onSubmit: (event) => { event.preventDefault(); void save(); },
          onKeyDown,
        },
          el('header', { className: 'tb-settingsHead' },
            el('div', { className: 'tb-settingsHeading' },
              el('p', { className: 'tb-settingsEyebrow' }, t('module.watch')),
              el('h3', { id: 'tb-settings-title', className: 'tb-settingsTitle' }, t('settings.title')),
              el('p', { id: 'tb-settings-desc', className: 'tb-settingsIntro' }, t('settings.description'))),
            el('button', {
              type: 'button', className: 'tb-iconButton tb-settingsClose',
              'aria-label': t('settings.close'), title: t('settings.close'),
              onClick: onClose,
            }, el(Glyph, { name: 'close', size: 15 }))),
          el('div', { className: 'tb-settingsBody' },
            el('div', { className: 'tb-fieldGroup' },
              el('label', { className: 'tb-field' },
                el('span', { className: 'tb-fieldLabel' }, t('settings.projectRoot')),
                el('div', { className: 'tb-pathField' },
                  el(Glyph, { name: 'repo', size: 14 }),
                  el('input', {
                    ref: inputRef,
                    type: 'text', value: draft.value, placeholder: defaultRoot,
                    autoComplete: 'off', spellCheck: false,
                    'aria-invalid': draft.status === 'error' ? 'true' : undefined,
                    'aria-describedby': draft.status === 'error' ? 'tb-settings-error' : undefined,
                    onChange: (event) => dispatch({ type: 'edit', value: event.target.value }),
                  }),
                  draft.value.length > 0
                    ? el('button', {
                      type: 'button', className: 'tb-pathClear',
                      'aria-label': t('settings.clear'), title: t('settings.clear'),
                      onClick: () => dispatch({ type: 'edit', value: '' }),
                    }, el(Glyph, { name: 'close', size: 12 }))
                    : null)),
              el('div', { className: 'tb-pathMeta' },
                el('span', { className: 'tb-pathMetaLabel' }, t('settings.effective')),
                el('code', { className: 'tb-pathValue', 'data-settings-effective': effectiveRoot },
                  effectiveRoot.length > 0 ? effectiveRoot : t('meta.unknown')))),
            el('div', { className: 'tb-settingsHintRow' },
              el('p', { className: 'tb-dialogHint' }, t('settings.hint')),
              defaultRoot.length > 0 && draft.value !== defaultRoot
                ? el('button', {
                  type: 'button', className: 'tb-linkButton',
                  onClick: () => dispatch({ type: 'edit', value: defaultRoot }),
                }, t('settings.useDefault'))
                : null),
            defaultRoot.length === 0
              ? el('p', { className: 'tb-dialogError', role: 'alert' }, t('settings.defaultUnavailable'))
              : null,
            draft.status === 'error'
              ? el('div', { className: 'tb-settingsAlert', id: 'tb-settings-error', role: 'alert' },
                t(settingsErrorKey(draft.errorCode)),
                flags.canCreate
                  ? el('button', {
                    type: 'button', className: 'tb-button',
                    onClick: () => { void save({ create: true }); },
                  }, el(Glyph, { name: 'plus', size: 12 }), t('settings.create'))
                  : null)
              : null,
            draft.status === 'saved'
              ? el('p', { className: 'tb-settingsNote', role: 'status', 'aria-live': 'polite' },
                el(Glyph, { name: 'check', size: 12 }), t('settings.saved'))
              : null),
          el('footer', { className: 'tb-settingsFoot' },
            el('button', {
              type: 'button', className: 'tb-button tb-settingsReset', disabled: flags.busy,
              onClick: () => { void save({ reset: true }); },
            }, t('settings.reset')),
            el('span', { className: 'tb-settingsSpacer' }),
            el('button', { type: 'button', className: 'tb-button', onClick: onClose }, t('settings.cancel')),
            el('button', { type: 'submit', className: 'tb-button tb-buttonPrimary', disabled: !flags.canSave },
              flags.busy ? el(Glyph, { name: 'spinner', size: 12 }) : null, t('settings.save')))));
    }

    function startErrorMessageKey(code) {
      switch (code) {
        case 'path-missing': return 'watch.start.pathMissing';
        case 'project-root-missing': return 'watch.start.projectRootMissing';
        case 'clone-failed': return 'watch.start.cloneFailed';
        case 'checkout-conflict': return 'watch.start.checkoutConflict';
        case 'fetch-failed': return 'watch.start.fetchFailed';
        case 'worktree-failed': return 'watch.start.worktreeFailed';
        case 'worktree-conflict': return 'watch.start.worktreeConflict';
        default: return 'watch.start.failed';
      }
    }

    function FailureBanner({ failures, total, expanded, onToggleExpand, onRetry, onFocus, t }) {
      if (!Array.isArray(failures) || failures.length === 0) return null;
      const visible = expanded === true ? failures : failures.slice(0, 3);
      return el('div', { className: 'tb-banner tb-bannerRich', role: 'alert' },
        el(Glyph, { name: 'warning', size: 14 }),
        el('div', { className: 'tb-failures' },
          el('p', { className: 'tb-failureSummary' }, t('watch.failed', { failed: failures.length, total })),
          el('ul', { className: 'tb-failureList' },
            visible.map((failure) => {
              const detail = failureDetail(failure, t);
              return el('li', { key: failure.repoId, className: 'tb-failureRow' },
                el('span', { className: 'tb-failureText' },
                  el('button', {
                    type: 'button', className: 'tb-failureName',
                    title: t('watch.failure.focus', { repo: detail.name }),
                    onClick: () => onFocus(failure.repoId),
                  }, detail.name),
                  el('span', { className: 'tb-failureReason' },
                    ` ${t('watch.failure.failedSuffix')} · ${detail.reason}`)),
                el('span', { className: 'tb-failureNext' }, detail.next),
                detail.category === 'unknown' && typeof failure.detail === 'string' && failure.detail.length > 0
                  ? el('details', { className: 'tb-failureDetail' },
                    el('summary', null, t('watch.failure.raw')),
                    el('code', null, failure.detail))
                  : null,
                el('button', {
                  type: 'button', className: 'tb-button tb-buttonSmall',
                  title: t('watch.failure.retry', { repo: detail.name }),
                  'aria-label': t('watch.failure.retry', { repo: detail.name }),
                  onClick: () => onRetry(failure.repoId),
                }, el(Glyph, { name: 'refresh', size: 12 }), t('project.retry')));
            })),
          failures.length > 3
            ? el('button', {
              type: 'button', className: 'tb-failureToggle',
              onClick: onToggleExpand,
            }, expanded === true ? t('watch.failure.collapse') : t('watch.failure.viewAll', { count: failures.length }))
            : null));
    }

    function hostLabel(platform, t) {
      const known = platform === 'darwin' || platform === 'linux' ? platform : 'win32';
      return t('project.host.' + known);
    }

    function Chip({ tone = 'muted', icon = null, label, title, data = null }) {
      return el('span', {
        className: 'tb-chip', 'data-tone': tone, title, ...(data ?? {}),
      }, icon, el('span', { className: 'tb-chipLabel' }, label));
    }

    function IssueStateChip({ state, t }) {
      return Chip({
        tone: state === 'open' ? 'ok' : 'muted',
        icon: el(Glyph, { name: 'issue', size: 11 }),
        label: t('watch.issue.' + (state === 'closed' ? 'closed' : 'open')),
        data: { 'data-issue-state': state },
      });
    }

    function PrStateChip({ pr, t }) {
      if (pr === null || pr === undefined) {
        return el('span', { className: 'tb-muted' }, t('watch.pr.none'));
      }
      const value = pr.isDraft === true ? 'draft' : pr.state;
      const tones = { open: 'ok', merged: 'accent', closed: 'muted', draft: 'warn' };
      return Chip({
        tone: tones[value] ?? 'muted',
        icon: el(Glyph, { name: pr.state === 'merged' ? 'merge' : 'pr', size: 11 }),
        label: t('watch.pr.' + value),
        data: { 'data-pr-state': value },
      });
    }

    function ChecksChip({ checks, t }) {
      const value = checks?.status ?? 'none';
      const tones = { success: 'ok', failure: 'error', pending: 'busy', none: 'muted' };
      const label = t('watch.checks.' + value);
      const title = (checks?.total ?? 0) > 0
        ? `${label} · ${t('watch.checks.summary', { passing: checks.passing, total: checks.total })}`
        : label;
      return Chip({
        tone: tones[value] ?? 'muted',
        icon: value === 'pending' ? el(Glyph, { name: 'spinner', size: 11 }) : el(Glyph, { name: value === 'failure' ? 'alert' : 'check', size: 11 }),
        label,
        title,
        data: { 'data-checks': value },
      });
    }

    function MergeChip({ merge, t }) {
      const value = merge?.state ?? 'unknown';
      const tones = { ready: 'ok', conflict: 'error', blocked: 'error', draft: 'muted', behind: 'warn', checks: 'warn', unknown: 'muted' };
      return Chip({
        tone: tones[value] ?? 'muted',
        icon: el(Glyph, { name: 'merge', size: 11 }),
        label: t('watch.merge.' + value),
        data: { 'data-merge': value },
      });
    }

    function Reviewers({ reviewers, t }) {
      const list = Array.isArray(reviewers) ? reviewers : [];
      if (list.length === 0) return el('span', { className: 'tb-muted' }, t('watch.review.none'));
      const visible = list.slice(0, 3);
      return el('span', { className: 'tb-reviewers' },
        visible.map((reviewer) => el('span', {
          key: reviewer.login,
          className: 'tb-reviewer',
          'data-state': reviewer.state,
          title: t('watch.reviewer.aria', {
            login: reviewer.login,
            state: t('watch.review.' + reviewer.state),
          }),
        }, reviewInitials(reviewer.login))),
        list.length > visible.length
          ? el('span', { key: 'more', className: 'tb-reviewer tb-reviewerMore' }, t('watch.reviewer.more', { count: list.length - visible.length }))
          : null);
    }

    function TaskStateChip({ task, t, onOpen }) {
      const state = taskStateValue(task);
      if (state === null) return el('span', { className: 'tb-muted' }, t('watch.task.none'));
      const content = [
        el(StateIcon, { key: 'glyph', state, size: 12 }),
        el('span', { key: 'label' }, t('state.' + state)),
      ];
      if (typeof onOpen === 'function') {
        return el('button', {
          type: 'button', className: 'tb-taskChip', 'data-state': state,
          title: t('watch.task.open', { session: task.sessionId }),
          onClick: onOpen,
        }, content);
      }
      return el('span', { className: 'tb-taskChip', 'data-state': state }, content);
    }

    function SourceBadge({ source, t }) {
      const github = source !== null && source !== undefined && source.kind === 'github';
      const label = github ? t('watch.source.github', { number: source.number }) : t('watch.source.session');
      return el('span', {
        className: 'tb-source', 'data-kind': github ? 'github' : 'session',
        'aria-label': t('board.sourceAria', { source: label }),
      },
        el(Glyph, { name: github ? (source.target === 'pr' ? 'pr' : 'issue') : 'columns', size: 11 }),
        el('span', null, label),
      );
    }

    function InvalidReposPanel({ invalid, onRemove, onClose, t }) {
      return el('section', { className: 'tb-invalidPanel', role: 'region', 'aria-label': t('watch.cleanup.title') },
        el('div', { className: 'tb-invalidHead' },
          el('h3', { className: 'tb-invalidTitle' }, t('watch.cleanup.title')),
          el('button', {
            type: 'button', className: 'tb-iconButton', 'aria-label': t('action.dismiss'),
            onClick: onClose,
          }, el(Glyph, { name: 'close', size: 12 }))),
        el('p', { className: 'tb-invalidHint' }, t('watch.cleanup.hint')),
        invalid.length === 0
          ? el('p', { className: 'tb-invalidEmpty' }, t('watch.cleanup.empty'))
          : el('ul', { className: 'tb-invalidList' },
            invalid.map((failure) => {
              const detail = failureDetail(failure, t);
              return el('li', { key: failure.repoId, className: 'tb-invalidRow' },
                el('span', { className: 'tb-invalidName', title: failure.repoId }, detail.name),
                el('span', { className: 'tb-failureReason' }, detail.reason),
                el('span', { className: 'tb-invalidNext' }, detail.next),
                el('button', {
                  type: 'button', className: 'tb-button tb-buttonSmall',
                  title: t('watch.cleanup.remove', { repo: detail.name }),
                  'aria-label': t('watch.cleanup.remove', { repo: detail.name }),
                  onClick: () => onRemove(failure.repoId),
                }, t('watch.cleanup.removeShort')));
            })));
    }

    function SkeletonRows({ columns, rows = 5, t, loadingLabel }) {
      return el('div', { className: 'tb-table tb-skeletonTable', role: 'status', 'aria-label': loadingLabel ?? t('watch.loading') },
        el('div', { className: 'tb-thead', role: 'row' },
          columns.map((column) => el('span', { key: column, className: 'tb-th', role: 'columnheader' }, column))),
        Array.from({ length: rows }, (_value, index) => el('div', { key: index, className: 'tb-trow tb-skeletonRow', role: 'row' },
          columns.map((column, cell) => el('span', { key: column, className: 'tb-td', role: 'cell' },
            el('span', { className: 'tb-skel', 'data-width': cell === 1 ? 'wide' : 'short' }))))),
      );
    }

    function ProjectPicker({ t, repos, selectedIds, platform, onToggle, onToggleAll, onAdd, onVerify }) {
      const [open, setOpen] = useState(false);
      const [search, setSearch] = useState('');
      const [popoverShift, setPopoverShift] = useState(0);
      const triggerRef = useRef(null);
      const list = (Array.isArray(repos) ? repos : []).filter((repo) => repoMatchesSearch(repo, search));
      const { all, partial, selectedCount } = pickerSelection(selectedIds, repos);

      const placePopover = useCallback(() => {
        const trigger = triggerRef.current;
        if (trigger === null || trigger === undefined || typeof window === 'undefined'
          || typeof window.innerWidth !== 'number') return;
        const rect = trigger.getBoundingClientRect();
        const width = pickerPopoverWidth(window.innerWidth);
        const left = clampPickerPopoverLeft(rect.right, width, window.innerWidth);
        const shift = left - (rect.right - width);
        setPopoverShift((current) => current === shift ? current : shift);
      }, []);

      useEffect(() => {
        if (!open || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
        placePopover();
        window.addEventListener('resize', placePopover);
        window.addEventListener('scroll', placePopover, true);
        return () => {
          window.removeEventListener('resize', placePopover);
          window.removeEventListener('scroll', placePopover, true);
        };
      }, [open, placePopover]);

      useEffect(() => {
        if (!open || typeof document === 'undefined') return undefined;
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          try {
            triggerRef.current?.focus?.();
          } catch {
            // Focus is best effort; the trigger stays reachable by Tab.
          }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
      }, [open]);

      const toggle = () => {
        if (!open) placePopover();
        setOpen(!open);
      };

      const checkMark = (checked, indeterminate) => el('span', {
        className: 'tb-check', 'data-checked': checked, 'data-indeterminate': indeterminate,
        'aria-hidden': true,
      },
        checked ? el(Glyph, { name: 'check', size: 11 })
          : indeterminate ? el('span', { className: 'tb-checkDash' }) : null);
      return el('div', { className: 'tb-picker' },
        el('button', {
          ref: triggerRef,
          type: 'button', className: 'tb-pickerButton', 'aria-haspopup': 'dialog',
          'aria-expanded': open, onClick: toggle,
        },
          el(Glyph, { name: 'repo', size: 13 }),
          el('span', { className: 'tb-pickerButtonLabel' }, selectionLabel(selectedIds, repos, t)),
          el(Glyph, { name: 'chevronDown', size: 12, className: 'tb-chevron' })),
        open ? el('div', null,
          el('div', { className: 'tb-scrim', onClick: () => setOpen(false), 'aria-hidden': true }),
          el('div', {
            className: 'tb-popover tb-pickerPop', role: 'dialog', 'aria-label': t('project.all'),
            style: popoverShift === 0 ? undefined : { right: -popoverShift },
          },
            el('div', { className: 'tb-popoverHead' },
              el('label', { className: 'tb-popoverSearch' },
                el(Glyph, { name: 'search', size: 13 }),
                el('input', {
                  type: 'search', value: search, placeholder: t('project.search'),
                  'aria-label': t('project.search'), autoFocus: true,
                  onChange: (event) => setSearch(event.target.value),
                }))),
            repos.length === 0 ? null : el('button', {
              type: 'button', className: 'tb-pickerRow tb-pickerAll',
              'data-selected': all, 'data-indeterminate': partial,
              'aria-pressed': all,
              onClick: () => onToggleAll(),
            },
              checkMark(all, partial),
              el('span', { className: 'tb-pickerName' }, t('project.all')),
              el('span', { className: 'tb-pickerMeta' },
                t('project.selectedOf', { selected: selectedCount, total: repos.length }))),
            el('div', { className: 'tb-pickerList', role: 'listbox', 'aria-multiselectable': 'true' },
              list.length === 0
                ? el('p', { className: 'tb-pickerEmpty' },
                  t(repos.length === 0 ? 'project.empty' : 'project.noMatch'))
                : list.map((repo) => {
                  const checked = selectedIds === null || selectedIds === undefined || selectedIds.has(repo.id);
                  const failed = repo.connection === 'error';
                  const loading = repo.connection === 'loading' || repo.connection === 'idle';
                  return el('button', {
                    key: repo.id, type: 'button', className: 'tb-pickerRow', role: 'option',
                    'aria-selected': checked, 'data-selected': checked, 'data-error': failed,
                    onClick: () => onToggle(repo.id),
                  },
                    checkMark(checked, false),
                    el('span', { className: 'tb-pickerText' },
                      el('span', { className: 'tb-pickerName', title: repo.id }, repo.name),
                      el('span', { className: 'tb-pickerPath', title: repo.path || '' },
                        `${hostLabel(platform, t)} · ${repo.path || t('project.githubOnly')}`)),
                    el('span', { className: 'tb-pickerStatus', 'data-tone': connectionTone(repo.connection) },
                      loading ? el(Glyph, { name: 'spinner', size: 11 }) : el('span', { className: 'tb-statusDot', 'aria-hidden': true }),
                      failed ? el('span', { className: 'tb-pickerError' }, failureLabel(repo.error, t)) : null));
                })),
            el('div', { className: 'tb-popoverFoot tb-popoverFootSpread' },
              el('button', {
                type: 'button', className: 'tb-button',
                onClick: () => { setOpen(false); onVerify?.(); },
              }, el(Glyph, { name: 'warning', size: 12 }), t('watch.cleanup.action')),
              el('button', { type: 'button', className: 'tb-button tb-buttonPrimary', onClick: onAdd },
                el(Glyph, { name: 'plus', size: 12 }), t('project.add')))))
          : null);
    }

    function FiltersPanel({ tab, filters, onChange, onClear, onClose, t }) {
      const field = (label, child) => el('label', { className: 'tb-field' },
        el('span', { className: 'tb-fieldLabel' }, label), child);
      const searchInput = (key, label) => field(label,
        el('input', {
          type: 'search', value: filters[key] ?? '', placeholder: t('watch.filter.any'),
          'aria-label': label,
          onChange: (event) => onChange({ ...filters, [key]: event.target.value }),
        }));
      const select = (key, label, options) => field(label,
        el('select', {
          value: filters[key], 'aria-label': label,
          onChange: (event) => onChange({ ...filters, [key]: event.target.value }),
        }, options.map((option) => el('option', { key: option, value: option }, t('watch.filter.' + key + '.' + option)))));
      return el('div', { className: 'tb-popover tb-filtersPop', role: 'dialog', 'aria-label': t('watch.filter.aria') },
        el('div', { className: 'tb-popoverHead' },
          el('h3', { className: 'tb-popoverTitle' }, t(tab === 'prs' ? 'watch.filters.prsTitle' : 'watch.filters.issuesTitle')),
          el('button', {
            type: 'button', className: 'tb-iconButton tb-popoverClose',
            'aria-label': t('action.dismiss'), onClick: onClose,
          }, el(Glyph, { name: 'close', size: 12 }))),
        tab === 'prs' ? el('div', { className: 'tb-filterGrid' },
          select('status', t('watch.filter.status'), ['open', 'merged', 'closed', 'all']),
          select('show', t('watch.filter.show'), ['everyone', 'review', 'authored']),
          field(t('watch.filter.draftOnly'),
            el('button', {
              type: 'button', className: 'tb-toggle', 'data-active': filters.draftOnly === true,
              'aria-pressed': filters.draftOnly === true,
              onClick: () => onChange({ ...filters, draftOnly: filters.draftOnly !== true }),
            }, el('span', { className: 'tb-toggleTrack', 'aria-hidden': true }, el('span', { className: 'tb-toggleThumb' })),
            t(filters.draftOnly === true ? 'watch.autoClaim.on' : 'watch.autoClaim.off'))),
          searchInput('author', t('watch.filter.author')),
          searchInput('label', t('watch.filter.label')),
          searchInput('review', t('watch.filter.review')),
          searchInput('assignee', t('watch.filter.assignee')))
          : el('div', { className: 'tb-filterGrid' },
            select('state', t('watch.filter.state'), ['open', 'closed', 'any']),
            field(t('watch.filter.preset'),
              el('div', { className: 'tb-segmented' },
                el('button', {
                  type: 'button', className: 'tb-segment', 'data-active': filters.preset === 'open',
                  'aria-pressed': filters.preset === 'open',
                  onClick: () => onChange({ ...filters, preset: filters.preset === 'open' ? 'none' : 'open' }),
                }, t('watch.filter.preset.open')),
                el('button', {
                  type: 'button', className: 'tb-segment', 'data-active': filters.preset === 'assigned',
                  'aria-pressed': filters.preset === 'assigned',
                  onClick: () => onChange({ ...filters, preset: filters.preset === 'assigned' ? 'none' : 'assigned' }),
                }, t('watch.filter.preset.assigned')))),
            searchInput('author', t('watch.filter.author')),
            searchInput('label', t('watch.filter.label')),
            searchInput('assignee', t('watch.filter.assignee'))),
        el('div', { className: 'tb-popoverFoot tb-popoverFootSpread' },
          el('button', { type: 'button', className: 'tb-button', onClick: onClear }, t('watch.filter.clear')),
          el('button', { type: 'button', className: 'tb-button tb-buttonPrimary', onClick: onClose }, t('watch.filter.close'))));
    }

    function AddRepoDialog({ t, onClose, onAdd }) {
      const [repo, setRepo] = useState('');
      const [path, setPath] = useState('');
      const [autoClaim, setAutoClaim] = useState(false);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const messageFor = (code) => {
        const key = code === 'invalid-repo' ? 'watch.add.invalidRepo'
          : code === 'already-watched' ? 'watch.add.duplicate'
            : code === 'too-many-repos' ? 'watch.add.tooMany'
              : code === 'path-missing' ? 'watch.add.pathMissing'
                : code === 'persist-failed' ? 'watch.add.persistFailed' : 'watch.add.failed';
        return t(key);
      };
      const submit = async (event) => {
        event.preventDefault();
        const value = repo.trim();
        if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)) {
          setError(t('watch.add.invalidRepo'));
          return;
        }
        setBusy(true);
        setError('');
        const result = await onAdd({ repo: value, path: path.trim(), autoClaim });
        if (result !== null && result !== undefined && result.ok === true) onClose();
        else setError(messageFor(result?.error));
        setBusy(false);
      };
      return el('div', null,
        el('div', { className: 'tb-scrim', onClick: onClose, 'aria-hidden': true }),
        el('form', { className: 'tb-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('project.addTitle'), onSubmit: submit },
          el('h3', { className: 'tb-dialogTitle' }, t('project.addTitle')),
          el('label', { className: 'tb-field' },
            el('span', { className: 'tb-fieldLabel' }, t('project.repo')),
            el('input', {
              type: 'text', value: repo, placeholder: t('project.repoPlaceholder'), required: true,
              onChange: (event) => setRepo(event.target.value),
            })),
          el('label', { className: 'tb-field' },
            el('span', { className: 'tb-fieldLabel' }, t('project.path')),
            el('input', {
              type: 'text', value: path, placeholder: t('project.pathPlaceholder'),
              onChange: (event) => setPath(event.target.value),
            })),
          el('p', { className: 'tb-dialogHint' }, t('project.pathHint')),
          el('label', { className: 'tb-checkField' },
            el('input', {
              type: 'checkbox', checked: autoClaim,
              onChange: (event) => setAutoClaim(event.target.checked),
            }),
            el('span', null, t('project.autoClaim'))),
          error.length > 0 ? el('p', { className: 'tb-dialogError', role: 'alert' }, error) : null,
          el('div', { className: 'tb-dialogActions' },
            el('button', { type: 'button', className: 'tb-button', onClick: onClose }, t('project.cancel')),
            el('button', { type: 'submit', className: 'tb-button tb-buttonPrimary', disabled: busy },
              busy ? el(Glyph, { name: 'spinner', size: 12 }) : null, t('project.addAction')))));
    }

    function IssueRow({ issue, repo, chain, t, onStart, onOpenSession }) {
      const title = issue.url
        ? el('a', { className: 'tb-rowTitle', href: issue.url, target: '_blank', rel: 'noreferrer' }, issue.title)
        : el('span', { className: 'tb-rowTitle' }, issue.title);
      const context = [
        t('watch.issue.context', { repo: repo.id, author: issue.author || t('meta.unknown') }),
        ...(issue.labels ?? []).slice(0, 2),
      ].join(' · ');
      const live = chain.task !== null && chain.task !== undefined && chain.state !== 'ended';
      return el('div', { className: 'tb-trow', role: 'row', 'data-kind': 'issue' },
        el('span', { className: 'tb-td tb-colId', role: 'cell' }, `#${issue.number}`),
        el('div', { className: 'tb-td tb-colTitle', role: 'cell' },
          title,
          el('span', { className: 'tb-rowContext', title: context }, context)),
        el('span', { className: 'tb-td', role: 'cell' },
          el(IssueStateChip, { state: issue.state, t })),
        el('span', { className: 'tb-td tb-colChain', role: 'cell' },
          el(PrStateChip, { pr: chain.pr, t }),
          chain.pr !== null ? el(ChecksChip, { checks: chain.pr.checks, t }) : null),
        el('span', { className: 'tb-td', role: 'cell' },
          el(TaskStateChip, { task: chain.task, t, onOpen: live ? onOpenSession : undefined })),
        el('span', { className: 'tb-td tb-colTime', role: 'cell', title: formatClock(issue.updatedAt) },
          formatAge(issue.updatedAt, Date.now(), t)),
        el('span', { className: 'tb-td tb-colAction', role: 'cell' },
          live
            ? el('button', { type: 'button', className: 'tb-button tb-buttonSmall', onClick: onOpenSession },
              el(Glyph, { name: 'open', size: 12 }), t('action.openSession'))
            : el('button', { type: 'button', className: 'tb-button tb-buttonSmall', onClick: onStart },
              el(Glyph, { name: 'start', size: 12 }), t('watch.start.action'))),
      );
    }

    function PrRow({ pr, repo, chain, t, menuOpen, onToggleMenu, onStart, onOpenSession }) {
      const title = pr.url
        ? el('a', { className: 'tb-rowTitle', href: pr.url, target: '_blank', rel: 'noreferrer' }, pr.title)
        : el('span', { className: 'tb-rowTitle' }, pr.title);
      const context = [
        `${repo.id} · ${pr.author || t('meta.unknown')}`,
        ...(pr.labels ?? []).slice(0, 2),
      ].join(' · ');
      const live = chain.task !== null && chain.task !== undefined && chain.state !== 'ended';
      return el('div', { className: 'tb-trow', role: 'row', 'data-kind': 'pr' },
        el('span', { className: 'tb-td tb-colId', role: 'cell' }, `#${pr.number}`),
        el('div', { className: 'tb-td tb-colTitle', role: 'cell' },
          title,
          el('span', { className: 'tb-rowContext', title: context },
            el(PrStateChip, { pr: pr, t }),
            pr.isDraft ? el('span', { className: 'tb-inlineBadge' }, t('watch.pr.draft')) : null,
            chain.issue !== null && chain.issue !== undefined
              ? el('span', { className: 'tb-inlineBadge', 'data-tone': chain.issue.state === 'open' ? 'ok' : 'muted' },
                t('watch.pr.linkedIssue', { number: chain.issue.number }))
              : null,
            el('span', { className: 'tb-rowContextText' }, context))),
        el('span', { className: 'tb-td', role: 'cell' },
          el(Reviewers, { reviewers: pr.reviewers, t })),
        el('span', { className: 'tb-td', role: 'cell' },
          el(ChecksChip, { checks: pr.checks, t })),
        el('span', { className: 'tb-td', role: 'cell' },
          el(MergeChip, { merge: pr.merge, t })),
        el('span', { className: 'tb-td', role: 'cell' },
          el(TaskStateChip, { task: chain.task, t, onOpen: live ? onOpenSession : undefined })),
        el('span', { className: 'tb-td tb-colTime', role: 'cell', title: formatClock(pr.updatedAt) },
          formatAge(pr.updatedAt, Date.now(), t)),
        el('span', { className: 'tb-td tb-colAction', role: 'cell' },
          el('div', { className: 'tb-startMenuWrap' },
            el('button', {
              type: 'button', className: 'tb-button tb-buttonSmall', 'aria-haspopup': 'menu',
              'aria-expanded': menuOpen === true, onClick: onToggleMenu,
            },
              el(Glyph, { name: 'start', size: 12 }), t('watch.start.action'),
              el(Glyph, { name: 'chevronDown', size: 11 })),
            menuOpen === true ? el('div', null,
              el('div', { className: 'tb-scrim', onClick: onToggleMenu, 'aria-hidden': true }),
              el('div', { className: 'tb-menu', role: 'menu', 'aria-label': t('watch.start.menu') },
                live ? el('button', { type: 'button', className: 'tb-menuItem', role: 'menuitem', onClick: onOpenSession },
                  el(Glyph, { name: 'open', size: 12 }), t('action.openSession')) : null,
                el('button', { type: 'button', className: 'tb-menuItem', role: 'menuitem', onClick: () => onStart('work') },
                  el(Glyph, { name: 'start', size: 12 }), t('watch.start.work')),
                el('button', { type: 'button', className: 'tb-menuItem', role: 'menuitem', onClick: () => onStart('review') },
                  el(Glyph, { name: 'check', size: 12 }), t('watch.start.review')),
                el('button', { type: 'button', className: 'tb-menuItem', role: 'menuitem', onClick: () => onStart('fix') },
                  el(Glyph, { name: 'pr', size: 12 }), t('watch.start.fix')))) : null)),
      );
    }

    function ProjectRow({ row, t, confirming, highlighted, onToggleAutoClaim, onRemove, onRetry }) {
      const { repo } = row;
      const failed = repo.connection === 'error';
      const loading = repo.connection === 'loading' || repo.connection === 'idle';
      return el('div', {
        className: 'tb-trow', role: 'row', 'data-error': failed,
        'data-highlight': highlighted === true,
        id: 'tb-project-' + repo.id,
      },
        el('div', { className: 'tb-td tb-colProject', role: 'cell' },
          el('span', { className: 'tb-projectIcon', 'aria-hidden': true }, el(Glyph, { name: 'repo', size: 14 })),
          el('span', { className: 'tb-projectText' },
            el('span', { className: 'tb-projectName', title: repo.id }, repo.name),
            el('span', { className: 'tb-projectPath', title: repo.path || '' },
              `${hostLabel(repo.platform, t)} · ${repo.path || t('project.githubOnly')}`)),
          el('button', {
            type: 'button', className: 'tb-iconButton tb-projectRemove',
            'data-confirm': confirming === true,
            title: confirming === true ? t('project.removeConfirm') : t('project.remove'),
            'aria-label': t('project.remove'),
            onClick: onRemove,
          }, el(Glyph, { name: confirming === true ? 'warning' : 'close', size: 12 }))),
        el('span', { className: 'tb-td tb-colNumber', role: 'cell', title: t('watch.project.issues', { open: row.issuesOpen, total: row.issuesTotal }) },
          el('strong', null, row.issuesOpen), ` / ${row.issuesTotal}`),
        el('span', { className: 'tb-td tb-colNumber', role: 'cell', title: t('watch.project.prs', { open: row.prsOpen, total: row.prsTotal }) },
          el('strong', null, row.prsOpen), ` / ${row.prsTotal}`),
        el('span', { className: 'tb-td tb-colNumber', role: 'cell' },
          el('span', { className: 'tb-runningCount', 'data-active': row.running > 0 }, row.running)),
        el('span', { className: 'tb-td', role: 'cell' },
          el('span', { className: 'tb-conn', 'data-tone': connectionTone(repo.connection) },
            loading ? el(Glyph, { name: 'spinner', size: 12 }) : el('span', { className: 'tb-statusDot', 'aria-hidden': true }),
            el('span', null, t('project.connection.' + (failed ? 'error' : loading ? 'loading' : 'connected'))),
            failed ? el('span', { className: 'tb-projectError' }, failureLabel(repo.error, t)) : null)),
        el('span', { className: 'tb-td tb-colAutoClaim', role: 'cell' },
          el('button', {
            type: 'button', className: 'tb-toggle', 'data-active': repo.autoClaim === true,
            'aria-pressed': repo.autoClaim === true,
            title: t('watch.autoClaim.toggle', { repo: repo.id }),
            onClick: onToggleAutoClaim,
          }, el('span', { className: 'tb-toggleTrack', 'aria-hidden': true }, el('span', { className: 'tb-toggleThumb' })),
          el('span', null, t(repo.autoClaim === true ? 'watch.autoClaim.on' : 'watch.autoClaim.off')))),
        el('span', { className: 'tb-td tb-colAction', role: 'cell' },
          failed ? el('button', { type: 'button', className: 'tb-button tb-buttonSmall', onClick: onRetry },
            el(Glyph, { name: 'refresh', size: 12 }), t('project.retry')) : null),
      );
    }

    function BoardList({ rows, t, onOpen }) {
      return el('div', { className: 'tb-table tb-boardList', role: 'table', 'aria-label': t('board.list.aria') },
        el('div', { className: 'tb-thead', role: 'row' },
          el('span', { className: 'tb-th', role: 'columnheader' }, ''),
          el('span', { className: 'tb-th', role: 'columnheader' }, t('watch.column.title')),
          el('span', { className: 'tb-th', role: 'columnheader' }, t('watch.column.source')),
          el('span', { className: 'tb-th', role: 'columnheader' }, t('board.listSummary')),
          el('span', { className: 'tb-th', role: 'columnheader' }, t('watch.column.task')),
          el('span', { className: 'tb-th', role: 'columnheader' }, t('watch.column.updated'))),
        rows.map((row) => el('button', {
          key: row.task.sessionId, type: 'button', className: 'tb-trow tb-listRow', role: 'row',
          'aria-label': t('card.openAria', { title: row.task.title }),
          onClick: () => onOpen(row.task.sessionId),
        },
          el('span', { className: 'tb-td tb-listDot', role: 'cell', 'data-state': row.state },
            el(StateIcon, { state: row.state, size: 14 })),
          el('span', { className: 'tb-td tb-colTitle', role: 'cell' },
            el('span', { className: 'tb-rowTitle' }, row.task.title),
            el('span', { className: 'tb-rowContext' },
              el('span', { className: 'tb-rowContextText' }, row.task.projectPath || t('meta.unknown')))),
          el('span', { className: 'tb-td tb-colSource', role: 'cell' },
            el(SourceBadge, { source: row.source, t })),
          el('span', { className: 'tb-td tb-listSummary', role: 'cell', title: row.summary }, row.summary),
          el('span', { className: 'tb-td tb-colState', role: 'cell' },
            el('span', { className: 'tb-stateText', 'data-state': row.state }, t('state.' + row.state))),
          el('span', { className: 'tb-td tb-colTime', role: 'cell' },
            formatAge(row.task.lastActiveAt, Date.now(), t)))));
    }

    function TaskDashboardPage(props) {
      const { t, openSession } = props;
      const api = useMemo(() => createClientApi(), []);
      const [tasks, setTasks] = useState([]);
      const [status, setStatus] = useState('loading');
      const [connection, setConnection] = useState('connecting');
      const [query, setQuery] = useState('');
      const [expanded, setExpanded] = useState(() => new Set());
      const [busy, setBusy] = useState(() => new Set());
      const [note, setNote] = useState(null);
      const [module, setModule] = useState('board');
      const [boardView, setBoardView] = useState('board');
      const [groupBy, setGroupBy] = useState(() => readStoredGroupBy());
      const [collapsedGroups, setCollapsedGroups] = useState(() => readCollapsedGroups());
      const [watch, setWatch] = useState(null);
      const [watchStatus, setWatchStatus] = useState('loading');
      const [selectedRepos, setSelectedRepos] = useState(null);
      const [addOpen, setAddOpen] = useState(false);
      const [settingsOpen, setSettingsOpen] = useState(false);
      const [watchSettings, setWatchSettings] = useState(null);
      const [watchTab, setWatchTab] = useState('issues');
      const [watchQuery, setWatchQuery] = useState('');
      const [issueFilters, setIssueFilters] = useState(() => ({ ...ISSUE_FILTER_DEFAULTS }));
      const [prFilters, setPrFilters] = useState(() => ({ ...PR_FILTER_DEFAULTS }));
      const [filtersOpen, setFiltersOpen] = useState(false);
      const [startMenu, setStartMenu] = useState(null);
      const [refreshingWatch, setRefreshingWatch] = useState(false);
      const [confirmRemove, setConfirmRemove] = useState(null);
      const [failuresExpanded, setFailuresExpanded] = useState(false);
      const [highlightRepo, setHighlightRepo] = useState(null);
      const [invalidOpen, setInvalidOpen] = useState(false);
      const [invalidRepos, setInvalidRepos] = useState([]);
      const [verifying, setVerifying] = useState(false);
      const mounted = useRef(true);
      const hasData = useRef(false);
      const settingsButtonRef = useRef(null);

      const notify = useCallback((key, params) => {
        if (!mounted.current) return;
        setNote({ key, params, id: Date.now() });
      }, []);

      const refresh = useCallback(async () => {
        try {
          const list = await api.refresh();
          if (!mounted.current) return true;
          setTasks((current) => mergeRefresh(current, list));
          setStatus('ready');
          hasData.current = list.length > 0;
          return true;
        } catch {
          if (!mounted.current) return false;
          if (!hasData.current) setStatus('offline');
          notify('note.offline');
        }
        return false;
      }, [api, notify]);

      const loadWatch = useCallback(async () => {
        try {
          const value = await api.watch();
          if (!mounted.current) return false;
          setWatch(value);
          setWatchStatus('ready');
          return true;
        } catch {
          if (!mounted.current) return false;
          setWatchStatus((current) => (current === 'ready' ? 'ready' : 'offline'));
          return false;
        }
      }, [api]);

      useEffect(() => {
        mounted.current = true;
        void refresh();
        void loadWatch();
        let source = null;
        try {
          if (typeof EventSource !== 'function') {
            setConnection('unsupported');
          } else {
            source = new EventSource(EVENTS_ROUTE);
            source.onopen = () => { if (mounted.current) setConnection('connected'); };
            source.onerror = () => { if (mounted.current) setConnection('reconnecting'); };
            const onFrame = (name) => (event) => {
              let value;
              try {
                value = JSON.parse(event.data);
              } catch {
                return;
              }
              if (value === null || typeof value !== 'object') return;
              const frame = typeof value.type === 'string' ? value : { ...value, type: name };
              if (name === 'snapshot') {
                setStatus('ready');
                hasData.current = Array.isArray(frame.tasks) && frame.tasks.length > 0;
              }
              setTasks((current) => applyServerEvent(current, frame));
            };
            for (const name of ['snapshot', 'upsert', 'patch', 'summary', 'remove']) {
              source.addEventListener(name, onFrame(name));
            }
          }
        } catch {
          setConnection('offline');
        }
        return () => {
          mounted.current = false;
          source?.close();
        };
      }, [refresh, loadWatch]);

      useEffect(() => {
        const timer = setInterval(() => {
          if (mounted.current) void loadWatch();
        }, WATCH_POLL_MS);
        return () => clearInterval(timer);
      }, [loadWatch]);

      useEffect(() => {
        if (watch === null || watch.refreshing !== true) return undefined;
        const timer = setTimeout(() => {
          if (mounted.current) void loadWatch();
        }, WATCH_REFRESH_POLL_MS);
        return () => clearTimeout(timer);
      }, [watch, loadWatch]);

      useEffect(() => {
        if (note === null) return undefined;
        const timer = setTimeout(() => { if (mounted.current) setNote(null); }, 3200);
        return () => clearTimeout(timer);
      }, [note]);

      const repos = watch?.repos ?? [];
      const claims = watch?.claims ?? [];
      const platform = watch?.platform ?? 'win32';
      const selected = visibleRepos(repos, selectedRepos);
      const selectedIds = selectedRepos;
      const boardTasks = visibleBoardTasks(tasks, selectedIds, repos, claims);
      const boardGroup = useMemo(() => groupTasks(boardTasks, query), [boardTasks, query]);
      const boardList = useMemo(
        () => boardRows(tasks, claims, selectedIds, repos, query),
        [tasks, claims, selectedIds, repos, query],
      );
      const boardGroups = useMemo(
        () => groupBoardTasks(boardList, groupBy, { repos }),
        [boardList, groupBy, repos],
      );
      const attention = boardGroup.counts.attention;
      const visibleFailures = (watch?.failures ?? [])
        .filter((failure) => selected.some((repo) => repo.id === failure.repoId))
        .map((failure) => {
          const repo = selected.find((entry) => entry.id === failure.repoId);
          return { ...failure, repoName: failure.repoName ?? repo?.name ?? failure.repoId };
        });
      const allFailed = watch?.failures?.length ?? 0;
      const githubStatus = watch?.github?.status ?? 'checking';
      const viewer = watch?.viewer ?? { login: '' };
      const watchIssues = selected.flatMap((repo) => repo.issues.map((issue) => ({ ...issue, repo })));
      const watchPrs = selected.flatMap((repo) => repo.prs.map((pr) => ({ ...pr, repo })));
      const issueView = filterWatchIssues(watchIssues, {
        filters: issueFilters, query: watchQuery, viewer,
      });
      const prView = filterWatchPrs(watchPrs, {
        filters: prFilters, query: watchQuery, viewer,
      });
      const filterDefaults = watchTab === 'prs' ? PR_FILTER_DEFAULTS : ISSUE_FILTER_DEFAULTS;
      const activeFilters = activeFilterCount(watchTab === 'prs' ? prFilters : issueFilters, filterDefaults);
      const visibleClaims = claims.filter((claim) => selected.some((repo) => repo.id === claim.repoId));
      const watchLoading = watch === null && watchStatus === 'loading';
      const reposLoading = selected.some((repo) => repo.connection === 'loading' || repo.connection === 'idle');
      const connectionText = githubStatus === 'error'
        ? `${t('connection.github')} · ${t('connection.error')}`
        : allFailed > 0
          ? `${t('connection.failed', { count: allFailed })} · ${t('connection.projects', { count: repos.length })}`
          : githubStatus === 'connected'
            ? `${t('connection.github')} · ${t('connection.connected')} · ${t('connection.projects', { count: repos.length })}`
            : `${t('connection.github')} · ${t('connection.checking')}`;
      const connectionState = githubStatus === 'error' ? 'error'
        : allFailed > 0 ? 'warn' : githubStatus === 'connected' ? 'ok' : 'busy';

      const requestSummary = useCallback(async (sessionId) => {
        setBusy((current) => new Set(current).add(sessionId));
        try {
          const result = await api.requestSummary(sessionId);
          if (result.ok !== true) throw new Error('summary request rejected');
          setTasks((current) => current.map((task) => task.sessionId === sessionId
            && (task.summaryStatus === 'idle' || task.summaryStatus === 'failed')
            ? { ...task, summaryStatus: 'queued' }
            : task));
        } catch {
          notify('note.summaryFailed');
        } finally {
          if (mounted.current) {
            setBusy((current) => {
              const next = new Set(current);
              next.delete(sessionId);
              return next;
            });
          }
        }
      }, [api, notify]);

      const manualRefresh = useCallback(async () => {
        if (await refresh()) notify('note.refreshed');
      }, [refresh, notify]);

      const manualWatchRefresh = useCallback(async (repoId) => {
        setRefreshingWatch(true);
        try {
          const result = await api.requestWatchRefresh(repoId);
          if (result.ok !== true) throw new Error('refresh rejected');
          setTimeout(() => { if (mounted.current) void loadWatch(); }, 500);
          setTimeout(() => { if (mounted.current) setRefreshingWatch(false); }, 6000);
        } catch {
          if (mounted.current) setRefreshingWatch(false);
          notify('watch.offline');
        }
      }, [api, loadWatch, notify]);

      const addRepo = useCallback(async (input) => {
        try {
          const result = await api.updateWatchRepo({ action: 'add', ...input });
          if (result.ok !== true) return result;
          notify('watch.add.added', { repo: input.repo });
          setRefreshingWatch(true);
          setTimeout(() => { if (mounted.current) void loadWatch(); }, 500);
          setTimeout(() => { if (mounted.current) setRefreshingWatch(false); }, 6000);
          return result;
        } catch (error) {
          return { ok: false, error: error?.code ?? 'persist-failed' };
        }
      }, [api, loadWatch, notify]);

      const updateAutoClaim = useCallback(async (repo, autoClaim) => {
        try {
          const result = await api.updateWatchRepo({ action: 'update', repoId: repo.id, autoClaim });
          if (result.ok !== true) throw new Error(result.error ?? 'update');
          notify('watch.add.updated');
          void loadWatch();
        } catch {
          notify('watch.add.failed');
        }
      }, [api, loadWatch, notify]);

      const removeRepo = useCallback(async (repo) => {
        if (confirmRemove !== repo.id) {
          setConfirmRemove(repo.id);
          setTimeout(() => {
            if (mounted.current) setConfirmRemove((current) => (current === repo.id ? null : current));
          }, 4000);
          return;
        }
        setConfirmRemove(null);
        try {
          const result = await api.updateWatchRepo({ action: 'remove', repoId: repo.id });
          if (result.ok !== true) throw new Error(result.error ?? 'remove');
          notify('watch.add.removed', { repo: repo.id });
          void loadWatch();
        } catch {
          notify('watch.add.failed');
        }
      }, [api, confirmRemove, loadWatch, notify]);

      const verifyInvalid = useCallback(async () => {
        setVerifying(true);
        try {
          const result = await api.verifyWatch();
          const list = Array.isArray(result?.invalid) ? result.invalid : [];
          if (mounted.current) {
            setInvalidRepos(list);
            setInvalidOpen(true);
            setModule('watch');
            setWatchTab('projects');
            setFiltersOpen(false);
            notify(list.length === 0 ? 'watch.cleanup.empty' : 'watch.cleanup.found', { count: list.length });
          }
        } catch {
          notify('watch.cleanup.failed');
        } finally {
          if (mounted.current) setVerifying(false);
        }
      }, [api, notify]);

      const removeInvalid = useCallback(async (repoId) => {
        try {
          const result = await api.updateWatchRepo({ action: 'remove', repoId });
          if (result.ok !== true) throw new Error(result.error ?? 'remove');
          if (mounted.current) {
            setInvalidRepos((current) => current.filter((repo) => repo.repoId !== repoId));
            notify('watch.cleanup.done', { repo: repoId });
          }
          void loadWatch();
        } catch {
          notify('watch.add.failed');
        }
      }, [api, loadWatch, notify]);

      const openSettings = useCallback(async () => {
        try {
          const result = await api.watchSettings();
          if (result.ok !== true) throw new Error('settings');
          if (mounted.current) {
            setFiltersOpen(false);
            setAddOpen(false);
            setStartMenu(null);
            setWatchSettings(result.settings);
            setSettingsOpen(true);
          }
        } catch {
          notify('settings.saveFailed');
        }
      }, [api, notify]);

      const closeSettings = useCallback(() => {
        setSettingsOpen(false);
        try {
          settingsButtonRef.current?.focus?.();
        } catch {
          // The button may have been replaced by a re-render.
        }
      }, []);

      const openAddDialog = useCallback(() => {
        setSettingsOpen(false);
        setAddOpen(true);
      }, []);

      const saveWatchSettings = useCallback(async (payload) => {
        try {
          const result = await api.saveWatchSettings(payload);
          if (result.ok !== true) return result;
          if (mounted.current) setWatchSettings(result.settings);
          void loadWatch();
          return result;
        } catch (error) {
          return { ok: false, error: error?.code ?? 'saveFailed' };
        }
      }, [api, loadWatch]);

      const openTask = useCallback((sessionId) => {
        try {
          openSession?.(sessionId);
        } catch {
          notify('note.openFailed');
        }
      }, [openSession, notify]);

      const startTask = useCallback(async (target, mode) => {
        setStartMenu(null);
        try {
          const result = await api.startWatchTask({
            repoId: target.repoId,
            kind: target.kind,
            number: target.number,
            mode: mode ?? 'work',
          });
          if (result.ok !== true) {
            notify(startErrorMessageKey(result.error));
            return;
          }
          notify(result.reused === true ? 'watch.start.reused' : 'watch.start.created');
          void loadWatch();
          void refresh();
        } catch (error) {
          notify(startErrorMessageKey(error?.code));
        }
      }, [api, loadWatch, refresh, notify]);

      const copyTask = useCallback(async (task) => {
        try {
          await copyToClipboard(copyText(task, t));
          notify('action.copied');
        } catch {
          notify('note.copyFailed');
        }
      }, [t, notify]);

      const toggle = useCallback((sessionId) => {
        setExpanded((current) => {
          const next = new Set(current);
          if (next.has(sessionId)) next.delete(sessionId);
          else next.add(sessionId);
          return next;
        });
      }, []);

      const changeGroupBy = useCallback((value) => {
        const mode = GROUP_MODES.includes(value) ? value : 'none';
        setGroupBy(mode);
        persistGroupBy(mode);
      }, []);

      const toggleGroup = useCallback((group) => {
        setCollapsedGroups((current) => {
          const next = toggleCollapsedGroup(current, group.kind, group.id);
          persistCollapsedGroups(next);
          return next;
        });
      }, []);

      const cardFor = (task) => el(TaskCard, {
        key: task.sessionId, task, t,
        expanded: expanded.has(task.sessionId),
        busy: busy.has(task.sessionId),
        onToggle: () => toggle(task.sessionId),
        onOpen: () => openTask(task.sessionId),
        onCopy: () => { void copyTask(task); },
        onRequest: () => { void requestSummary(task.sessionId); },
        onRefresh: manualRefresh,
      });

      const updateWatchQuery = (value) => {
        setWatchQuery(value);
        const nextTab = queryTabFor(value);
        if (nextTab !== null && nextTab !== watchTab) setWatchTab(nextTab);
      };

      const allSelected = selectedRepos === null || selectedRepos === undefined
        || (repos.length > 0 && selectedRepos.size === repos.length);
      const toggleAll = () => setSelectedRepos(allSelected ? new Set() : null);

      const subtitle = t('panel.subtitle', { count: boardTasks.length, attention });
      const connectionLabel = t('connection.' + connection);
      const filtersTop = el('div', { className: 'tb-filterWrap' },
        el('button', {
          type: 'button', className: 'tb-button tb-filterButton', 'data-active': activeFilters > 0,
          'aria-expanded': filtersOpen, onClick: () => setFiltersOpen(!filtersOpen),
        },
          el(Glyph, { name: 'filter', size: 13 }),
          t('watch.filters'),
          activeFilters > 0 ? el('span', { className: 'tb-filterCount' }, t('watch.filters.active', { count: activeFilters })) : null),
        filtersOpen ? el('div', null,
          el('div', { className: 'tb-scrim', onClick: () => setFiltersOpen(false), 'aria-hidden': true }),
          el(FiltersPanel, {
            tab: watchTab,
            filters: watchTab === 'prs' ? prFilters : issueFilters,
            onChange: (next) => (watchTab === 'prs' ? setPrFilters(next) : setIssueFilters(next)),
            onClear: () => (watchTab === 'prs'
              ? setPrFilters({ ...PR_FILTER_DEFAULTS })
              : setIssueFilters({ ...ISSUE_FILTER_DEFAULTS })),
            onClose: () => setFiltersOpen(false),
            t,
          })) : null);

      const watchSearch = el('label', { className: 'tb-watchSearch' },
        el(Glyph, { name: 'search', size: 14 }),
        el('span', { className: 'tb-srOnly' }, t('watch.query.label')),
        el('input', {
          type: 'search', value: watchQuery, placeholder: t('watch.query.placeholder'),
          'aria-label': t('watch.query.label'),
          onChange: (event) => updateWatchQuery(event.target.value),
        }),
        watchQuery.length > 0 ? el('button', {
          type: 'button', className: 'tb-searchClear',
          onClick: () => updateWatchQuery(''),
          'aria-label': t('action.clearSearch'),
        }, el(Glyph, { name: 'close', size: 12 })) : null);

      const watchRefreshButton = el('button', {
        type: 'button', className: 'tb-iconButton tb-refresh',
        onClick: () => manualWatchRefresh(),
        title: t('watch.refresh'), 'aria-label': t('watch.refresh'),
        disabled: refreshingWatch || watch?.refreshing === true,
      }, el(Glyph, { name: refreshingWatch || watch?.refreshing === true ? 'spinner' : 'refresh', size: 15 }));

      const focusFailure = useCallback((repoId) => {
        setModule('watch');
        setWatchTab('projects');
        setFailuresExpanded(false);
        setHighlightRepo(repoId);
        setTimeout(() => {
          if (mounted.current) setHighlightRepo((current) => (current === repoId ? null : current));
        }, 4000);
      }, []);

      useEffect(() => {
        if (highlightRepo === null || watchTab !== 'projects') return;
        if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
        const row = document.getElementById('tb-project-' + highlightRepo);
        row?.scrollIntoView?.({ block: 'center' });
      }, [highlightRepo, watchTab]);

      const failureBanner = el(FailureBanner, {
        failures: visibleFailures,
        total: selected.length,
        expanded: failuresExpanded,
        onToggleExpand: () => setFailuresExpanded((current) => !current),
        onRetry: (repoId) => { void manualWatchRefresh(repoId); },
        onFocus: focusFailure,
        t,
      });

      const issueHeaders = [
        t('watch.column.id'), t('watch.column.title'), t('watch.column.issue'),
        t('watch.column.pr'), t('watch.column.task'), t('watch.column.updated'), t('watch.column.actions'),
      ];
      const prHeaders = [
        t('watch.column.id'), t('watch.column.title'), t('watch.column.reviewers'),
        t('watch.column.checks'), t('watch.column.merge'), t('watch.column.task'),
        t('watch.column.updated'), t('watch.column.start'),
      ];
      const projectHeaders = [
        t('watch.column.project'), t('watch.column.issueCount'), t('watch.column.prCount'),
        t('watch.column.running'), t('watch.column.connection'), t('watch.column.autoClaim'),
        t('watch.column.actions'),
      ];

      const issueTable = el('div', { className: 'tb-table tb-watchTable', 'data-tab': 'issues', role: 'table' },
        el('div', { className: 'tb-thead', role: 'row' },
          issueHeaders.map((label) => el('span', { key: label, className: 'tb-th', role: 'columnheader' }, label))),
        issueView.map((issue) => el(IssueRow, {
          key: issue.id,
          issue,
          repo: issue.repo,
          chain: issueChain(issue, watchPrs, claims, tasks),
          t,
          onStart: () => { void startTask({ repoId: issue.repoId, kind: 'issue', number: issue.number }, 'work'); },
          onOpenSession: () => {
            const claim = claimForTarget(claims, issue.repoId, 'issue', issue.number);
            if (claim !== null) openTask(claim.sessionId);
          },
        })));

      const prTable = el('div', { className: 'tb-table tb-watchTable', 'data-tab': 'prs', role: 'table' },
        el('div', { className: 'tb-thead', role: 'row' },
          prHeaders.map((label) => el('span', { key: label, className: 'tb-th', role: 'columnheader' }, label))),
        prView.map((pr) => {
          const key = `${pr.repoId}|pr|${pr.number}`;
          return el(PrRow, {
            key: pr.id,
            pr,
            repo: pr.repo,
            chain: prChain(pr, watchIssues, claims, tasks),
            t,
            menuOpen: startMenu === key,
            onToggleMenu: () => setStartMenu(startMenu === key ? null : key),
            onStart: (mode) => { void startTask({ repoId: pr.repoId, kind: 'pr', number: pr.number }, mode); },
            onOpenSession: () => {
              const claim = claimForTarget(claims, pr.repoId, 'pr', pr.number);
              if (claim !== null) openTask(claim.sessionId);
            },
          });
        }));

      const projectTable = el('div', { className: 'tb-table tb-watchTable', 'data-tab': 'projects', role: 'table' },
        el('div', { className: 'tb-thead', role: 'row' },
          projectHeaders.map((label) => el('span', { key: label, className: 'tb-th', role: 'columnheader' }, label))),
        projectRows(selected, claims, tasks).map((row) => el(ProjectRow, {
          key: row.repo.id,
          row: { ...row, repo: { ...row.repo, platform } },
          t,
          confirming: confirmRemove === row.repo.id,
          highlighted: highlightRepo === row.repo.id,
          onToggleAutoClaim: () => { void updateAutoClaim(row.repo, row.repo.autoClaim !== true); },
          onRemove: () => { void removeRepo(row.repo); },
          onRetry: () => manualWatchRefresh(row.repo.id),
        })));

      const audit = el('section', { className: 'tb-audit', 'aria-label': t('watch.audit.title') },
        el('h3', { className: 'tb-auditTitle' }, t('watch.audit.title')),
        visibleClaims.length === 0
          ? el('p', { className: 'tb-auditEmpty' }, t('watch.audit.empty'))
          : el('ul', { className: 'tb-auditList' },
            visibleClaims.slice(0, 10).map((claim, index) => el('li', { key: `${claim.sessionId}-${index}` },
              el('button', {
                type: 'button', className: 'tb-auditRow',
                'aria-label': t('watch.audit.aria', {
                  repo: claim.repoId,
                  number: claim.number,
                  trigger: t('watch.audit.trigger.' + claim.trigger),
                  session: claim.sessionId,
                }),
                onClick: () => openTask(claim.sessionId),
              },
                el('span', { className: 'tb-auditTrigger', 'data-trigger': claim.trigger },
                  t('watch.audit.trigger.' + claim.trigger)),
                el('span', { className: 'tb-auditText' },
                  el('strong', null, `${claim.repoId} #${claim.number}`),
                  el('span', { title: claim.title }, claim.title)),
                el('span', { className: 'tb-auditSession', title: claim.sessionId }, claim.sessionId))))));

      const watchEmpty = (title, body, action) => el('div', { className: 'tb-noticePanel' },
        el('h2', null, title),
        el('p', null, body),
        action ?? null);

      let watchBody;
      if (watchLoading) {
        watchBody = el(SkeletonRows, {
          columns: watchTab === 'prs' ? prHeaders : watchTab === 'projects' ? projectHeaders : issueHeaders,
          rows: 5, t, loadingLabel: t('watch.loading'),
        });
      } else if (watchStatus === 'offline' && watch === null) {
        watchBody = watchEmpty(t('watch.offline'), t('watch.offlineBody'),
          el('button', { type: 'button', className: 'tb-button', onClick: () => { void loadWatch(); } },
            el(Glyph, { name: 'refresh', size: 13 }), t('action.retry')));
      } else if (repos.length === 0) {
        watchBody = watchEmpty(t('watch.empty.projects'), t('watch.empty.projectsBody'),
          el('button', { type: 'button', className: 'tb-button tb-buttonPrimary', onClick: openAddDialog },
            el(Glyph, { name: 'plus', size: 13 }), t('project.add')));
      } else if (selected.length === 0) {
        watchBody = watchEmpty(t('project.noneSelected'), t('watch.empty.body'),
          el('button', { type: 'button', className: 'tb-button', onClick: () => setSelectedRepos(null) },
            t('project.all')));
      } else if (watchTab === 'projects') {
        watchBody = el('div', null,
          invalidOpen ? el(InvalidReposPanel, {
            invalid: invalidRepos,
            onRemove: removeInvalid,
            onClose: () => setInvalidOpen(false),
            t,
          }) : null,
          projectTable,
          audit);
      } else if (watchTab === 'issues') {
        watchBody = issueView.length === 0
          ? (reposLoading && watchIssues.length === 0
            ? el(SkeletonRows, { columns: issueHeaders, rows: 4, t })
            : watchEmpty(t('watch.empty.issues'), t('watch.empty.body')))
          : issueTable;
      } else {
        watchBody = prView.length === 0
          ? (reposLoading && watchPrs.length === 0
            ? el(SkeletonRows, { columns: prHeaders, rows: 4, t })
            : watchEmpty(t('watch.empty.prs'), t('watch.empty.body')))
          : prTable;
      }

      const watchPanel = el('section', { className: 'tb-watch', 'aria-label': t('module.watch') },
        el('div', { className: 'tb-tabs', role: 'tablist', 'aria-label': t('module.watch') },
          [['issues', 'watch.tab.issues'], ['prs', 'watch.tab.prs'], ['projects', 'watch.tab.projects']]
            .map(([key, label]) => el('button', {
              key, type: 'button', role: 'tab', className: 'tb-tab',
              'aria-selected': watchTab === key, 'data-active': watchTab === key,
              onClick: () => { setWatchTab(key); setFiltersOpen(false); setStartMenu(null); },
            }, t(label)))),
        el('div', { className: 'tb-watchTools' },
          watchTab === 'projects'
            ? el('div', { className: 'tb-watchActions' },
              el('button', {
                type: 'button', className: 'tb-button', onClick: () => { void verifyInvalid(); },
                disabled: verifying,
              }, verifying ? el(Glyph, { name: 'spinner', size: 13 }) : el(Glyph, { name: 'warning', size: 13 }),
              t('watch.cleanup.action')),
              el('button', { type: 'button', className: 'tb-button', onClick: openAddDialog },
                el(Glyph, { name: 'plus', size: 13 }), t('project.add')))
            : filtersTop,
          watchTab === 'projects' ? null : watchSearch,
          el('span', { className: 'tb-watchSpacer' }),
          watchRefreshButton),
        failureBanner,
        watchBody);

      const boardEmpty = tasks.length === 0
        ? el('div', { className: 'tb-noticePanel' },
          el('h2', null, t('note.noTasks')),
          el('p', null, t('note.noTasksBody')))
        : boardGroup.visible === 0
          ? watchEmpty(t('board.listEmpty'), t('board.listEmptyBody'),
            el('button', { type: 'button', className: 'tb-button', onClick: () => { setQuery(''); setSelectedRepos(null); } },
              t('action.clearSearch')))
          : null;

      const boardPanel = el('section', { className: 'tb-boardPanel', 'aria-label': t('module.board') },
        el('h1', { className: 'tb-srOnly' }, t('module.board')),
        status === 'loading' && tasks.length === 0
          ? el('div', { className: 'tb-noticePanel' }, el(Glyph, { name: 'spinner', size: 18 }), t('note.loading'))
          : status === 'offline' && tasks.length === 0
            ? el('div', { className: 'tb-noticePanel', role: 'alert' },
              el('h2', null, t('note.offline')),
              el('p', null, t('note.retryHint')),
              el('button', { type: 'button', className: 'tb-button', onClick: manualRefresh },
                el(Glyph, { name: 'refresh', size: 13 }), t('action.retry')))
            : null,
        el('div', { className: 'tb-boardHead' },
          el('div', { className: 'tb-boardHeading' },
            el('p', { className: 'tb-pageIntro' }, subtitle)),
          el('div', { className: 'tb-tools' },
            el('div', { className: 'tb-counts', 'aria-label': t('board.counts') },
              STATE_ORDER.map((state) => el('span', {
                key: state, className: 'tb-count', 'data-state': state,
              },
                el(StateIcon, { state, size: 13, className: 'tb-countGlyph' }),
                el('span', null, t('column.' + state)),
                el('strong', null, boardGroup.counts[state])))),
            el('label', { className: 'tb-search' },
              el(Glyph, { name: 'search', size: 14 }),
              el('span', { className: 'tb-srOnly' }, t('search.label')),
              el('input', {
                type: 'search', value: query,
                placeholder: t('search.placeholder'),
                'aria-label': t('search.label'),
                onChange: (event) => setQuery(event.target.value),
              }),
              query.length > 0 ? el('button', {
                type: 'button', className: 'tb-searchClear',
                onClick: () => setQuery(''),
                'aria-label': t('action.clearSearch'),
              }, el(Glyph, { name: 'close', size: 12 })) : null),
            el('div', { className: 'tb-viewToggle', role: 'group', 'aria-label': t('view.modeAria') },
              el('button', {
                type: 'button', className: 'tb-viewButton', 'data-active': boardView === 'board',
                'aria-pressed': boardView === 'board',
                onClick: () => setBoardView('board'),
              }, el(Glyph, { name: 'columns', size: 13 }), t('view.board')),
              el('button', {
                type: 'button', className: 'tb-viewButton', 'data-active': boardView === 'list',
                'aria-pressed': boardView === 'list',
                onClick: () => setBoardView('list'),
              }, el(Glyph, { name: 'list', size: 13 }), t('view.list'))),
            boardView === 'board'
              ? el('label', { className: 'tb-groupControl' },
                el(Glyph, { name: 'group', size: 13 }),
                el('span', { className: 'tb-srOnly' }, t('board.groupBy')),
                el('select', {
                  value: groupBy, 'aria-label': t('board.groupBy'),
                  onChange: (event) => changeGroupBy(event.target.value),
                }, GROUP_MODES.map((mode) => el('option', { key: mode, value: mode }, t('board.group.' + mode)))))
              : null,
            el('button', {
              type: 'button', className: 'tb-iconButton tb-refresh',
              onClick: manualRefresh, title: t('action.refresh'), 'aria-label': t('card.refreshAria'),
            }, el(Glyph, { name: 'refresh', size: 15 })),
            el('span', { className: 'tb-connection', 'data-connection': connection, role: 'status', 'aria-live': 'polite' },
              el('span', { className: 'tb-connectionDot', 'aria-hidden': true }),
              connectionLabel))),
        query.length > 0 && boardView === 'board' ? el('p', { className: 'tb-results' },
          t('search.results', { count: boardGroup.visible, total: boardTasks.length })) : null,
        boardEmpty,
        boardView === 'list'
          ? (boardList.length > 0 ? el(BoardList, { rows: boardList, t, onOpen: openTask }) : null)
          : (boardGroup.visible > 0
            ? (groupBy !== 'none' && boardGroups !== null
              ? el('div', { className: 'tb-groups', role: 'region', 'aria-label': t('board.groupsAria') },
                boardGroups.groups.map((group) => {
                  const collapsed = collapsedGroups[groupCollapseKey(group.kind, group.id)] === true;
                  const label = groupLabel(group, t);
                  const bodyId = `tb-group-${group.kind}-${String(group.id).replace(/[^A-Za-z0-9_-]/g, '-')}`;
                  return el('section', {
                    key: group.id, className: 'tb-group',
                    'data-group': group.id, 'data-kind': group.kind,
                  },
                    el('button', {
                      type: 'button', className: 'tb-groupHead', 'data-collapsed': collapsed,
                      'aria-expanded': !collapsed, 'aria-controls': bodyId,
                      'aria-label': `${t(collapsed ? 'board.group.expand' : 'board.group.collapse', { group: label })} · ${t('board.group.count', { count: group.count })}`,
                      onClick: () => toggleGroup(group),
                    },
                      el(Glyph, { name: 'chevronDown', size: 13, className: 'tb-groupChevron' }),
                      group.kind === 'state'
                        ? el(StateIcon, { state: group.id, size: 13 })
                        : el(Glyph, { name: group.kind === 'repo' ? 'repo' : group.id === 'github' ? 'pr' : 'list', size: 13 }),
                      el('span', { className: 'tb-groupTitle' }, label),
                      el('span', { className: 'tb-groupCount' }, group.count)),
                    el('div', { className: 'tb-groupBody', id: bodyId, hidden: collapsed },
                      group.rows.length === 0
                        ? el('p', { className: 'tb-columnEmpty' }, t('column.empty'))
                        : group.rows.map((row) => cardFor(row.task))));
                }))
              : el('div', { className: 'tb-board', 'aria-label': t('board.aria', { count: boardGroup.visible }) },
                boardGroup.columns.map((column) => el('section', {
                  key: column.state, className: 'tb-column', 'data-state': column.state,
                  'aria-label': `${t('column.' + column.state)} (${column.count})`,
                },
                  el('header', { className: 'tb-columnHead' },
                    el('span', { className: 'tb-columnGlyph', 'aria-hidden': true },
                      el(StateIcon, { state: column.state, size: 13 })),
                    el('h2', null, t('column.' + column.state)),
                    el('span', { className: 'tb-columnCount' }, column.count)),
                  el('div', { className: 'tb-columnBody' },
                    column.tasks.length === 0
                      ? el('p', { className: 'tb-columnEmpty' }, t('column.empty'))
                      : column.tasks.map((task) => cardFor(task)))))))
            : null));

      return el('section', {
        className: 'tb-page', 'aria-label': t('module.board'),
      },
        el('header', { className: 'tb-appbar' },
          el('div', { className: 'tb-modules', role: 'tablist', 'aria-label': t('module.switchAria') },
            el('button', {
              type: 'button', role: 'tab', className: 'tb-module', 'data-active': module === 'board',
              'aria-selected': module === 'board', onClick: () => setModule('board'),
            }, el(Glyph, { name: 'columns', size: 14 }), t('module.board')),
            el('button', {
              type: 'button', role: 'tab', className: 'tb-module', 'data-active': module === 'watch',
              'aria-selected': module === 'watch', onClick: () => { setModule('watch'); void loadWatch(); },
            }, el(Glyph, { name: 'issue', size: 14 }), t('module.watch'))),
          el('div', { className: 'tb-appbarRight' },
            el('button', {
              ref: settingsButtonRef,
              type: 'button', className: 'tb-iconButton tb-settingsButton',
              title: t('settings.open'), 'aria-label': t('settings.open'),
              'aria-haspopup': 'dialog', 'aria-expanded': settingsOpen,
              onClick: () => { void openSettings(); },
            }, el(Glyph, { name: 'settings', size: 15 })),
            el(ProjectPicker, {
              t, repos, selectedIds: selectedRepos, platform,
              onToggle: (repoId) => setSelectedRepos((current) => toggleRepoSelection(current, repos, repoId)),
              onToggleAll: toggleAll,
              onAdd: openAddDialog,
              onVerify: () => { void verifyInvalid(); },
            }),
            el('span', {
              className: 'tb-globalConn', 'data-tone': connectionState,
              role: 'status', 'aria-live': 'polite',
            },
              el('span', { className: 'tb-statusDot', 'aria-hidden': true }),
              el('span', null, connectionText)))),
        module === 'board' ? boardPanel : watchPanel,
        addOpen ? el(AddRepoDialog, {
          t,
          onClose: () => setAddOpen(false),
          onAdd: addRepo,
        }) : null,
        settingsOpen ? el(WatchSettingsPanel, {
          settings: watchSettings ?? watch?.settings ?? null,
          t,
          onClose: closeSettings,
          onSave: saveWatchSettings,
        }) : null,
        note !== null ? el('div', { className: 'tb-toast', role: 'status', 'aria-live': 'polite' },
          t(note.key, note.params),
          el('button', {
            type: 'button', className: 'tb-toastClose', 'aria-label': t('action.dismiss'),
            onClick: () => setNote(null),
          }, '×')) : null,
      );
    }

    const CSS = `
.tb-page{--tb-space-1:4px;--tb-space-2:8px;--tb-space-3:12px;--tb-space-4:16px;box-sizing:border-box;width:100%;min-height:100%;padding:24px clamp(16px,3vw,40px) 48px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-family:var(--dsw-font-family);font-size:13px;line-height:1.45}
.tb-page *,.tb-page *::before,.tb-page *::after{box-sizing:border-box}
.tb-top{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--tb-space-4);flex-wrap:wrap;margin-bottom:var(--tb-space-4)}
.tb-heading{min-width:220px}
.tb-pageTitle{margin:0;font-size:22px;line-height:1.2;font-weight:650;letter-spacing:-.02em}
.tb-pageIntro{margin:var(--tb-space-1) 0 0;color:var(--dsw-alias-label-secondary);font-size:13px}
.tb-tools{display:flex;align-items:center;gap:var(--tb-space-3);flex-wrap:wrap;justify-content:flex-end}
.tb-counts{display:flex;align-items:center;gap:var(--tb-space-1);flex-wrap:wrap;padding:var(--tb-space-1);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}
.tb-count{display:inline-flex;align-items:center;gap:var(--tb-space-1);padding:var(--tb-space-1) var(--tb-space-2);border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary);white-space:nowrap;font-size:12px}
.tb-count strong{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);font-weight:650}
.tb-countGlyph{display:inline-block;flex:0 0 auto;color:var(--dsw-alias-label-tertiary);vertical-align:middle}
.tb-count[data-state=running] .tb-countGlyph{color:var(--dsw-alias-state-business-primary)}
.tb-count[data-state=attention] .tb-countGlyph{color:var(--dsw-alias-state-error-primary)}
.tb-count[data-state=background] .tb-countGlyph{color:var(--dsw-alias-state-warn-primary)}
.tb-count[data-state=continuable] .tb-countGlyph{color:var(--dsw-alias-state-success-primary)}
.tb-count[data-state=ended] .tb-countGlyph{color:var(--dsw-alias-label-tertiary)}
.tb-search{display:flex;align-items:center;gap:var(--tb-space-2);min-width:250px;max-width:340px;flex:1 1 250px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.tb-search:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.tb-search input{flex:1;min-width:0;height:32px;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit}
.tb-search input::placeholder{color:var(--dsw-alias-label-tertiary)}
.tb-searchClear{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;line-height:0}
.tb-searchClear svg{display:block}
.tb-searchClear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-srOnly{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.tb-iconButton{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer}
.tb-iconButton:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-refresh:disabled{opacity:.55;cursor:default}
.tb-button{display:inline-flex;align-items:center;gap:var(--tb-space-1);height:28px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.tb-button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-button:disabled{opacity:.55;cursor:default}
.tb-buttonSmall{align-self:flex-start;height:25px;padding:0 var(--tb-space-2);margin-top:var(--tb-space-2)}
.tb-page button:focus-visible,.tb-page input:focus-visible,.tb-page summary:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.tb-connection{display:inline-flex;align-items:center;gap:var(--tb-space-1);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.tb-connectionDot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.tb-connection[data-connection=connected] .tb-connectionDot{background:var(--dsw-alias-state-success-primary)}
.tb-connection[data-connection=reconnecting] .tb-connectionDot{background:var(--dsw-alias-state-warn-primary)}
.tb-connection[data-connection=offline] .tb-connectionDot{background:var(--dsw-alias-state-error-primary)}
.tb-results{margin:0 0 var(--tb-space-3);color:var(--dsw-alias-label-tertiary);font-size:12px}
.tb-noticePanel{display:flex;flex-direction:column;align-items:flex-start;gap:var(--tb-space-2);max-width:560px;margin:var(--tb-space-4) auto;padding:var(--tb-space-4);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.tb-noticePanel h2{margin:0;color:var(--dsw-alias-label-primary);font-size:16px}
.tb-noticePanel p{margin:0}
.tb-board{display:grid;grid-template-columns:repeat(5,minmax(230px,1fr));gap:var(--tb-space-3);align-items:start;overflow-x:auto;padding-bottom:var(--tb-space-2);scrollbar-gutter:stable;scrollbar-width:thin}
.tb-board::-webkit-scrollbar{height:8px}
.tb-board::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px}
.tb-column{min-width:0;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.tb-columnHead{display:flex;align-items:center;gap:var(--tb-space-2);padding:var(--tb-space-2) var(--tb-space-3);border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.tb-columnHead h2{margin:0;font-size:12px;font-weight:650;letter-spacing:.01em;color:var(--dsw-alias-label-secondary);text-transform:none}
.tb-columnGlyph{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,currentColor 10%,transparent)}
.tb-column[data-state=running] .tb-columnGlyph{color:var(--dsw-alias-state-business-primary)}
.tb-column[data-state=attention] .tb-columnGlyph{color:var(--dsw-alias-state-error-primary)}
.tb-column[data-state=background] .tb-columnGlyph{color:var(--dsw-alias-state-warn-primary)}
.tb-column[data-state=continuable] .tb-columnGlyph{color:var(--dsw-alias-state-success-primary)}
.tb-columnCount{margin-left:auto;min-width:20px;padding:0 var(--tb-space-2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums;text-align:center}
.tb-columnBody{display:flex;flex-direction:column;gap:var(--tb-space-3);padding:var(--tb-space-3);max-height:calc(100vh - 230px);overflow-y:auto;scrollbar-gutter:stable;scroll-padding-block:var(--tb-space-3)}
.tb-columnEmpty{margin:0;padding:var(--tb-space-4) var(--tb-space-2);color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}
.tb-card{display:flex;flex:0 0 auto;flex-direction:column;gap:var(--tb-space-2);padding:var(--tb-space-3);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base)}
.tb-card:hover{border-color:var(--dsw-alias-border-l2)}
.tb-card[data-state=attention]{border-left:3px solid var(--dsw-alias-state-error-primary)}
.tb-card[data-state=running]{border-left:3px solid var(--dsw-alias-state-business-primary)}
.tb-card[data-state=background]{border-left:3px solid var(--dsw-alias-state-warn-primary)}
.tb-card[data-state=continuable]{border-left:3px solid var(--dsw-alias-state-success-primary)}
.tb-cardHead{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--tb-space-2)}
.tb-title{padding:0;border:0;min-height:24px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;font-weight:650;text-align:left;cursor:pointer;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.35}
.tb-title:hover{text-decoration:underline;text-underline-offset:2px}
.tb-stateBadge{display:inline-flex;align-items:center;gap:var(--tb-space-1);flex:0 0 auto;padding:2px var(--tb-space-2);border-radius:999px;font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover);white-space:nowrap}
.tb-stateGlyph{display:inline-block;flex:0 0 auto;vertical-align:middle}
.tb-stateBadge[data-state=running] .tb-stateGlyph{color:var(--dsw-alias-state-business-primary)}
.tb-stateBadge[data-state=attention] .tb-stateGlyph{color:var(--dsw-alias-state-error-primary)}
.tb-stateBadge[data-state=background] .tb-stateGlyph{color:var(--dsw-alias-state-warn-primary)}
.tb-stateBadge[data-state=continuable] .tb-stateGlyph{color:var(--dsw-alias-state-success-primary)}
.tb-stateBadge[data-state=ended] .tb-stateGlyph{color:var(--dsw-alias-label-tertiary)}
.tb-reason{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.tb-meta{display:flex;flex-wrap:wrap;gap:var(--tb-space-1) var(--tb-space-3);color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-metaPath{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left}
.tb-facts{display:flex;flex-direction:column;gap:var(--tb-space-1);padding:var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);font-size:11px;color:var(--dsw-alias-label-secondary)}
.tb-fact{display:flex;gap:var(--tb-space-1);min-width:0}
.tb-factKey{flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}
.tb-factTool{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-inProgress{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-summary{display:flex;flex-direction:column;gap:var(--tb-space-1);padding:var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-2)}
.tb-summary[data-tone=error]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l1))}
.tb-summaryHead{display:flex;align-items:center;justify-content:space-between;gap:var(--tb-space-2)}
.tb-summaryLabel{font-size:11px;color:var(--dsw-alias-label-tertiary);letter-spacing:.02em}
.tb-summaryBadge{display:inline-flex;align-items:center;gap:var(--tb-space-1);padding:1px var(--tb-space-1);border-radius:999px;font-size:10px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);white-space:nowrap}
.tb-summaryBadge[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.tb-summaryBadge[data-tone=busy]{color:var(--dsw-alias-state-business-primary)}
.tb-summaryBadge[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.tb-summaryBadge[data-tone=muted]{color:var(--dsw-alias-label-tertiary)}
.tb-summaryUpdated{color:var(--dsw-alias-label-tertiary);font-size:10px}
.tb-summaryHeadline{margin:var(--tb-space-1) 0 0;font-size:12px;font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.tb-summaryProgress{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.tb-summaryEmpty{margin:var(--tb-space-1) 0 0;color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-summaryHint{margin:var(--tb-space-1) 0 0;color:var(--dsw-alias-state-warn-primary);font-size:10px;line-height:1.35}
.tb-deterministic{margin:0;color:var(--dsw-alias-label-tertiary);font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-cardMeta{display:flex;flex-wrap:wrap;gap:var(--tb-space-1) var(--tb-space-3);color:var(--dsw-alias-label-tertiary);font-size:10px}
.tb-freshnessRow{display:flex;flex-wrap:wrap;gap:var(--tb-space-1)}
.tb-freshness{padding:1px var(--tb-space-1);border-radius:999px;font-size:10px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-interactive-bg-hover)}
.tb-freshness[data-tone=warn]{color:var(--dsw-alias-state-warn-primary)}
.tb-cardActions{display:flex;align-items:center;gap:var(--tb-space-1);flex-wrap:wrap;padding-top:var(--tb-space-1)}
.tb-cardActions .tb-iconButton{width:27px;height:27px}
.tb-chevronOpen{transform:rotate(90deg)}
.tb-detail{display:flex;flex-direction:column;gap:var(--tb-space-2);padding-top:var(--tb-space-2);border-top:1px dashed var(--dsw-alias-border-l1)}
.tb-detail[hidden]{display:none}
.tb-detailGrid{display:grid;grid-template-columns:auto 1fr;gap:var(--tb-space-1) var(--tb-space-2);margin:0;font-size:11px}
.tb-detailGrid dt{color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.tb-detailGrid dd{margin:0;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.tb-detailGrid dd[data-risk=yes]{color:var(--dsw-alias-state-warn-primary)}
.tb-jobList,.tb-todoList{display:flex;flex-direction:column;gap:var(--tb-space-1);margin:0;padding:0;list-style:none;font-size:11px}
.tb-jobRow{display:flex;align-items:center;gap:var(--tb-space-1);min-width:0}
.tb-jobDot{width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.tb-jobRow[data-status=running] .tb-jobDot{background:var(--dsw-alias-state-warn-primary)}
.tb-jobRow[data-status=failed] .tb-jobDot{background:var(--dsw-alias-state-error-primary)}
.tb-jobRow[data-status=completed] .tb-jobDot{background:var(--dsw-alias-state-success-primary)}
.tb-jobRow[data-status=killed] .tb-jobDot{background:var(--dsw-alias-label-tertiary)}
.tb-jobName{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.tb-jobStatus{flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}
.tb-jobIncomplete{flex:0 0 auto;padding:1px var(--tb-space-1);border-radius:999px;color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);font-size:9px}
.tb-todoRow{display:flex;gap:var(--tb-space-1);min-width:0;color:var(--dsw-alias-label-secondary)}
.tb-todoRow span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-todoRow[data-status=completed]{color:var(--dsw-alias-label-tertiary);text-decoration:line-through}
.tb-todoRow[data-status=in_progress]{color:var(--dsw-alias-state-business-primary)}
.tb-todoGlyph{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:12px;color:var(--dsw-alias-label-tertiary)}
.tb-todoRow[data-status=completed] .tb-todoGlyph{color:var(--dsw-alias-state-success-primary)}
.tb-todoRow[data-status=in_progress] .tb-todoGlyph{color:var(--dsw-alias-state-business-primary)}
.tb-todoRow[data-status=pending] .tb-todoGlyph{color:var(--dsw-alias-label-tertiary)}
.tb-toast{position:fixed;right:20px;bottom:20px;z-index:20;display:flex;align-items:center;gap:var(--tb-space-3);max-width:min(420px,calc(100vw - 40px));padding:var(--tb-space-2) var(--tb-space-2) var(--tb-space-2) var(--tb-space-3);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 8px 24px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);font-size:12px}
.tb-toastClose{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;font-size:15px}
.tb-toastClose:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-spin{animation:tb-spin 1s linear infinite}
@keyframes tb-spin{to{transform:rotate(360deg)}}
@media (max-width:1200px){.tb-board{grid-template-columns:repeat(5,260px)}}
@media (max-width:760px){.tb-top{align-items:flex-start}.tb-tools{width:100%;justify-content:flex-start}.tb-counts{order:3;width:100%;justify-content:space-between}.tb-search{max-width:none}.tb-board{grid-template-columns:1fr;overflow-x:visible}.tb-columnBody{max-height:none}.tb-metaPath{direction:ltr}}
@media (prefers-reduced-motion:reduce){.tb-spin{animation:none}.tb-page *{scroll-behavior:auto}}
.tb-appbar{position:relative;z-index:32;display:flex;align-items:center;justify-content:space-between;gap:var(--tb-space-3);flex-wrap:wrap;margin-bottom:var(--tb-space-4)}
.tb-modules{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}
.tb-module{display:inline-flex;align-items:center;gap:var(--tb-space-1);height:30px;padding:0 var(--tb-space-3);border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.tb-module:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-module[data-active=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);font-weight:600}
.tb-appbarRight{display:flex;align-items:center;gap:var(--tb-space-3);flex-wrap:wrap;justify-content:flex-end}
.tb-globalConn{display:inline-flex;align-items:center;gap:var(--tb-space-1);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.tb-globalConn[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.tb-globalConn[data-tone=warn]{color:var(--dsw-alias-state-warn-primary)}
.tb-statusDot{width:7px;height:7px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
[data-tone=ok]>.tb-statusDot,.tb-pickerStatus[data-tone=ok] .tb-statusDot,.tb-conn[data-tone=ok] .tb-statusDot{background:var(--dsw-alias-state-success-primary)}
[data-tone=error]>.tb-statusDot,.tb-pickerStatus[data-tone=error] .tb-statusDot,.tb-conn[data-tone=error] .tb-statusDot{background:var(--dsw-alias-state-error-primary)}
[data-tone=warn]>.tb-statusDot,.tb-pickerStatus[data-tone=warn] .tb-statusDot{background:var(--dsw-alias-state-warn-primary)}
[data-tone=busy]>.tb-statusDot,.tb-pickerStatus[data-tone=busy] .tb-statusDot{background:var(--dsw-alias-state-business-primary)}
.tb-picker{position:relative;display:flex;min-width:0;max-width:100%}
.tb-pickerButton{display:inline-flex;align-items:center;gap:var(--tb-space-2);height:32px;min-width:0;max-width:min(320px,60vw);padding:0 var(--tb-space-3);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1;cursor:pointer;transition:background .15s ease}
.tb-pickerButton:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-chevron{display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary)}
.tb-pickerButton .tb-chevron{flex:0 0 auto;line-height:0}
.tb-pickerButtonLabel{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-scrim{position:fixed;inset:0;z-index:30;background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}
.tb-popover{position:absolute;z-index:31;top:calc(100% + 6px);right:0;display:flex;flex-direction:column;width:min(380px,calc(100vw - 32px));max-height:min(70vh,520px);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 40px color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);overflow:hidden}
.tb-pickerPop{position:absolute;top:calc(100% + var(--tb-space-2));right:0;left:auto;width:min(380px,calc(100vw - 2 * var(--tb-space-4)));max-width:calc(100vw - 2 * var(--tb-space-4));max-height:min(70vh,520px)}
.tb-popoverHead{display:flex;align-items:center;gap:var(--tb-space-2);padding:var(--tb-space-3) var(--tb-space-3) var(--tb-space-2)}
.tb-popoverSearch{display:flex;align-items:center;flex:1;gap:var(--tb-space-1);min-width:0;height:30px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.tb-popoverSearch:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.tb-popoverSearch input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.tb-popoverSearch input::placeholder{color:var(--dsw-alias-label-tertiary)}
.tb-popoverSearch input:focus-visible{outline:0}
.tb-search input:focus-visible,.tb-watchSearch input:focus-visible,.tb-pathField input:focus-visible{outline:0}
.tb-popoverClose{width:28px;height:28px;flex:0 0 auto}
.tb-popoverFoot{display:flex;align-items:center;justify-content:flex-end;gap:var(--tb-space-2);padding:var(--tb-space-2) var(--tb-space-3);border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.tb-pickerPop .tb-popoverFoot{background:transparent}
.tb-popoverFootSpread{justify-content:space-between}
.tb-pickerList{display:flex;flex-direction:column;gap:2px;min-height:0;overflow-y:auto;padding:var(--tb-space-1) var(--tb-space-2) var(--tb-space-2)}
.tb-pickerRow{display:flex;align-items:center;gap:var(--tb-space-2);width:100%;padding:var(--tb-space-2) var(--tb-space-3);border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer}
.tb-pickerRow:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-pickerRow[data-selected=true]{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2)}
.tb-pickerRow:focus-visible{outline-offset:-2px}
.tb-pickerRow[data-error=true] .tb-pickerName{color:var(--dsw-alias-state-error-primary)}
.tb-pickerAll{margin:0 var(--tb-space-2) var(--tb-space-1);padding:var(--tb-space-2) var(--tb-space-3);border:0;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);box-shadow:inset 0 -1px 0 var(--dsw-alias-border-l1)}
.tb-pickerAll:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-pickerAll[data-selected=true]{background:transparent;box-shadow:inset 0 -1px 0 var(--dsw-alias-border-l1)}
.tb-check{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:0 0 auto;border:1px solid var(--dsw-alias-border-l2);border-radius:4px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-on-color)}
.tb-pickerRow:hover .tb-check{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,var(--dsw-alias-border-l2))}
.tb-check[data-checked=true],.tb-check[data-indeterminate=true]{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary)}
.tb-checkDash{width:8px;height:2px;border-radius:1px;background:currentColor}
.tb-pickerText{display:flex;flex-direction:column;min-width:0;flex:1;gap:1px}
.tb-pickerName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.tb-pickerPath{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11px;direction:ltr;text-align:left}
.tb-pickerMeta{margin-left:auto;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap;font-variant-numeric:tabular-nums}
.tb-pickerStatus{display:inline-flex;align-items:center;gap:var(--tb-space-1);flex:0 1 auto;min-width:0;max-width:45%;color:var(--dsw-alias-label-tertiary)}
.tb-pickerError{max-width:140px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-state-error-primary);font-size:10px}
.tb-pickerEmpty{padding:var(--tb-space-4) var(--tb-space-3);margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}
.tb-boardPanel{display:flex;flex-direction:column;gap:var(--tb-space-3)}
.tb-boardHead{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--tb-space-3);flex-wrap:wrap}
.tb-boardHeading{display:flex;flex-direction:column;gap:var(--tb-space-1);min-width:180px}
.tb-viewToggle{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}
.tb-viewButton{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 var(--tb-space-2);border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
.tb-viewButton[data-active=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tb-watch{display:flex;flex-direction:column;gap:var(--tb-space-3)}
.tb-tabs{display:inline-flex;align-items:center;gap:2px;align-self:flex-start;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}
.tb-tab{height:28px;padding:0 var(--tb-space-3);border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.tb-tab:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-tab[data-active=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.tb-watchTools{display:flex;align-items:center;gap:var(--tb-space-2);flex-wrap:wrap}
.tb-watchSpacer{flex:1}
.tb-watchSearch{display:flex;align-items:center;gap:var(--tb-space-2);flex:1 1 300px;min-width:240px;max-width:520px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.tb-watchSearch:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.tb-watchSearch input{flex:1;min-width:0;height:32px;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit}
.tb-filterWrap{position:relative}
.tb-filterButton{height:32px}
.tb-filterButton[data-active=true]{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary)}
.tb-filterCount{padding:0 5px;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent);color:var(--dsw-alias-state-business-primary);font-size:10px}
.tb-filtersPop{left:0;right:auto;width:min(520px,calc(100vw - 32px));max-height:none;padding-bottom:0}
.tb-popoverTitle{margin:0;font-size:13px;font-weight:650}
.tb-filterGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--tb-space-2);padding:var(--tb-space-2)}
.tb-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.tb-fieldLabel{color:var(--dsw-alias-label-tertiary);font-size:10px;letter-spacing:.02em;text-transform:uppercase}
.tb-field input,.tb-field select{width:100%;height:30px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.tb-segmented{display:flex;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1)}
.tb-segment{flex:1;height:26px;border:0;border-radius:3px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
.tb-segment[data-active=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tb-toggle{display:inline-flex;align-items:center;gap:var(--tb-space-1);height:30px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.tb-toggleTrack{display:inline-flex;align-items:center;width:30px;height:17px;padding:2px;border-radius:99px;background:var(--dsw-alias-border-l2);transition:background .15s ease}
.tb-toggleThumb{width:13px;height:13px;border-radius:50%;background:var(--dsw-alias-bg-base);transition:transform .15s ease}
.tb-toggle[data-active=true] .tb-toggleTrack{background:var(--dsw-alias-state-success-primary)}
.tb-toggle[data-active=true] .tb-toggleThumb{transform:translateX(13px)}
.tb-checkField{display:flex;align-items:center;gap:var(--tb-space-2);color:var(--dsw-alias-label-secondary);font-size:12px;cursor:pointer}
.tb-banner{display:flex;align-items:center;gap:var(--tb-space-2);padding:var(--tb-space-2) var(--tb-space-3);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l1));border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);color:var(--dsw-alias-state-error-primary);font-size:12px}
.tb-banner > span{flex:1}
.tb-banner .tb-button{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.tb-bannerRich{align-items:flex-start}
.tb-failures{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.tb-failureSummary{margin:0;font-weight:600}
.tb-failureList{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
.tb-failureRow{display:flex;align-items:center;gap:var(--tb-space-2);flex-wrap:wrap;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.tb-failureText{display:inline-flex;align-items:baseline;gap:3px;min-width:0;flex-wrap:wrap}
.tb-failureName{padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:650;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.tb-failureReason{color:var(--dsw-alias-state-error-primary)}
.tb-failureNext{flex:1;min-width:140px;color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-failureToggle{align-self:flex-start;padding:0;border:0;background:transparent;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:11px;text-decoration:underline;cursor:pointer}
.tb-failureDetail{flex:1 1 100%;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.tb-failureDetail summary{cursor:pointer;color:var(--dsw-alias-label-secondary)}
.tb-failureDetail code{display:block;margin-top:2px;padding:4px 6px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.tb-watchActions{display:flex;align-items:center;gap:var(--tb-space-2);flex-wrap:wrap}
.tb-invalidPanel{display:flex;flex-direction:column;gap:var(--tb-space-2);padding:var(--tb-space-3);border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));border-radius:var(--dsw-radius-lg);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent)}
.tb-invalidHead{display:flex;align-items:center;justify-content:space-between;gap:var(--tb-space-2)}
.tb-invalidTitle{margin:0;font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary)}
.tb-invalidHint{margin:0;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.tb-invalidEmpty{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary)}
.tb-invalidList{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
.tb-invalidRow{display:flex;align-items:center;gap:var(--tb-space-2);flex-wrap:wrap;min-width:0;font-size:12px}
.tb-invalidName{min-width:120px;font-weight:650;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-invalidNext{flex:1;min-width:120px;color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-trow[data-highlight=true]{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,transparent)}
.tb-table{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);overflow-x:auto;overflow-y:hidden;scrollbar-width:thin}
.tb-table::-webkit-scrollbar{height:8px}
.tb-table::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px}
.tb-thead,.tb-trow{display:grid;grid-template-columns:var(--tb-cols);align-items:center;min-width:var(--tb-min,900px);gap:0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.tb-thead{background:var(--dsw-alias-bg-layer-2);position:sticky;top:0;z-index:1}
.tb-th{padding:var(--tb-space-2) var(--tb-space-2);color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-trow{background:transparent}
.tb-trow:last-child{border-bottom:0}
.tb-trow:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-td{display:flex;align-items:center;gap:var(--tb-space-1);min-width:0;padding:var(--tb-space-2);color:var(--dsw-alias-label-secondary);font-size:12px;overflow:hidden}
.tb-watchTable[data-tab=issues]{--tb-cols:74px minmax(260px,2.4fr) 92px minmax(160px,1.1fr) 138px 96px 136px;--tb-min:960px}
.tb-watchTable[data-tab=prs]{--tb-cols:74px minmax(260px,2.4fr) 132px 108px 112px 138px 96px 136px;--tb-min:1060px}
.tb-watchTable[data-tab=projects]{--tb-cols:minmax(260px,2fr) 96px 96px 112px 138px 118px 96px;--tb-min:920px}
.tb-skeletonTable .tb-thead,.tb-skeletonTable .tb-trow{grid-template-columns:repeat(7,minmax(0,1fr));--tb-min:720px}
.tb-skeletonRow:hover{background:transparent}
.tb-skel{display:block;width:100%;height:10px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 18%,transparent);animation:tb-pulse 1.4s ease-in-out infinite}
.tb-skel[data-width=short]{width:62%}
@keyframes tb-pulse{50%{opacity:.45}}
.tb-colId{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.tb-colTitle{flex-direction:column;align-items:flex-start;gap:3px}
.tb-rowTitle{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;text-decoration:none}
a.tb-rowTitle:hover{text-decoration:underline;text-underline-offset:2px}
.tb-rowContext{display:flex;align-items:center;gap:5px;min-width:0;width:100%;overflow:hidden;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}
.tb-rowContextText{overflow:hidden;text-overflow:ellipsis}
.tb-colChain{flex-wrap:wrap;gap:4px}
.tb-colTime{color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}
.tb-colAction{justify-content:flex-end;overflow:visible}
.tb-table .tb-buttonSmall{margin-top:0;height:26px}
.tb-stateText{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}
.tb-stateText[data-state=running]{color:var(--dsw-alias-state-business-primary)}
.tb-stateText[data-state=attention]{color:var(--dsw-alias-state-error-primary)}
.tb-stateText[data-state=background]{color:var(--dsw-alias-state-warn-primary)}
.tb-stateText[data-state=continuable]{color:var(--dsw-alias-state-success-primary)}
.tb-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:2px 7px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font-size:10px;white-space:nowrap}
.tb-chip[data-tone=ok]{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent)}
.tb-chip[data-tone=error]{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent)}
.tb-chip[data-tone=warn]{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 11%,transparent)}
.tb-chip[data-tone=busy]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent)}
.tb-chip[data-tone=accent]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent)}
.tb-chipLabel{overflow:hidden;text-overflow:ellipsis}
.tb-chip svg{flex:0 0 auto}
.tb-inlineBadge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-tertiary);font-size:10px;white-space:nowrap}
.tb-inlineBadge[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.tb-muted{color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-taskChip{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border:0;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;white-space:nowrap;cursor:pointer}
.tb-taskChip[data-state=running]{color:var(--dsw-alias-state-business-primary)}
.tb-taskChip[data-state=attention]{color:var(--dsw-alias-state-error-primary)}
.tb-taskChip[data-state=background]{color:var(--dsw-alias-state-warn-primary)}
.tb-taskChip[data-state=continuable]{color:var(--dsw-alias-state-success-primary)}
.tb-taskChip[data-state=ended]{color:var(--dsw-alias-label-tertiary)}
.tb-reviewers{display:inline-flex;align-items:center;gap:3px;min-width:0}
.tb-reviewer{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:8px;font-weight:650;letter-spacing:.02em;border:1px solid var(--dsw-alias-border-l1)}
.tb-reviewer[data-state=approved]{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.tb-reviewer[data-state=changes_requested]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.tb-reviewer[data-state=pending]{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.tb-reviewerMore{width:auto;padding:0 5px;border-radius:999px;font-size:9px}
.tb-source{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font-size:10px;white-space:nowrap}
.tb-source[data-kind=github]{color:var(--dsw-alias-state-business-primary)}
.tb-colProject{gap:var(--tb-space-2)}
.tb-projectIcon{display:inline-flex;flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}
.tb-projectText{display:flex;flex-direction:column;min-width:0;flex:1;gap:1px}
.tb-projectName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:600}
.tb-projectPath{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:10px;direction:ltr;text-align:left}
.tb-projectError{max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-state-error-primary);font-size:10px}
.tb-trow[data-error=true] .tb-projectName{color:var(--dsw-alias-state-error-primary)}
.tb-projectRemove{width:24px;height:24px;flex:0 0 auto;border-color:transparent;background:transparent}
.tb-projectRemove[data-confirm=true]{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.tb-colNumber{font-variant-numeric:tabular-nums;white-space:nowrap}
.tb-colNumber strong{color:var(--dsw-alias-label-primary)}
.tb-runningCount{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums}
.tb-runningCount[data-active=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:var(--dsw-alias-state-business-primary)}
.tb-conn{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;font-size:11px}
.tb-conn[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.tb-conn[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.tb-conn[data-tone=busy]{color:var(--dsw-alias-state-business-primary)}
.tb-colAutoClaim{justify-content:flex-start}
.tb-startMenuWrap{display:inline-flex;flex-direction:column;align-items:flex-end;gap:4px;min-width:0}
.tb-menu{position:relative;z-index:31;display:flex;flex-direction:column;min-width:150px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-overlay);box-shadow:0 12px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent)}
.tb-menuItem{display:flex;align-items:center;gap:var(--tb-space-2);height:28px;padding:0 var(--tb-space-2);border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;text-align:left;cursor:pointer;white-space:nowrap}
.tb-menuItem:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-audit{display:flex;flex-direction:column;gap:var(--tb-space-2);padding:var(--tb-space-3);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.tb-auditTitle{margin:0;font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary)}
.tb-auditEmpty{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-auditList{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
.tb-auditRow{display:flex;align-items:center;gap:var(--tb-space-2);width:100%;padding:5px 6px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;text-align:left;cursor:pointer}
.tb-auditRow:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-auditTrigger{flex:0 0 auto;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-tertiary);font-size:9px}
.tb-auditTrigger[data-trigger=auto]{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent)}
.tb-auditText{display:flex;align-items:baseline;gap:var(--tb-space-2);min-width:0;flex:1;overflow:hidden}
.tb-auditText strong{flex:0 0 auto;color:var(--dsw-alias-label-primary);font-weight:600}
.tb-auditText span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}
.tb-auditSession{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-family:var(--dsw-font-family-mono,monospace);font-size:10px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-boardList{--tb-cols:34px minmax(240px,2fr) 106px minmax(200px,1.7fr) 94px 92px;--tb-min:840px}
.tb-listRow{width:100%;border:0;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0}
.tb-listRow:last-child{border-bottom:0}
.tb-listRow:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-listDot{justify-content:center}
.tb-listDot svg{display:block;color:var(--dsw-alias-label-tertiary)}
.tb-listDot[data-state=running] svg{color:var(--dsw-alias-state-business-primary)}
.tb-listDot[data-state=attention] svg{color:var(--dsw-alias-state-error-primary)}
.tb-listDot[data-state=background] svg{color:var(--dsw-alias-state-warn-primary)}
.tb-listDot[data-state=continuable] svg{color:var(--dsw-alias-state-success-primary)}
.tb-listSummary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;line-height:var(--dsw-line-height,1.45);color:var(--dsw-alias-label-secondary)}
.tb-groupControl{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 var(--tb-space-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.tb-groupControl select{height:28px;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;cursor:pointer}
.tb-groups{display:flex;flex-direction:column;gap:var(--tb-space-4)}
.tb-group{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.tb-groupHead{display:flex;align-items:center;gap:var(--tb-space-2);width:100%;padding:var(--tb-space-2) var(--tb-space-3);border:0;background:var(--dsw-alias-bg-layer-2);color:inherit;font:inherit;cursor:pointer;text-align:left}
.tb-groupHead:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tb-groupChevron{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
.tb-groupHead[aria-expanded=false] .tb-groupChevron{transform:rotate(-90deg)}
.tb-groupTitle{margin:0;font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.tb-groupCount{margin-left:auto;flex:0 0 auto;min-width:20px;padding:0 var(--tb-space-2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums;text-align:center}
.tb-groupBody{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:var(--tb-space-3);padding:var(--tb-space-3);max-height:calc(100vh - 260px);overflow-y:auto;scrollbar-gutter:stable}
.tb-groupBody[hidden]{display:none}
.tb-groupBody .tb-card{min-width:0}
.tb-groupBody .tb-columnEmpty{grid-column:1/-1}
@keyframes tb-settings-in{from{opacity:.98;transform:translate(-50%,calc(-50% + 6px))}to{opacity:1;transform:translate(-50%,-50%)}}
.tb-settingsDialog{position:fixed;z-index:40;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;width:min(520px,calc(100vw - 32px));max-height:min(640px,88vh);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-overlay);box-shadow:0 2px 10px color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent),0 24px 64px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);animation:tb-settings-in .16s ease-out}
.tb-settingsHead{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 14px}
.tb-settingsHeading{display:flex;flex-direction:column;gap:4px;min-width:0}
.tb-settingsEyebrow{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.tb-settingsTitle{margin:0;font-size:17px;font-weight:650;line-height:1.25}
.tb-settingsIntro{margin:0;max-width:42ch;color:var(--dsw-alias-label-secondary);font-size:12px}
.tb-settingsClose{flex:0 0 auto}
.tb-settingsBody{display:flex;flex:1 1 auto;flex-direction:column;gap:14px;min-height:0;padding:4px 20px 20px;overflow-y:auto}
.tb-fieldGroup{display:flex;flex-direction:column;gap:6px;min-width:0}
.tb-pathField{display:flex;align-items:center;gap:8px;height:38px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.tb-pathField:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.tb-pathField>svg{flex:0 0 auto}
.tb-pathField input{flex:1;min-width:0;height:36px;padding:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family-mono,monospace);font-size:12.5px}
.tb-pathField input::placeholder{color:var(--dsw-alias-label-tertiary)}
.tb-pathClear{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;line-height:0}
.tb-pathClear svg{display:block}
.tb-pathClear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tb-pathMeta{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:baseline;font-size:11.5px}
.tb-pathMetaLabel{color:var(--dsw-alias-label-tertiary)}
.tb-pathValue{color:var(--dsw-alias-label-secondary);font-family:var(--dsw-font-family-mono,monospace);font-size:11.5px;overflow-wrap:anywhere}
.tb-settingsHintRow{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.tb-linkButton{padding:0;border:0;background:transparent;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:11.5px;white-space:nowrap;cursor:pointer}
.tb-linkButton:hover{text-decoration:underline}
.tb-settingsAlert{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);color:var(--dsw-alias-label-primary);font-size:12px}
.tb-settingsAlert .tb-button{flex:0 0 auto;margin-left:auto}
.tb-settingsNote{display:flex;align-items:center;gap:6px;margin:0;color:var(--dsw-alias-state-success-primary);font-size:12px}
.tb-settingsFoot{display:flex;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:0 0 var(--dsw-radius-lg) var(--dsw-radius-lg)}
.tb-settingsSpacer{flex:1}
.tb-settingsReset{color:var(--dsw-alias-label-tertiary)}
@media (max-width:640px){.tb-settingsDialog{top:auto;right:8px;bottom:8px;left:8px;width:auto;max-height:88vh;transform:none;animation:none}}
@media (prefers-reduced-motion:reduce){.tb-settingsDialog{animation:none}.tb-groupChevron{transition:none}}
.tb-dialog{position:fixed;z-index:40;top:12vh;left:50%;transform:translateX(-50%);width:min(460px,calc(100vw - 32px));display:flex;flex-direction:column;gap:var(--tb-space-3);padding:var(--tb-space-4);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-overlay);box-shadow:0 24px 60px color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent)}
.tb-dialogTitle{margin:0;font-size:15px;font-weight:650}
.tb-dialogHint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px}
.tb-dialogError{margin:0;color:var(--dsw-alias-state-error-primary);font-size:11px}
.tb-dialogActions{display:flex;justify-content:flex-end;gap:var(--tb-space-2)}
.tb-buttonPrimary{background:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base)}
.tb-buttonPrimary:hover{background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base);filter:brightness(1.05)}
.tb-buttonPrimary:disabled{filter:none}
@media (max-width:760px){.tb-appbar{align-items:flex-start}.tb-appbarRight{width:100%;justify-content:flex-start}.tb-picker{flex:1 1 260px;min-width:0}.tb-pickerButton{width:100%;max-width:none}.tb-pickerPop{width:min(380px,calc(100vw - 2 * var(--tb-space-4)))}.tb-modules{width:100%;justify-content:space-between}.tb-module{flex:1;justify-content:center}.tb-filterGrid{grid-template-columns:1fr}.tb-filtersPop{position:fixed;top:auto;bottom:12px;left:12px;right:12px;width:auto;max-height:70vh;overflow-y:auto}.tb-dialog{top:auto;bottom:12px;transform:translateX(-50%);max-height:80vh;overflow-y:auto}.tb-watchSearch{max-width:none}.tb-auditSession{display:none}}
/* Responsive breakpoint table: <=480 wrap text, <=640 stack board list, <=760 one column, >=1800 cap page. */
@media (max-width:640px){
.tb-boardList{--tb-min:0}
.tb-boardList .tb-thead{display:none}
.tb-boardList .tb-listRow{display:grid;grid-template-columns:16px minmax(0,1fr) auto;grid-template-areas:"dot title time" ". source state" "summary summary summary";align-items:start;gap:var(--tb-space-1) var(--tb-space-2);min-width:0;padding:var(--tb-space-2) var(--tb-space-3)}
.tb-boardList .tb-td{min-width:0;padding:0;overflow:visible}
.tb-boardList .tb-listDot{grid-area:dot;justify-content:flex-start;padding-top:1px}
.tb-boardList .tb-colTitle{grid-area:title;gap:1px}
.tb-boardList .tb-colSource{grid-area:source;justify-self:start}
.tb-boardList .tb-colState{grid-area:state;justify-self:end}
.tb-boardList .tb-colTime{grid-area:time;justify-self:end;text-align:right}
.tb-boardList .tb-listSummary{grid-area:summary;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:anywhere}
.tb-boardList .tb-rowContext{white-space:normal}
.tb-boardList .tb-rowTitle,.tb-boardList .tb-rowContextText{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:anywhere}
.tb-watchTable{--tb-min:0}
.tb-watchTable .tb-thead{display:none}
.tb-watchTable .tb-trow{display:flex;flex-wrap:wrap;align-items:center;gap:var(--tb-space-1) var(--tb-space-2);min-width:0;padding:var(--tb-space-2) var(--tb-space-3)}
.tb-watchTable .tb-td{min-width:0;padding:0;overflow:visible}
.tb-watchTable .tb-colTitle{flex:1 1 100%}
.tb-watchTable .tb-colAction{margin-left:auto}
}
@media (max-width:480px){
.tb-inProgress,.tb-deterministic{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:anywhere}
.tb-metaPath{white-space:normal;overflow-wrap:anywhere;direction:ltr;text-align:left}
}
@media (min-width:1800px){.tb-page{max-width:1800px;margin-inline:auto}}
`;

    function insertStyles(ctx) {
      let seat;
      try {
        seat = ctx.styles;
      } catch {
        seat = undefined;
      }
      if (seat !== undefined && seat !== null && typeof seat.insert === 'function') return seat.insert(CSS);
      const tag = document.createElement('style');
      tag.dataset.plugin = PACKAGE_ID;
      tag.dataset.pluginCss = PACKAGE_ID + '/task-dashboard.css';
      tag.textContent = CSS;
      document.head.appendChild(tag);
      return () => { tag.remove(); };
    }

    const mount = {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => insertStyles(ctx), 'task-dashboard: stylesheet');
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-dashboard: dictionaries');
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'task-dashboard',
          locale: NS,
          inject: () => ({
            openSession: (sessionId) => { ctx.uiWorkspace.openSession(sessionId); },
          }),
        }, TaskDashboardPage));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'task-dashboard',
          order: 30,
          locale: NS,
          label: () => t('panel.label'),
        }, TaskDashboardIcon));
      },
    };

    // __TEST_EXPORTS__

    return mount;
  },
});
