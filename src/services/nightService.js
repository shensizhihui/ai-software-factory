'use strict';
const { newId } = require('../repositories/store');
const { GateError } = require('../domain/stateMachine');

/**
 * Night shift：时间维度的工厂。白天定目标、夜里跑队列、早上看晨报。
 * 本地版调度为手动触发 run()（真实推进状态机+验证门禁）；
 * 接云端 sandbox 后由 cron 在 startTime 唤醒同一入口。
 */
class NightService {
  constructor({ store, tickets, verification }) {
    this.store = store; this.tickets = tickets; this.verification = verification;
  }
  settings() { return this.store.db.nightSettings; }
  updateSettings(input = {}) {
    const s = this.store.db.nightSettings;
    if (input.enabled !== undefined) s.enabled = Boolean(input.enabled);
    if (input.startTime) {
      if (!/^\d{2}:\d{2}$/.test(input.startTime)) throw new GateError('开始时间格式须为 HH:MM', 'BAD_TIME', 400);
      s.startTime = input.startTime;
    }
    if (input.budgetTokens !== undefined) s.budgetTokens = Math.max(0, Number(input.budgetTokens) || 0);
    this.store.save(); return s;
  }
  queue() {
    return this.store.db.nightQueue.map((q) => ({ ...q, ticket: this.store.db.tickets.find((t) => t.id === q.ticketId) || null }));
  }
  enqueue(ticketId) {
    const ticket = this.tickets.get(ticketId);
    if (ticket.status === 'merged') throw new GateError('已合并工单不能进夜班队列', 'ALREADY_MERGED', 409);
    if (this.store.db.nightQueue.some((q) => q.ticketId === ticketId && q.status === 'queued')) {
      throw new GateError('该工单已在夜班队列', 'ALREADY_QUEUED', 409);
    }
    const item = { id: newId('night'), ticketId, status: 'queued', queuedAt: new Date().toISOString(), finishedAt: null, note: '' };
    this.store.db.nightQueue.push(item); this.store.save(); return item;
  }
  dequeue(id) {
    const idx = this.store.db.nightQueue.findIndex((q) => q.id === id);
    if (idx < 0) throw new GateError(`队列项不存在: ${id}`, 'NOT_FOUND', 404);
    const [removed] = this.store.db.nightQueue.splice(idx, 1); this.store.save(); return removed;
  }
  /** 跑一轮夜班：推进队列工单，Proving 的走真实验证；生成晨报。 */
  run() {
    const s = this.settings();
    if (!s.enabled) throw new GateError('夜班未启用，先启用再调度', 'NIGHT_DISABLED', 409);
    const startedAt = new Date().toISOString();
    const results = [];
    let spent = 0;
    for (const q of this.store.db.nightQueue.filter((x) => x.status === 'queued')) {
      const ticket = this.store.db.tickets.find((t) => t.id === q.ticketId);
      if (!ticket) { q.status = 'blocked'; q.note = '工单不存在'; continue; }
      if (spent >= s.budgetTokens && s.budgetTokens > 0) { q.note = '夜班预算封顶，顺延'; continue; }
      try {
        if (ticket.status === 'planned') this.tickets.transition(ticket.id, 'building', 'NightShift', '夜班开工');
        if (ticket.status === 'building') this.tickets.transition(ticket.id, 'proving', 'NightShift', '夜班提交证明');
        if (ticket.status === 'proving') {
          const before = this.store.db.budget.spentTokens;
          const { report } = this.verification.verify(ticket.id, { verifier: 'Prover' });
          spent += this.store.db.budget.spentTokens - before;
          q.note = report.verdict === 'passed' ? '验证通过，等你点头' : '验证打回，已沉淀规则';
        } else if (ticket.status === 'needs_you') q.note = '已在 Needs you，等你点头';
        q.status = 'done'; q.finishedAt = new Date().toISOString();
      } catch (err) {
        q.status = 'blocked'; q.note = err.message;
      }
      results.push({ ticketId: q.ticketId, title: ticket.title, status: ticket.status, note: q.note });
    }
    const report = {
      id: newId('report'), startedAt, finishedAt: new Date().toISOString(),
      processed: results.length,
      waitingForYou: this.store.db.tickets.filter((t) => t.status === 'needs_you').length,
      blocked: results.filter((r) => r.status === 'building').length,
      spentTokens: spent, results,
    };
    this.store.db.nightReports.push(report); this.store.save(); return report;
  }
  reports() { return [...this.store.db.nightReports].reverse(); }
  summary() {
    return { settings: this.settings(), queued: this.store.db.nightQueue.filter((q) => q.status === 'queued').length, lastReport: this.reports()[0] || null };
  }
}
module.exports = { NightService };
