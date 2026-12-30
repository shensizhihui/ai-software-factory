'use strict';
/**
 * 五列看板状态机 + 门禁（纯函数层，不依赖存储与 HTTP）。
 * 核心规则：没证明不许合并。
 *  G1 proving -> needs_you 必须有最近一次验证报告且 verdict=passed
 *  G2 needs_you -> merged   必须最近一次验证报告仍为 passed
 */

const STATUSES = ['planned', 'building', 'proving', 'needs_you', 'merged'];

const LABELS = {
  planned: 'Planned',
  building: 'Building',
  proving: 'Proving',
  needs_you: 'Needs you',
  merged: 'Merged',
};

const TRANSITIONS = {
  planned: ['building'],
  building: ['proving'],
  proving: ['needs_you', 'building'],
  needs_you: ['merged', 'building'],
  merged: [],
};

class GateError extends Error {
  constructor(message, code, status = 409) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * 校验一次流转是否合法。
 * @param {object} ticket 工单（需含 status）
 * @param {string} to 目标状态
 * @param {object|null} lastVerification 最近一次验证报告（或 null）
 * @returns {true} 合法时返回 true，非法抛 GateError
 */
function assertTransition(ticket, to, lastVerification) {
  if (!STATUSES.includes(to)) {
    throw new GateError(`未知状态: ${to}`, 'UNKNOWN_STATUS', 400);
  }
  const allowed = TRANSITIONS[ticket.status] || [];
  if (!allowed.includes(to)) {
    throw new GateError(
      `非法流转: ${LABELS[ticket.status]} -> ${LABELS[to]}`,
      'INVALID_TRANSITION'
    );
  }
  const needsProof =
    (ticket.status === 'proving' && to === 'needs_you') ||
    (ticket.status === 'needs_you' && to === 'merged');
  if (needsProof && (!lastVerification || lastVerification.verdict !== 'passed')) {
    throw new GateError(
      '门禁拦截：没有通过的验证报告，不许进入 Needs you / Merged（没证明不许合并）',
      'GATE_VERIFICATION_REQUIRED'
    );
  }
  return true;
}

module.exports = { STATUSES, LABELS, TRANSITIONS, GateError, assertTransition };
