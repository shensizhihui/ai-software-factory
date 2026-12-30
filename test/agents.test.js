'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { buildApp } = require('../server');

function freshApp() {
  return buildApp({ dataFile: ':memory:', ai: { apiKey: '', baseUrl: '', model: '' } });
}

test('Agent 配置：默认五岗组织种入，5 Lead + 成员共 21', () => {
  const app = freshApp();
  assert.equal(app.agents.list().length, 21);
  assert.deepEqual(app.agents.leads().map((a) => a.name),
    ['Daifuku', 'Crumb', 'Matcha', 'Gyoza', 'Katsu']);
  assert.equal(app.agents.membersOf('build-loop').length, 9);
  assert.equal(app.agents.membersOf('outer-loop').length, 3);
});

test('Agent 配置：改名/模型/技能后总览 Lead 卡同步', () => {
  const app = freshApp();
  app.agents.update('daifuku', { name: 'Mochi', model: 'gpt-test', skills: 'how, triage' });
  const lead = app.overview.overview().leadBots[0];
  assert.equal(lead.name, 'Mochi');
  assert.equal(lead.model, 'gpt-test');
  assert.deepEqual(app.agents.get('daifuku').skills, ['how', 'triage']);
  assert.equal(app.overview.overview().factories[0].lead, 'Mochi');
});

test('Agent 配置：新增/删除成员，agents 数随之变化', () => {
  const app = freshApp();
  const a = app.agents.create({ name: 'Scout', factory: 'outer-loop', roleZh: '巡查' });
  assert.equal(a.isLead, false);
  assert.equal(app.agents.membersOf('outer-loop').length, 4);
  app.agents.remove(a.id);
  assert.equal(app.agents.membersOf('outer-loop').length, 3);
});

test('Agent 配置：Lead 不可删除、不可移流水线，可停用且计数减少', () => {
  const app = freshApp();
  assert.throws(() => app.agents.remove('matcha'), (e) => e.code === 'LEAD_NOT_DELETABLE');
  assert.throws(() => app.agents.update('matcha', { factory: 'outer-loop' }),
    (e) => e.code === 'LEAD_FACTORY_FIXED');
  app.agents.update('ranker', { enabled: false });
  assert.equal(app.agents.membersOf('outer-loop').length, 2);
  assert.equal(app.agents.membersOf('outer-loop', { enabledOnly: false }).length, 3);
  app.agents.update('katsu', { enabled: false });
  assert.equal(app.overview.overview().leadBots[4].enabled, false);
});

test('Agent 配置：成员可换流水线，非法流水线与空名被拒，恢复默认', () => {
  const app = freshApp();
  app.agents.update('ranker', { factory: 'proof-lab' });
  assert.equal(app.agents.membersOf('outer-loop').length, 2);
  assert.equal(app.agents.membersOf('proof-lab').length, 4);
  assert.throws(() => app.agents.create({ name: 'X', factory: 'nope' }), (e) => e.code === 'BAD_FACTORY');
  assert.throws(() => app.agents.create({ name: '  ' }), (e) => e.code === 'NAME_REQUIRED');
  app.agents.reset();
  assert.equal(app.agents.list().length, 21);
  assert.equal(app.agents.membersOf('outer-loop').length, 3);
});

