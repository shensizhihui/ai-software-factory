/**
 * 把本仓库（唯一源码）的领域层 + 服务层打包成单文件 Worker。
 * 本地服务是纯 JS（只依赖 store.db 与 save()），去掉 require/module.exports 后
 * 在 Worker 里以 D1 单行 JSON 作为仓储，逻辑与本地版一致、门禁真实。
 * 前端直接内嵌仓库唯一的 public/index.html（无前端副本，API 路径不变）。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cfRoot = here; // deploy/cloudflare
const localRoot = join(here, '..', '..'); // 仓库根（唯一源码）

function strip(rel) {
  return readFileSync(join(localRoot, rel), 'utf8')
    .replace(/^'use strict';\n/gm, '')
    .replace(/^const .*require\(.*\);\n/gm, '')
    .replace(/^module\.exports = \{[\s\S]*?\};\n?/gm, '')
    .replace(/^module\.exports = .*;\n?/gm, '');
}

const parts = [
  'src/domain/stateMachine.js',
  'src/services/aiClient.js',
  'src/services/budgetService.js',
  'src/services/memoryService.js',
  'src/services/ticketService.js',
  'src/services/leaderService.js',
  'src/services/verificationService.js',
  'src/services/feedbackService.js',
  'src/services/patrolService.js',
  'src/services/proofService.js',
  'src/services/nightService.js',
  'src/services/profileService.js',
  'src/services/sandboxService.js',
  'src/domain/capabilityRegistry.js',
  'src/services/agentService.js',
  'src/services/overviewService.js',
].map(strip);

// 单源码：前端只维护仓库一份 public/index.html，部署目录不保留副本
const html = readFileSync(join(localRoot, 'public', 'index.html'), 'utf8');

const header = `/**
 * AI 软件工厂 — Cloudflare Workers 版（由 deploy/cloudflare/build.mjs 生成，勿手改）
 * 数据：D1（binding DB）单行 JSON 状态，与本地版 store.db 同形状
 * AI：AI_API_KEY / AI_BASE_URL / AI_MODEL（secret/vars），无 key 本地规则降级
 * 沙箱：LocalSimulatedSandboxAdapter 本地模拟并明示，未接真实沙箱
 */
const INDEX_HTML = ${JSON.stringify(html)};

