window.__ModuleLoader__.load({
  id: '@tanzz/dsh-task-board',
  factory(require) {
    const React = require('react');
    const { useCallback, useEffect, useMemo, useRef, useState } = React;
    const h = React.createElement;
    const el = (type, props, ...children) => h(type, props, ...children.filter(
      (child) => child !== null && child !== undefined && child !== false && child !== true,
    ));

    const PACKAGE_ID = '@tanzz/dsh-task-board';
    const NS = 'task-board';
    const STATE_ROUTE = '/task-board/state';
    const EVENTS_ROUTE = '/task-board/events';
    const SUMMARY_ROUTE = '/task-board/summary';
    const REQUEST_TIMEOUT_MS = 10000;
    const STATE_ORDER = ['running', 'attention', 'background', 'continuable', 'ended'];
    const STATE_TONE = {
      running: 'business',
      attention: 'error',
      background: 'warn',
      continuable: 'success',
      ended: 'muted',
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
    };

    const en = {
      'meta.title': 'Task Board',
      'meta.description': 'Progress, background jobs, and semantic summaries across DSH sessions in five columns.',
      'panel.label': 'Tasks',
      'panel.title': 'Task Board',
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
      'note.offline': 'Cannot reach the Task Board service.',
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
          if (!response.ok) throw new Error(`http ${response.status}`);
          const value = await response.json();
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

    function TaskBoardIcon({ size = 18, active }) {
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

    function TaskBoardPage(props) {
      const { t, openSession } = props;
      const api = useMemo(() => createClientApi(), []);
      const [tasks, setTasks] = useState([]);
      const [status, setStatus] = useState('loading');
      const [connection, setConnection] = useState('connecting');
      const [query, setQuery] = useState('');
      const [expanded, setExpanded] = useState(() => new Set());
      const [busy, setBusy] = useState(() => new Set());
      const [note, setNote] = useState(null);
      const mounted = useRef(true);
      const hasData = useRef(false);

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
          return false;
        }
      }, [api, notify]);

      useEffect(() => {
        mounted.current = true;
        void refresh();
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
      }, [refresh]);

      useEffect(() => {
        if (note === null) return undefined;
        const timer = setTimeout(() => { if (mounted.current) setNote(null); }, 3200);
        return () => clearTimeout(timer);
      }, [note]);

      const view = useMemo(() => groupTasks(tasks, query), [tasks, query]);
      const attention = view.counts.attention;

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

      const openTask = useCallback((sessionId) => {
        try {
          openSession?.(sessionId);
        } catch {
          notify('note.openFailed');
        }
      }, [openSession, notify]);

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

      const subtitle = t('panel.subtitle', { count: view.total, attention });
      const connectionLabel = t('connection.' + connection);

      return el('section', { className: 'tb-page', 'aria-label': t('panel.title') },
        el('header', { className: 'tb-top' },
          el('div', { className: 'tb-heading' },
            el('h1', { className: 'tb-pageTitle' }, t('panel.title')),
            el('p', { className: 'tb-pageIntro' }, subtitle),
          ),
          el('div', { className: 'tb-tools' },
            el('div', { className: 'tb-counts', 'aria-label': t('board.counts') },
              STATE_ORDER.map((state) => el('span', {
                key: state, className: 'tb-count', 'data-state': state,
              },
                el(StateIcon, { state, size: 13, className: 'tb-countGlyph' }),
                el('span', null, t('column.' + state)),
                el('strong', null, view.counts[state]),
              )),
            ),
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
              }, el(Glyph, { name: 'close', size: 12 })) : null,
            ),
            el('button', {
              type: 'button', className: 'tb-iconButton tb-refresh',
              onClick: manualRefresh, title: t('action.refresh'), 'aria-label': t('card.refreshAria'),
            }, el(Glyph, { name: 'refresh', size: 15 })),
            el('span', { className: 'tb-connection', 'data-connection': connection, role: 'status', 'aria-live': 'polite' },
              el('span', { className: 'tb-connectionDot', 'aria-hidden': true }),
              connectionLabel,
            ),
          ),
        ),
        query.length > 0 ? el('p', { className: 'tb-results' },
          t('search.results', { count: view.visible, total: view.total })) : null,
        status === 'loading' && tasks.length === 0
          ? el('div', { className: 'tb-noticePanel' }, el(Glyph, { name: 'spinner', size: 18 }), t('note.loading'))
          : status === 'offline' && tasks.length === 0
            ? el('div', { className: 'tb-noticePanel', role: 'alert' },
              el('h2', null, t('note.offline')),
              el('p', null, t('note.retryHint')),
              el('button', { type: 'button', className: 'tb-button', onClick: manualRefresh },
                el(Glyph, { name: 'refresh', size: 13 }), t('action.retry')))
            : tasks.length === 0
              ? el('div', { className: 'tb-noticePanel' },
                el('h2', null, t('note.noTasks')),
                el('p', null, t('note.noTasksBody')))
              : null,
        tasks.length > 0 ? el('div', { className: 'tb-board', 'aria-label': t('board.aria', { count: view.visible }) },
          view.columns.map((column) => el('section', {
            key: column.state, className: 'tb-column', 'data-state': column.state,
            'aria-label': `${t('column.' + column.state)} (${column.count})`,
          },
            el('header', { className: 'tb-columnHead' },
              el('span', { className: 'tb-columnGlyph', 'aria-hidden': true },
                el(StateIcon, { state: column.state, size: 13 })),
              el('h2', null, t('column.' + column.state)),
              el('span', { className: 'tb-columnCount' }, column.count),
            ),
            el('div', { className: 'tb-columnBody' },
              column.tasks.length === 0
                ? el('p', { className: 'tb-columnEmpty' }, t('column.empty'))
                : column.tasks.map((task) => el(TaskCard, {
                  key: task.sessionId, task, t,
                  expanded: expanded.has(task.sessionId),
                  busy: busy.has(task.sessionId),
                  onToggle: () => toggle(task.sessionId),
                  onOpen: () => openTask(task.sessionId),
                  onCopy: () => { void copyTask(task); },
                  onRequest: () => { void requestSummary(task.sessionId); },
                  onRefresh: manualRefresh,
                })),
            ),
          )),
        ) : null,
        query.length > 0 && view.visible === 0 && tasks.length > 0
          ? el('div', { className: 'tb-noticePanel' },
            el('h2', null, t('search.empty')),
            el('p', null, t('search.emptyBody')),
            el('button', { type: 'button', className: 'tb-button', onClick: () => setQuery('') }, t('action.clearSearch')))
          : null,
        note !== null ? el('div', { className: 'tb-toast', role: 'status', 'aria-live': 'polite' },
          t(note.key, note.params),
          el('button', {
            type: 'button', className: 'tb-toastClose', 'aria-label': t('action.dismiss'),
            onClick: () => setNote(null),
          }, '×'),
        ) : null,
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
.tb-board{display:grid;grid-template-columns:repeat(5,minmax(230px,1fr));gap:var(--tb-space-3);align-items:start;overflow-x:auto;padding-bottom:var(--tb-space-2);scrollbar-gutter:stable}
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
.tb-title{padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;font-weight:650;text-align:left;cursor:pointer;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.35}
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
      tag.dataset.pluginCss = PACKAGE_ID + '/task-board.css';
      tag.textContent = CSS;
      document.head.appendChild(tag);
      return () => { tag.remove(); };
    }

    const mount = {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => insertStyles(ctx), 'task-board: stylesheet');
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-board: dictionaries');
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'task-board',
          locale: NS,
          inject: () => ({
            openSession: (sessionId) => { ctx.uiWorkspace.openSession(sessionId); },
          }),
        }, TaskBoardPage));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'task-board',
          order: 30,
          locale: NS,
          label: () => t('panel.label'),
        }, TaskBoardIcon));
      },
    };

    // __TEST_EXPORTS__

    return mount;
  },
});
