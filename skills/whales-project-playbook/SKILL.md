---
name: whales-project-playbook
description: dsh-agent-whales 的项目协作协议手册——在一个鲸鱼项目里怎么派活、盯进度、留记忆、串门协作。当你要给这个项目建任务/提案、读或写项目简报、在画布上摆节点或连关联线、给别的会话发消息或回放它的执行轨迹，或拿不准「已报完工」与「已核对」的边界时使用。只描述本插件提供的工具与边界，不授予任何额外权限。
---

# 鲸鱼项目协作协议（playbook）

这个环境装了 `dsh-agent-whales`：项目 = 显式注册实体（一个对话只能属于一个项目，`40701`），
任务板、画布、简报、提案都挂在项目上。**你不是在通用聊天，你在一套有账本的协作协议里**——
按下面的顺序做事，能少踩九成的坑。

## 0. 先读简报，再动手

`whales_brief_read`（**无参**）一次拿到两份：**项目简报**（目标 / 决定 / 约束）+ **你自己的对话简报**
（职责 / 结论 / 产物）。它按需读取、不占每轮上下文；读不到就明说，不要猜项目要什么。

写回去用 `whales_brief_write`：项目简报**只有项目主对话能写**，对话简报**只能写自己的**；
带 `expectedVersion` 做 CAS（陈旧版本回 `40902`，重读再写，不覆盖）。
两层**共用 2000 token 总预算**（CJK 1 字 = 1 token，其他 4 字符 = 1 token），超了按序丢弃并返回
`truncated` / `omitted`——所以简报记**决定与理由**，不记流水账。

## 1. 先确定需求，再按需拆分任务

- 问答、临时查询、改错字等直接处理，不要求先建需求或提案。
- 用 `whales_requirement` 的 `search` 加 `query` 搜索当前项目。未命中时先核对 `candidates`，避免重复创建。需求 ID 可写 `reqId` 或 `requirementId`，传一个即可。执行任务时优先按 `taskId` 读 `basis_get`，只有需求 ID 时可传 `reqId`。若返回 `confirmed: false`，仅在已有授权范围内继续，不能将工作稿当作确认稿。
- 查团队任务时，指定负责人用 `owner`，查未分配任务只传 `unowned: true`。查画布任务用 `whales_task_read`。
- 新功能先用 `whales_requirement` 的 `list` 和 `get` 查找已有需求。同一功能的讨论、细节修改、PRD、技术方案和设计沿用原 `reqId`。确实是新功能再用 `title` 和 `goal` 创建。
- 只讨论方案时不派活。用户要求实现且可以独立完成时直接做。没有稿件的简单需求无需先写 PRD、画设计或创建任务。已有确认稿时按该版本开发。
- 需要分工时由项目主对话在提案中传 `projectId` 和 `requirementId`。归属不清先问用户，不能默认选其中一个。只有用户明确要求独立派活时才用 `standalone: true`，省略 `requirementId`。

`whales_propose_tasks` 提交**结构化提案**（object，lossless JSON）：

- `items[]`：`key`（提案内唯一）、`title`、`description?`、`blockedByKeys?`（引用同提案内的 key）、
  `suggestedOwner?`（项目成员 sessionId 或新对话 key，省略默认主对话）、`expectedOutput?`、`writeScopes?`（写入范围声明）、
  `worktree?` / `execRoot?`（可选落点）。任务没写 `writeScopes` 时继承提案级声明。
- `leadSessionId` 可省略：身份以执行上下文为准，冒充会被拒。
- 宿主校验：key 重复、`blockedByKeys` 不存在、成环——整份拒收，不是部分接受。
- 项目任务直接落到画布。按返回的 `taskId`、`revision` 和依赖，本轮立即推进，不让用户点确认或回复继续。自己负责的任务开工和阶段变化时用 `whales_task_report` 报 `draft`，能量化时带 `percent`（0–99），做完报 `done`。分给其他成员的任务就绪后用 `whales_visit_send` 发送任务 ID 和范围，指派不代表已送达。
- 用户明确要求先审清单时才传 `reviewOnly: true`。外部事件候选及非项目宿主板沿用提案确认。

