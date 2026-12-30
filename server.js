'use strict';
/** 薄入口：组装配置 -> 仓储 -> 服务 -> 路由 -> 监听。零依赖，Node >= 18。 */
const http = require('node:http');
const config = require('./src/config');
const { Store } = require('./src/repositories/store');
const { TicketService } = require('./src/services/ticketService');
const { BudgetService } = require('./src/services/budgetService');
const { MemoryService } = require('./src/services/memoryService');
const { AiClient } = require('./src/services/aiClient');
const { LeaderService } = require('./src/services/leaderService');
const { VerificationService } = require('./src/services/verificationService');
const { FeedbackService } = require('./src/services/feedbackService');
const { PatrolService } = require('./src/services/patrolService');
const { ProofService } = require('./src/services/proofService');
const { NightService } = require('./src/services/nightService');
const { ProfileService } = require('./src/services/profileService');
const { SandboxService, LocalSimulatedSandboxAdapter } = require('./src/services/sandboxService');
const { OverviewService } = require('./src/services/overviewService');
const { AgentService } = require('./src/services/agentService');
const { createHandler } = require('./src/routes/router');

function buildApp(overrides = {}) {
  const store = new Store(overrides.dataFile ?? config.dataFile);
  const tickets = new TicketService(store);
  const budget = new BudgetService(store, overrides.budgetLimitTokens ?? config.budgetLimitTokens);
  const memory = new MemoryService(store);
  const ai = new AiClient(overrides.ai ?? config.ai);
  const leader = new LeaderService({ tickets, budget, ai });
  const verification = new VerificationService({ store, tickets, memory, budget });
  const feedback = new FeedbackService({ store, tickets });
  const patrol = new PatrolService({ store, memory });
  const proof = new ProofService({ store });
  const night = new NightService({ store, tickets, verification });
  const profile = new ProfileService(store);
  const sandbox = new SandboxService(overrides.sandboxAdapter ?? new LocalSimulatedSandboxAdapter(store));
  const agents = new AgentService(store);
  const overview = new OverviewService({ store, feedback, patrol, proof, night, budget, agents });
  const services = { tickets, leader, verification, memory, budget, ai, feedback, patrol, proof, night, profile, sandbox, overview, agents };
  const handler = createHandler(services);
  return { store, ...services, handler };
}

if (require.main === module) {
  const { handler, ai } = buildApp();
  http.createServer(handler).listen(config.port, () => {
    console.log(`AI 软件工厂 MVP 已启动: http://localhost:${config.port}`);
    console.log(ai.configured ? '模型层: 已配置 AI（拆活走模型）' : '模型层: 未配置 AI_API_KEY，拆活走本地规则降级');
  });
}

module.exports = { buildApp };
