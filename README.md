# AI 软件工厂（AI Software Factory）

**在线体验：https://ai-software-factory.ai-job-assistant-app.workers.dev**
（Cloudflare Workers + D1 部署版；另有 Muse 版 Space「AI软件工厂」可直接体验）

把「一个人指挥多个 Agent 写代码」做成一座可控工厂：**拆掉「等你」**——人只在 Needs you 出现，
其余系统自己推进。领队只拆活、五条流水线各管一摊、**没证明不许合并**、**同一个错误只许犯一次**、
夜里跑队列、早上看晨报。

灵感来自土豆姐（poteto）的软件工厂配置（noodle / pstack / how / verification-skill + Playwright +
bombadil / brainmaxxing）。本项目为独立实现，只借鉴方法论，不复制上述项目代码；
正式集成前须逐项核对各项目 license（见 `docs/design.md` §11）。
完整规格见 [docs/spec.md](docs/spec.md)，迭代先对规格再动手。


## 核心逻辑（依据：土豆姐软件工厂配置 + 7 个参考项目；视频仅参考界面与交互）

总原则：**拆掉「等你」**——人只下目标与在 Needs you 点头，其余系统推进；
**没证明不许合并**；**同一个错误只许犯一次**。

1. **组织图先行**：复述目标、画组织图、领队（Matcha）只拆活派活收活不写代码、每岗一摊责任可追溯。
2. **技能包是操作系统**：pstack playbook 派活实现，how 先理解老代码，brainmaxxing 沉淀记忆改进技能。
3. **没证明不合并**：五列看板 Planned → Building → Proving → Needs you → Merged，Proving 是核心工位；
   真操作录 proof，人看证明点头，Gatekeeper 守门，验证者不自证。
4. **同错只犯一次**：失败根因写成规则进 Memory，lint 固化并巡检存量，规则越长工厂越厚。
5. **最后开夜班**：睡前 brief 入队，预算内跑队列，早上晨报验收。

数据单向流动：**反馈 → 工单 → 证明 → 规则 → 夜班队列**。

## 7 个参考项目如何融合（能力分层，不是复制代码）

| 项目 | 类型 | 工厂层 | 融合方式 |
|---|---|---|---|
| noodle | 编排程序 | 编排层 | 领队拆活派活、队列与状态机调度 |
| pstack | 技能包 | 操作系统层 | 60 技能 / 22 playbook / 24 原则，Builder 实现与 Matcha 拆活依据 |
| how | 理解技能 | 理解层 | 改代码前读结构讲架构（Explorer / Daifuku） |
| verification-skill | 验证模板 | 验证层 | 验收标准与 proof 格式（Gyoza / Prover / Gatekeeper） |
| Playwright | 浏览器工具 | 操作层 | 真点击走用户路径并录证据（App tester / Recorder） |
| bombadil | 探索工具 | 对抗层 | 属性随机探索试图搞坏（Reviewer） |
| brainmaxxing | 记忆系统 | 记忆层 | 失败沉淀规则、技能改进（Crumb / Scribe / Reporter） |

融合点在 **Agent 配置能力绑定**（总览不再展示 GitHub 五卡）：每个 agent 在配置中心绑定项目能力、playbook、工具权限
（读/写/命令/浏览器/合并）、沙箱模式（readonly/worktree/container）、模型/温度、预算上限、
验证标准与记忆范围；后端能力注册表（`src/domain/capabilityRegistry.js`）生成 runtimePlan 装配预览：
有效工具 = 授权 ∩ 能力提供 ∩ 沙箱钳制 ∩ 职责分离，被拦截项写明原因。

## Agent 组织与配置

五位 Lead（名字职责来自土豆姐配置）：Daifuku 管 Outer loop、Crumb 管 Slop patrol、
Matcha 管 Build loop、Gyoza 管 Proof lab、Katsu 管 Night shift。
成员为按职责拆分的默认编制（共 21 人，如 Ranker 打分、Router 转单、Linter 查规则、
Scribe 沉淀、Prover 验证、Scheduler 调度、Reporter 晨报；Build 九成员覆盖拆活/理解/
并行实现/真操作/对抗/证据/门禁）。成员是配置编制，不是独立进程。
配置中心入口：总览「Agent 配置」、Lead 抽屉、详情侧栏；Lead 槽位固定不可删，
其余名字/岗位/职责/能力/权限/沙箱/模型/预算/开关全可改，成员可增删，保存后总览同步。

## 运行链路（从创建新工厂开始）

