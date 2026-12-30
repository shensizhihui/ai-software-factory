'use strict';
/**
 * Computers 四窗 = 沙箱会话的真实内容呈现。
 * Adapter 接口（接真实沙箱时实现同一形状并替换）：
 *   listSessions() -> [{id, agent, kind: chat|code|proof|metrics, status, ticketId,
 *                       startedAt, title, lines[], code?, media?, simulated}]
 * 当前 LocalSimulatedSandboxAdapter 基于真实工单/验证/预算数据生成同形状内容，
 * 并明示 simulated=true，不冒充真实执行。真实版替换点：
 *   chat    -> agent 会话消息流
 *   code    -> worktree 文件 / diff
 *   proof   -> Playwright 录制视频与截图 URL
 *   metrics -> 合并统计（此窗本就是真实数据）
 */
class LocalSimulatedSandboxAdapter {
  constructor(store) { this.store = store; this.simulated = true; }
  listSessions() {
    const db = this.store.db;
    const active = db.tickets.filter((t) => ['building', 'proving'].includes(t.status));
    const focus = active[0] || db.tickets[db.tickets.length - 1] || null;
    const lastVer = db.verifications[db.verifications.length - 1] || null;
    const now = new Date().toISOString();
    return [
      {
        id: 'sbx_chat', agent: 'App tester', kind: 'chat', simulated: true,
        status: active.length ? 'running' : 'idle', ticketId: focus ? focus.id : null, startedAt: now,
        title: 'Factory app',
        lines: focus
          ? [`Show me the proof for: ${focus.title}`, lastVer ? `Here it is: ${lastVer.verdict} (${lastVer.checks.length} checks)` : 'No proof yet — still building', 'Ship it only after a yes']
          : ['No tickets yet', 'Create a goal to start the factory'],
      },
      {
        id: 'sbx_code', agent: 'Builder', kind: 'code', simulated: true,
        status: active.length ? 'running' : 'idle', ticketId: focus ? focus.id : null, startedAt: now,
        title: focus ? `${focus.id}.acceptance.md` : 'README.md',
        lines: focus ? focus.acceptanceCriteria.map((c) => `- [ ] ${c}`) : ['// acceptance criteria will appear here'],
        code: focus ? focus.acceptanceCriteria.map((c) => `- [ ] ${c}`).join('\n') : '',
      },
      {
        id: 'sbx_proof', agent: 'Recorder', kind: 'proof', simulated: true,
        status: lastVer ? 'idle' : 'idle', ticketId: lastVer ? lastVer.ticketId : null, startedAt: now,
        title: 'proof.mp4',
        lines: lastVer ? lastVer.checks.map((c) => `${c.passed ? '✓' : '✗'} ${c.name}`) : ['No proof recorded yet'],
        media: lastVer ? { type: 'report', verdict: lastVer.verdict, evidence: lastVer.evidence } : null,
      },
      {
        id: 'sbx_metrics', agent: 'Matcha', kind: 'metrics', simulated: false,
        status: 'running', ticketId: null, startedAt: now, title: 'Merged by month',
        lines: [`Merged total: ${db.tickets.filter((t) => t.status === 'merged').length}`],
      },
    ];
  }
}
class SandboxService {
  constructor(adapter) { this.adapter = adapter; }
  listSessions() { return { simulated: this.adapter.simulated, sessions: this.adapter.listSessions() }; }
}
module.exports = { SandboxService, LocalSimulatedSandboxAdapter };
