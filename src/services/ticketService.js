'use strict';
const { newId } = require('../repositories/store');
const { assertTransition, GateError } = require('../domain/stateMachine');

const ROLES = ['leader', 'understand', 'build', 'verify', 'memory'];

class TicketService {
  constructor(store) {
    this.store = store;
  }

  create(input = {}) {
    const title = String(input.title || '').trim();
    if (!title) throw new GateError('工单标题不能为空', 'TITLE_REQUIRED', 400);
    const now = new Date().toISOString();
    const ticket = {
      id: newId('tkt'),
      title,
      description: String(input.description || ''),
      acceptanceCriteria: Array.isArray(input.acceptanceCriteria)
        ? input.acceptanceCriteria.map(String).filter(Boolean)
        : [],
      status: 'planned',
      role: ROLES.includes(input.role) ? input.role : 'build',
      assignee: String(input.assignee || 'Builder'),
      parentId: input.parentId || null,
      playbook: input.playbook || null,
      budgetTokens: Number(input.budgetTokens || 20000),
      spentTokens: 0,
      lastVerificationId: null,
      history: [{ from: null, to: 'planned', actor: 'system', reason: '创建工单', at: now }],
      createdAt: now,
      updatedAt: now,
    };
    this.store.db.tickets.push(ticket);
    this.store.save();
    return ticket;
  }

  get(id) {
    const ticket = this.store.db.tickets.find((t) => t.id === id);
    if (!ticket) throw new GateError(`工单不存在: ${id}`, 'NOT_FOUND', 404);
    return ticket;
  }

  list(status) {
    return this.store.db.tickets.filter((t) => !status || t.status === status);
  }

  lastVerification(ticket) {
    if (!ticket.lastVerificationId) return null;
    return this.store.db.verifications.find((v) => v.id === ticket.lastVerificationId) || null;
  }

  remove(id) {
    const idx = this.store.db.tickets.findIndex((t) => t.id === id);
    if (idx < 0) throw new GateError(`工单不存在: ${id}`, 'NOT_FOUND', 404);
    const [removed] = this.store.db.tickets.splice(idx, 1);
    this.store.save();
    return removed;
  }

  /** Approve all：人的主操作，一次点头合并全部 Needs you（仍逐张过门禁） */
  approveAll(actor = 'user') {
    const merged = [];
    for (const t of this.list('needs_you')) merged.push(this.transition(t.id, 'merged', actor, 'Approve all'));
    return merged;
  }

  /** 状态流转：先过状态机门禁，再落审计 */
  transition(id, to, actor = 'user', reason = '') {
    const ticket = this.get(id);
    assertTransition(ticket, to, this.lastVerification(ticket));
    const from = ticket.status;
    ticket.status = to;
    if (to === 'merged') ticket.mergedAt = new Date().toISOString();
    ticket.updatedAt = new Date().toISOString();
    ticket.history.push({ from, to, actor, reason, at: ticket.updatedAt });
    this.store.save();
    return ticket;
  }
}

module.exports = { TicketService, ROLES };
