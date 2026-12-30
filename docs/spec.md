# AI 软件工厂规格书（Specification）

> 版本：v1.0（2026-12-30）｜状态：现行规格，迭代先对规格再动手
> 配套：[design.md](design.md)（设计论证与来源）｜[README](../README.md)（快速开始）
> 本规格描述**已实现行为**与**已规划扩展点**；凡标注「规划/二期/三期」者为未实现，不得在界面或文档中冒充已实现。
> 灵感来源：poteto 软件工厂配置的方法论（noodle / pstack / how / verification-skill + Playwright + bombadil / brainmaxxing）。本项目独立实现，不复制上述项目代码。

---

## 1. 产品定义

### 1.1 一句话定义

把「一个人指挥多个 Agent 写代码」做成一座可控工厂：人只定目标、最后点头，
拆活、摸底、实现、证明、规则沉淀、夜班推进全部由系统按流水线自动跑，
且**没证明不许合并、同一个错误只许犯一次**由状态机门禁强制，不靠 Agent 自觉。

### 1.2 核心思想（三条宪法）

| # | 思想 | 落地机制 | 反模式（禁止） |
|---|---|---|---|
| C1 | 拆掉「等你」 | 人只出现在 Needs you；总览第一眼回答「几件事等你 · 其余在跑」；Approve all 是人的主操作 | 每个环节都要人确认；Agent 停下来等指令 |
| C2 | 没证明不许合并 | Proving 是核心工位；门禁 G1/G2 写死在状态机；proof（报告/检查项/证据）是一等公民 | Agent 自述「做完了」即合并；验证走过场 |
| C3 | 同一个错误只许犯一次 | 失败必沉淀规则+检查建议+记忆；签名去重、命中计数；Slop patrol 守存量 | 同类失败反复发生、无沉淀 |

推论：组织图先行（一个机器人一摊、责任可追溯）；夜班是时间维度的工厂；
Computers 四窗是透明度（信任来自可观察，不是汇报）；大头 token 花在证明上是设计意图。

### 1.3 目标

1. 目标一次输入，领队拆成自带验收标准与负责人的工单，不用每天重讲。
2. 看板五列状态一目了然，人只看验证报告/证据点头，不排队审代码。
3. 验证独立于开发（防自证），失败自动打回并沉淀规则。
4. 反馈、巡检、证明、夜班各有流水线，数据单向流动：反馈 → 工单 → 证明 → 规则 → 夜班队列。
5. 一套代码三端（本地 / Cloudflare 线上 / Muse Space），合入 main 自动部署。
6. 无 AI key 时全功能可演示（本地规则降级并明示），不假装调用了 AI。

### 1.4 非目标

- 不做通用项目管理（甘特图、工时、OKR、排期）。
- 不自研模型、不绑定单一厂商；模型层可插拔（OpenAI 兼容接口）。
- 不替代 Git 托管；代码仍在 GitHub 等平台，本系统管工单、验证与合并门禁。
- MVP 不做真实多 Agent 并行执行、真实 Playwright 录制、真实沙箱隔离（接口预留，界面明示模拟）。
- 不做多用户权限体系（规划四期）；当前单用户本地/单实例部署。
- 示例/演示数据必须虚构并标注，不得混入真实个人信息。

### 1.5 用户与场景

| 用户 | 场景 | 成功标准 |
|---|---|---|
| 独立开发者 / 小团队负责人 | 白天定目标、夜里跑队列、早上看晨报点头合并 | 一天只在 Needs you 出现；晨报含证据与花费 |
| Agent 工具评估者 | 体验五流水线与门禁 | 无 key 可完整走通反馈→工单→证明→规则→夜班 |
| 二次开发者 | 接真实沙箱/Playwright/模型 | 只替换 adapter 与服务实现，不改状态机与 API 形状 |

### 1.6 术语表

| 术语 | 含义 |
|---|---|
| Factory map | 总览地图：数据带 + Lead bots / Factories / GitHub 三行卡，是入口不是看板 |
| Lead bot | 每条流水线的主持 Agent（Daifuku/Crumb/Matcha/Gyoza/Katsu） |
| 工单 Ticket | 最小工作单元，带验收标准、负责人、预算、状态、审计历史 |
| Proving | 五列之三：提交证明、等待独立验证的工位 |
| Needs you | 五列之四：验证已通过、只等人点头的工位 |
| proof | 验证证据：报告、逐项检查结果、（规划）录像/截图 |
| Memory / 规则 | 失败沉淀的规则清单，工厂的宪法，持续生长 |
| Computers | 沙箱会话四窗呈现：chat / code / proof / metrics |
| 门禁 G1/G2 | proving→needs_you、needs_you→merged 的证明前置条件 |
| 晨报 | 夜班一轮运行的报告：处理数、等你数、卡点、花费 |

---

## 2. 组织与角色

### 2.1 组织图（默认骨架，可配置）

```text
                    人（定目标 · 最后点头）
                          │
                    Matcha 领队（只拆活、派活、收活，不写代码）
        ┌──────────┬──────────┬──────────┬──────────┐
     理解岗      开发岗      验证岗      记忆岗
     Scout      Builder    Prover     Scribe
     (how)      (pstack)   (Playwright (brainmaxxing)
                            +bombadil)
```

五位 Lead bots 与流水线一一对应：Daifuku→Outer loop、Crumb→Slop patrol、
Matcha→Build loop、Gyoza→Proof lab、Katsu→Night shift。
Build loop 详情 Working here 另有九成员视图：Matcha / Explorer / Builder 1–3 /
App tester / Reviewer / Recorder / Gatekeeper（Gatekeeper 显示等你数）。
以上是**默认组织**，不是定死的：全部 Agent 在配置中心可看可改（§2.5）。

### 2.2 每岗规格

| 岗 | 职责 | 输入 | 输出 | 权限边界 |
|---|---|---|---|---|
| 人 | 定目标、点头/打回、定预算 | 晨报、Needs you 清单 | Approve all / 单张合并 / 打回 | 唯一能把 needs_you→merged 的主体（经门禁） |
| Matcha 领队 | 复述目标、画组织图、拆工单、派活收活 | 目标文本（中/英） | 父工单 + 四岗子工单（带验收标准） | **不写代码**；验证与开发不得派同一 Agent |
| 理解岗 Scout | 架构摸底：模块图、依赖、危险区、牵动范围 | 目标 + 代码库 | 摸底工单产物 | 只读；不确定的标注不确定，不许编造模块 |
| 开发岗 Builder | 按 playbook 实现、自查验收标准 | 工单 + 记忆规则 | 提交 Proving | 不能自证通过；做不完如实上报 |
| 验证岗 Prover | 按验收标准逐项真操作、留证据、裁决 | Proving 工单 | 验证报告 passed/failed | 与开发岗强制不同 Agent；不信任开发自述 |
| 记忆岗 Scribe | 失败/纠正沉淀三件套 | 失败报告、人工纠正 | 规则 + lint 建议 + 记忆条目 | 先查签名去重，重复只加命中 |

