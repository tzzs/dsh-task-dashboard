/poteto-mode 
你是一名熟悉 DeepSeek Harness（DSH）插件开发的工程师。请实现 DSH Task Dashboard v0.1，并完成构建、自动化测试、真实 DSH 手动验收和 PR 交付。

# 一、产品目标

实现一个 DSH 任务看板插件，把多个 DSH 会话、Todo、工具执行过程和后台 Job 汇总成统一视图。

每个任务必须展示：

- 当前状态
- 正在做什么
- 已经做到什么程度
- 下一步准备做什么
- 是否存在阻塞或风险
- LM 生成的语义摘要

本期核心是：通过 LM 把任务事件流转换成用户能快速理解的进展说明。

# 二、看板状态

默认五列：

1. 执行中
2. 需要关注
3. 后台执行
4. 可继续
5. 已结束

状态判定优先级：

1. 明确失败、阻塞或异常 → 需要关注
2. 存在活跃 turn 或工具调用 → 执行中
3. 主 turn 已结束但仍有后台 Job → 后台执行
4. 最近 turn 正常完成且没有运行中 Job → 可继续
5. 明确取消、终止或归档 → 已结束

规则：

- turn/end 不代表所有后台 Job 已结束。
- job/settled 可能晚于 turn/end。
- 缺少 settlement 的 Job 显示为“状态不完整”，不得推断已完成。
- 不使用不可靠的总体完成百分比。
- 不根据“工具调用后暂时没有结果”推断正在等待授权。

# 三、任务卡片

每张卡片展示：

- Session 标题
- 项目路径
- Agent 名称
- 当前状态和状态原因
- 当前 turn / step
- 当前工具
- Todo：completed / total
- 当前进行中的 Todo
- 后台 Job 数量和状态
- 开始时间和最近活跃时间
- 最近一条确定性动作摘要
- LM 语义摘要
- 摘要更新时间和新鲜度
- 数据完整性标记

卡片操作：

- 打开对应 Session
- 复制任务摘要
- 手动刷新
- 手动重新生成语义摘要

# 四、LM 语义摘要

## 4.1 摘要目标

LM 必须综合以下信息：

- 用户当前目标
- 最近执行的步骤
- 当前工具或后台 Job
- Todo 状态
- 已取得的关键进展
- 当前阻塞或风险
- 下一步计划

摘要必须回答：

1. 这个任务现在在做什么？
2. 已经完成了什么？
3. 当前卡在哪里或有什么风险？
4. 下一步准备做什么？

## 4.2 输出结构

summary: {
  headline: string
  progress: string
  currentAction: string
  risk: string | null
  nextStep: string | null
  confidence: 'high' | 'medium' | 'low'
  generatedAt: number
  basedOnEventSeq: number
}

中文示例：

{
  "headline": "正在实现技能删除与恢复功能",
  "progress": "Host 删除逻辑和客户端交互已完成，当前正在补测试。",
  "currentAction": "运行自动化测试并修复失败用例。",
  "risk": "恢复流程的镜像同步还没有覆盖。",
  "nextStep": "完成测试后更新文档并提交 PR。",
  "confidence": "high"
}

英文使用相同 JSON 结构。

## 4.3 模型输入

只发送有界、脱敏后的材料：

- Session 标题
- 最近一条用户目标
- 当前 Todo
- 当前 turn / step
- 当前工具和短参数摘要
- 最近若干次工具动作及短结果摘要
- 最近 assistant message 摘录
- Job 状态
- 明确错误或阻塞信息

输入限制：

- 总输入控制在 4000～6000 tokens 内
- 工具参数最多 160 字符
- 工具结果最多 240 字符
- assistant message 最多 500 字符
- 最多保留最近 8 条关键事件
- Todo 过多时优先保留进行中、最近完成和 pending 的前几项

不得发送：

- 完整日志
- 完整工具输出
- API Key
- Token
- Secret
- Authorization 头

## 4.4 调用方式

- 使用 DSH 当前会话可用的模型能力
- 不绑定特定供应商
- 不硬编码模型名称
- 不要求额外配置 API Key
- 不增加独立模型服务
- 不让摘要模型执行工具或修改任务
- 设置请求超时和输出 token 上限

若运行环境无法调用模型，停止实现并报告阻塞，不得用规则文本冒充 LM 摘要。

## 4.5 更新策略

不允许每个事件都调用 LM。

触发方式：

- 重要事件立即触发：
  - turn 开始
  - turn 结束
  - Todo 明显变化
  - Job 注册或结束
  - 工具报错
- 普通事件累积后触发：
  - 5～10 个关键事件
  - 或停止更新 20～30 秒
