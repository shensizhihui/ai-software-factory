'use strict';
/** Proof lab：证明是一等公民。报告中心 + 打回率 + 证明 token 占比。 */
class ProofService {
  constructor({ store }) { this.store = store; }
  list() {
    const titleById = new Map(this.store.db.tickets.map((t) => [t.id, t.title]));
    return [...this.store.db.verifications].reverse().map((v) => ({ ...v, ticketTitle: titleById.get(v.ticketId) || v.ticketId }));
  }
  stats() {
    const all = this.store.db.verifications;
    const passed = all.filter((v) => v.verdict === 'passed').length;
    const failed = all.length - passed;
    const entries = this.store.db.budget.entries;
    const proofTokens = entries.filter((e) => e.action === 'verify').reduce((s, e) => s + e.tokens, 0);
    const totalTokens = entries.reduce((s, e) => s + e.tokens, 0);
    return {
      total: all.length, passed, failed,
      rejectRate: all.length ? failed / all.length : null,
      proofTokens, totalTokens,
      proofTokenShare: totalTokens ? proofTokens / totalTokens : null,
      provingTickets: this.store.db.tickets.filter((t) => t.status === 'proving').length,
    };
  }
}
module.exports = { ProofService };