### 2.3 提示词骨架（现行，`leaderService.LEADER_PROMPT` 及 design §7）

- 领队：「你是软件工厂的领队。先用自己的话复述目标，再画组织图，最后把目标拆成工单。
  规则：你不写代码；每张工单必须有可验证的验收标准；一个 Agent 管一摊；
  验证工单与开发工单不得派给同一个 Agent。只输出 JSON：{tickets:[{title,description,acceptanceCriteria[],role,assignee}]}」
  模型温度 0.2，超时 20s；解析失败或无 key 降级本地规则模板（source=local-rules 明示）。
- 理解岗：先摸清再动手，输出模块图/依赖/危险区/牵动范围，不许编造。
- 开发岗：按 playbook 执行，遵守记忆规则，提交 Proving 前逐项自查可复现性。
- 验证岗：不信任自述，逐项真操作录证据，任一失败即 failed 并写复现步骤。
- 记忆岗：每次失败产出规则+lint 建议+记忆，先查签名。

### 2.4 本地规则降级拆活（无 key 时，确定性模板）

四张子工单：架构摸底（Scout）→ 功能实现（Builder）→ 验证证明（Prover）→ 规则沉淀（Scribe），
标题/描述/验收标准随 `lang=zh|en` 返回对应语言模板；父工单 role=leader、assignee=Matcha、budgetTokens=50000，
拆活动作计量 1200 tokens 记在父工单与全局账本。

### 2.5 Agent 配置中心（能力绑定与运行时装配）

入口：左侧图标栏 ⬡（或 Lead 抽屉底部「配置这些 Agent」）。页面三段：
顶部组织条（5 Lead 卡，点选编辑）、左侧按流水线分组的全部 Agent 列表
（启用开关就地切换）、右侧编辑表单。真单屏，列表与表单各自内部滚动。

配置不是自由文本标签堆叠。每个 Agent 的有效运行形态由**能力注册表**
（`src/domain/capabilityRegistry.js`，唯一事实源）装配：先绑定项目能力，
再选 playbook，再与工具授权、沙箱策略、职责分离规则求交，最后才生成
`runtimePlan`。前端选项、后端校验、默认组织、总览/抽屉摘要都读同一注册表，
禁止前端另写一套能力清单。

#### 2.5.1 能力注册表（7 个项目能力）

每项能力固定定义：`id`、来源项目、工厂层、双语说明、提供的工具、
允许的沙箱模式、装配阶段、当前运行时状态。`runtimeStatus` 只允许：
`local-logic`（本仓已有等价逻辑在跑）、`configured-only`（只完成绑定/提示词/
计划，未挂载外部运行时）、`simulated`（本地模拟并明示）、`not-connected`
（外部运行时未接）。不得把后三者写成已集成。

| capability | 来源项目 / 层 | 提供工具 | 允许沙箱 | 当前边界 |
|---|---|---|---|---|
| `noodle` | poteto/noodle · 编排层 | read-code、run-command | readonly、container | `local-logic`：本仓队列/状态机/拆活在跑；外部 noodle 运行时未接 |
| `pstack` | cursor/plugins pstack · 技能/playbook 层 | read-code、write-code、run-command | worktree、container | `configured-only`：playbook 选择与提示词已绑定；技能包未挂载执行 |
| `how` | poteto/how · 理解层 | read-code | readonly、worktree | `configured-only`：理解岗职责/模板已绑定；代码库摸底运行时未接 |
| `verification` | poteto/verification-skill-example · 验证模板层 | read-code、browser | readonly、container | `local-logic`：本仓门禁/报告在跑；外部模板未挂载 |
| `playwright` | microsoft/playwright · 真操作层 | browser、run-command | worktree、container | `simulated`：证明窗/报告为本地模拟；真浏览器 runner 与录像未接 |
| `bombadil` | antithesishq/bombadil · 对抗探索层 | browser、run-command | container | `not-connected`：只绑定对抗职责与计划；探索运行时未接 |
| `brainmaxxing` | poteto/brainmaxxing · 记忆层 | read-code | readonly、worktree、container | `local-logic`：本仓规则沉淀/去重在跑；外部记忆运行时未接 |

#### 2.5.2 Playbook、工具、权限与沙箱

- **Playbook 注册表**：每个 playbook 固定 `id`、双语名、所属能力
  `capabilityIds[]`、适用流水线。选择 playbook 时至少绑定其一项能力，
  否则保存被拒（400 `PLAYBOOK_CAPABILITY_MISMATCH`）。默认按岗位预填：
  反馈分诊/优先级/转单、规则巡检/教训沉淀、目标拆解、架构阅读、
  功能实现/缺陷修复、浏览器证明、对抗探索、证据录制、合并门禁、
  验证报告、夜班调度、晨报。
- **工具注册表**：仅五类 `read-code`（读代码）、`write-code`（写代码）、
  `run-command`（跑命令）、`browser`（浏览器）、`merge`（合并）。
  Agent 的 `permissions[]` 是授权上限，不是有效权限。
- **有效工具** = 授权 ∩ 已绑定能力提供的工具 ∩ 沙箱策略 ∩ 职责分离策略。
  未被能力提供、被沙箱钳制或被职责规则拦截的授权保留在配置中，
  但必须进入 `runtimePlan.blockedTools[]` 并写明原因，禁止静默生效。
- **沙箱模式**：`readonly` 只读（钳制 write-code、browser、merge）；
  `worktree` 独立工作树（可写/跑命令/浏览器，不可直接合并）；
  `container` 容器隔离（可写/跑命令/浏览器，不可直接合并）。
  当前 Computers 仍是本地模拟适配器；选 worktree/container 只生成目标
  隔离计划，不等于已创建真实 worktree/容器，界面必须明示。
- **职责分离**：Matcha 领队写代码永远拦截；同时拥有有效 write-code 与
  merge 的组合拦截 merge；merge 仅 Gatekeeper 可进入有效集且仍需人的
  Needs you 点头，Agent 不能自证、自批、自合并。浏览器工具在 readonly
  下拦截。停用 Agent 的有效工具为空。