- Session 结束时生成最终摘要

并发规则：

- 同一 Session 同时最多一个摘要请求
- 新事件到达时标记 dirty
- 当前请求完成后，如果 dirty 为 true，再生成最新摘要
- 新摘要生成期间保留上一份摘要
- UI 显示“更新中”

失败规则：

- 保留上一份成功摘要
- 首次失败显示“摘要生成失败”
- 提供手动重试
- 不在 UI 暴露模型内部错误详情

## 4.6 Prompt 规则

系统提示必须要求模型：

- 只根据提供材料总结
- 不编造未发生的操作
- 不把 Todo 数量等同于完成百分比
- 不把缺失事件推断为成功
- 不输出敏感内容
- 信息不足时降低 confidence
- 只输出严格 JSON
- 保持简短，适合看板展示

用户提示包含：

- 任务目标
- 当前状态
- Todo
- 最近事件
- 当前工具
- Job 状态
- 上一份摘要

# 五、事件处理

至少处理：

- session
- user/message
- turn/start
- turn/end
- step/start
- step/end
- tool/call
- tool/result
- todo/write
- job/registered
- job/settled
- assistant/message

处理规则：

- 按 Session 和 seq 去重
- 重复事件不得回退状态
- 未知事件直接忽略
- 单个 Session 解析失败不影响其他 Session
- tool/call 记录当前工具
- tool/result 清空当前工具并记录最近完成动作
- todo/write 全量替换 Todo
- job/registered 创建运行中 Job
- job/settled 更新终态
- 缺失 settlement 保留 incomplete

# 六、状态快照

TaskSnapshot {
  sessionId
  title
  projectPath
  agentId
  state
  stateReason
  startedAt
  lastActiveAt
  activeTurn
  turn
  step
  currentTool
  lastTool
  todos
  jobs
  deterministicSummary
  semanticSummary
  summaryStatus: 'idle' | 'queued' | 'generating' | 'ready' | 'failed'
  freshness: {
    lastEventSeq
    historyIncomplete
    stale
  }
}

deterministicSummary 用于模型输入和辅助展示，不能替代 semanticSummary。

# 七、Host 行为

处理流程：

DSH Session Events
    ↓
Event Collector
    ↓
State Reducer
    ↓
Task Store
    ↓
Summary Scheduler
    ↓
LM Summary Service
    ↓
Snapshot Store
    ↓
HTTP + SSE

要求：

- Reducer 是纯函数
- 每个 Session 独立管理摘要队列
- 摘要请求可取消
- 插件卸载时取消请求并清理定时器
- DSH 重启后恢复可恢复状态
- 无法恢复历史时标记 historyIncomplete
- 不把完整日志作为长期数据库
- 内存中保留当前摘要和上一份摘要

# 八、HTTP / SSE

## 8.1 GET task-dashboard/state

返回：

{
  ok: true,
  generatedAt,
  version,
  tasks
}

## 8.2 GET task-dashboard/events

SSE 事件：

- snapshot
- upsert
- patch
- summary
- remove

summary 单独推送，避免普通事件更新覆盖摘要状态。

## 8.3 POST task-dashboard/summary

请求：

{
  sessionId
}

行为：

- 只刷新指定 Session
- 同 Session 请求去重
- 执行安全校验
- 返回当前摘要任务状态

# 九、安全要求

- 使用 DSH 同源请求校验
- 每个 HTTP handler 调用 connection.requestRejection
- 不提供任意文件读取
- 不暴露完整工具参数和输出
- 模型输入和 UI 输出都脱敏
- 不在控制台打印完整 prompt
- 不在 UI 展示模型供应商内部错误
- 限制请求体大小
- Client fetch 设置超时

# 十、Client 功能

## 10.1 注册

- main Slot，key = task-dashboard
- sidebar.panellist，id = task-dashboard
- sidebar order = 30
- 中文和英文 locale
- 使用 DSH 现有会话导航能力打开 Session

## 10.2 页面布局

顶部：

- 标题
- 各状态数量
- 搜索
- 刷新
- SSE 连接状态

主体：

- 五列 Kanban
- 每列数量
- 空状态
- 横向滚动
- 窄屏单列

## 10.3 卡片展示

- 确定性动作摘要
- LM 语义摘要
- 摘要状态徽标
- Todo 数量
- Job 状态
- 当前工具
- 风险
- 下一步
- 打开 Session

摘要默认显示：

- headline
- progress

展开后显示：

- currentAction
- risk
- nextStep
- confidence
- generatedAt

摘要状态：

- idle：尚未生成
- queued：等待生成
- generating：正在更新，同时展示旧摘要
- ready：最新摘要可用
- failed：生成失败，可重试

