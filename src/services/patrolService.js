'use strict';
const { newId } = require('../repositories/store');
const { GateError } = require('../domain/stateMachine');

/** Slop patrol：守存量质量。规则启停 + lint 式巡检真扫工单。 */
class PatrolService {
  constructor({ store, memory }) { this.store = store; this.memory = memory; }
  rules() { return this.memory.list(); }
  setRuleEnabled(id, enabled) {
    const rule = this.store.db.memoryRules.find((r) => r.id === id);
    if (!rule) throw new GateError(`规则不存在: ${id}`, 'NOT_FOUND', 404);
    rule.enabled = Boolean(enabled); rule.updatedAt = new Date().toISOString(); this.store.save();
    return rule;
  }
  /** 巡检：只报告真实扫描结果，不编造问题。 */
  run() {
    const findings = [];
    const tickets = this.store.db.tickets;
    for (const t of tickets) {
      if (t.status !== 'merged' && !t.acceptanceCriteria.length) {
        findings.push({ ticketId: t.id, title: t.title, check: 'acceptance-criteria', severity: 'high', detail: '工单没有验收标准，不可验证' });
      }
      if (t.spentTokens > t.budgetTokens * 0.8 && t.status !== 'merged') {
        findings.push({ ticketId: t.id, title: t.title, check: 'budget', severity: 'medium', detail: `预算已用 ${t.spentTokens}/${t.budgetTokens}，超过 80%` });
      }
      if (t.status === 'needs_you') {
        const last = this.store.db.verifications.find((v) => v.id === t.lastVerificationId);
        if (!last || last.verdict !== 'passed') {
          findings.push({ ticketId: t.id, title: t.title, check: 'proof-gate', severity: 'high', detail: 'Needs you 工单缺少通过的验证报告' });
        }
      }
    }
    const titles = new Map();
    for (const t of tickets) {
      const key = t.title.trim().toLowerCase();
      if (titles.has(key)) findings.push({ ticketId: t.id, title: t.title, check: 'duplicate-title', severity: 'low', detail: '与另一张工单标题重复' });
      titles.set(key, t.id);
    }
    const run = {
      id: newId('patrol'), findings, scannedTickets: tickets.length,
      activeRules: this.store.db.memoryRules.filter((r) => r.enabled !== false).length,
      createdAt: new Date().toISOString(),
    };
    this.store.db.patrolRuns.push(run); this.store.save(); return run;
  }
  listRuns() { return [...this.store.db.patrolRuns].reverse(); }
  summary() {
    const rules = this.store.db.memoryRules;
    const last = this.store.db.patrolRuns[this.store.db.patrolRuns.length - 1] || null;
    return { totalRules: rules.length, activeRules: rules.filter((r) => r.enabled !== false).length, lastRun: last };
  }
}
module.exports = { PatrolService };