#### 2.5.3 Agent 实体与默认绑定

实体持久化于 `store.db.agents`（本地 JSON / 线上 D1 同形状）：
`{id,name,factory,isLead,color,roleZh,roleEn,dutyZh,dutyEn,model,temperature,
budgetTokens,capabilities[],playbooks[],permissions[],sandboxMode,
verificationCriteria[],memoryScope,skills[],prompt,enabled}`。
`skills[]` 仅保留为额外自由技能，项目能力必须走 `capabilities[]`；
旧数据中的 `verification-skill` 迁移为 `verification`，缺失字段按默认岗位
补齐且不覆盖用户已改值。

默认绑定按岗位最小权限预填，例如：Daifuku=`how+noodle`/readonly/只读；
Crumb=`brainmaxxing+noodle`/readonly/读+命令；Matcha=`noodle+pstack`/
readonly/只读；Builder=`pstack`/worktree/读+写+命令；
App tester=`playwright+verification`/container/读+浏览器+命令；
Reviewer=`bombadil+playwright`/container/读+浏览器+命令；
Gatekeeper=`verification+noodle`/readonly/读+合并（仍需人点头）；
Gyoza/Prover=`verification+playwright`/container/读+浏览器+命令；
Katsu/Scheduler=`noodle`/container/读+命令；Scribe/Reporter=
`brainmaxxing`/readonly/只读。其余成员同理在注册表默认组织中逐人定义。

字段约束：`temperature` 0–2；`budgetTokens` 为正整数单 Agent 上限；
`verificationCriteria[]` 为该 Agent 交付/裁决前逐项核对标准；
`memoryScope` 仅 `none|session|factory|global`，决定装配时注入哪一层
记忆（none 不注入、session 仅本次、factory 本流水线、global 全厂规则）；
`model` 留空 = 未配置该 Agent 模型（走全局 AI 配置/本地规则降级，明示）。

#### 2.5.4 运行时装配顺序（runtimePlan）

保存与读取时由后端按固定顺序生成派生 `runtimePlan`（不落库，避免与配置漂移）：
1. 身份与槽位：factory、isLead、enabled；
2. 能力绑定：校验 capability 存在，汇总能力状态与未接边界；
3. Playbook 装配：校验 playbook 存在且与能力兼容；
4. 工具授权求交：授权 ∩ 能力工具；
5. 沙箱钳制：按 sandboxMode 移除不允许工具并记录 blocked 原因；
6. 职责分离：领队不写代码、写者不合并、merge 需 Gatekeeper+人点头；
7. 模型与预算：model/temperature/budgetTokens 形成调用上限；
8. 验证门禁：verificationCriteria 注入交付/裁决清单；
9. 记忆注入：按 memoryScope 选择注入层；
10. 提示词装配：prompt + 能力/playbook/有效工具/验证标准/记忆范围摘要；
11. 适配器解析：逐能力标注 local-logic/configured-only/simulated/
    not-connected，未接运行时进入 `warnings[]`，不得伪装已运行。

`GET /api/agents` 与增改响应返回配置 + `runtimePlan`；
`GET /api/agents/:id/runtime-plan` 单独返回装配计划。配置中心右侧展示
装配预览（有效工具、被拦截工具及原因、能力运行时状态、警告）；
总览 Lead 卡与 Lead 抽屉同步显示能力、playbook、沙箱、有效工具与
未接边界摘要。保存即持久化并同步总览、抽屉、Working here 与计数。

#### 2.5.5 槽位、成员与校验

- **Lead 槽位**：每条流水线一个 Lead，固定所属流水线、不可删除/移走
  （409 `LEAD_NOT_DELETABLE` / `LEAD_FACTORY_FIXED`）；其余字段可改，
  停用后总览置灰且有效工具为空。
- **成员 Agent**：可新增、编辑、换流水线、删除、停用；新增默认按目标
  流水线给最小权限只读绑定，再由用户扩权。
- **校验**：名字必填 400 `NAME_REQUIRED`；流水线非法 400 `BAD_FACTORY`；
  能力/playbook/工具/沙箱/记忆范围非法分别为 400 `BAD_CAPABILITY` /
  `BAD_PLAYBOOK` / `BAD_PERMISSION` / `BAD_SANDBOX_MODE` /
  `BAD_MEMORY_SCOPE`；playbook 与能力不兼容 400
  `PLAYBOOK_CAPABILITY_MISMATCH`；温度/预算非法 400 `BAD_TEMPERATURE` /
  `BAD_BUDGET`；Agent 不存在 404 `AGENT_NOT_FOUND`。

---

## 3. 五条流水线

总则：五条流水线各管一件事、详情页各异，禁止同一看板换标题；
总览只是地图入口，不堆表单面板；每条流水线有自己的 Goal / Memory / Working here 左栏。

### 3.1 Outer loop（Daifuku · 管输入）

- 功能：反馈收件箱、自动打分排序、一键转工单（标记来源、防重复转）。
- 打分（`feedbackService.scoreFeedback`，确定性规则）：基础 40；
  疑似故障关键词（bug/报错/崩溃/失败/error/crash 等）+30；安全相关 +20；性能相关 +15；
  功能诉求 +5；描述 >80 字 +5；有来源 +5；上限 100；scoreReasons 记录命中原因。
- 流程：新增反馈（标题必填）→ 按 score 降序、createdAt 降序排列 → 转工单生成
  planned 工单（来源写入描述），反馈 status=inbox→converted、回填 ticketId。
- 异常：标题空 400 TITLE_REQUIRED；反馈不存在 404 NOT_FOUND；重复转 409 ALREADY_CONVERTED。
- 数据：Feedback 实体（§5.5）；summary 含总数/待处理/已转数（以实现为准）。

### 3.2 Slop patrol（Crumb · 管存量质量）

- 功能：记忆规则启停、lint 式巡检真扫全部工单、巡检记录留存。
- 巡检检查项（现行）：工单无验收标准、预算消耗 >80%、Needs you 缺通过证明、标题重复。
- 流程：规则列表启停（enabled 标志）→ 点巡检生成 PatrolRun（findings、scannedTickets）→
  发现清单逐项展示，可跳转相关工单。
- 异常：规则不存在 404 NOT_FOUND。
- 与记忆关系：规则来自 §9 沉淀；停用规则不参与巡检判定（以实现为准）。

### 3.3 Build loop（Matcha · 管生产）