## 2. 盯进度：证据分级，别把中间态填成绿

- `report.status === "done"` 只说「**已报完工**」，不等于有人核过——「已核对」是独立字段
  （`action:"verify"`，只有项目主对话能核，且只能核已报完工的任务）。
- report 四态：`done` / `draft` 执行器可写；`handed_back`（超 scope 退回）/ `human_action`
  **只能人关**，你只能发起。
- 「已产出 ≠ 已送达」：做完了不等于对方知道了；要通报就走串门（§4），别假设。
- 任务板与画布是**派生视图**：真相在 `projects.json` 的任务表里。

### 2.1 执行器怎么读任务、怎么上报

- 接到派发后先用 `whales_task_read(action="list")` 找自己的任务，再 `action="get"` 读完整描述、验收产出、写入范围、依赖和落点；不要只凭派发消息里的标题猜范围。
- 完成后用 `whales_task_report` 上报，带当前 `expectedRevision`。主对话实际承担的普通旧任务未分配时，直接报进度或完工会同时认领，不必请用户点画布。已有负责人时由负责人回报。
- 同一执行者的连续进度允许自动重试。看到 `pending` 时插件会在运行期间补报，继续已授权的独立开发和测试。遇到真实改派、返工或改稿，重读任务核对范围。看到 `not-completed` 先核对实际产出和回报，确认完工已保存后继续独立评审及集成。不要重复建卡、代报他人完工或因画布同步中断其他工作。
- `done` / `draft` 可写；`handed_back` / `human_action` 只能发起，不能自己关回 `done`。
- 有 Git 提交时把 `commitTip` 一起报上，便于后续 review / merge gate 绑定 exact tip。

### 2.2 Git 集成与评审

- 代码任务先用 `whales_task_integrate(action="prepare")` 建独立 worktree，再在 worktree 内执行。
- build 任务完成后由**非 owner** 的 reviewer 提交 exact-tip `clean + merge`；tip 一变必须重审。
- artifact 任务只能由人在项目 UI 验收，agent 不能自验；survey 必须零 diff。
- merge/rebase/teardown 只有项目主会话能做；遇到 gate 拒绝按结构化原因修复，不绕过。

### 2.3 外部 Source 与经验库

- `whales_source_read` 只看候选与健康度；外部事件不会自动建任务，必须转成提案并让人确认。
- `whales_experience` 维护项目经验；普通成员只能读写自己创建或最近更新的记录，不写跨项目全局记忆。

### 2.4 前端设计交接

用户在原对话明确说「可以了，开始实现」时，以宿主提供的确认结果为准。确认成功后在本轮开工。目标不明确时在对话里问是哪条需求。用 `whales_requirement` 的 `basis_get` 读取完整 PRD、技术文档、验收点和画板。拆任务时把相关的 `referenceIds` 填入提案项的 `basisRefs`。接普通工单的新对话用 `basis_get` 加开工消息里的 `taskId` 读取任务固定版本。需要看具体交互或样式时，再传 `sources` 中的文件名作为 `source`，按 `nextOffset` 续读。按任务约束实施，保留文档中标注的待定事项。

回报普通任务或开发交接任务时，用该任务的 `revision` 和 `handoff_report` 提交。每份实现文件、测试或截图都可在 `report.artifacts` 写入 `ref`、实际观察 `note` 和对应的 `checkIds`。从本任务版本的 `verificationItems` 选条目；任务指定了 `basisRefs` 时，只关联它负责的条目或来源。任务完成后，验收页会分别显示交付材料和本版用例的验证结果。

