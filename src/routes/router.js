'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { STATUSES, LABELS, GateError } = require('../domain/stateMachine');

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_500_000) reject(new GateError('请求体过大', 'BODY_TOO_LARGE', 413));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new GateError('请求体不是合法 JSON', 'BAD_JSON', 400)); }
    });
    req.on('error', reject);
  });
}

/** 组装 HTTP handler；服务全部注入，便于测试替换 */
function createHandler(svc) {
  const { tickets, leader, verification, memory, budget, ai, feedback, patrol, proof, night, profile, sandbox, overview, agents } = svc;
  const indexHtml = path.join(__dirname, '..', '..', 'public', 'index.html');

  return async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    const method = req.method;
    try {
      if (method === 'GET' && (p === '/' || p === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(indexHtml));
      }
      if (method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, version: '0.2.0', aiConfigured: ai.configured });
      if (method === 'GET' && p === '/api/overview') return sendJson(res, 200, overview.overview());
      if (method === 'GET' && p === '/api/board') {
        const columns = {};
        for (const s of STATUSES) columns[s] = { label: LABELS[s], tickets: tickets.list(s) };
        return sendJson(res, 200, { columns, budget: budget.summary(), memoryRuleCount: memory.list().length });
      }
      if (method === 'GET' && p === '/api/search') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const hit = (s) => String(s || '').toLowerCase().includes(q);
        return sendJson(res, 200, {
          tickets: tickets.list().filter((t) => hit(t.title) || hit(t.description)),
          feedback: feedback.list().filter((f) => hit(f.title) || hit(f.detail)),
          rules: memory.list().filter((r) => hit(r.title) || hit(r.detail)),
        });
      }
      if (method === 'POST' && p === '/api/approve-all') {
        return sendJson(res, 200, { merged: tickets.approveAll('user') });
      }
      if (method === 'GET' && p === '/api/tickets') return sendJson(res, 200, { tickets: tickets.list(url.searchParams.get('status') || undefined) });
      if (method === 'POST' && p === '/api/tickets') return sendJson(res, 201, { ticket: tickets.create(await readBody(req)) });
      if (method === 'POST' && p === '/api/goals') {
        const body = await readBody(req);
        return sendJson(res, 201, await leader.splitGoal(body.goal, body.lang === 'en' ? 'en' : 'zh'));
      }
      // Outer loop
      if (method === 'GET' && p === '/api/feedback') return sendJson(res, 200, { feedback: feedback.list(), summary: feedback.summary() });
      if (method === 'POST' && p === '/api/feedback') return sendJson(res, 201, { feedback: feedback.create(await readBody(req)) });
      const fb = p.match(/^\/api\/feedback\/([^/]+)\/convert$/);
      if (method === 'POST' && fb) return sendJson(res, 200, feedback.convert(decodeURIComponent(fb[1])));
      // Slop patrol + memory
      if (method === 'GET' && p === '/api/memory-rules') return sendJson(res, 200, { rules: memory.list() });
      if (method === 'POST' && p === '/api/memory-rules') {
        const body = await readBody(req);
        if (!body.title) throw new GateError('规则标题不能为空', 'TITLE_REQUIRED', 400);
        return sendJson(res, 201, memory.deposit(body));
      }
      const ruleToggle = p.match(/^\/api\/memory-rules\/([^/]+)\/toggle$/);
      if (method === 'POST' && ruleToggle) {
        const body = await readBody(req);
        return sendJson(res, 200, { rule: patrol.setRuleEnabled(decodeURIComponent(ruleToggle[1]), body.enabled) });
      }
      if (method === 'GET' && p === '/api/patrol') return sendJson(res, 200, { summary: patrol.summary(), runs: patrol.listRuns() });
      if (method === 'POST' && p === '/api/patrol/run') return sendJson(res, 200, { run: patrol.run() });
      // Proof lab
      if (method === 'GET' && p === '/api/proof') return sendJson(res, 200, { stats: proof.stats(), reports: proof.list() });
      // Night shift
      if (method === 'GET' && p === '/api/night') return sendJson(res, 200, { settings: night.settings(), queue: night.queue(), reports: night.reports() });
      if (method === 'POST' && p === '/api/night/settings') return sendJson(res, 200, { settings: night.updateSettings(await readBody(req)) });
      if (method === 'POST' && p === '/api/night/queue') {
        const body = await readBody(req);
        return sendJson(res, 201, { item: night.enqueue(body.ticketId) });
      }
      const nightDel = p.match(/^\/api\/night\/queue\/([^/]+)$/);
      if (method === 'DELETE' && nightDel) return sendJson(res, 200, { removed: night.dequeue(decodeURIComponent(nightDel[1])) });
      if (method === 'POST' && p === '/api/night/run') return sendJson(res, 200, { report: night.run() });
      // Profile / sandbox / budget
      if (method === 'GET' && p === '/api/profile') return sendJson(res, 200, { profile: profile.get() });
      if (method === 'POST' && p === '/api/profile') return sendJson(res, 200, { profile: profile.update(await readBody(req)) });
      if (method === 'GET' && p === '/api/sandbox/sessions') return sendJson(res, 200, sandbox.listSessions());
      if (method === 'GET' && p === '/api/budget') return sendJson(res, 200, budget.summary());
      // Agent 配置中心：5 Lead 槽位固定可改，成员可增删
      if (method === 'GET' && p === '/api/agents') return sendJson(res, 200, { agents: agents.list(), registry: agents.registry() });
      const agentPlanM = p.match(/^\/api\/agents\/([^/]+)\/runtime-plan$/);
      if (agentPlanM && method === 'GET') { const a = agents.get(decodeURIComponent(agentPlanM[1])); return sendJson(res, 200, { agentId: a.id, runtimePlan: a.runtimePlan }); }
      if (method === 'POST' && p === '/api/agents') return sendJson(res, 201, { agent: agents.create(await readBody(req)) });
      if (method === 'POST' && p === '/api/agents/reset') return sendJson(res, 200, { agents: agents.reset() });
      const agentM = p.match(/^\/api\/agents\/([^/]+)$/);
      if (agentM && method === 'POST') return sendJson(res, 200, { agent: agents.update(decodeURIComponent(agentM[1]), await readBody(req)) });
      if (agentM && method === 'DELETE') return sendJson(res, 200, { removed: agents.remove(decodeURIComponent(agentM[1])) });

      const m = p.match(/^\/api\/tickets\/([^/]+)(\/(transition|verify|verifications))?$/);
      if (m) {
        const id = decodeURIComponent(m[1]);
        const action = m[3];
        if (method === 'GET' && !action) {
          const ticket = tickets.get(id);
          return sendJson(res, 200, { ticket, lastVerification: tickets.lastVerification(ticket) });
        }
        if (method === 'DELETE' && !action) return sendJson(res, 200, { removed: tickets.remove(id) });
        if (method === 'POST' && action === 'transition') {
          const body = await readBody(req);
          return sendJson(res, 200, { ticket: tickets.transition(id, body.to, body.actor || 'user', body.reason || '') });
        }
        if (method === 'POST' && action === 'verify') return sendJson(res, 200, verification.verify(id, await readBody(req)));
        if (method === 'GET' && action === 'verifications') {
          tickets.get(id);
          return sendJson(res, 200, { verifications: verification.listFor(id) });
        }
      }
      return sendJson(res, 404, { error: `路由不存在: ${method} ${p}`, code: 'NOT_FOUND' });
    } catch (err) {
      const status = err instanceof GateError ? err.status : 500;
      return sendJson(res, status, { error: err.message, code: err.code || 'INTERNAL' });
    }
  };
}
module.exports = { createHandler };
