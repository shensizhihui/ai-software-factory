# AI 软件开发系统平台 — 详细设计文档

> 灵感来源：土豆姐（poteto）的软件工厂配置（noodle 编排、pstack 技能包、how 架构摸底、
> verification-skill + Playwright + bombadil 验证、brainmaxxing 记忆、看板五列、没证明不许合并、夜班云端）。
> 本项目为独立实现，只借鉴方法论与分工思想，**不复制上述开源项目的代码**；各项目 license 在正式集成前须逐项核对（见 §11）。
> 文档版本：v0.1（2026-12-30），与 MVP 骨架同仓交付。

---

## 1. 目标与非目标

### 1.1 目标

把「一个人指挥多个 Agent 写代码」做成一条可控流水线，拆掉所有「等你」的环节：

1. **任务不用每天重讲**：目标一次输入，领队 Agent 拆成工单，工单自带验收标准与负责人。
2. **审代码不用排队**：看板五列状态一目了然，验证岗先证明，人只看验证报告/视频点头。
3. **Agent 说做完 ≠ 做完**：没证明不许合并，门禁写死在状态机里，不靠 Agent 自觉。
4. **同一个错误只许犯一次**：失败自动沉淀为规则 + 检查 + 记忆，第二次出现直接拦截。
5. **合上电脑活不停**：夜班队列云端并行跑，预算封顶，早上看晨报。

### 1.2 非目标（本期不做）

- 不做通用项目管理工具（甘特图、工时、OKR 等一律不做）。
- 不自研模型、不绑定单一模型厂商（模型层可插拔）。
- 不替代 Git 托管：代码仍在 GitHub/GitLab，平台只管工单、验证与合并门禁。
- MVP 阶段不做真实多 Agent 并行执行与真实 Playwright 录制，只做状态机、拆活、验证报告与记忆沉淀的真实骨架（接口预留）。

---

## 2. 总体架构

```mermaid
flowchart TB
    subgraph Console["控制台层"]
        UI["Web 看板（五列）<br/>组织图 / 验证报告 / 晨报"]
    end
    subgraph Control["控制层"]
        API["API 网关（REST）"]
        SM["状态机 + 门禁引擎<br/>没证明不许合并"]
        BUDGET["预算计数器<br/>token / 费用封顶"]
    end
    subgraph Agents["Agent 岗位层"]
        LEADER["领队 Agent<br/>只拆活、派活、收活"]
        UNDERSTAND["理解岗 how<br/>架构摸底"]
        BUILD["开发岗 pstack<br/>22 套 playbooks"]
        VERIFY["验证岗<br/>Playwright + bombadil"]
        MEMORY["记忆岗 brainmaxxing<br/>规则沉淀"]
    end
    subgraph Exec["隔离执行层"]
        SB1["sandbox A<br/>worktree/容器"]
        SB2["sandbox B"]
        SB3["sandbox C"]
    end
    subgraph Night["夜班层"]
        QUEUE["夜班队列<br/>cron 唤醒"]
        REPORT["晨报生成"]
    end
    subgraph Model["模型层（可插拔）"]
        M1["强模型：领队/验证裁决"]
        M2["便宜模型：执行岗"]
        M3["本地规则降级（无 key）"]
    end
    UI --> API --> SM
    SM --> LEADER
    LEADER --> UNDERSTAND & BUILD & VERIFY & MEMORY
    BUILD --> SB1 & SB2 & SB3
    VERIFY --> SB1
    QUEUE --> LEADER
    LEADER --> REPORT --> UI
    Agents --> Model
    BUDGET -.计量.-> Agents
```

分层原则：

| 层 | 职责 | 不做什么 |
|---|---|---|
| 控制台层 | 看板、组织图、验收点头 | 不直接改状态（必须走 API 门禁） |
| 控制层 | 状态机、门禁、预算、审计日志 | 不调用模型做决策 |
| Agent 岗位层 | 拆活、摸底、开发、验证、记忆 | 领队不写代码；开发岗不能自证通过 |
| 隔离执行层 | 每工单一个 worktree/容器 | 不接触宿主机密钥与其它工单 |
| 夜班层 | 定时唤醒、队列、晨报 | 不绕过预算与门禁 |
| 模型层 | 按岗位配模型、无 key 降级 | 不把厂商 SDK 泄漏到业务层 |