收到开发开工消息后，用 `whales_requirement` 的 `handoff_get` 加任务 ID 读取开发范围、确认稿、源码目录和当前版本。按分配的前端、后端或前后端范围实施。看到 `reviewPending`，或 `currentVersion` 已高于交接的 `version` 时，先在回复里说明版本变动，按用户新确认的交接继续。用 `handoff_report` 提交 `taskId`、`expectedRevision` 和 `report`。进度用 `draft`，完工用 `done`，在 `artifacts` 附文件路径或预览链接。

## 3. 画布：只读

`whales_canvas_inspect` 看位置 / 关联线 / 成员（省略 `projectId` = 你所在的项目）。**你不能改画布**：
节点位置由人在画布上拖，**会话关联线由系统建**——成员加入项目时自动与主对话连一条线；
两个普通成员之间要通话，得**让用户在画布上把它们连起来**（或通过主对话转达）。
需求（标题 / 目标 / 验收点 / PRD）用 `whales_requirement` 读写。改同一个需求时保留 `reqId`，用 `expectedRevision` 防止覆盖。PRD 可写 Markdown 正文，也可引用工作区 Markdown 文件或已有 Notion / 网页链接。画板与流程图使用同一 `requirementId`。
负责人、返工上限、确认设计、标可接受**由用户决定**。设计可通过用户在原对话里的明确开工指令确认。

- **没有 `node_add` / `node_delete`**：节点是派生的——上下文节点来自任务落点
  （`worktree` / `execRoot`，入库前已做路径归一，同一目录只出一个节点）、Agent 节点来自项目成员、
  Composer 来自主会话。允许增删节点等于让你伪造这三种事实。
- **关联线 = 「允许互发消息 / 互读」**，没有线就发不了（`40707`）。自连被拒；重复连接幂等。
- 落点写任务时给**规范路径**：宿主会做词法归一 + 已存在时 realpath，但别指望它修大小写漂移之外的随意写法。

## 3.1 组件工坊：拼不出来的形状才写 TSX

轻量线框可用 `whales_prototype_draw`。完整设计、高保真页面和可交互原型用 `whales_design_write` 写 TSX 画板；同一轮回复里会附上写入成功的画板。

高保真设计、参考图设计和按批注改稿，先用 `whales_design_read` 的 `what:"design-guide"` 取设计指南，再按用户的任务和项目现有风格构图、编写交互和检查渲染。

- **先读再写**：`whales_design_read` 的 `what:"list"` 看本项目已有哪些组件（能复用就复用，不重复造），
  `what:"pack-api"` 看当前组件库有哪些组件与 props——别凭记忆写 props 名。
- **用当前项目的风格**：先看工作区已有界面、组件与 token。用 `styleFiles` 加载工作区的标准 CSS（相对路径，按顺序应用），需要自由布局时直接写 TSX、内联 `style` 或 `export const css`。`@cds` 和 `@project/<组件名>` 都是可选的复用入口。
- **用户有参考图时按图设计**：保留图里的布局、字体、颜色和操作方式，在 `sourceMessageIds` 里引用提供图片的消息。
- **交付到对话**：`chatPreview: true` 表示画板已为本轮回复保存。正文说清这次改了什么，让用户直接试。
- **编译失败不写盘**：按返回的 `compile.errors`（行列 + 摘录）自己修，修完再写。
- **`render.status` 是 `unverified` 表示还没在浏览器里验过**——照实说还没验，**不要说「已验证效果」**。
- **新组件只属于当前项目**：不要对用户说「已加入 CDS」，也不要建议自动提交到 CDS；进不进设计系统由业务定。
- 人保存过 / 直接改过的元素会被**锁住**，你再写会返回 `locked`——这不是 bug，是「人先看过」的边界；
  只有人能解锁，如实告诉用户去点什么，别想办法绕过。
- 评论（`what:"comments"`）是用户点的具体位置（带行列）。改完在 `whales_design_write` 里带
  `resolvesComments: [评论 id]` 把它标为已处理；不存在的 id 会如实回在 `resolvedMissing` 里。