test('Agent 配置 HTTP：增删改查与持久化形状', async () => {
  const app = freshApp();
  const server = http.createServer(app.handler);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const list = await (await fetch(`${base}/api/agents`)).json();
    assert.equal(list.agents.length, 21);
    const created = await (await fetch(`${base}/api/agents`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Probe', factory: 'proof-lab' }),
    })).json();
    assert.ok(created.agent.id);
    const updated = await (await fetch(`${base}/api/agents/${created.agent.id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false, model: 'm-1' }),
    })).json();
    assert.equal(updated.agent.enabled, false);
    assert.equal(updated.agent.model, 'm-1');
    const del = await (await fetch(`${base}/api/agents/${created.agent.id}`, { method: 'DELETE' })).json();
    assert.equal(del.removed, true);
    const delLead = await fetch(`${base}/api/agents/matcha`, { method: 'DELETE' });
    assert.equal(delLead.status, 409);
    assert.ok(Array.isArray(app.store.db.agents));
  } finally {
    server.close();
  }
});

test('Agent 项目级配置：默认按岗位绑定能力/playbook/权限/沙箱/预算/验证/记忆', () => {
  const app = freshApp();
  const crumb = app.agents.get('crumb');
  assert.deepEqual(crumb.capabilities, ['brainmaxxing', 'noodle']);
  assert.deepEqual(crumb.playbooks, ['rule-patrol']);
  assert.equal(crumb.sandboxMode, 'readonly');
  assert.equal(crumb.memoryScope, 'global');
  assert.ok(crumb.verificationCriteria.length >= 1);
  const builder = app.agents.get('builder-1');
  assert.deepEqual(builder.capabilities, ['pstack']);
  assert.equal(builder.sandboxMode, 'worktree');
  assert.deepEqual(builder.runtimePlan.effectiveTools, ['read-code', 'write-code', 'run-command']);
  assert.ok(builder.runtimePlan.warnings.some((w) => w.capability === 'pstack'
    && w.runtimeStatus === 'configured-only'));
  const reviewer = app.agents.get('reviewer');
  assert.ok(reviewer.capabilities.includes('bombadil'));
  assert.ok(reviewer.runtimePlan.warnings.some((w) => w.runtimeStatus === 'not-connected'));
  // 总览 Lead 卡同步能力摘要
  const lead = app.overview.overview().leadBots[1];
  assert.deepEqual(lead.capabilities, ['brainmaxxing', 'noodle']);
  assert.equal(lead.sandboxMode, 'readonly');
});

test('Agent 装配：授权求交、沙箱钳制、职责分离与未接边界', () => {
  const app = freshApp();
  // Builder 授权 merge + browser：能力不提供 browser，merge 被职责分离拦截
  const b = app.agents.update('builder-1', { permissions: ['read-code', 'write-code', 'browser', 'merge'] });
  assert.ok(!b.runtimePlan.effectiveTools.includes('browser'));
  assert.ok(!b.runtimePlan.effectiveTools.includes('merge'));
  assert.ok(b.runtimePlan.blockedTools.some((x) => x.tool === 'browser' && x.reason === 'no-capability'));
  assert.ok(b.runtimePlan.blockedTools.some((x) => x.tool === 'merge' && x.reason === 'separation-of-duties'));
  // Gatekeeper merge 只是条件工具，需人点头+证明
  const g = app.agents.get('gatekeeper');
  assert.ok(!g.runtimePlan.effectiveTools.includes('merge'));
  assert.equal(g.runtimePlan.conditionalTools[0].condition, 'human-yes-and-passed-proof');
  // Matcha 授权写代码被领队不写代码拦截；readonly 钳制 browser
  const m = app.agents.update('matcha', { permissions: ['read-code', 'write-code', 'browser'] });
  assert.ok(m.runtimePlan.blockedTools.some((x) => x.tool === 'write-code'));
  assert.ok(!m.runtimePlan.effectiveTools.includes('write-code'));
  // 停用有效工具为空
  const off = app.agents.update('ranker', { enabled: false });
  assert.deepEqual(off.runtimePlan.effectiveTools, []);
});

test('Agent 项目级校验：非法能力/playbook/权限/沙箱/记忆/温度/预算与不兼容 playbook', () => {
  const app = freshApp();
  assert.throws(() => app.agents.update('crumb', { capabilities: ['nope'] }), (e) => e.code === 'BAD_CAPABILITY');
  assert.throws(() => app.agents.update('crumb', { playbooks: ['nope'] }), (e) => e.code === 'BAD_PLAYBOOK');
  assert.throws(() => app.agents.update('crumb', { permissions: ['root'] }), (e) => e.code === 'BAD_PERMISSION');
  assert.throws(() => app.agents.update('crumb', { sandboxMode: 'host' }), (e) => e.code === 'BAD_SANDBOX_MODE');
  assert.throws(() => app.agents.update('crumb', { memoryScope: 'all' }), (e) => e.code === 'BAD_MEMORY_SCOPE');
  assert.throws(() => app.agents.update('crumb', { temperature: 3 }), (e) => e.code === 'BAD_TEMPERATURE');
  assert.throws(() => app.agents.update('crumb', { budgetTokens: 0 }), (e) => e.code === 'BAD_BUDGET');
  // Crumb 未绑 pstack，不能选 feature-build
  assert.throws(() => app.agents.update('crumb', { playbooks: ['feature-build'] }),
    (e) => e.code === 'PLAYBOOK_CAPABILITY_MISMATCH');
  const ok = app.agents.update('crumb', {
    capabilities: ['brainmaxxing', 'noodle', 'how'], playbooks: ['rule-patrol', 'feedback-triage'],
    temperature: 0.4, budgetTokens: 30000, verificationCriteria: '同错只犯一次\n巡检留痕',
  });
  assert.equal(ok.temperature, 0.4);
  assert.deepEqual(ok.verificationCriteria, ['同错只犯一次', '巡检留痕']);
  assert.equal(app.store.db.agents.find((a) => a.id === 'crumb').runtimePlan, undefined);
});

test('Agent 旧形状迁移：补齐项目级字段且不覆盖已改值', () => {
  const { AgentService } = require('../src/services/agentService');
  const store = { db: { agents: [{
    id: 'crumb', name: 'CrumbX', factory: 'slop-patrol', isLead: true, color: '#f97316',
    roleZh: '拔草清垃圾', roleEn: 'Pulls the weeds', dutyZh: '同错只犯一次', dutyEn: 'Same mistake only once',
    model: 'm-x', skills: ['brainmaxxing', 'lint'], prompt: 'p', enabled: true,
  }] }, save() {} };
  const svc = new AgentService(store);
  const crumb = svc.get('crumb');
  assert.equal(crumb.name, 'CrumbX');
  assert.equal(crumb.model, 'm-x');
  assert.deepEqual(crumb.capabilities, ['brainmaxxing']);
  assert.equal(crumb.sandboxMode, 'readonly');
  assert.ok(crumb.runtimePlan.assemblyOrder.includes('adapter-resolution'));
});
