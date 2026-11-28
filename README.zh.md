# DSH 任务看板

把多个 DeepSeek Harness 会话汇总成五列看板，并用会话自己的模型生成简短、可信的进展摘要。

![任务看板](docs/screenshots/board-zh.png)

## 为什么做

同时开多个 DSH 会话时，侧边栏只能告诉你当前选中了哪个会话，不能告诉你每个会话正在做什么、做到哪一步、卡在哪里，或者后台 Job 是否还活着。任务看板读取每个可见会话的事件流，用一个面板回答这些问题，不引入第二套任务服务。

v0.1 的核心是 LM 语义摘要。确定性动作行说明刚刚发生了什么，语义摘要说明这件事意味着什么、有什么风险、下一步是什么。

## 功能

- 五列看板：执行中、需要关注、后台执行、可继续、已结束。
- 正确处理 `turn/end` 与 `job/settled` 的先后。turn 结束不等于 Job 结束。缺失 settlement 的 Job 显示为不完整，绝不推断为完成。
- Todo 完成数和当前进行中的 Todo。
- 当前工具和最近工具，参数与结果都截断并脱敏。
- 每个会话的 LM 摘要，包含 `headline`、`progress`、`currentAction`、`risk`、`nextStep`、`confidence`。
- 摘要合并、去重、dirty 重跑、超时、取消、失败保留、手动重新生成。
- 搜索标题、路径、Session ID、摘要、Todo、工具和 Job。
- SSE 实时更新，支持重连和心跳。
- 中文和英文界面。
- 不修改 DSH 核心。插件只读会话事件，不写会话日志。

## 安装

这是本地 DSH 插件。把插件加入一个 profile：

```powershell
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0
```

打开命令输出的 URL，然后在侧边栏选择「任务」。插件注册一个主面板和一个 order 为 30 的侧边栏入口。

如果要做隔离验收，先设置 `DSH_HOME`：

```powershell
$env:DSH_HOME = 'E:\workspaces\dsh-task-board\.dsh-test'
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0 --no-open
```

## 摘要怎么生成

Host 把每个会话归约成有界事实。摘要服务按以下顺序选择模型路由：

1. 目标会话最新的 `request/header` 路由。
2. Profile 的 `agentDefaultModel`。
3. 任意在线会话的最新路由。

然后调用 `ctx.llm.prepareCall`，流式读取模型输出，只接受严格 JSON 对象。代码里没有供应商绑定、没有硬编码模型名，也不需要额外 API Key。

触发策略刻意保守：

- 立即触发：turn 开始、turn 结束、改变完成数或进行中数量的 Todo 变化、Job 注册、Job 结束、工具报错。
- 合并触发：6 个普通关键事件，或 25 秒没有更新。
- 同一会话最多一个请求。新事件到达时标记 dirty。新摘要生成期间旧摘要继续显示。
- 全局最多两个摘要并发。插件卸载会取消请求并清理定时器。

模型失败时保留上一份摘要，卡片显示重试。模型内部错误不会出现在 UI。

## 数据与安全

- 每个路由先调用 `connection.requestRejection`。Connection 是必需依赖；缺失时返回 503。
- 请求体上限 16 KiB，检查方法和 content-type。
- 工具参数截断到 160 字符，工具结果 240 字符，assistant 摘录 500 字符。模型最多收到最近 8 条关键事件和 12000 字符。
- Secret 在存储前、进入 Prompt 前、到达页面前都会脱敏。覆盖私钥块、Bearer、JWT、常见 API Key 前缀、命名的 token/secret 赋值、URL 凭据。
- 摘要保存在 `<DSH_HOME>/task-board/summaries.json`，最多 200 个会话，原子写入。不保存日志、Prompt 或完整转录。
- 插件不会向会话日志追加事件。

## 截图

| 中文 | English |
| --- | --- |
| ![中文看板](docs/screenshots/board-zh.png) | ![英文看板](docs/screenshots/board-en.png) |
| ![展开摘要](docs/screenshots/board-zh-expanded.png) | ![英文展开摘要](docs/screenshots/board-en-expanded.png) |

搜索和重启恢复：

![按摘要搜索](docs/screenshots/board-zh-search.png)

![重启恢复](docs/screenshots/board-restart.png)

## 开发

Host 和 Client 都是纯 ESM，没有构建步骤，也不在运行时依赖 DSH 包。

```bash
npm test               # 全部测试
npm run test:client    # 只跑浏览器半侧测试
npm run sync-locale    # 从 client.js 重新生成 locale/*.json
node --check client.js
```

测试直接导入源码。Client 测试在 Node VM 中加载 `client.js`，注入假的 module loader、React、fetch 和 EventSource，跑的是最终发布的 factory。

## 文档

- [架构](docs/ARCHITECTURE.md)
- [事件与接口契约](docs/EVENT-CONTRACT.md)
- [真机验收](docs/MANUAL-ACCEPTANCE.md)

## 已知限制

- Subagent 会话不会出现在看板上。
- 冷恢复最多恢复最近 50 个持久化会话。
- 超长日志只恢复尾部，并标记为历史不完整。
- 归档会话通过工作区归档集合和归档事件进入已结束。
- 摘要质量取决于有界事实。信息不足时会降低 confidence，而不是编造。
- 路由依赖 DSH Connection 服务；缺少该服务的 profile 不会加载插件。

## 许可

MIT。
