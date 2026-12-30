'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp } = require('../server');
const { assertTransition } = require('../src/domain/stateMachine');

function freshApp() {
  return buildApp({ dataFile: ':memory:', ai: { apiKey: '', baseUrl: '', model: '' } });
}

test('状态机门禁：非法流转拒绝，没证明不许进 Needs you / Merged', () => {
  const app = freshApp();
  const t = app.tickets.create({ title: '示例功能', acceptanceCriteria: ['按钮可点击'] });

  // planned 不能跳到 merged / proving
  assert.throws(() => app.tickets.transition(t.id, 'merged'), /非法流转/);
  assert.throws(() => app.tickets.transition(t.id, 'proving'), /非法流转/);

  app.tickets.transition(t.id, 'building');
  app.tickets.transition(t.id, 'proving');
  // 没有验证报告：门禁拦截
  assert.throws(
    () => app.tickets.transition(t.id, 'needs_you'),
    (e) => e.code === 'GATE_VERIFICATION_REQUIRED'
  );
  // 纯函数层同样拦截 needs_you -> merged（无通过报告）
  assert.throws(
    () => assertTransition({ status: 'needs_you' }, 'merged', { verdict: 'failed' }),
    (e) => e.code === 'GATE_VERIFICATION_REQUIRED'
  );
  // merged 是终态
  assert.throws(() => assertTransition({ status: 'merged' }, 'building', null), /非法流转/);
});

test('领队拆活：目标拆成四岗子工单并带验收标准', async () => {
  const app = freshApp();
  const result = await app.leader.splitGoal('给示例商城加优惠券功能（示例）');
  assert.equal(result.source, 'local-rules'); // 无 key 降级
  assert.equal(result.tickets.length, 4);
  assert.deepEqual(
    result.tickets.map((t) => t.role),
    ['understand', 'build', 'verify', 'memory']
  );
  assert.ok(result.tickets.every((t) => t.parentId === result.parent.id));
  assert.ok(result.tickets.every((t) => t.acceptanceCriteria.length > 0));
  assert.ok(result.orgChart.leader.includes('领队'));
  // 拆活已计量预算
  assert.ok(app.budget.summary().spentTokens > 0);
});

test('验证打回与通过：失败回 Building，通过进 Needs you 后可合并', () => {
  const app = freshApp();
  const t = app.tickets.create({
    title: '示例登录页',
    acceptanceCriteria: ['输入账号密码可登录', '错误密码有提示'],
    assignee: 'Builder',
  });
  app.tickets.transition(t.id, 'building');
  app.tickets.transition(t.id, 'proving');

  // 防自证
  assert.throws(
    () => app.verification.verify(t.id, { verifier: 'Builder' }),
    (e) => e.code === 'SELF_VERIFICATION'
  );

  const failed = app.verification.verify(t.id, { simulate: 'fail' });
  assert.equal(failed.report.verdict, 'failed');
  assert.equal(failed.ticket.status, 'building');

  app.tickets.transition(t.id, 'proving');
  const passed = app.verification.verify(t.id, { simulate: 'pass' });
  assert.equal(passed.report.verdict, 'passed');
  assert.equal(passed.ticket.status, 'needs_you');

  const merged = app.tickets.transition(t.id, 'merged', 'user', '点头合并');
  assert.equal(merged.status, 'merged');
  assert.ok(merged.history.length >= 6); // 审计完整
});

test('记忆沉淀：验证失败自动生成规则，重复失败只加命中不新建', () => {
  const app = freshApp();
  const mk = () => {
    const t = app.tickets.create({ title: '示例工单', acceptanceCriteria: [], assignee: 'Builder' });
    app.tickets.transition(t.id, 'building');
    app.tickets.transition(t.id, 'proving');
    return t;
  };
  const first = app.verification.verify(mk().id, {});
  assert.equal(first.report.verdict, 'failed'); // 无验收标准必失败
  assert.equal(first.depositedRule.created, true);
  assert.equal(app.memory.list().length, 1);

  const second = app.verification.verify(mk().id, {});
  assert.equal(second.depositedRule.created, false); // 同一个错误只沉淀一条
  assert.equal(app.memory.list().length, 1);
  assert.equal(app.memory.list()[0].hits, 2);
});

test('预算门禁：工单预算不足时验证被拦截', () => {
  const app = freshApp();
  const t = app.tickets.create({
    title: '小预算工单',
    acceptanceCriteria: ['任意标准'],
    budgetTokens: 100, // 小于一次验证的 800
  });
  app.tickets.transition(t.id, 'building');
  app.tickets.transition(t.id, 'proving');
  assert.throws(() => app.verification.verify(t.id, {}), (e) => e.code === 'BUDGET_EXCEEDED');
});
