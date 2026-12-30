'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { STATUSES, LABELS, GateError } = require('../domain/stateMachine');

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) reject(new GateError('请求体过大', 'BODY_TOO_LARGE', 413));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new GateError('请求体不是合法 JSON', 'BAD_JSON', 400));
      }
    });
    req.on('error', reject);
  });
}

/** 组装 HTTP handler；服务全部注入，便于测试替换 */
function createHandler({ tickets, leader, verification, memory, budget, ai }) {
  const indexHtml = path.join(__dirname, '..', '..', 'public', 'index.html');

  return async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    try {
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(indexHtml));
      }
      if (req.method === 'GET' && p === '/api/health') {
        return sendJson(res, 200, { ok: true, version: '0.1.0', aiConfigured: ai.configured });
      }
      if (req.method === 'GET' && p === '/api/board') {
        const columns = {};
        for (const s of STATUSES) columns[s] = { label: LABELS[s], tickets: tickets.list(s) };
        return sendJson(res, 200, {
          columns,
          budget: budget.summary(),
          memoryRuleCount: memory.list().length,
        });
      }
      if (req.method === 'GET' && p === '/api/tickets') {
        return sendJson(res, 200, { tickets: tickets.list(url.searchParams.get('status') || undefined) });
      }
      if (req.method === 'POST' && p === '/api/tickets') {
        return sendJson(res, 201, { ticket: tickets.create(await readBody(req)) });
      }
      if (req.method === 'POST' && p === '/api/goals') {
        const body = await readBody(req);
        return sendJson(res, 201, await leader.splitGoal(body.goal));
      }
      if (req.method === 'GET' && p === '/api/memory-rules') {
        return sendJson(res, 200, { rules: memory.list() });
      }
      if (req.method === 'POST' && p === '/api/memory-rules') {
        const body = await readBody(req);
        if (!body.title) throw new GateError('规则标题不能为空', 'TITLE_REQUIRED', 400);
        return sendJson(res, 201, memory.deposit(body));
      }
      if (req.method === 'GET' && p === '/api/budget') {
        return sendJson(res, 200, budget.summary());
      }

      const m = p.match(/^\/api\/tickets\/([^/]+)(\/(transition|verify|verifications))?$/);
      if (m) {
        const id = decodeURIComponent(m[1]);
        const action = m[3];
        if (req.method === 'GET' && !action) {
          const ticket = tickets.get(id);
          return sendJson(res, 200, { ticket, lastVerification: tickets.lastVerification(ticket) });
        }
        if (req.method === 'POST' && action === 'transition') {
          const body = await readBody(req);
          return sendJson(res, 200, {
            ticket: tickets.transition(id, body.to, body.actor || 'user', body.reason || ''),
          });
        }
        if (req.method === 'POST' && action === 'verify') {
          const body = await readBody(req);
          return sendJson(res, 200, verification.verify(id, body));
        }
        if (req.method === 'GET' && action === 'verifications') {
          tickets.get(id); // 404 校验
          return sendJson(res, 200, { verifications: verification.listFor(id) });
        }
      }
      return sendJson(res, 404, { error: `路由不存在: ${req.method} ${p}`, code: 'NOT_FOUND' });
    } catch (err) {
      const status = err instanceof GateError ? err.status : 500;
      return sendJson(res, status, { error: err.message, code: err.code || 'INTERNAL' });
    }
  };
}

module.exports = { createHandler };