1. 点虚线 New factory 输入目标 → 建父工单，Matcha 复述目标画组织图。
2. 按 playbook 拆四岗子单带验收标准进 Planned，预算计量拦截。
3. Building：Explorer 先讲架构，Builder 沙箱并行实现，Computers 四窗呈现过程，Crumb 同步巡检。
4. Proving：真操作走用户路径、对抗探索、录 proof、逐项核验收；没过打回 Building 并沉淀规则。
5. Needs you：人看证明 Approve，Gatekeeper 放行进 Merged，数据带更新。
6. 未跑完交 Night shift 队列，预算内跑，Reporter 出晨报。

## 真逻辑与模拟边界（如实标注，不冒充集成）

- **真逻辑**：状态机门禁、领队拆活（有 AI key 走模型、无 key 本地规则降级明示）、反馈打分转单、
  规则巡检、验证报告与打回率、记忆去重沉淀、预算拦截、夜班队列晨报、Agent 配置与能力装配校验、
  双语/搜索、GitHub Actions 流水线部署。
- **模拟明示**：验证为 mock 检查（Playwright 真录未接，界面标 simulated）、Computers 为本地模拟沙箱
  （真 worktree/容器未接）、夜班手动触发（云端定时唤醒未接）、pstack/how 为 configured-only
  （技能挂载与摸底执行未接）、bombadil 为 not-connected。接模型通路、真沙箱、Playwright、
  夜班唤醒后才是完整真运行。

## 开发流程（定版）

本地改代码（先对 `docs/spec.md`）→ Muse 预览（搬仓库原文件，只换 API 适配）→
满意后 PR 推送代码仓 → 合入 `main` 流水线自动测试部署上线。未预览满意不推送不上线。
一套代码：本仓库唯一源码，前端一份 `public/index.html`，禁止三端各自重写。

## 五条流水线（各管一件事，不是五份看板）

| 工厂 | Lead | 管什么 | 真实功能 |
|---|---|---|---|
| Outer loop | Daifuku | 输入 | 反馈收件箱打分排序、一键转工单标记来源 |
| Slop patrol | Crumb | 存量质量 | 记忆规则启停、lint 式巡检真扫工单 |
| Build loop | Matcha | 生产 | 五列看板拖拽流转、验证门禁、Approve all、Computers 四窗 |
| Proof lab | Gyoza | 证明 | 验证报告中心、打回率、证明 token 占比 |
| Night shift | Katsu | 时间 | 夜班队列、预算/开始时间、调度派工、晨报 |

数据在工厂间流动：**反馈 → 工单 → 证明 → 规则 → 夜班队列**。

## 快速开始

零依赖，只需 Node.js >= 18：

```bash
cd ai-software-factory
npm start          # 默认 http://localhost:4173
npm test           # 运行全部测试（node:test，23 个）
```

可选环境变量（见 `.env.example`）：`PORT`、`DATA_FILE`、
`AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`（不填则拆活走本地规则降级）、`BUDGET_LIMIT_TOKENS`。

## 界面

单屏 Factory map（不上下翻）：顶栏搜索（⌘K）与中/EN 切换、统计行与状态药丸
（`N wait for a yes` / `✓ All approved`）、数据带三段（本月已合并橙色大数字 / 较上月倍数 /
验证打回率、人物卡、最近五月柱状图）、Lead bots / Factories 两行卡（GitHub 仓库行已按需求移除）。
点工厂卡进入各自详情（左栏 Goal / Memory / Working here），点人物卡自定义显示名、
中英文标签与头像（上传 / 预设 / 文字），点 New factory 下达目标由领队拆活。
中英文切换即时生效并持久化，专有名词与用户输入保留原文。

Computers 四窗是沙箱会话的呈现（chat / code / proof / metrics）：当前为**本地模拟适配器**
基于真实工单/验证/预算数据生成同形状内容并明示未接真实沙箱；
接 worktree/容器与 Playwright 录制时替换 `src/services/sandboxService.js` 的 adapter 即可。

## 演示流程

1. 打开首页看 Factory map：几件事等你、其余在跑。
2. Outer loop 新增一条反馈，看打分排序，点「转工单」。
3. Build loop 把工单拖到 Building → Proving，点「尝试进 Needs you」被门禁拦截。
4. 「验证失败(模拟)」打回并自动沉淀规则；Slop patrol 里能看到并跑巡检。
5. 再次 Proving 后「验证通过」进 Needs you，总览药丸变 `1 wait for a yes`，点 Approve all 合并。
6. Proof lab 看报告与打回率；Night shift 把工单入队、启用、跑一轮看晨报。

## 架构

