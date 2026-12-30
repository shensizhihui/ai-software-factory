'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { buildApp } = require('../server');

function freshApp() {
  return buildApp({ dataFile: ':memory:', ai: { apiKey: '', baseUrl: '', model: '' } });
}

test('Outer loop：反馈打分排序并转工单标记来源', () => {
  const app = freshApp();
  const low = app.feedback.create({ title: '希望加个主题色' });
  const high = app.feedback.create({ title: '登录按钮崩溃报错', detail: '点击后失败，无法进入，复现步骤完整且稳定出现，严重影响使用，请尽快修复处理。' });
  assert.ok(high.score > low.score);
  assert.equal(app.feedback.list()[0].id, high.id);
  const { feedback, ticket } = app.feedback.convert(high.id);
  assert.equal(feedback.status, 'converted');
  assert.equal(ticket.status, 'planned');
  assert.ok(ticket.description.includes('Outer loop'));
  assert.throws(() => app.feedback.convert(high.id), (e) => e.code === 'ALREADY_CONVERTED');
});

test('Slop patrol：规则启停与巡检真扫工单', () => {
  const app = freshApp();
  app.tickets.create({ title: '无标准工单', acceptanceCriteria: [] });
  app.tickets.create({ title: '正常工单', acceptanceCriteria: ['可复现'] });
  const run = app.patrol.run();
  assert.equal(run.scannedTickets, 2);
  assert.ok(run.findings.some((f) => f.check === 'acceptance-criteria'));
  const { rule } = app.memory.deposit({ title: '示例规则', detail: 'x' });
  assert.equal(rule.enabled, true);
  app.patrol.setRuleEnabled(rule.id, false);
  assert.equal(app.patrol.summary().activeRules, 0);
});

test('Proof lab：统计打回率与证明 token 占比', () => {
  const app = freshApp();
  const mk = () => {
    const t = app.tickets.create({ title: '示例', acceptanceCriteria: ['标准'], assignee: 'Builder' });
    app.tickets.transition(t.id, 'building'); app.tickets.transition(t.id, 'proving'); return t;
  };
  app.verification.verify(mk().id, { simulate: 'fail' });
  app.verification.verify(mk().id, { simulate: 'pass' });
  const stats = app.proof.stats();
  assert.equal(stats.total, 2); assert.equal(stats.passed, 1); assert.equal(stats.failed, 1);
  assert.equal(stats.rejectRate, 0.5);
  assert.ok(stats.proofTokenShare > 0);
  assert.equal(app.proof.list().length, 2);
});

test('Night shift：队列、启用门禁、跑一轮生成晨报', () => {
  const app = freshApp();
  const t = app.tickets.create({ title: '夜班示例', acceptanceCriteria: ['可复现'], assignee: 'Builder' });
  app.night.enqueue(t.id);
  assert.throws(() => app.night.enqueue(t.id), (e) => e.code === 'ALREADY_QUEUED');
  assert.throws(() => app.night.run(), (e) => e.code === 'NIGHT_DISABLED');
  app.night.updateSettings({ enabled: true, startTime: '22:30', budgetTokens: 200000 });
  const report = app.night.run();
  assert.equal(report.processed, 1);
  assert.equal(app.tickets.get(t.id).status, 'needs_you'); // 夜里推进到等你点头
  assert.equal(report.waitingForYou, 1);
  assert.equal(app.night.reports().length, 1);
});

test('Profile：自定义显示名/双语标签/头像校验', () => {
  const app = freshApp();
  const p = app.profile.update({ displayName: 'Factory Owner', taglineZh: '定目标', taglineEn: 'Sets goals', avatarType: 'preset', avatarValue: 'fox' });
  assert.equal(p.displayName, 'Factory Owner');
  assert.equal(p.avatarValue, 'fox');
  assert.throws(() => app.profile.update({ avatarType: 'upload', avatarValue: 'not-an-image' }), (e) => e.code === 'BAD_AVATAR');
});

test('Sandbox：四窗会话同形状且明示模拟，Approve all 过门禁合并', () => {
  const app = freshApp();
  const t = app.tickets.create({ title: '示例', acceptanceCriteria: ['标准'], assignee: 'Builder' });
  app.tickets.transition(t.id, 'building'); app.tickets.transition(t.id, 'proving');
  app.verification.verify(t.id, { simulate: 'pass' });
  const { simulated, sessions } = app.sandbox.listSessions();
  assert.equal(simulated, true);
  assert.deepEqual(sessions.map((s) => s.kind), ['chat', 'code', 'proof', 'metrics']);
  assert.ok(sessions.every((s) => 'status' in s && 'lines' in s));
  const merged = app.tickets.approveAll();
  assert.equal(merged.length, 1);
  assert.equal(app.tickets.get(t.id).status, 'merged');
  assert.ok(app.tickets.get(t.id).mergedAt);
});

test('Overview：数据带与五工厂聚合真实数据', () => {
  const app = freshApp();
  app.feedback.create({ title: '反馈示例' });
  const o = app.overview.overview();
  assert.equal(o.factories.length, 5);
  assert.equal(o.leadBots.length, 5);
  assert.equal(o.repos.length, 5);
  assert.equal(o.dataBand.months.length, 5);
  assert.equal(o.factories[0].working, 1); // Outer loop 收件箱
});

test('HTTP：新接口关键路径', async () => {
  const app = freshApp();
  const server = http.createServer(app.handler);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    const fb = await (await fetch(`${base}/api/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '页面报错崩溃' }) })).json();
    assert.ok(fb.feedback.score >= 70);
    const overview = await (await fetch(`${base}/api/overview`)).json();
    assert.equal(overview.factories.length, 5);
    const sandbox = await (await fetch(`${base}/api/sandbox/sessions`)).json();
    assert.equal(sandbox.sessions.length, 4);
    const html = await (await fetch(`${base}/`)).text();
    assert.ok(html.includes('Factory map'));
  } finally {
    server.close();
  }
});