- 功能：五列看板（Planned/Building/Proving/Needs you/Merged）独占于此流水线；
  拖拽与按钮流转、手动建单、领队拆活入口、验证触发、Approve all、Computers 四窗。
- 工单卡：标题、岗位图标+assignee、编号、状态行（Next up/Writing the fix/Trying to break it/
  Clicking through it 等）、Building/Proving 彩色进度条、Needs you 棕底琥珀、
  Merged 绿色「✓ Merged, with proof」；拖拽/悬停浮起。
- 流程：见 §4 生命周期；所有流转走 API 过门禁，前端不直接改状态。
- 左栏：Goal（当前目标/下达新目标）、Memory（规则清单，最新标 New）、Working here 九成员与当前动作、
  token 预算小字账本。

### 3.4 Proof lab（Gyoza · 管证明）

- 功能：验证报告中心（全部报告倒序）、通过/失败计数、打回率、证明 token 占比、
  待证明队列（Proving 工单）与发起验证入口。
- 统计口径：打回率 = failed / (passed+failed)，无报告显示 —；
  证明 token = 验证动作计量累计，占全局已花费比例，无花费显示 —。
- 流程：Proving 工单在此或 Build loop 发起验证 → 报告生成 → 通过进 Needs you / 失败打回沉淀。
- 空状态：明示「暂无报告」与验证为 MVP mock、正式版 Playwright+bombadil（不得冒充真实录制）。

### 3.5 Night shift（Katsu · 管时间）

- 功能：夜班设置（启用、开始时间 HH:MM、预算 tokens）、队列入队/移除、手动调度一轮、晨报列表。
- 调度语义（本地版）：手动 run() 真实推进状态机与验证门禁（§10）；云端 cron 唤醒为三期规划，
  唤醒同一入口。未启用时 run 返回 409 NIGHT_DISABLED，界面明示未启用。
- 异常：已合并工单入队 409 ALREADY_MERGED；重复入队 409 ALREADY_QUEUED；
  队列项不存在 404；时间格式错误 400 BAD_TIME。

### 3.6 数据流动与跨线规则

反馈 →（转工单）→ Build loop 五列 →（验证）→ Proof lab 报告 →
（失败）→ Memory 规则 → Slop patrol 巡检守存量；未完成工单 → Night shift 队列 → 晨报 → Needs you。
任何跨线动作都走同一状态机与预算账本，不存在旁路。

---

## 4. 工单全生命周期

### 4.1 状态机

```mermaid
stateDiagram-v2
    [*] --> planned: 建单/拆活/转反馈
    planned --> building: 派活开工
    building --> proving: 提交证明
    proving --> needs_you: G1 验证通过
    proving --> building: 验证打回（沉淀规则）
    needs_you --> merged: G2 人点头
    needs_you --> building: 人打回
    merged --> [*]
```

### 4.2 迁移表（`stateMachine.TRANSITIONS`，其余一律 409 INVALID_TRANSITION）

| from | to | 条件 | 失败错误 |
|---|---|---|---|
| planned | building | — | — |
| building | proving | — | — |
| proving | needs_you | **G1**：最近验证报告 verdict=passed | 409 GATE_VERIFICATION_REQUIRED |
| proving | building | 打回重做 | — |
| needs_you | merged | **G2**：最近验证报告仍 passed | 409 GATE_VERIFICATION_REQUIRED |
| needs_you | building | 人工打回 | — |
| merged | 任意 | 终态拒绝 | 409 INVALID_TRANSITION |
| 任意 | 未知状态 | — | 400 UNKNOWN_STATUS |

### 4.3 验证动作（`verificationService.verify`）

1. 工单须处于 proving（否则拒绝，以实现错误码为准）。
2. 防自证：verifier 与工单 assignee 相同 → 403 SELF_VERIFICATION。
3. 预算预检：verify 计量 800 tokens，工单/全局超限 → 402 BUDGET_EXCEEDED（§11）。
4. 生成检查项：由 acceptanceCriteria 逐项生成 checks[{name,passed,detail}]；
   验收标准为空 → 验证必失败。`simulate=pass|fail` 仅 MVP 演示强制裁决，界面须标注模拟。
5. 裁决 passed → 自动流转 needs_you；failed → 自动打回 building 并触发记忆沉淀（§9）。
6. 报告落库，工单 lastVerificationId 更新，history 记审计。

### 4.4 Approve all

逐张对 needs_you 工单走 G2 门禁合并，返回 merged 清单；单张失败不影响其余（以实现为准），
总览药丸由真实 needs_you 数驱动：>0 显示「N wait for a yes」琥珀，=0 显示「✓ All approved」绿。

### 4.5 删除与审计

工单可删除（DELETE，不存在 404）；每次流转写 history[{from,to,actor,reason,at}]；
mergedAt 记录合并时间（数据带/柱状图口径）。删除不回滚预算账本与已沉淀规则。

---

## 5. 数据模型

存储：本地 JSON 文件（`data/factory.json`，DATA_FILE 可配）；线上 D1 单行 JSON（同形状）；
规划换 Postgres 时接口不变。全部时间 ISO 8601 UTC 字符串；id 为前缀+随机串。

### 5.1 Ticket 工单

| 字段 | 类型 | 约束/说明 |
|---|---|---|
| id | string | `tkt_` 前缀，唯一 |
| title | string | 必填，空 → 400 TITLE_REQUIRED |
| description | string | 可空 |
| acceptanceCriteria | string[] | 可空数组；为空则验证必失败 |
| status | enum | planned/building/proving/needs_you/merged，初始 planned |
| role | enum | leader/understand/build/verify/memory |
| assignee | string | 负责 Agent 名 |
| parentId | string? | 拆活子工单指向父工单 |
| playbook | string? | pstack 打法名占位 |
| budgetTokens | number | 工单预算上限，默认以实现为准 |
| spentTokens | number | 已计量消耗，初始 0 |
| lastVerificationId | string? | 最近验证报告 id，门禁依据 |
| history | array | {from,to,actor,reason,at} 审计 |
| mergedAt | string? | 合并时间，数据带口径 |
| createdAt/updatedAt | string | 时间戳 |

### 5.2 VerificationReport 验证报告

id（`ver_`）、ticketId、verdict（passed/failed）、checks[{name,passed,detail}]、
evidence（MVP 文本占位；规划 Playwright 视频/截图 URL、bombadil 日志）、verifier、createdAt。
与工单多对一；门禁只看最近一份。

### 5.3 MemoryRule 记忆规则