---

## 3. 模块划分与职责（MVP 对应实现）

```text
ai-software-factory/
├── server.js                  # 薄入口：组装配置、仓储、服务、路由并监听
├── src/
│   ├── config.js              # 环境变量（端口、数据文件、AI_* 配置）
│   ├── domain/
│   │   └── stateMachine.js    # 五列状态、合法流转表、门禁规则（纯函数，可单测）
│   ├── repositories/
│   │   └── store.js           # JSON 文件仓储（工单/验证报告/记忆规则/预算账本）
│   ├── services/
│   │   ├── ticketService.js   # 工单 CRUD、状态流转（调用门禁）
│   │   ├── leaderService.js   # 领队拆活：目标 → 组织图 + 子工单（AI 或本地规则）
│   │   ├── verificationService.js # 验证岗：生成验证报告、通过/打回、触发记忆沉淀
│   │   ├── memoryService.js   # 记忆规则：沉淀、去重、命中计数
│   │   ├── budgetService.js   # 预算计数：预留、扣减、超限拦截
│   │   └── aiClient.js        # 模型可插拔层：OpenAI 兼容接口，无 key 返回 null 走降级
│   └── routes/
│       └── router.js          # REST 路由、统一错误格式、静态页面
├── public/index.html          # 五列看板控制台
├── test/                      # node:test：状态机门禁、拆活、验证打回、记忆沉淀、预算
└── docs/design.md             # 本文档
```

后续演进时：`store.js` 换 Postgres 实现（接口不变）、`verificationService` 接真实 Playwright runner、
`leaderService` 的执行岗接真实 sandbox 调度、新增 `nightService`（夜班队列与晨报）。

---

## 4. 核心数据模型

### 4.1 工单 Ticket

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | `tkt_` 前缀随机 id |
| title | string | 工单标题 |
| description | string | 背景与要做的事 |
| acceptanceCriteria | string[] | 验收标准，验证岗据此生成检查项；为空则验证必失败 |
| status | enum | `planned / building / proving / needs_you / merged` |
| role | enum | 负责岗位：`leader / understand / build / verify / memory` |
| assignee | string | 负责 Agent 名（一个机器人管一摊，出了事知道是谁的锅） |
| parentId | string? | 拆活产生的子工单指向父目标工单 |
| playbook | string? | 选用的 pstack 打法名（MVP 为字符串占位） |
| budgetTokens | number | 本工单 token 预算上限 |
| spentTokens | number | 已消耗（拆活/验证等动作计量） |
| lastVerificationId | string? | 最近一次验证报告 id，门禁据此判断 |
| history | array | 状态流转审计：`{from,to,actor,reason,at}` |
| createdAt / updatedAt | ISO string | 时间戳 |

### 4.2 组织图 OrgChart（拆活产物）

```json
{
  "goal": "用户输入的目标原话",
  "leader": "Matcha（领队，只拆活不写代码）",
  "roles": [
    {"role": "understand", "agent": "Scout",  "scope": "架构摸底"},
    {"role": "build",      "agent": "Builder","scope": "功能实现"},
    {"role": "verify",     "agent": "Prover", "scope": "验证证明"},
    {"role": "memory",     "agent": "Scribe", "scope": "规则沉淀"}
  ]
}
```

### 4.3 验证报告 VerificationReport

| 字段 | 说明 |
|---|---|
| id / ticketId | 报告与工单关联 |
| verdict | `passed / failed` |
| checks | `[{name, passed, detail}]`，由验收标准逐项生成 |
| evidence | 证据引用：MVP 为报告文本占位；正式版为 Playwright 录制视频 URL、截图、bombadil 探索日志 |
| verifier | 验证 Agent 名（不得与开发岗同名，防自证） |
| createdAt | 时间戳 |

### 4.4 记忆规则 MemoryRule

