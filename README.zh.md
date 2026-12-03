# DSH 任务看板

[![CI](https://github.com/tzzs/dsh-task-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/tzzs/dsh-task-dashboard/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@tanzz/dsh-task-dashboard.svg)](https://www.npmjs.com/package/@tanzz/dsh-task-dashboard)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/tzzs/dsh-task-dashboard/blob/main/LICENSE)

把多个 DeepSeek Harness 会话汇总成五列看板，并用会话自己的模型生成简短、可信的进展摘要。

![任务看板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh.png)

## 为什么做

同时开多个 DSH 会话时，侧边栏只能告诉你当前选中了哪个会话，不能告诉你每个会话正在做什么、做到哪一步、卡在哪里，或者后台 Job 是否还活着。任务看板读取每个可见会话的事件流，用一个面板回答这些问题，不引入第二套任务服务。

v0.1 的核心是 LM 语义摘要。确定性动作行说明刚刚发生了什么，语义摘要说明这件事意味着什么、有什么风险、下一步是什么。

## 功能

- 五列看板：执行中、需要关注、后台执行、可继续、已结束。
- 一套自绘 SVG 状态图标，统一用于头部、列标题、卡片徽标和 Todo 状态，形状本身也能区分状态。
- 正确处理 `turn/end` 与 `job/settled` 的先后。turn 结束不等于 Job 结束。缺失 settlement 的 Job 显示为不完整，绝不推断为完成。
- Todo 完成数和当前进行中的 Todo。
- 当前工具和最近工具，参数与结果都截断并脱敏。
- 每个会话的 LM 摘要，包含 `headline`、`progress`、`currentAction`、`risk`、`nextStep`、`confidence`。
- 摘要合并、去重、dirty 重跑、超时、取消、失败保留、手动重新生成。
- 搜索标题、路径、Session ID、摘要、Todo、工具和 Job。
- SSE 实时更新，支持重连和心跳。
- 看板视图 + 列表视图。列表行包含状态点、标题、来源徽标（会话 / GitHub #n）、一行摘要、状态和更新时间。会话有标题时优先显示标题；没有标题就用首条用户消息；只有完全空的会话才回退到原始 ID。
- 看板分组：可按仓库、来源（会话 / GitHub）或状态分组。组头显示计数并可折叠，分组方式与折叠状态在刷新后仍保留；默认仍是五列状态看板。
- 任务监听：Issues / PRs / Projects 三个列表，读取监听中的 GitHub 仓库。
- 同一行同时显示 Issue 状态、PR 状态（含检查结果）和对应 DSH 会话的任务状态。
- 类 GitHub 查询语法：`is:issue`、`is:pr`、`is:open`、`is:closed`、`is:merged`、`is:draft`、`author:`、`label:`、`assignee:`、`review:` 以及自由文本。
- 按仓库开启的自动认领，默认关闭，每次认领都有审计记录。
- 失败横幅写清具体项目与分类原因（host、GitHub remote、仓库不存在、权限、gh 登录、gh 未安装、超时、限流、未知），给出可执行下一步，并按项目单独重试。
- 「检查无效项」可识别已不存在 / 没有 GitHub remote / host 不可达的监听项，并逐项移除。
- 可配置项目根目录，默认回退到 DSH 默认工作区，带路径校验（含真实写入探测）、显式创建目录和恢复默认。设置放在右侧面板里，不遮住看板数据，按 Esc 或关闭按钮收起。
- 认领前自动准备代码：已有 checkout 就 fetch，没有就用 `gh repo clone`，然后在 `.agents/worktrees/<task-id>` 的稳定分支里开发。
- 中文和英文界面。
- 不修改 DSH 核心。插件只读会话事件，不写会话日志。

## 安装

有两条安装路径，最终都会把同一个 bundle 注册到 DSH profile。

### 从 npm 安装

包名是 `@tanzz/dsh-task-dashboard`。首次 npm 发版后可用。

```bash
dsh plugin --profile web add @tanzz/dsh-task-dashboard
dsh --profile web --port 0
```

### 从本地目录 link

开发插件或运行未发布 commit 时使用。

```bash
dsh plugin --profile web add 'E:\workspaces\dsh-task-dashboard'
dsh --profile web --port 0
```

在 POSIX 系统上把路径换成 `/path/to/dsh-task-dashboard`。DSH 的 profile 管理使用 pnpm，corepack 可以提供。如果要做隔离验收，先设置 `DSH_HOME` 再执行这两条命令。

打开命令输出的 URL，然后在侧边栏选择「任务」。插件注册一个主面板和一个 order 为 30 的侧边栏入口。

## 使用说明

在侧边栏选择「任务」进入看板。看板有五列。

| 列 | 含义 |
| --- | --- |
| 执行中 | turn 或工具调用正在进行。 |
| 需要关注 | turn、工具或后台 Job 失败，turn 被中断，或历史不完整。 |
| 后台执行 | 主 turn 已结束，但后台 Job 仍在运行。 |
| 可继续 | 最近 turn 正常完成，没有运行中的 Job。 |
| 已结束 | 会话被明确取消或归档。 |

每张卡片展示 Session 标题、项目路径、Agent、状态和原因、turn 和 step、当前或最近工具、Todo 进度、后台 Job 状态、开始和最近活跃时间、最近确定性动作，以及语义摘要。展开卡片可以看到 `currentAction`、`risk`、`nextStep`、`confidence`、生成时间、Job 明细和 Todo 列表。还没有摘要的卡片也可以展开 Job 和 Todo 明细。

搜索框匹配 Session 标题、项目路径、Session ID、摘要内容、Todo 内容、工具名和 Job 标签。顶部连接状态显示 SSE 是否在线。摘要失败时保留上一份摘要并显示重试。摘要可用时提供手动重新生成。

「分组方式」可在五列状态看板和分组列表之间切换：按仓库、按来源（会话 / GitHub）、按状态。组头显示任务数，点击折叠或展开。分组方式和每个组的折叠状态保存在浏览器里，下次打开保持同一布局。

![按仓库分组的看板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-groups.png)

### 任务监听

在顶栏切换到「任务监听」模块。下面有三个列表：`Issues`、`PRs`、`Projects`。

在顶栏的项目选择器，或 `Projects` 页签里添加监听仓库。仓库写成 `owner/name`，并填上本地检出路径，Start 出来的会话就会在该目录里运行。

| 列表 | 展示内容 |
| --- | --- |
| Issues | ID、标题与上下文、Issue 状态、关联的 PR、DSH 任务状态、更新时间，以及行内 Start。 |
| PRs | ID、标题与上下文、审查人、检查结果、可合并状态、DSH 任务状态、更新时间，以及 Start 菜单。 |
| Projects | 仓库、Issue 数、PR 数、运行中任务、连接状态，以及自动认领开关。 |

`Filters` 弹层放结构化筛选，查询框支持 `is:issue`、`is:pr`、`is:open`、`is:closed`、`is:merged`、`is:draft`、`author:`、`label:`、`assignee:`、`review:` 和自由文本。Start 通过 DSH 自带的 Session API 开会话，因此走的是正常的 agent 循环，使用 profile 的模型和权限。

某个仓库加载失败不会影响其它仓库的数据。列表上方的横幅会逐条写清失败项目、分类原因和下一步，例如「ModUI 加载失败 · 未找到 GitHub remote」加「在项目里添加 GitHub remote」。最多显示 3 条，其余折叠成「查看全部 N 条」。每行只重试自己的仓库。点项目名会跳到 Projects 页并高亮那一行。原始 gh 或 git 错误只留在 Host 日志里。

### 项目根目录与 worktree

齿轮按钮从右侧打开任务监听设置面板，不遮挡看板数据，按 Esc 或关闭按钮收起。项目根目录是仓库不存在时 clone 的父目录，默认取 DSH 已有的默认工作区（`<Documents>/deepseek-harness/default-workspace`）。面板同时显示默认值、已配置值和当前生效路径，并可以恢复默认。保存前会校验路径：必须是绝对路径、真实目录、可写（会实际创建并删除一个临时探测文件）；目录不存在会提示并可显式创建。保存成功后面板保持打开，新生效路径和「设置已保存」立即可见；配置写入 `<DSH_HOME>/task-dashboard/watch.json`，重启后仍然生效。

认领前会先准备代码：

- 本地已有 checkout → 只 fetch，不 clone；
- 目录不存在 → 用 `gh repo clone` 克隆到 `<项目根目录>/<仓库名>`；
- 会话在 `<repo>/.agents/worktrees/<task-id>` 里运行，分支固定为
  `feat/issue-<n>`、`review/pr-<n>`、`fix/pr-<n>` 或 `feat/pr-<n>`。

已存在但不是 Git 仓库的目录不会被覆盖；已经是同一仓库时直接复用，因此重复认领是幂等的。

### 自动认领

自动认领默认关闭，在 `Projects` 页签里按仓库切换。开启后，新出现的 Issue 会自动创建一个 DSH 会话。仓库第一次加载会记录当时的 Issue 列表，所以打开开关不会把历史存量一次性放出去。每次自动认领都会写进 `<DSH_HOME>/task-dashboard/watch.json`，并在 `Projects` 页签下列出仓库、Issue、触发方式和会话 ID。

插件不会做任何 merge，认领提示里也明确要求会话不要 merge。

### 配置 LM 摘要

任务看板不需要新的 API Key，也不引入独立模型服务。它使用 DSH profile 里已有的模型能力：

1. 目标会话最新的 `request/header` 路由。
2. Profile 的 `agentDefaultModel`。
3. 任意在线会话的最新路由。

代码里没有供应商绑定、没有硬编码模型名、没有密钥。如果找不到可用路由，卡片显示摘要失败和重试，绝不会用规则文本冒充 LM 摘要。

摘要保存在 `<DSH_HOME>/task-dashboard/summaries.json`，最多 200 个会话。插件不会向会话日志追加事件。

## 摘要怎么生成

Host 把每个会话归约成有界事实，然后调用 `ctx.llm.prepareCall`，流式读取模型输出，只接受严格 JSON 对象。

触发策略刻意保守：

- 立即触发：turn 开始、turn 结束、改变完成数或进行中数量的 Todo 变化、Job 注册、Job 结束、工具报错。
- 合并触发：6 个普通关键事件，或 25 秒没有更新。
- 执行中的会话会沿同一路径持续刷新，因此运行中的卡片会保持当前。
- 同一会话最多一个请求。新事件到达时标记 dirty。新摘要生成期间旧摘要继续显示。
- 全局最多两个摘要并发。插件卸载会取消请求并清理定时器。
- 自动摘要成功后至少等待 20 秒才进行下一次；失败后等待 60 秒。手动重试不受这两个延迟限制。

摘要请求的输出上限为 2000 token。如果模型声明了推理档位，摘要会选择最低档，给 JSON 留出完成空间。模型失败时保留上一份摘要，卡片显示重试。模型内部错误不会出现在 UI。

## 数据与安全

- 每个路由先调用 `connection.requestRejection`。Connection 是必需依赖；缺失时返回 503。
- 请求体上限 16 KiB，检查方法和 content-type。
- 工具参数截断到 160 字符，工具结果 240 字符，assistant 摘录 500 字符。模型最多收到最近 8 条关键事件和 12000 字符。
- Secret 在存储前、进入 Prompt 前、到达页面前都会脱敏。覆盖私钥块、Bearer、JWT、常见 API Key 前缀、命名的 token/secret 赋值、URL 凭据。
- 摘要保存在 `<DSH_HOME>/task-dashboard/summaries.json`，最多 200 个会话，原子写入。不保存日志、Prompt 或完整转录。
- 插件不会向会话日志追加事件。

## 截图

| 中文 | English |
| --- | --- |
| ![中文看板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh.png) | ![英文看板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-en.png) |
| ![展开摘要](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh-expanded.png) | ![英文展开摘要](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-en-expanded.png) |

搜索和重启恢复：

![按摘要搜索](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh-search.png)

![重启恢复](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-restart.png)

任务监听，真实仓库数据：

![任务监听看板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-board.png)

![任务看板列表视图](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-list.png)

![任务监听 Issues](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-issues.png)

![任务监听 PRs](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-prs.png)

![任务监听 Projects：全部连接成功与认领记录](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-projects.png)

![任务监听失败横幅：逐项目原因与单独重试](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-failures.png)

![任务监听筛选弹层](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-filters.png)

![任务监听：只选中失败仓库时的未连接态](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-disconnected.png)

![检查无效监听项：清理前](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-invalid-before.png)

![检查无效监听项：清理后](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-invalid-after.png)

![项目根目录设置面板](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-settings.png)

![保存后的项目根目录与当前生效路径](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-settings-saved.png)

![已准备的 Issue worktree](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-worktrees.png)


## 开发

Host 和 Client 都是纯 ESM，没有编译步骤，也不在运行时依赖 DSH 包。`prepack` 会在 npm 打包前跑语法检查。

```bash
npm ci
npm run typecheck      # 对运行时、脚本和测试做 node --check
npm test               # 全部测试
npm run test:client    # 只跑浏览器半侧测试
npm run check          # typecheck + 全部测试
npm run release:check  # manifest、lockfile 和 release 配置一致性
npm run package:check  # npm pack 的实际内容
```

测试直接导入源码。Client 测试在 Node VM 中加载 `client.js`，注入假的 module loader、React、fetch 和 EventSource，跑的是最终发布的 factory。

## 发版

仓库使用 [Release Please](https://github.com/googleapis/release-please) 和 Conventional Commits。

1. 合并改动到 `main`，Release Please 会打开或更新 release PR。
2. 合并 release PR，Release Please 会创建版本 tag 和 GitHub Release。
3. `Publish npm package` workflow 在 release published 时运行，检查 tag 后执行 `npm publish --access public --provenance`。

发布 job 需要仓库 secret `NPM_TOKEN`，并且 token 对 `@tanzz` scope 有发布权限。Provenance 还要求仓库公开，workflow 需要 `id-token: write`。

## 文档

- [架构](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/ARCHITECTURE.md)
- [事件与接口契约](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/EVENT-CONTRACT.md)
- [任务监听规格](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/WATCH-SPEC.md)
- [真机验收](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/MANUAL-ACCEPTANCE.md)
- [测试结果](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/TEST-RESULTS.md)

## 已知限制

- Subagent 会话不会出现在看板上。
- 冷恢复最多恢复最近 50 个持久化会话。
- 超长日志只恢复尾部，并标记为历史不完整。
- 归档会话通过工作区归档集合和归档事件进入已结束。
- 摘要质量取决于有界事实。信息不足时会降低 confidence，而不是编造。
- 路由依赖 DSH Connection 服务；缺少该服务的 profile 不会加载插件。
- 任务监听每个仓库读取最近 30 个 Issue 和 30 个 PR，默认每 3 分钟刷新一次。
- GitHub 的 GraphQL 调用有共享额度。插件在刷新前先读剩余额度，额度不足时等重置，而不是把账号打到二级限流。
- 自动认领要求本地目录存在；目录不存在时报 `path-missing`，不会创建会话。

## 许可

MIT。