id（`rule_`）、signature（失败原因归一化去重签名，同签名只一条）、title、detail、
source（verification_failure/manual/review）、lintHint（固化检查建议）、hits（重复命中计数）、
enabled（启停，巡检用）、createdAt。最新一条界面标 New。

### 5.4 BudgetLedger 预算账本

全局 {spentTokens, entries[{ticketId,action,tokens,at}]}；上限由 BUDGET_LIMIT_TOKENS 配置（默认 1,000,000）；
summary 返回 limit/spent/remaining 与最近 50 条 entries。

### 5.5 Feedback 反馈

id（`fb_`）、title（必填）、detail、source（默认 manual）、score（0–100）、scoreReasons[]、
status（inbox/converted）、ticketId（转后回填）、createdAt。

### 5.6 PatrolRun 巡检记录

id（`patrol_`）、findings[]（类型/工单/说明）、scannedTickets、createdAt；列表倒序。

### 5.7 Night 实体

- NightSettings：{enabled:boolean, startTime:"HH:MM", budgetTokens:number}
- NightQueueItem：{id（night_）, ticketId, status:queued/done/blocked, queuedAt, finishedAt, note}
- NightReport 晨报：{id（report_）, startedAt, finishedAt, processed, waitingForYou, blocked, spentTokens, results[{ticketId,title,status,note}]}

### 5.8 Profile 人物卡

{displayName, labelZh, labelEn, avatarType:upload|preset|text, avatarValue, avatarColor}；
upload 为压缩 dataURL（图片且约 <300KB，否则 400 BAD_AVATAR）；preset 须在预设清单内；
text 为文字头像+底色。持久化于 store，总览与顶栏同步。

### 5.9 OrgChart 组织图（拆活响应，不单独落库）

{leader:"Matcha（领队，只拆活不写代码）", roles:[{role,agent,scope}×4]}，见 §2。

### 5.10 Agent 配置

`store.db.agents[]`，字段与装配规则见 §2.5；`runtimePlan` 为派生值不落库。
`isLead=true` 每厂恰一个（槽位不变量，删除/移厂被拒）；成员 `factory` 可变。
未配置（null）时种入默认 21 个；旧形状启动时迁移补齐项目级字段。

### 5.11 关系总览

Ticket 1—N VerificationReport；Ticket N—1 Ticket(parent)；Feedback 1—0/1 Ticket；
NightQueueItem N—1 Ticket；MemoryRule 独立（signature 唯一）；Budget entries 引用 ticketId 可空。

---

## 6. API 规格

统一：JSON；错误格式 `{error:"人类可读", code:"MACHINE_CODE"}`；
请求体上限约 1.5MB，超限 413 BODY_TOO_LARGE；非法 JSON 400 BAD_JSON；未知路由 404 NOT_FOUND。

| 方法 | 路径 | 请求 | 响应 | 主要错误 |
|---|---|---|---|---|
| GET | / | — | index.html | — |
| GET | /api/health | — | {ok,version,aiConfigured} | — |
| GET | /api/overview | — | 数据带/Lead bots/五工厂/仓库/人物卡聚合 | — |
| GET | /api/board | — | {columns{五列},budget,memoryRuleCount} | — |
| GET | /api/search?q= | q 关键词 | {tickets,feedback,rules} 标题/描述包含匹配（小写） | — |
| POST | /api/goals | {goal,lang?} | 201 {goal,source:ai\|local-rules,orgChart,parent,tickets[]} | 400 GOAL_REQUIRED；402 预算 |
| POST | /api/approve-all | — | {merged[]} | 门禁逐张校验 |
| GET | /api/tickets?status= | status 可选过滤 | {tickets[]} | — |
| POST | /api/tickets | {title,description?,acceptanceCriteria?,role?,assignee?,budgetTokens?,parentId?} | 201 {ticket} | 400 TITLE_REQUIRED |
| GET | /api/tickets/:id | — | {ticket,lastVerification} | 404 NOT_FOUND |
| DELETE | /api/tickets/:id | — | {removed} | 404 |
| POST | /api/tickets/:id/transition | {to,actor?,reason?} | {ticket} | 400 UNKNOWN_STATUS；409 INVALID_TRANSITION / GATE_VERIFICATION_REQUIRED |
| POST | /api/tickets/:id/verify | {verifier?,simulate?} | {report,ticket}（以实现为准） | 403 SELF_VERIFICATION；402 BUDGET_EXCEEDED |
| GET | /api/tickets/:id/verifications | — | {verifications[]} | 404 |
| GET | /api/feedback | — | {feedback[]（分数降序）,summary} | — |
| POST | /api/feedback | {title,detail?,source?} | 201 {feedback} | 400 TITLE_REQUIRED |
| POST | /api/feedback/:id/convert | — | {feedback,ticket} | 404；409 ALREADY_CONVERTED |
| GET | /api/memory-rules | — | {rules[]} | — |
| POST | /api/memory-rules | {title,detail?,lintHint?,source?} | 201 沉淀结果（新建或命中） | 400 TITLE_REQUIRED |
| POST | /api/memory-rules/:id/toggle | {enabled} | {rule} | 404 |
| GET | /api/patrol | — | {summary,runs[]} | — |
| POST | /api/patrol/run | — | {run} | — |
| GET | /api/proof | — | {stats,reports[]} | — |
| GET | /api/night | — | {settings,queue[]（含 ticket）,reports[]} | — |
| POST | /api/night/settings | {enabled?,startTime?,budgetTokens?} | {settings} | 400 BAD_TIME |
| POST | /api/night/queue | {ticketId} | 201 {item} | 404；409 ALREADY_MERGED/ALREADY_QUEUED |
| DELETE | /api/night/queue/:id | — | {removed} | 404 |
| POST | /api/night/run | — | {report} | 409 NIGHT_DISABLED |
| GET | /api/profile | — | {profile} | — |
| POST | /api/profile | Profile 字段子集 | {profile} | 400 BAD_AVATAR |
| GET | /api/sandbox/sessions | — | {simulated,sessions[]}（§8） | — |
| GET | /api/agents | — | {agents[]} 全部 Agent 配置 + runtimePlan（§2.5） | — |
| GET | /api/agents/:id/runtime-plan | — | {agentId,runtimePlan} 装配计划 | 404 AGENT_NOT_FOUND |
| POST | /api/agents | {name,factory?,roleZh?,...} 新增成员 | 201 {agent} | 400 NAME_REQUIRED/BAD_FACTORY |
| POST | /api/agents/:id | 可编辑字段子集 | {agent} | 404 AGENT_NOT_FOUND；409 LEAD_FACTORY_FIXED |
| DELETE | /api/agents/:id | — | {removed}（仅成员） | 404；409 LEAD_NOT_DELETABLE |
| POST | /api/agents/reset | — | {agents[]} 恢复默认组织 | — |
| GET | /api/budget | — | {limitTokens,spentTokens,remainingTokens,entries[最近50]} | — |