| 字段 | 说明 |
|---|---|
| id | `rule_` 前缀 |
| signature | 去重签名（失败原因归一化），同签名只沉淀一条 |
| title / detail | 规则内容，如「验收标准为空的工单不得进入 Proving」 |
| source | `verification_failure / manual / review` |
| lintHint | 建议固化的检查（lint 规则/CI 步骤占位文本） |
| hits | 再次命中的次数（第二次犯同样的错时 +1 并拦截提示） |
| createdAt | 时间戳 |

### 4.5 预算账本 BudgetLedger

全局与工单两级：`{limitTokens, spentTokens, entries:[{ticketId, action, tokens, at}]}`。
动作计量（MVP 为固定估算）：拆活 1200、验证 800、状态流转 0。正式版以模型 API 返回的 usage 为准。

---

## 5. 状态机与门禁规则

```mermaid
stateDiagram-v2
    [*] --> Planned
    Planned --> Building: 领队派活
    Building --> Proving: 开发岗提交证明
    Proving --> NeedsYou: 验证通过（门禁 G1）
    Proving --> Building: 验证打回（自动沉淀规则）
    NeedsYou --> Merged: 人点头（门禁 G2）
    NeedsYou --> Building: 人打回
    Merged --> [*]
```

合法流转表（其余一律拒绝，返回 `409 INVALID_TRANSITION`）：

| from | to | 条件 |
|---|---|---|
| planned | building | — |
| building | proving | — |
| proving | needs_you | **G1：最近一次验证报告 verdict=passed**，否则 `409 GATE_VERIFICATION_REQUIRED` |
| proving | building | 打回重做 |
| needs_you | merged | **G2：最近一次验证报告仍为 passed**（防验证后又改代码绕过） |
| needs_you | building | 人工打回 |
| merged | 任意 | 终态，拒绝 |

附加规则：

- **验证自动流转**：验证通过 → 自动进 `needs_you`；验证失败 → 自动打回 `building` 并沉淀记忆规则。
- **防自证**：验证岗 Agent 名与工单 assignee 相同则拒绝验证（`403 SELF_VERIFICATION`）。
- **预算门禁**：工单 `spentTokens + 本次预估 > budgetTokens` 时拒绝拆活/验证（`402 BUDGET_EXCEEDED`）。
- 每次流转写入 `history` 审计，含操作者与原因。

---

## 6. API 设计

统一错误格式：`{ "error": "人类可读信息", "code": "MACHINE_CODE" }`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查：`{ok, version, aiConfigured}` |
| GET | `/api/board` | 看板聚合：五列工单 + 预算汇总 + 规则数 |
| GET | `/api/tickets?status=` | 工单列表，可按状态过滤 |
| POST | `/api/tickets` | 新建工单 `{title, description, acceptanceCriteria[], role, assignee, budgetTokens}` |
| GET | `/api/tickets/:id` | 工单详情（含 history、最近验证报告） |
| POST | `/api/tickets/:id/transition` | 状态流转 `{to, actor, reason}`，过门禁 |
| POST | `/api/goals` | 领队拆活 `{goal}` → `{orgChart, parent, tickets[]}` |
| POST | `/api/tickets/:id/verify` | 验证岗执行验证 `{verifier?, simulate?}` → 验证报告；`simulate: "pass"/"fail"` 仅 MVP 演示用 |
| GET | `/api/tickets/:id/verifications` | 该工单全部验证报告 |
| GET | `/api/memory-rules` | 记忆规则列表 |
| POST | `/api/memory-rules` | 手动沉淀规则 `{title, detail, lintHint}` |
| GET | `/api/budget` | 预算汇总与账本 |
| GET | `/api/overview` | Factory map 聚合：数据带/Lead bots/五工厂/GitHub 仓库/人物卡 |
| GET | `/api/search?q=` | 搜索工单/反馈/规则 |
| POST | `/api/approve-all` | 一次点头合并全部 Needs you（逐张过门禁） |
| GET/POST | `/api/feedback`，`POST /api/feedback/:id/convert` | Outer loop 反馈打分与转工单 |
| POST | `/api/memory-rules/:id/toggle` | 规则启停 |
| GET/POST | `/api/patrol`，`/api/patrol/run` | Slop patrol 巡检 |
| GET | `/api/proof` | Proof lab 报告/打回率/证明 token 占比 |
| GET/POST | `/api/night`，`/api/night/settings|queue|run` | Night shift 设置/队列/调度晨报 |
| GET/POST | `/api/profile` | 人物卡自定义（显示名/双语标签/头像） |
| GET | `/api/sandbox/sessions` | Computers 沙箱会话（adapter 接口，本地模拟明示） |

