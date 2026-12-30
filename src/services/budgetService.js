'use strict';
const { GateError } = require('../domain/stateMachine');

/** 动作计量估算（MVP 固定值；正式版以模型 usage 入账，账本结构一致） */
const ACTION_COSTS = { split_goal: 1200, verify: 800 };

class BudgetService {
  constructor(store, limitTokens) {
    this.store = store;
    this.limitTokens = limitTokens;
  }

  /** 扣减前检查：工单级 + 全局级，超限抛 BUDGET_EXCEEDED */
  assertAffordable(ticket, action) {
    const cost = ACTION_COSTS[action] || 0;
    if (ticket && ticket.spentTokens + cost > ticket.budgetTokens) {
      throw new GateError(
        `工单预算超限：已用 ${ticket.spentTokens} + 本次 ${cost} > 上限 ${ticket.budgetTokens}`,
        'BUDGET_EXCEEDED',
        402
      );
    }
    if (this.store.db.budget.spentTokens + cost > this.limitTokens) {
      throw new GateError('全局预算超限，队列已停', 'BUDGET_EXCEEDED', 402);
    }
    return cost;
  }

  charge(ticket, action) {
    const cost = this.assertAffordable(ticket, action);
    if (ticket) ticket.spentTokens += cost;
    this.store.db.budget.spentTokens += cost;
    this.store.db.budget.entries.push({
      ticketId: ticket ? ticket.id : null,
      action,
      tokens: cost,
      at: new Date().toISOString(),
    });
    this.store.save();
    return cost;
  }

  summary() {
    return {
      limitTokens: this.limitTokens,
      spentTokens: this.store.db.budget.spentTokens,
      remainingTokens: this.limitTokens - this.store.db.budget.spentTokens,
      entries: this.store.db.budget.entries.slice(-50),
    };
  }
}

module.exports = { BudgetService, ACTION_COSTS };
