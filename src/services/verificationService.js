'use strict';
const { newId } = require('../repositories/store');
const { GateError } = require('../domain/stateMachine');

/**
 * 验证岗：没证明不许合并。
 * MVP 为 mock 执行：按验收标准逐项生成检查；
 *  - 验收标准为空 -> 必失败（不可验证的目标不许过）
 *  - simulate='fail'/'pass' 仅演示打回/通过路径
 * 正式版替换为 Playwright 真操作 + 录制证据，报告结构不变。
 * 通过 -> 自动进 needs_you；失败 -> 自动打回 building 并沉淀记忆规则。
 */
class VerificationService {
  constructor({ store, tickets, memory, budget }) {
    this.store = store;
    this.tickets = tickets;
    this.memory = memory;
    this.budget = budget;
  }

  listFor(ticketId) {
    return this.store.db.verifications.filter((v) => v.ticketId === ticketId);
  }

  verify(ticketId, { verifier = 'Prover', simulate = null } = {}) {
    const ticket = this.tickets.get(ticketId);
    if (ticket.status !== 'proving') {
      throw new GateError(
        `只有 Proving 列的工单可以验证，当前状态: ${ticket.status}`,
        'NOT_IN_PROVING'
      );
    }
    if (verifier === ticket.assignee) {
      throw new GateError('防自证：验证岗不得与开发岗为同一 Agent', 'SELF_VERIFICATION', 403);
    }
    this.budget.charge(ticket, 'verify');

    const criteria = ticket.acceptanceCriteria;
    let checks;
    if (!criteria.length) {
      checks = [{ name: '验收标准存在', passed: false, detail: '工单没有验收标准，不可验证' }];
    } else if (simulate === 'fail') {
      checks = criteria.map((c, i) => ({
        name: c,
        passed: i > 0,
        detail: i === 0 ? '模拟失败：真操作未复现（演示用）' : '通过',
      }));
    } else {
      checks = criteria.map((c) => ({ name: c, passed: true, detail: 'mock 检查通过' }));
    }
    const verdict = checks.every((c) => c.passed) ? 'passed' : 'failed';

    const report = {
      id: newId('ver'),
      ticketId: ticket.id,
      verdict,
      checks,
      evidence: 'MVP 占位证据：正式版为 Playwright 录制视频与截图链接',
      verifier,
      createdAt: new Date().toISOString(),
    };
    this.store.db.verifications.push(report);
    ticket.lastVerificationId = report.id;
    this.store.save();

    let deposited = null;
    if (verdict === 'passed') {
      this.tickets.transition(ticket.id, 'needs_you', verifier, '验证通过，等待人工点头');
    } else {
      const failed = checks.filter((c) => !c.passed).map((c) => c.name).join('；');
      deposited = this.memory.deposit({
        title: `验证失败：${failed}`,
        detail: `工单「${ticket.title}」验证未通过（${failed}）。同一个错误只许犯一次：下次提交 Proving 前先自查此项。`,
        lintHint: '建议固化为 CI 检查：提交 Proving 前自动校验验收标准可复现性',
        source: 'verification_failure',
      });
      this.tickets.transition(ticket.id, 'building', verifier, '验证打回');
    }
    return { report, ticket: this.tickets.get(ticket.id), depositedRule: deposited };
  }
}

module.exports = { VerificationService };
