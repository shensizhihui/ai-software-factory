'use strict';
const { newId } = require('../repositories/store');

/** 失败原因归一化为去重签名：同一个错误只沉淀一条规则 */
function signatureOf(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[0-9a-f]{6,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

class MemoryService {
  constructor(store) {
    this.store = store;
  }

  list() {
    return [...this.store.db.memoryRules].sort((a, b) => b.hits - a.hits);
  }

  /**
   * 沉淀一条规则。签名已存在则 hits+1 并返回 {rule, created:false}，
   * 表示「同一个错误又犯了」——调用方应据此拦截/提醒。
   */
  deposit({ title, detail, lintHint = '', source = 'manual' }) {
    const signature = signatureOf(title);
    const existing = this.store.db.memoryRules.find((r) => r.signature === signature);
    if (existing) {
      existing.hits += 1;
      existing.updatedAt = new Date().toISOString();
      this.store.save();
      return { rule: existing, created: false };
    }
    const rule = {
      id: newId('rule'),
      signature,
      title,
      detail,
      lintHint,
      source,
      enabled: true,
      hits: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.store.db.memoryRules.push(rule);
    this.store.save();
    return { rule, created: true };
  }
}

module.exports = { MemoryService, signatureOf };