---

## 7. Agent 岗位与提示词骨架

### 7.1 领队（只拆活不写代码）

```text
你是软件工厂的领队。先用自己的话复述目标，再画组织图，最后把目标拆成工单。
规则：你不写代码；每张工单必须有可验证的验收标准；一个 Agent 管一摊；
验证工单与开发工单不得派给同一个 Agent。输出 JSON：{orgChart, tickets[]}。
```

MVP 实现：有 AI key 时调用模型按上骨架拆活并解析 JSON；无 key 时本地规则模板拆为
「架构摸底 → 功能实现 → 验证证明 → 规则沉淀」四张子工单（验收标准由目标文本生成占位，须人工补全）。

### 7.2 理解岗（how）

```text
先摸清再动手：输出模块图、依赖关系、危险区清单与「改这里会牵动哪里」。
不确定的地方标注不确定，不许编造不存在的模块。
```

### 7.3 开发岗（pstack playbooks）

```text
按选定的 playbook 执行；遵守 24 条 principles 与项目记忆规则；
提交 Proving 前自查验收标准逐项是否可被验证岗复现。做不完就说做不完，不许假装完成。
```

### 7.4 验证岗（没证明不许合并）

```text
你不信任开发岗的自述。按验收标准逐项真操作（Playwright），录制证据；
任一项失败即 verdict=failed 并写明复现步骤。你的通过是合并的唯一前置条件。
```

### 7.5 记忆岗（同一个错误只许犯一次）

```text
每次失败或人工纠正，产出三件套：一条规则进规则文件、一条 lint/CI 检查建议、一条记忆条目。
先查已有规则签名，重复则只更新命中计数，不新建。
```

---

## 8. 模型可插拔层

- 配置：`AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` 环境变量，OpenAI 兼容的
  `POST {AI_BASE_URL}/chat/completions` 接口，业务层只依赖 `aiClient.chat(messages)`。
- 按岗位配模型：领队与验证裁决用强模型，执行岗用便宜模型（配置项 `AI_MODEL_LEADER` 等为后续扩展点）。
- **无 key 降级**：拆活走本地规则模板、验证走验收标准检查，系统全功能可演示，不报错、不假装调用了 AI。
- 计量：正式版以响应 `usage.total_tokens` 入账；MVP 用固定估算值入账，账本结构一致。

---

## 9. 安全隔离

| 风险 | 对策 |
|---|---|
| Agent 乱改宿主机/其它项目 | 每工单独立 worktree 或容器 sandbox，任务结束销毁 |
| 密钥泄漏进 sandbox | 密钥只存在控制层；sandbox 内只注入短期、最小权限的模型代理令牌 |
| 网络外联盗数据 | 网络白名单：代码仓库、模型 API 域名，HTTPS 443，其余默认拒绝 |
| 自证通过 | 验证岗与开发岗强制不同 Agent，门禁在状态机层拦截 |
| 预算失控（夜班烧钱） | 全局 + 工单双级预算封顶，超限自动停队列并写晨报 |
| 提示注入（工单内容带恶意指令） | 工单文本视为数据不视为指令；领队提示词固定骨架，外部内容加分隔与来源标注 |
| 审计缺失 | 全部流转、验证、预算入账写审计日志，可追溯到 Agent 与原因 |

---

## 10. 夜班调度与成本预算