function emptyDb() {
  return {
    tickets: [], verifications: [], memoryRules: [], feedback: [], patrolRuns: [],
    nightQueue: [],
    nightSettings: { enabled: false, startTime: '22:30', budgetTokens: 200000 },
    nightReports: [],
    profile: {
      displayName: 'You', taglineZh: '定目标，拍板说了算',
      taglineEn: 'Sets the goal, has the last word',
      avatarType: 'text', avatarValue: '', avatarColor: '#b45309',
    },
    budget: { spentTokens: 0, entries: [] },
    agents: null,
  };
}
function newId(prefix) {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return prefix + '_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
`;

const handler = `
function buildServices(db, env) {
  const store = { db, save() {} };
  const tickets = new TicketService(store);
  const budget = new BudgetService(store, Number(env.BUDGET_LIMIT_TOKENS || 1000000));
  const memory = new MemoryService(store);
  const ai = new AiClient({
    apiKey: env.AI_API_KEY || '',
    baseUrl: (env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\\/$/, ''),
    model: env.AI_MODEL || '',
  });
  const leader = new LeaderService({ tickets, budget, ai });
  const verification = new VerificationService({ store, tickets, memory, budget });
  const feedback = new FeedbackService({ store, tickets });
  const patrol = new PatrolService({ store, memory });
  const proof = new ProofService({ store });
  const night = new NightService({ store, tickets, verification });
  const profile = new ProfileService(store);
  const sandbox = new SandboxService(new LocalSimulatedSandboxAdapter(store));
  const agents = new AgentService(store);
  const overview = new OverviewService({ store, feedback, patrol, proof, night, budget, agents });
  return { tickets, leader, verification, memory, budget, ai, feedback, patrol, proof, night, profile, sandbox, overview, agents };
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

async function loadDb(env) {
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS factory_state (id INTEGER PRIMARY KEY, json TEXT NOT NULL, updated_at TEXT NOT NULL)'
  ).run();
  const row = await env.DB.prepare('SELECT json FROM factory_state WHERE id = 1').first();
  if (!row) return emptyDb();
  try {
    const parsed = JSON.parse(row.json);
    return { ...emptyDb(), ...parsed,
      nightSettings: { ...emptyDb().nightSettings, ...(parsed.nightSettings || {}) },
      profile: { ...emptyDb().profile, ...(parsed.profile || {}) } };
  } catch { return emptyDb(); }
}
async function saveDb(env, db) {
  await env.DB.prepare(
    'INSERT INTO factory_state (id, json, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at'
  ).bind(JSON.stringify(db), new Date().toISOString()).run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const method = request.method;
    if (method === 'GET' && (p === '/' || p === '/index.html')) {
      return new Response(INDEX_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (!p.startsWith('/api/')) return json({ error: '路由不存在: ' + method + ' ' + p, code: 'NOT_FOUND' }, 404);

    const db = await loadDb(env);
    const svc = buildServices(db, env);
    const { tickets, leader, verification, memory, budget, ai, feedback, patrol, proof, night, profile, sandbox, overview, agents } = svc;
    let body = {};
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const text = await request.text();
      if (text.length > 1500000) return json({ error: '请求体过大', code: 'BODY_TOO_LARGE' }, 413);
      if (text) { try { body = JSON.parse(text); } catch { return json({ error: '请求体不是合法 JSON', code: 'BAD_JSON' }, 400); } }
    }
    try {
      let res = null; let m;
      if (method === 'GET' && p === '/api/health') res = json({ ok: true, version: '0.2.0', aiConfigured: ai.configured, runtime: 'cloudflare-workers' });
      else if (method === 'GET' && p === '/api/overview') res = json(overview.overview());
      else if (method === 'GET' && p === '/api/board') {
        const columns = {};
        for (const s of STATUSES) columns[s] = { label: LABELS[s], tickets: tickets.list(s) };
        res = json({ columns, budget: budget.summary(), memoryRuleCount: memory.list().length });
      } else if (method === 'GET' && p === '/api/search') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const hit = (s) => String(s || '').toLowerCase().includes(q);
        res = json({
          tickets: tickets.list().filter((t) => hit(t.title) || hit(t.description)),
          feedback: feedback.list().filter((f) => hit(f.title) || hit(f.detail)),
          rules: memory.list().filter((r) => hit(r.title) || hit(r.detail)),
        });
      } else if (method === 'POST' && p === '/api/approve-all') res = json({ merged: tickets.approveAll('user') });
      else if (method === 'GET' && p === '/api/tickets') res = json({ tickets: tickets.list(url.searchParams.get('status') || undefined) });
      else if (method === 'POST' && p === '/api/tickets') res = json({ ticket: tickets.create(body) }, 201);
      else if (method === 'POST' && p === '/api/goals') res = json(await leader.splitGoal(body.goal, body.lang === 'en' ? 'en' : 'zh'), 201);
      else if (method === 'GET' && p === '/api/feedback') res = json({ feedback: feedback.list(), summary: feedback.summary() });
      else if (method === 'POST' && p === '/api/feedback') res = json({ feedback: feedback.create(body) }, 201);
      else if (method === 'GET' && p === '/api/memory-rules') res = json({ rules: memory.list() });
      else if (method === 'POST' && p === '/api/memory-rules') {
        if (!body.title) throw new GateError('规则标题不能为空', 'TITLE_REQUIRED', 400);
        res = json(memory.deposit(body), 201);
      } else if (method === 'GET' && p === '/api/patrol') res = json({ summary: patrol.summary(), runs: patrol.listRuns() });
      else if (method === 'POST' && p === '/api/patrol/run') res = json({ run: patrol.run() });
      else if (method === 'GET' && p === '/api/proof') res = json({ stats: proof.stats(), reports: proof.list() });
      else if (method === 'GET' && p === '/api/night') res = json({ settings: night.settings(), queue: night.queue(), reports: night.reports() });
      else if (method === 'POST' && p === '/api/night/settings') res = json({ settings: night.updateSettings(body) });
      else if (method === 'POST' && p === '/api/night/queue') res = json({ item: night.enqueue(body.ticketId) }, 201);
      else if (method === 'POST' && p === '/api/night/run') res = json({ report: night.run() });
      else if (method === 'GET' && p === '/api/profile') res = json({ profile: profile.get() });
      else if (method === 'POST' && p === '/api/profile') res = json({ profile: profile.update(body) });
      else if (method === 'GET' && p === '/api/sandbox/sessions') res = json(sandbox.listSessions());
      else if (method === 'GET' && p === '/api/budget') res = json(budget.summary());
      else if (method === 'GET' && p === '/api/agents') res = json({ agents: agents.list(), registry: agents.registry() });
      else if (method === 'GET' && (m = p.match(/^\\/api\\/agents\\/([^/]+)\\/runtime-plan$/))) { const a = agents.get(decodeURIComponent(m[1])); res = json({ agentId: a.id, runtimePlan: a.runtimePlan }); }
      else if (method === 'POST' && p === '/api/agents') res = json({ agent: agents.create(body) }, 201);
      else if (method === 'POST' && p === '/api/agents/reset') res = json({ agents: agents.reset() });
      else {
        if (method === 'POST' && (m = p.match(/^\\/api\\/feedback\\/([^/]+)\\/convert$/)))
          res = json(feedback.convert(decodeURIComponent(m[1])));
        else if (method === 'POST' && (m = p.match(/^\\/api\\/memory-rules\\/([^/]+)\\/toggle$/)))
          res = json({ rule: patrol.setRuleEnabled(decodeURIComponent(m[1]), body.enabled) });
        else if (method === 'POST' && (m = p.match(/^\\/api\\/agents\\/([^/]+)$/)))
          res = json({ agent: agents.update(decodeURIComponent(m[1]), body) });
        else if (method === 'DELETE' && (m = p.match(/^\\/api\\/agents\\/([^/]+)$/)))
          res = json({ removed: agents.remove(decodeURIComponent(m[1])) });
        else if (method === 'DELETE' && (m = p.match(/^\\/api\\/night\\/queue\\/([^/]+)$/)))
          res = json({ removed: night.dequeue(decodeURIComponent(m[1])) });
        else if ((m = p.match(/^\\/api\\/tickets\\/([^/]+)(\\/(transition|verify|verifications))?$/))) {
          const id = decodeURIComponent(m[1]);
          const action = m[3];
          if (method === 'GET' && !action) {
            const ticket = tickets.get(id);
            res = json({ ticket, lastVerification: tickets.lastVerification(ticket) });
          } else if (method === 'DELETE' && !action) res = json({ removed: tickets.remove(id) });
          else if (method === 'POST' && action === 'transition')
            res = json({ ticket: tickets.transition(id, body.to, body.actor || 'user', body.reason || '') });
          else if (method === 'POST' && action === 'verify') res = json(verification.verify(id, body));
          else if (method === 'GET' && action === 'verifications') {
            tickets.get(id);
            res = json({ verifications: verification.listFor(id) });
          }
        }
      }
      if (!res) return json({ error: '路由不存在: ' + method + ' ' + p, code: 'NOT_FOUND' }, 404);
      if (method !== 'GET') await saveDb(env, db);
      return res;
    } catch (err) {
      const status = err instanceof GateError ? err.status : 500;
      return json({ error: err.message, code: err.code || 'INTERNAL' }, status);
    }
  },
};
`;

writeFileSync(join(cfRoot, 'worker.js'), header + '\n' + parts.join('\n') + handler);
console.log('worker.js built');
