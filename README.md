# AI 软件工厂（AI Software Factory）

把「一个人指挥多个 Agent 写代码」做成一条可控流水线：领队只拆活、理解/开发/验证/记忆四岗分工、
看板五列、**没证明不许合并**、**同一个错误只许犯一次**。

灵感来自土豆姐（poteto）的软件工厂配置（noodle / pstack / how / verification-skill + Playwright + bombadil / brainmaxxing）。
本项目为独立实现，只借鉴方法论，不复制上述项目代码；正式集成前须逐项核对各项目 license（见 `docs/design.md` §11）。

## 快速开始

零依赖，只需 Node.js >= 18：

```bash
cd ai-software-factory
npm start          # 默认 http://localhost:4173
npm test           # 运行全部测试（node:test）
```

可选环境变量（见 `.env.example`）：

| 变量 | 说明 |
|---|---|
| `PORT` | 监听端口，默认 4173 |
| `DATA_FILE` | 数据文件，默认 `./data/factory.json` |
| `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | OpenAI 兼容模型接口；不填则拆活走本地规则降级 |
| `BUDGET_LIMIT_TOKENS` | 全局 token 预算上限，默认 1000000 |

## 演示流程（5 分钟）

1. `npm start`，打开 `http://localhost:4173`。
2. 输入目标（示例数据虚构，如「给示例商城加优惠券功能」），点「领队拆活」：
   生成组织图与四张子工单（架构摸底 / 功能实现 / 验证证明 / 规则沉淀），落在 Planned 列。
3. 把「功能实现」工单点「开始做」→ Building，再点「提交证明」→ Proving。
4. 点「尝试进 Needs you（门禁）」：被拦截——没有验证报告，没证明不许合并。
5. 点「验证失败(模拟)」：工单被打回 Building，页面下方记忆区自动多一条规则。
6. 再次流转到 Proving，点「验证通过」：自动进 Needs you。
7. 点「点头合并」→ Merged。顶部可见预算消耗（拆活与验证均计量）。

## 架构

```text
server.js                  薄入口：组装并监听
src/domain/stateMachine.js 五列状态机 + 门禁（纯函数）
src/repositories/store.js  JSON 文件仓储（可换 Postgres）
src/services/              工单 / 领队拆活 / 验证 / 记忆 / 预算 / 模型可插拔层
src/routes/router.js       REST API + 静态看板
public/index.html          黑金五列看板控制台
docs/design.md             详细设计文档（架构图、数据模型、API、安全、夜班、路线图）
test/factory.test.js       状态机门禁、拆活、验证打回、记忆沉淀、预算测试
```

核心门禁写死在状态机：`proving -> needs_you` 与 `needs_you -> merged` 必须有最近一次
验证报告且 `verdict=passed`；验证岗不得与开发岗为同一 Agent（防自证）；
验证失败自动打回并沉淀记忆规则，重复失败只增加命中计数。

## API 速览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/board` | 五列看板聚合 |
| POST | `/api/goals` | 领队拆活 `{goal}` |
| POST | `/api/tickets` | 新建工单 |
| POST | `/api/tickets/:id/transition` | 状态流转 `{to}`（过门禁） |
| POST | `/api/tickets/:id/verify` | 验证岗执行验证 |
| GET | `/api/memory-rules` | 记忆规则列表 |
| GET | `/api/budget` | 预算汇总 |

## 当前边界（MVP）

- 验证为 mock 执行（按验收标准生成检查报告）；真实 Playwright 录制证据为二期。
- 拆活无 AI key 时为本地规则模板；配 `AI_*` 后走模型拆活，失败自动降级。
- 夜班队列、云端 sandbox、网络白名单为三期；预算账本与门禁已先行落地。
- 示例数据全部虚构并标注，不含任何真实个人信息。
