# P1–P3 吸收落地契约

## 任务字段（全部可选，旧数据兼容）

```text
task.kind = build | survey | artifact
task.integration = {
  repoRoot, baseBranch, branch, worktreePath,
  baseTip, headTip, completionTip,
  status: prepared|running|review|ready|merged|conflict|abandoned,
  mergeCommit, mergedAt, lastError
}
task.reviews[] = {
  reviewerSessionId, status, merge,
  reviewedCommit, findings, at
}
task.acceptance = { bySessionId, commitTip, keyArtifacts[], at }
task.progress = { done, total, current, at }
task.execution = {
  sessionId, startedAt, lastHeartbeat, finishedAt,
  stopReason, attempts, nextAttemptAt, requestId, lastError
}
task.sourceEventIds[]
```

## Source 事件字段

```text
sourceId, sourceEventId, actor, threadKey, channel,
dedupeKey, cursor, meta,
policy: { recommendation, matchedRules, reason, evaluatedAt },
proposalId
```

外部 Source 只产生候选/推荐，不自动建任务；最终仍走 `whales_propose_tasks` + 人确认。

## 工具预算

在现有 16 个工具上只增加：

- `whales_task_integrate`：prepare/review/merge/rebase/teardown/status
- `whales_source_read`：候选事件与 Source 健康度
- `whales_experience`：项目级经验 list/read/create/update/disable

最终 19 个 `whales_*` 工具。

## 路由

- `/projects/:id/tasks/:taskId/integration`
- `/projects/:id/sources`
- `/projects/:id/source-events`
- `/projects/:id/experiences`
- `/projects/:id/tasks/:taskId/execution`

## UI

- 任务表/执行台：integration、review、progress、execution 状态
- 设置 › 高级：Source 配置与健康度、经验库
- 活动区：外部候选事件
- Agent 卡：任务进度

## 顺序

1. Git 集成门禁接通，E2E 触发移到 merged/acceptance 后。
2. Source 候选接入活动区与提案。
3. Executor 生命周期接入任务派发与重试。
4. 经验库接入项目范围。
