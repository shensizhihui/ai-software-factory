'use strict';
const { newId } = require('../repositories/store');
const { GateError } = require('../domain/stateMachine');

/** Outer loop：听用户、排优先级。反馈先打分排序，再转工单进入 Build loop。 */
function scoreFeedback({ title = '', detail = '', source = '' }) {
  const text = `${title} ${detail}`.toLowerCase();
  let score = 40;
  const reasons = [];
  if (/bug|报错|崩溃|不能|失败|error|crash|broken|fail/.test(text)) { score += 30; reasons.push('疑似故障'); }
  if (/慢|卡|性能|超时|slow|timeout|performance/.test(text)) { score += 15; reasons.push('性能相关'); }
  if (/安全|权限|泄露|security|permission/.test(text)) { score += 20; reasons.push('安全相关'); }
  if (/希望|建议|能不能|feature|request/.test(text)) { score += 5; reasons.push('功能诉求'); }
  if (detail.length > 80) { score += 5; reasons.push('描述完整'); }
  if (source) score += 5;
  return { score: Math.min(100, score), reasons };
}

class FeedbackService {
  constructor({ store, tickets }) { this.store = store; this.tickets = tickets; }
  list() {
    return [...this.store.db.feedback].sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  }
  create(input = {}) {
    const title = String(input.title || '').trim();
    if (!title) throw new GateError('反馈标题不能为空', 'TITLE_REQUIRED', 400);
    const detail = String(input.detail || '');
    const source = String(input.source || 'manual');
    const { score, reasons } = scoreFeedback({ title, detail, source });
    const item = {
      id: newId('fb'), title, detail, source, score, scoreReasons: reasons,
      status: 'inbox', ticketId: null, createdAt: new Date().toISOString(),
    };
    this.store.db.feedback.push(item); this.store.save(); return item;
  }
  convert(id) {
    const item = this.store.db.feedback.find((f) => f.id === id);
    if (!item) throw new GateError(`反馈不存在: ${id}`, 'NOT_FOUND', 404);
    if (item.ticketId) throw new GateError('该反馈已转工单', 'ALREADY_CONVERTED', 409);
    const ticket = this.tickets.create({
      title: item.title,
      description: `${item.detail}\n（来源：Outer loop 反馈 ${item.id}，优先级分 ${item.score}）`.trim(),
      acceptanceCriteria: [`反馈问题可被真操作复现并确认修复：${item.title}`],
      role: 'build', assignee: 'Builder',
    });
    item.status = 'converted'; item.ticketId = ticket.id; this.store.save();
    return { feedback: item, ticket };
  }
  summary() {
    const all = this.store.db.feedback;
    return { total: all.length, inbox: all.filter((f) => f.status === 'inbox').length, converted: all.filter((f) => f.status === 'converted').length };
  }
}
module.exports = { FeedbackService, scoreFeedback };