```mermaid
sequenceDiagram
    participant U as 用户（睡前）
    participant Q as 夜班队列
    participant L as 领队
    participant W as sandbox workers
    participant V as 验证岗
    U->>Q: 交代过夜任务 + 预算上限
    Q->>L: cron 22:30 唤醒
    L->>W: 派活（每工单一个 sandbox）
    W->>V: 提交 Proving
    V-->>L: 通过进 Needs you / 失败打回+沉淀规则
    L->>U: 07:00 晨报：合并候选、卡点、视频证据、花费
```

- 队列：工单带 `nightShift: true` 标记（后续字段），cron 唤醒后按优先级并行派活，并发数可配。
- 容错：CI 偶发失败自动重试有限次；单工单失败不阻塞整队，晨报中标注。
- 成本：夜班总预算封顶（token 与金额双口径），账本实时计量，超限停队。
- 晨报：已进 Needs you 的工单清单 + 验证证据链接 + 失败与新规则 + 总花费，人只点头合并。

MVP 阶段：预算账本与门禁已实现；夜班队列、cron、晨报为下一期（见 §12）。

---

## 11. 与 7 个开源项目的对应关系与集成方式

| 项目 | 工厂位置 | 本平台对应模块 | 集成方式 | License |
|---|---|---|---|---|
| poteto/noodle | 编排层 | leaderService + 状态机 | 借鉴「skills 编排 agents」思想，自研调度 | MIT（帖子核对时标注，集成前复核） |
| cursor/plugins pstack | 开发岗技能包 | playbook 字段 + 提示词骨架 | 作为可选技能包挂载，不复制其内容 | 待核 |
| poteto/how | 理解岗 | understand 岗位与摸底工单模板 | 以 skill 形式调用或自研等价摸底 | 待核 |
| poteto/verification-skill-example | 验证岗模板 | verificationService 检查项生成 | 借鉴功能地图方法，自研实现 | 待核 |
| microsoft/playwright | 验证执行 | 验证 runner（下一期） | 作为依赖库正式集成，录制视频证据 | Apache-2.0（集成前复核） |
| antithesishq/bombadil | 验证补边角 | 属性测试探索（下一期） | 作为外部工具在 sandbox 内运行 | 待核 |
| poteto/brainmaxxing | 记忆岗 | memoryService 规则沉淀 | 借鉴持久记忆方法，自研存储 | 待核 |

原则：**引用方法论，不复制代码**；任何项目正式引入前逐项核对 license 与版本，并在 README 致谢。

---

## 12. 分期路线图

| 期 | 内容 | 验收标准 |
|---|---|---|
| MVP（本期） | Factory map 单屏总览 + 五工厂各异功能 + 状态机门禁 + 领队拆活 + 验证/记忆/预算 + 人物卡 + 中英 i18n + 沙箱模拟适配器 + 13 测试 | 无 key 可完整演示：反馈→工单→证明→规则→夜班队列→晨报 |
| 二期 | 真实 Playwright 验证 runner（录视频）、worktree 隔离执行、how 摸底产出知识库 | 一张真实工单全程留证据视频 |
| 三期 | 夜班队列 + cron + 晨报 + 云端 sandbox + 网络白名单 | 睡前交代、早上收到晨报且花费不超预算 |
| 四期 | pstack playbooks 挂载、bombadil 属性测试、多仓库、多人协作与权限 | 第二个项目接入不改核心代码 |

---

## 13. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 验证岗被开发岗「说服」放水 | 门禁形同虚设 | 验证只认真操作证据；防自证；抽查复验 |
| 验收标准写得不可验证 | Proving 永远过不了或假过 | 拆活时强制验收标准模板；为空直接验证失败并沉淀规则 |
| 模型成本失控 | 夜班烧钱 | 双级预算封顶、便宜模型跑执行岗、账本实时可见 |
| 上游开源项目 license/维护变化 | 集成受阻 | 方法论自研为主，引入前核 license，接口隔离可替换 |
| Agent 并行改同一文件冲突 | 合并地狱 | 每工单独立 worktree，领队拆活时划分文件域 |
| 演示数据与真实数据混淆 | 误判进度 | 示例数据全部虚构并标注「示例」 |