错误码全表：TITLE_REQUIRED/GOAL_REQUIRED/UNKNOWN_STATUS/BAD_JSON/BAD_TIME/BAD_AVATAR/
NAME_REQUIRED/BAD_FACTORY/BAD_CAPABILITY/BAD_PLAYBOOK/PLAYBOOK_CAPABILITY_MISMATCH/
BAD_PERMISSION/BAD_SANDBOX_MODE/BAD_MEMORY_SCOPE/BAD_TEMPERATURE/BAD_BUDGET（400）、
SELF_VERIFICATION（403）、NOT_FOUND/AGENT_NOT_FOUND（404）、INVALID_TRANSITION/GATE_VERIFICATION_REQUIRED/
ALREADY_CONVERTED/ALREADY_MERGED/ALREADY_QUEUED/NIGHT_DISABLED/LEAD_NOT_DELETABLE/LEAD_FACTORY_FIXED（409）、
BUDGET_EXCEEDED（402）、BODY_TOO_LARGE（413）、INTERNAL（500）。

---

## 7. 界面规格

### 7.1 总则

- 按参考视频 Factory map 复刻，不自创风格；高级精美大气，密度紧凑，禁止巨大空盒。
- **真单屏**：100dvh 无页面上下滚动（总览与详情均一屏完整）；内部区域可独立滚动（如报告列表）。
- 一套代码：界面只维护 `public/index.html` 一份，三端一致（§13）。
- 数字全部真实数据驱动；无数据显示 0/— 并标注口径，禁止抄视频示例数字造假。
- 模拟内容（验证 simulate、Computers 本地模拟）必须明示，不冒充真实执行。

### 7.2 配色与字体

近黑底 `#0a0a0b`/`#111214`，深炭灰卡 `#16171b`–`#1e1f24`，细描边 `#26272e`；
橙关键数字/主按钮 `#ff7a1a`–`#ffa04d`；绿 working/approved `#22c55e`/`#4ade80`；
琥珀 Needs you `#b45309` 棕底+`#f5b04c` 字；正文 `#f5f5f6`，次级 `#c9cad2`；
五工厂/岗位彩色几何图标（蓝/绿/橙/紫/粉）。字体系统无衬线，标题粗体紧字距，
数字大字号（数据带约 52px），圆角 10–14px，卡片顶部彩色渐变线+微光+深影、悬停上浮。

### 7.3 总览 Factory map

1. 窗口外壳：macOS 红黄绿点、头像、标题「{显示名} Software Factory」+副标
   「没证明，不许合并 · 同一个错误，只许犯一次」；右侧 Search ⌘K（真搜索工单/反馈/规则并跳转）、
   品牌、中文/EN 切换、白色「+ New factory」按钮（下达目标弹窗）。
2. 窄图标栏：总览/五流水线/新建等入口，激活态橙色指示。
3. 统计行：`Factory map · N lead bots · N agents · 5 factories · 5 GitHub repos`；
   右侧状态药丸（§4.4）与「没有事等你/ N 张在跑」真实计数。
4. 数据带三段（点阵背景）：左橙色大数字=本月已合并、较上月倍数（上月无合并显示 —）、
   验证打回率；中人物卡（§7.6）；右最近五月柱状图（棕柱、末月橙、值在上月在下）。
   高度 clamp 约 118–150px 压缩档适配矮屏。
5. 三行五列卡等分剩余高度：Lead bots（图标瓷砖、岗位、职责、tickets/working 底栏）、
   Factories（顶部渐变线、成员点阵、产出状态底栏、点进详情）、GitHub 仓库
   （poteto/how、brainmaxxing、cursor/plugins pstack、verification-skill-example、noodle，
   点开 GitHub）；行标签与行间连接线（橙点）。

### 7.4 工厂详情（通用骨架）

顶栏同总览；「‹ Factory map」药丸、工厂图标+名+`Factory · N agents`；
右侧「{Lead} 主持 · ● N working」与该厂主操作（如 Approve all）。
左栏无盒：Goal（粗体两行+说明+主按钮）、Memory（规则清单 ✓、最新 New）、
Working here（成员彩色图标/角色/当前动作）、预算小字。主区为各厂专属功能（§3），
Build loop 主区五列看板与 Computers 按约 1.55:1 分高一屏完整。

### 7.5 组件与交互

工单卡拖拽流转（非法/门禁拦截 toast 明示原因）、按钮流转、弹窗（New factory/人物卡编辑，
毛玻璃+入场动效）、抽屉、toast、空状态虚线框+说明、焦点橙环、减动效支持、
hash 直达工厂视图（如 #build-loop）。所有可点元素必须有真实功能，禁止假壳。
点击语义定版：Lead 卡看人（分岗抽屉：成员、当前任务、历史、下指令），
Factory 卡干活（进流水线工作区），New factory 下目标，GitHub 卡开仓库。
Lead 抽屉当前/历史按岗取真实数据：Daifuku 待处理/已转反馈、Crumb 生效规则/巡检运行、
Matcha 未合并工单/工单流转、Gyoza Proving 队列/验证报告、Katsu 夜班队列/晨报；
下指令按岗路由：Daifuku 记反馈、Crumb 加规则、Matcha 拆活、
Gyoza 建验证单并进 Proving、Katsu 建单入夜班队列。执行后抽屉刷新显示新数据。

### 7.6 人物卡

点击编辑：显示名、中文标签、英文标签、头像三方式（上传压缩/预设/文字+底色）；
保存持久化，总览卡与顶栏头像/标题同步，刷新保留；默认名 You、标签「定目标，拍板说了算」。

### 7.7 双语 i18n

顶栏中/EN 即时切换并持久化（localStorage），默认中文；全部 UI 文案走字典；
专有名词（Factory map、Lead bots、工厂名、仓库名、Agent 名）与用户输入保留原文；
领队拆活模板与服务端消息随语言返回。

### 7.8 空状态与响应式

空数据：数字 0/—、列内「暂无工单」垂直居中、报告/队列空说明下一步动作；
1920×1080 与 1440×900 两档截图验收一屏完整；矮屏（≤940px 高）紧凑档；
移动端单列可滚动为降级（桌面单屏规则不因此放松）。