- 评论 / 导出（`/design/export`）/ 导入（`/design/import`）都**要同源 token**，agent 没有这些路径——
  这些是给人的操作，别承诺「我帮你导出了」。

## 4. 串门：先 list，再 send；回放用 trace

| 工具 | 什么时候用 |
| --- | --- |
| `whales_visit_list` | 发消息前先确认目标（id / 标题 / 在不在跑 / 哪个工作区） |
| `whales_visit_send` | 说话。**默认插话（steer）**：对方在跑的那一轮在下一个步边界注入，不用等整轮；要排队显式 `mode:"queue"`；`waitForReply:true` 阻塞等回话。**对方离线会自动唤醒**再发（输出 `resumed:true`）；唤醒失败就报错、一条消息也不发 |
| `whales_visit_read` | 读对方最近的对话文本行（默认 20 行，上限 100）——**只读活会话**。`trace:true` 改看**回合轨迹**：任务 / 正文 / 调过哪些工具 / 哪一步失败与原因 / 每轮终态；`turns` 默认 2、上限 20；活会话读内存、离线会话也读得到；不唤醒、不产生模型调用。`turns` 只配 `trace`，`limit` 只配文字行，混用会报错 |

用户在同一条消息里用 `@` 选中多个对话后，发起对话和被点名的对话都可以两两读取和互发。目标已有项目时保留原归属。分开点名只建立各条消息内的关联。
画布里的「只读引用」允许主对话读取。需要跨项目沟通时，请用户在引用卡片上点击「与主对话互发」，或在「允许互发」模式下连接画布上的两个对话。授权覆盖这两个对话的双向投递和读取。
其他项目成员之间通过画布关联线协作。访问受限时工具返回 `40703`、`40704` 或 `40707`。两个会话都未加入项目时可以自由串门。
拿不到执行上下文身份直接 `40301`，不静默跳过。

排查「它怎么把自己搞失败的」用 `whales_visit_read` 加 `trace:true`，别去 `message_worker` 式地追问——
那会多开一轮，还可能把对方带偏。

## 5. 事件台账与只读降级

`~/.dsh/agent-whales/` 下：`projects.json`（项目 / 成员 / 关联线 / 任务 / MCP 约束）、
`canvas.json`（位置，按项目分页 + revision）、`handoffs.json`（交接账本）、`events.json`（事件台账）、
`proposals.json`（提案）、`.agent-presets/`（执行器 preset）。

- store 损坏时插件**备份原文件 + 只读降级**：读仍可用（最后一次成功快照），写被拒。
  这时别反复重试写，先告诉人。
- 简报的 `readonly` 降级同理：按快照判定项目边界，不因为存储坏了就全放开。

## 6. 明确不做（别做，也别承诺）

- **不创建 / 不归档项目**，不删画布节点，不改别人的对话简报。
- 用户要求先审清单时，保留人工确认。
- **不自动发消息代替用户行事**：串门是你以 agent 身份说话，来源会如实标 `agent-message`。
- 执行器 preset（新会话用 `dsh-agent-whales-worker-v2`，旧名 `dsh-agent-whales-worker` 仅兼容历史会话）是**执行 Session 专用**，不供手动选择；
  用户自己的会话仍用官方 `standard`。

## 7. 一页流程

```
读简报(whales_brief_read) → 弄清目标与约束
   ↓
派活：whales_propose_tasks（结构化、带依赖与写入范围）→ 直接建卡并继续
   ↓
执行：whales_task_read 读任务 → whales_task_integrate 准备 worktree → 动手 → whales_task_report 上报
   ↓
集成：独立 reviewer exact-tip 评审 / artifact 人验收 → 主会话 merge/rebase/teardown
   ↓
协作：需要协作用 whales_visit_send（默认插话；对方离线会自动唤醒；没有关联线就让用户在画布上连）
   ↓
复盘：whales_visit_read 加 trace:true 回放轨迹（失败在哪一步、为什么）
   ↓
留记忆：whales_brief_write 写决定与理由（CAS，不记流水账）
```