如果 semanticSummary 不存在：

- 显示“语义摘要尚未生成”
- 不得用 deterministicSummary 伪装成 LM 摘要

## 10.4 搜索

搜索范围：

- Session 标题
- 项目路径
- Session ID
- 语义摘要内容
- Todo 内容

# 十一、视觉要求

- 使用 DSH 主题变量
- 不硬编码颜色
- 状态不能只依赖颜色区分
- 支持键盘聚焦和操作
- 长文本截断
- 摘要区域可展开
- 生成中有明确加载状态
- 失败时有明确错误状态

# 十二、自动化测试

## 12.1 Reducer

覆盖：

- turn 开始和结束
- 当前工具
- Todo 计数
- Job 注册和结束
- turn/end 与 job/settled 的顺序
- 缺失 settlement
- 重复事件
- 乱序事件
- 失败和阻塞
- 空 Session

## 12.2 摘要服务

覆盖：

- Prompt 输入正确
- 输出严格 JSON
- 字段缺失处理
- 非法 JSON
- 超时
- 取消
- 并发去重
- dirty 标记
- 旧摘要保留
- 失败不污染旧摘要
- confidence 降低
- 不编造事件
- Secret 脱敏
- 输入截断

## 12.3 调度器

覆盖：

- 重要事件立即触发
- 普通事件防抖
- 同 Session 不并发
- turn 结束触发最终摘要
- Job 结束触发更新
- 插件卸载取消请求

## 12.4 HTTP / SSE

覆盖：

- state 返回
- SSE snapshot
- patch
- summary 独立事件
- 断线重连
- requestRejection
- 错误响应
- 请求体限制

## 12.5 Client

覆盖：

- 五列渲染
- 卡片字段
- 摘要状态
- 更新中保留旧摘要
- 失败状态
- 手动重试
- 搜索摘要
- 打开 Session
- 中英文 key 一致
- 长文本展示

# 十三、真实 DSH 手动验收

至少准备三个真实 Session：

1. 正在执行任务
2. 主 turn 完成但仍有后台 Job
3. 已完成或失败的任务

验收项目：

1. 插件正常加载
2. 侧边栏和主面板可见
3. 三个 Session 状态正确
4. LM 语义摘要真实生成
5. 摘要说明当前动作、进展、风险和下一步
6. 普通事件不会造成模型请求风暴
7. 新事件到达时旧摘要保持可见
8. 摘要失败时有明确状态
9. turn 结束但 Job 未结束时不误判完成
10. 点击卡片能打开 Session
11. 搜索能匹配摘要内容
12. 插件重载后状态合理恢复
13. 页面无 Secret 和完整工具输出
14. 中英文正常
15. 截图保存到 docs/screenshots

# 十四、交付

1. 创建 feature branch，例如 feat/task-dashboard-mvp。
2. 实现事件聚合和 Reducer。
3. 实现 LM 摘要服务、Prompt 和调度器。
4. 实现 Host HTTP/SSE。
5. 实现 Client Kanban。
6. 完成自动化测试。
7. 全量测试在 WSL 运行，Client 测试也在 Windows 原生运行。
8. 完成真实 DSH 手动验收并截图。
9. 更新中英文 README。
10. 提交并打开 PR。
11. 不擅自 merge；无法开 PR 时保留 ready-to-review branch 并报告原因。

# 十五、最终交付物

- 可安装的 DSH 插件
- LM 摘要服务
- Prompt 模板
- 摘要调度器
- HTTP/SSE
- Kanban UI
- 中英文 locale
- 图标
- 自动化测试和 fixtures
- docs/ARCHITECTURE.md
- docs/EVENT-CONTRACT.md
- docs/MANUAL-ACCEPTANCE.md
- docs/screenshots
- README.md
- README.zh.md

最终报告包含：

- 修改文件
- 使用的 DSH 接口
- LM 调用方式和触发策略
- 测试命令及结果
- 手动验收结果
- 截图路径
- PR 链接或 branch 名称
- 已知限制

# 十六、完成标准

1. 真实 DSH 中可加载。
2. 多 Session 看板可用。
3. LM 语义摘要真实生成，不是规则文本替代。
4. 摘要包含进展、当前动作、风险和下一步。
5. 摘要有防抖、去重、取消和失败处理。
6. 新摘要生成时旧摘要保持可见。
7. turn 与 Job 状态处理正确。
8. 不泄露敏感信息。
9. 中英文完整。
10. 自动化测试全部通过。
11. 真实 DSH 手动验收通过并有截图。
12. 未修改 DSH 核心。
13. 已开 PR 或明确报告阻塞。
========================================
