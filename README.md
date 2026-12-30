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
npm test           # 运行全部测试（node:test，13 个）
```

可选环境变量（见 `.env.example`）：`PORT`、`DATA_FILE`、
`AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`（不填则拆活走本地规则降级）、`BUDGET_LIMIT_TOKENS`。

## 界面

单屏 Factory map（不上下翻）：顶栏搜索（⌘K）与中/EN 切换、统计行与状态药丸
（`N wait for a yes` / `✓ All approved`）、数据带三段（本月已合并橙色大数字 / 较上月倍数 /
验证打回率、人物卡、最近五月柱状图）、Lead bots / Factories / GitHub 仓库三行卡。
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
test/                           13 个测试：门禁/拆活/验证/记忆/预算 + 五工厂/沙箱/HTTP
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
