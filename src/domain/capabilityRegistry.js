'use strict';
/**
 * 能力注册表：7 个参考项目能力的唯一事实源（规格 docs/spec.md §2.5）。
 * 前端选项、后端校验、默认组织、runtimePlan 装配都读这里。
 * runtimeStatus 明示边界：local-logic 本仓等价逻辑在跑；
 * configured-only 只绑定未挂载；simulated 本地模拟；not-connected 未接。
 */
const TOOL_REGISTRY = {
  'read-code': { id: 'read-code', labelZh: '读代码', labelEn: 'Read code' },
  'write-code': { id: 'write-code', labelZh: '写代码', labelEn: 'Write code' },
  'run-command': { id: 'run-command', labelZh: '跑命令', labelEn: 'Run commands' },
  browser: { id: 'browser', labelZh: '浏览器', labelEn: 'Browser' },
  merge: { id: 'merge', labelZh: '合并', labelEn: 'Merge' },
};
const SANDBOX_MODES = {
  readonly: { id: 'readonly', labelZh: '只读', labelEn: 'Read-only', blockedTools: ['write-code', 'browser', 'merge'] },
  worktree: { id: 'worktree', labelZh: '独立 worktree', labelEn: 'Worktree', blockedTools: ['merge'] },
  container: { id: 'container', labelZh: '容器隔离', labelEn: 'Container', blockedTools: ['merge'] },
};
const MEMORY_SCOPES = {
  none: { id: 'none', labelZh: '不注入记忆', labelEn: 'No memory' },
  session: { id: 'session', labelZh: '仅本次会话', labelEn: 'Session only' },
  factory: { id: 'factory', labelZh: '本流水线记忆', labelEn: 'Factory memory' },
  global: { id: 'global', labelZh: '全厂规则记忆', labelEn: 'Global factory memory' },
};
const CAPABILITY_REGISTRY = {
  noodle: {
    id: 'noodle', project: 'poteto/noodle', layerZh: '编排层', layerEn: 'Orchestration',
    descZh: '拆活、派活、队列与状态机编排', descEn: 'Split, dispatch, queue and state-machine orchestration',
    tools: ['read-code', 'run-command'], sandboxModes: ['readonly', 'container'],
    runtimeStatus: 'local-logic',
    boundaryZh: '本仓队列/状态机/拆活逻辑在跑；外部 noodle 运行时未接',
    boundaryEn: 'Local queue/state-machine logic runs; external noodle runtime not connected',
  },
  pstack: {
    id: 'pstack', project: 'cursor/plugins pstack', layerZh: '技能/playbook 层', layerEn: 'Skills / playbooks',
    descZh: '按 playbook 实现与自查', descEn: 'Implement and self-check per playbook',
    tools: ['read-code', 'write-code', 'run-command'], sandboxModes: ['worktree', 'container'],
    runtimeStatus: 'configured-only',
    boundaryZh: 'playbook 选择与提示词已绑定；pstack 技能包未挂载执行',
    boundaryEn: 'Playbooks and prompt bound; pstack skill pack not mounted',
  },
  how: {
    id: 'how', project: 'poteto/how', layerZh: '理解层', layerEn: 'Understanding',
    descZh: '改代码前讲清架构、依赖与危险区', descEn: 'Explain architecture, dependencies and danger zones before edits',
    tools: ['read-code'], sandboxModes: ['readonly', 'worktree'],
    runtimeStatus: 'configured-only',
    boundaryZh: '理解岗职责与模板已绑定；代码库摸底运行时未接',
    boundaryEn: 'Understanding role bound; codebase exploration runtime not connected',
  },
  verification: {
    id: 'verification', project: 'poteto/verification-skill-example', layerZh: '验证模板层', layerEn: 'Verification template',
    descZh: '验收标准、功能地图与证明门禁', descEn: 'Acceptance criteria, app map and proof gate',
    tools: ['read-code', 'browser'], sandboxModes: ['readonly', 'container'],
    runtimeStatus: 'local-logic',
    boundaryZh: '本仓门禁/验证报告在跑；外部验证模板未挂载',
    boundaryEn: 'Local gate and reports run; external template not mounted',
  },
  playwright: {
    id: 'playwright', project: 'microsoft/playwright', layerZh: '真操作层', layerEn: 'Real operation',
    descZh: '真操作应用、走用户路径、录证据', descEn: 'Operate the real app, walk user paths, record evidence',
    tools: ['browser', 'run-command'], sandboxModes: ['worktree', 'container'],
    runtimeStatus: 'simulated',
    boundaryZh: '证明窗与报告为本地模拟；真浏览器 runner 与录像未接',
    boundaryEn: 'Proof window/report simulated locally; real browser runner not connected',
  },
  bombadil: {
    id: 'bombadil', project: 'antithesishq/bombadil', layerZh: '对抗探索层', layerEn: 'Adversarial exploration',
    descZh: '属性探索、随机搞坏、找边界异常', descEn: 'Property exploration and adversarial edge-case hunting',
    tools: ['browser', 'run-command'], sandboxModes: ['container'],
    runtimeStatus: 'not-connected',
    boundaryZh: '只绑定对抗职责与装配计划；bombadil 探索运行时未接',
    boundaryEn: 'Adversarial role bound only; bombadil runtime not connected',
  },
  brainmaxxing: {
    id: 'brainmaxxing', project: 'poteto/brainmaxxing', layerZh: '记忆层', layerEn: 'Memory',
    descZh: '失败根因沉淀为规则与长期记忆', descEn: 'Deposit failure root causes as rules and long-term memory',
    tools: ['read-code'], sandboxModes: ['readonly', 'worktree', 'container'],
    runtimeStatus: 'local-logic',
    boundaryZh: '本仓规则沉淀/去重在跑；外部记忆运行时未接',
    boundaryEn: 'Local rule deposit/dedup runs; external memory runtime not connected',
  },
};
const PLAYBOOK_REGISTRY = {
  'feedback-triage': { id: 'feedback-triage', labelZh: '反馈分诊', labelEn: 'Feedback triage', capabilityIds: ['how', 'noodle'] },
  'priority-ranking': { id: 'priority-ranking', labelZh: '优先级打分', labelEn: 'Priority ranking', capabilityIds: ['how', 'noodle'] },
  'ticket-routing': { id: 'ticket-routing', labelZh: '反馈转工单', labelEn: 'Ticket routing', capabilityIds: ['noodle'] },
  'rule-patrol': { id: 'rule-patrol', labelZh: '规则巡检', labelEn: 'Rule patrol', capabilityIds: ['brainmaxxing', 'noodle'] },
  'lesson-deposit': { id: 'lesson-deposit', labelZh: '教训沉淀', labelEn: 'Lesson deposit', capabilityIds: ['brainmaxxing'] },
  'goal-decomposition': { id: 'goal-decomposition', labelZh: '目标拆解派活', labelEn: 'Goal decomposition', capabilityIds: ['noodle', 'pstack'] },
  'architecture-reading': { id: 'architecture-reading', labelZh: '架构摸底', labelEn: 'Architecture reading', capabilityIds: ['how'] },
  'feature-build': { id: 'feature-build', labelZh: '功能实现', labelEn: 'Feature build', capabilityIds: ['pstack'] },
  'bug-fix': { id: 'bug-fix', labelZh: '缺陷修复', labelEn: 'Bug fix', capabilityIds: ['pstack'] },
  'browser-proof': { id: 'browser-proof', labelZh: '浏览器真操作证明', labelEn: 'Browser proof', capabilityIds: ['playwright', 'verification'] },
  'adversarial-explore': { id: 'adversarial-explore', labelZh: '对抗探索搞坏它', labelEn: 'Adversarial exploration', capabilityIds: ['bombadil', 'playwright'] },
  'evidence-recording': { id: 'evidence-recording', labelZh: '证据录制保存', labelEn: 'Evidence recording', capabilityIds: ['playwright', 'verification'] },
  'merge-gate': { id: 'merge-gate', labelZh: '合并门禁守门', labelEn: 'Merge gate', capabilityIds: ['verification', 'noodle'] },
  'verification-report': { id: 'verification-report', labelZh: '逐项验证出报告', labelEn: 'Verification report', capabilityIds: ['verification', 'playwright'] },
  'night-dispatch': { id: 'night-dispatch', labelZh: '夜班调度派工', labelEn: 'Night dispatch', capabilityIds: ['noodle'] },
  'morning-report': { id: 'morning-report', labelZh: '晨报汇总', labelEn: 'Morning report', capabilityIds: ['brainmaxxing', 'noodle'] },
};
const ASSEMBLY_ORDER = [
  'identity-slot', 'capability-binding', 'playbook-assembly', 'tool-intersection',
  'sandbox-clamp', 'separation-of-duties', 'model-budget', 'verification-gate',
  'memory-injection', 'prompt-assembly', 'adapter-resolution',
];
module.exports = {
  TOOL_REGISTRY, SANDBOX_MODES, MEMORY_SCOPES,
  CAPABILITY_REGISTRY, PLAYBOOK_REGISTRY, ASSEMBLY_ORDER,
};