```text
server.js                       薄入口：组装并监听
src/domain/stateMachine.js      五列状态机 + 门禁（纯函数）
src/repositories/store.js       JSON 文件仓储（可换 Postgres）
src/services/                   工单/拆活/验证/记忆/预算/模型层
                                + feedback/patrol/proof/night/profile/sandbox/overview
src/routes/router.js            REST API + 静态页
public/index.html               单屏 Factory map 控制台（中英 i18n）
docs/design.md                  详细设计文档
docs/spec.md                    完整规格书（16 章：产品/组织/流水线/门禁/数据/API/界面/沙箱/夜班/预算/安全/工程/路线图/验收）
test/                           23 个测试：门禁/拆活/验证/记忆/预算 + 五工厂/沙箱/HTTP + Agent 配置/能力绑定
```

核心门禁写死在状态机：`proving -> needs_you` 与 `needs_you -> merged` 必须有最近一次
验证报告且 `verdict=passed`；验证岗不得与开发岗为同一 Agent（防自证）；
验证失败自动打回并沉淀记忆规则，重复失败只增加命中计数。

## API 速览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` · `/api/overview` · `/api/board` | 健康 / Factory map 聚合 / 五列看板 |
| GET | `/api/search?q=` | 搜索工单/反馈/规则 |
| POST | `/api/goals` | 领队拆活 `{goal, lang}` |
| POST | `/api/approve-all` | 一次点头合并全部 Needs you |
| POST/GET | `/api/tickets`，`/api/tickets/:id/transition|verify` | 工单与流转/验证（过门禁） |
| GET/POST | `/api/feedback`，`/api/feedback/:id/convert` | Outer loop 反馈与转工单 |
| GET/POST | `/api/memory-rules`，`/api/memory-rules/:id/toggle` | 规则与启停 |
| GET/POST | `/api/patrol`，`/api/patrol/run` | Slop patrol 巡检 |
| GET | `/api/proof` | Proof lab 报告与统计 |
| GET/POST | `/api/night`，`/api/night/settings|queue|run` | Night shift 队列/设置/调度晨报 |
| GET/POST | `/api/profile` | 人物卡自定义 |
| GET | `/api/sandbox/sessions` | Computers 沙箱会话（本地模拟明示） |
| GET | `/api/budget` | 预算汇总 |
| GET/POST/DELETE | `/api/agents`，`/api/agents/:id`，`/api/agents/:id/runtime-plan` | Agent 配置中心与能力装配预览 |

## 单源码架构（三端关系）

本仓库是**唯一源码**，前端只维护一份 `public/index.html`，领域/服务层只维护一份 `src/`：

- **本地版**：Node 直接跑本仓库（`npm start`），JSON 文件仓储。
- **线上版**：仓库内 `deploy/cloudflare/` 只是部署壳，构建脚本把本仓库同一前端与
  同一领域/服务层打包成单文件 Worker（Workers + D1 单行 JSON 状态），**不保留前端副本**，
  改界面/功能只改本仓库再重新 build 部署，线上与本地永远一致。
- **Muse Space 版**：体验入口，按本仓库同一源码与界面规范对齐，不另起实现。

## 部署上线

Cloudflare 部署壳在同级目录 `ai-software-factory-cf/`（Workers + D1）：
状态存 D1 单行 JSON，门禁真实；无 AI key 走本地规则降级。

部署已流水线化：合入 `main` 自动上线，不再手动部署。

```text
.github/workflows/deploy.yml   push main 触发：npm test -> 构建 -> wrangler deploy
deploy/cloudflare/build.mjs    把本仓库同一前端+服务层打包成单文件 Worker
deploy/cloudflare/wrangler.toml / migrations/   Worker 与 D1 配置
```

一次性配置：在 GitHub 仓库 Settings → Secrets and variables → Actions 添加
`CLOUDFLARE_API_TOKEN`（Workers Scripts Edit + D1 Edit 权限）与 `CLOUDFLARE_ACCOUNT_ID`。
之后每次 push 到 `main` 自动跑测试并部署到线上地址。

本地手动部署（可选）：

```bash
node deploy/cloudflare/build.mjs
cd deploy/cloudflare && npx wrangler deploy
```

线上地址：https://ai-software-factory.ai-job-assistant-app.workers.dev

## 当前边界

- 验证为 mock 执行（按验收标准生成检查报告）；真实 Playwright 录制证据为二期。
- Computers 为本地模拟沙箱适配器；真实 worktree/容器隔离为二期，接口已预留。
- 夜班本地手动调度（真实推进状态机与验证）；云端 cron 唤醒为三期。
- 示例数据全部虚构，不含任何真实个人信息。