---

## 附：MVP 演示流程（与 README 一致）

1. `npm start` 后打开 `http://localhost:4173`。
2. 输入目标点「领队拆活」，生成组织图与四张子工单（Planned 列）。
3. 把「功能实现」工单流转到 Building → Proving。
4. 点「验证」选模拟失败：工单被打回 Building，记忆区自动多一条规则。
5. 再次流转到 Proving，验证通过：自动进 Needs you。
6. 点「合并」进 Merged；尝试跳过验证直接合并会被门禁拒绝。

---

## 14. Factory map 与五工厂（与 Muse Space 对齐版）

### 14.1 核心思想

1. **拆掉「等你」**：人只在 Needs you 出现；总览第一眼回答「几件事等你 · 其余在跑」，
   Approve all 是人的主操作，状态药丸 `N wait for a yes` / `✓ All approved` 由真实数据驱动。
2. **组织图先行**：领队（Matcha）只拆活不写代码，一个机器人一摊、责任可追溯；
   五位 Lead bots（Daifuku/Crumb/Matcha/Gyoza/Katsu）各管一条流水线。
3. **没证明不许合并**：Proving 是核心工位，proof 是一等公民（报告/检查项/证据），
   Proof lab 统计打回率与证明 token 占比——大头 token 花在证明上是设计意图。
4. **同一个错误只许犯一次**：失败必沉淀为规则 + 检查建议 + 记忆；Slop patrol 守存量，
   Memory 清单是工厂的宪法且持续生长（最新规则标 New）。
5. **夜班是终局**：Night shift 是时间维度的工厂——白天定目标、夜里跑队列、早上看晨报，
   预算封顶顺延，未启用时明示。
6. **Computers 是透明度**：四窗（chat/code/proof/metrics）是沙箱会话的真实内容呈现，
   信任来自可观察而非汇报。

### 14.2 五工厂分工与数据流动

| 工厂 | Lead | 管 | 输入 → 输出 |
|---|---|---|---|
| Outer loop | Daifuku | 输入 | 用户反馈 → 打分排序 → 工单（标记来源） |
| Slop patrol | Crumb | 存量质量 | 规则启停 + 巡检扫描 → 发现清单 |
| Build loop | Matcha | 生产 | 工单五列流转 → Needs you / Merged |
| Proof lab | Gyoza | 证明 | Proving 工单 → 验证报告/打回率 |
| Night shift | Katsu | 时间 | 队列工单 → 夜里推进 → 晨报 |

流动：反馈 → 工单 → 证明 → 规则 → 夜班队列。每个详情视图只有自己的功能，
不共用同一看板换标题；总览只是地图和入口，不堆表单与面板。

### 14.3 界面与 i18n

单屏不上下翻：macOS 窗口外壳、窄图标栏、数据带三段（橙色大数字/人物卡/五月柱状图）、
三行五列卡片；详情为左栏 Goal/Memory/Working here + 各自主区；新建工厂与人物卡编辑走弹窗。
中英文 i18n 字典覆盖全部 UI 文案，顶栏切换即时生效并持久化（localStorage），
专有名词（Factory map、Lead bots、工厂名、仓库名）与用户输入保留原文；
领队拆活模板随语言返回。

### 14.4 沙箱适配器

`src/services/sandboxService.js` 定义 adapter 接口：
`listSessions() -> [{id, agent, kind: chat|code|proof|metrics, status, ticketId, startedAt, title, lines[], code?, media?, simulated}]`。
当前 `LocalSimulatedSandboxAdapter` 基于真实工单/验证/预算生成同形状内容并明示 `simulated=true`，
不冒充真实执行。接真实沙箱时替换 adapter：chat=agent 消息流、code=worktree 文件/diff、
proof=Playwright 录制视频与截图 URL、metrics=合并统计（本就是真实数据）。

### 14.5 人物卡

显示名、中英文标签、头像（上传图片压缩为 dataURL / 预设 / 文字头像+底色）可自定义，
持久化于 JSON store，总览人物卡与顶栏头像同步。