---

## 8. Computers 沙箱

### 8.1 会话模型（adapter 接口，现行）

```js
listSessions() -> { simulated: boolean, sessions: [{
  id, agent, kind: 'chat'|'code'|'proof'|'metrics',
  status: 'running'|'idle', ticketId, startedAt, title,
  lines: string[],        // chat/日志行（流式增量追加的形状）
  code?: {filename, language, content, diff?},
  media?: {type:'video'|'image', url, poster?},  // proof 证据
  simulated: boolean
}]}
```

四窗固定：chat（App tester 对话，可向 Matcha 下指令拆活）、code（Builder 当前工单文件/代码）、
proof（Recorder proof.mp4 Before/计时/进度）、metrics（Matcha Merged by month，真实合并数据 simulated=false）。
每窗底栏标注 agent 与当前动作；窗口可展开；标题栏红黄绿+idle/running+计时。

### 8.2 模拟与真实替换

现行 `LocalSimulatedSandboxAdapter` 基于真实工单/验证/预算生成同形状内容，
`simulated=true` 且界面明示「本地模拟 · 未接真实沙箱」，禁止冒充真实执行。
真实版（二期）只替换 adapter：chat=agent 消息流、code=worktree 文件与 diff、
proof=Playwright 录制视频/截图 URL、metrics 不变；前端与 API 形状不变。
流式日志规划：增量追加、自动滚动、可暂停；会话与工单绑定，任务结束销毁。

### 8.3 隔离要求（真实版验收，规划）

每工单独立 worktree/容器；密钥不进沙箱（只注入短期最小权限模型代理令牌）；
网络白名单（仓库、模型 API，HTTPS 443）；资源与时长上限；结束回收。

---

## 9. 记忆与规则

- 触发：验证失败自动沉淀；人工纠正/手动新增（POST /api/memory-rules）；巡检发现（规划自动沉淀）。
- 内容三件套：规则 title/detail、lintHint 固化检查建议、来源 source。
- 去重：signature 归一化（失败原因），同签名不新建、hits+1 并提示「第二次犯同样的错」。
- 命中与拦截：巡检与拆活/验证前查启用规则；重复失败命中计数可见。
- 启停：enabled 开关，停用不参与巡检；最新规则标 New，Memory 清单持续生长。
- lint 固化路径（规划）：lintHint 经人工确认后写入仓库 lint/CI，规则条数增长可统计（如 7→16 的演进口径）。

---

## 10. 夜班

- 设置：enabled、startTime（HH:MM）、budgetTokens（夜班封顶，0 表示不额外封顶以实现为准）。
- 队列：手动入队/移除；已合并、重复入队拦截（§3.5）。
- 一轮调度 run()：未启用 409；逐项处理 queued：
  planned→building→proving 自动推进（actor=NightShift），proving 走真实验证（verifier=Prover）；
  通过 note「验证通过，等你点头」，失败「验证打回，已沉淀规则」；
  已 needs_you note「等你点头」；工单不存在/异常 → blocked+note；单项失败不阻塞整队。
- 预算：本轮验证计量累计 spent，达夜班预算后剩余项 note「夜班预算封顶，顺延」保持 queued。
- 晨报：processed/waitingForYou/blocked/spentTokens/results 明细，列表倒序，早上只看晨报点头。
- 云端唤醒（三期规划）：cron 在 startTime 唤醒同一 run 入口，云端 sandbox 并行执行，
  CI 偶发失败有限重试，晨报推送；预算与门禁不绕过。

---

## 11. 预算与计量

- 双级封顶：工单 budgetTokens + 全局 BUDGET_LIMIT_TOKENS（默认 1,000,000）。
- 计量（MVP 固定估算，账本结构与正式版一致）：split_goal 1200、verify 800、流转 0；
  正式版以模型响应 usage.total_tokens 入账。
- 预检：扣减前 assertAffordable，超限 402 BUDGET_EXCEEDED 且动作不执行；
  夜班另有本轮封顶顺延（§10）。
- 可见性：总览/左栏预算小字、GET /api/budget 账本最近 50 条、Proof lab 证明占比、
  工单卡预算消耗；巡检对 >80% 工单告警。

---

## 12. 安全与隐私

| 风险 | 对策（现行/规划标注） |
|---|---|
| 个人信息进公开仓库/部署 | 推送与部署前隐私扫描零命中；示例数据虚构标注（现行） |
| 密钥泄漏 | AI key 只走环境变量/Secrets，不进代码、日志、前端；GitHub token 存安全存储、Cloudflare token 存仓库 Secrets（现行） |
| 自证放水 | 防自证 403 + G1/G2 门禁 + 抽查复验（规划） |
| Agent 越权改宿主机 | 真实沙箱 worktree/容器隔离、网络白名单（规划二期，§8.3） |
| 提示注入 | 工单/反馈文本视为数据；领队提示词固定骨架，外部内容分隔标注来源 |
| 预算失控 | 双级封顶+夜班封顶+账本可见（现行） |
| 请求滥用 | 请求体 1.5MB 上限、统一错误格式；限流/鉴权为多用户期规划 |
| 审计缺失 | history、验证报告、预算 entries、巡检/晨报记录全留存 |

---

## 13. 工程与部署

### 13.1 一套代码三端

仓库为唯一源码：前端一份 `public/index.html`、领域/服务层一份 `src/`。
本地 Node 直跑；线上 Cloudflare 为部署壳（`deploy/cloudflare/build.mjs` 把同一前端+服务层
打包单文件 Worker，D1 单行 JSON 状态，无前端副本）；Muse Space 按同一源码与界面规范同步，
不另起实现。改一处、三端一致，禁止三套实现各自演进。

### 13.2 目录结构

```text
server.js                  薄入口组装监听
src/config.js              环境变量
src/domain/stateMachine.js 状态机+门禁（纯函数）
src/repositories/store.js  JSON 仓储（可换 Postgres）
src/services/              ticket/leader/verification/memory/budget/aiClient
                           + feedback/patrol/proof/night/profile/sandbox/overview
src/routes/router.js       REST API + 静态页
public/index.html          单屏控制台（i18n）
deploy/cloudflare/         build.mjs / wrangler.toml / migrations（部署壳）
.github/workflows/deploy.yml  CI/CD
docs/design.md / spec.md   设计与规格
test/                      node:test 13 个
```

### 13.3 开发流程（定版）

1. 本地改代码（仓库唯一源码，先对本规格）；
2. 同步到 Muse Space 预览，用户审看；
3. 用户满意后才提交 PR 推送代码仓（token 推送，不逐次审批卡）；
4. 合入 main 后流水线自动上线。
未预览满意不推送、不上线；Muse 预览与仓库同一界面，不另起设计。

### 13.4 CI/CD 流水线

合入 main 自动上线，不手动部署、不逐次审批：push main（或 workflow_dispatch）→
actions/checkout + setup-node 22 → `npm test` → `node deploy/cloudflare/build.mjs` →
cloudflare/wrangler-action deploy；并发组 deploy-production 防重叠；
Secrets：CLOUDFLARE_API_TOKEN（Workers Scripts Edit + D1 Edit）、CLOUDFLARE_ACCOUNT_ID。
推送走 GitHub token（repo+workflow 权限，安全存储），workflow 文件可由 token 推送。

### 13.5 环境变量

PORT（默认 4173）、DATA_FILE（默认 ./data/factory.json）、
AI_API_KEY/AI_BASE_URL（默认 https://api.openai.com/v1）/AI_MODEL（不填走本地降级）、
BUDGET_LIMIT_TOKENS（默认 1000000）。Node >= 18，零运行时依赖。

### 13.6 测试策略

node:test 13 个：状态机门禁、拆活四岗、验证打回/通过、记忆去重命中、预算拦截、
五工厂（反馈/巡检/证明/夜班/人物卡/沙箱+Approve all/总览聚合）、HTTP 关键路径。
新功能须补测试；界面改动须 Playwright 截图两档（1920×1080、1440×900）自查单屏与密度；
流水线测试不过不部署。

---

## 14. 开源组件映射

原则：引用方法论、不复制代码；正式引入前逐项核对 license 与版本并在 README 致谢。

| 项目 | 工厂位置 | 对应模块 | 接入方式 | License 状态 |
|---|---|---|---|---|
| poteto/noodle | 编排层 | leaderService+状态机 | 借鉴 skills 编排思想自研调度 | MIT（集成前复核） |
| cursor/plugins pstack | 开发岗技能包 | playbook 字段+提示词 | 可选技能包挂载（四期），不复制内容 | 待核 |
| poteto/how | 理解岗 | understand 摸底模板 | skill 调用或自研等价摸底 | 待核 |
| poteto/verification-skill-example | 验证模板 | verificationService 检查项 | 借鉴功能地图方法自研 | 待核 |
| microsoft/playwright | 验证执行 | 验证 runner（二期） | 依赖库集成、录视频证据 | Apache-2.0（集成前复核） |
| antithesishq/bombadil | 验证补边角 | 属性测试探索（二期） | 沙箱内外部工具 | 待核 |
| poteto/brainmaxxing | 记忆岗 | memoryService | 借鉴持久记忆方法自研存储 | 待核 |

---

## 15. 路线图

| 期 | 内容 | 验收标准 | 优先级 |
|---|---|---|---|
| MVP（已交付） | Factory map 单屏、五工厂各异、门禁、拆活、验证/记忆/预算、人物卡、i18n、沙箱模拟适配器、CI/CD、13 测试 | 无 key 完整演示反馈→工单→证明→规则→夜班→晨报 | — |
| 二期 | 真 Playwright 验证 runner 录证据、worktree/容器真沙箱、how 摸底知识库、bombadil 探索 | 一张真实工单全程留证据视频；沙箱隔离验收 §8.3 | 高 |
| 三期 | 夜班云端 cron 唤醒、云端 sandbox 并行、晨报推送、网络白名单 | 睡前交代、早上晨报、花费不超预算 | 高 |
| 四期 | pstack playbooks 挂载、多仓库、多用户权限、Postgres、限流鉴权 | 第二项目接入不改核心；权限模型评审通过 | 中 |

未做事项优先级：真 Playwright 证明 > 真沙箱隔离 > 夜班云端唤醒 > pstack 挂载 > 多用户权限。
任何一期不得以假画面/假数据冒充完成，模拟必须明示。

---

## 16. 验收清单（逐项核对）

### 产品与门禁
- [ ] 目标拆活生成父+四岗子工单，验收标准非空，source 明示 ai/local-rules
- [ ] proving 无通过报告进 needs_you 被 409 拦截；needs_you 无通过报告合并被拦截
- [ ] 验证失败自动打回 building 并沉淀规则；重复失败只加 hits
- [ ] 自证验证 403；预算超限 402 且动作未执行
- [ ] Approve all 逐张过门禁；药丸计数与真实 needs_you 一致

### 五流水线
- [ ] Outer loop 打分排序与转工单防重复；Slop patrol 规则启停与巡检真扫
- [ ] Build loop 五列拖拽/按钮流转、Computers 四窗；Proof lab 打回率/占比口径正确
- [ ] Night shift 设置/队列/调度/晨报，预算封顶顺延，未启用拦截

### 界面
- [ ] 总览与详情真单屏（两档截图无滚动无截断）、卡片紧凑无巨大空盒
- [ ] 数据带三段、统计行药丸、三行五列、连接线与视频复刻一致
- [ ] 人物卡自定义持久化同步；中英切换即时持久化，专有名词保留
- [ ] 空状态 0/— 真实口径；模拟内容明示

### 工程
- [ ] 一套代码三端一致；push main 流水线测试→构建→部署 success，线上新版验证
- [ ] 13 测试全过；隐私扫描零个人信息；密钥不进仓库
- [ ] API 错误格式与错误码符合 §6；README 链接本规格

---

## 附录 A：演示脚本（验收走查）

1. 打开总览：确认药丸、数据带、三行卡一屏完整。
2. Outer loop 新增故障反馈 → 高分置顶 → 转工单。
3. Build loop 工单拖 Building→Proving → 尝试进 Needs you 被门禁拦截（toast）。
4. 验证失败（模拟）→ 打回 + Memory 新规则标 New；Slop patrol 跑巡检见发现。
5. 再 Proving → 验证通过 → Needs you，药丸变 1 wait for a yes → Approve all 合并。
6. Proof lab 核对报告与打回率；Night shift 入队启用跑一轮看晨报。
7. 切 EN 复查文案；改人物卡刷新确认保留。

## 附录 B：变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-12-30 | 首版完整规格：16 章 + 验收清单，汇总核心思想/组织/五流水线/门禁/数据/API/界面/沙箱/记忆/夜班/预算/安全/工程/开源映射/路线图 |
