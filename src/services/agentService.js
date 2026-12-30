'use strict';
/**
 * Agent 配置中心：组织图不再定死在代码里。
 * - 5 条流水线各有一个 Lead 槽位（isLead），槽位固定、不可删除，
 *   但名字/岗位/职责/能力/playbook/权限/沙箱/模型/预算/验证/记忆全部可改；
 * - 成员 agent 可新增、编辑、删除、停用；
 * - 配置持久化在 store.db.agents，总览 Lead 卡、agents 数、抽屉成员、
 *   详情 Working here 全部读这里，改完即同步。
 * 默认配置 = 当前五岗组织（21 个 agent）。
 */
const { GateError } = require('../domain/stateMachine');
const { newId } = require('../repositories/store');
const { TOOL_REGISTRY, SANDBOX_MODES, MEMORY_SCOPES, CAPABILITY_REGISTRY, PLAYBOOK_REGISTRY, ASSEMBLY_ORDER } = require('../domain/capabilityRegistry');

const FACTORIES = ['outer-loop', 'slop-patrol', 'build-loop', 'proof-lab', 'night-shift'];
const FACTORY_NAMES = {
  'outer-loop': 'Outer loop', 'slop-patrol': 'Slop patrol', 'build-loop': 'Build loop',
  'proof-lab': 'Proof lab', 'night-shift': 'Night shift',
};
// 岗位默认装配档案：能力绑定 + playbook + 最小权限 + 沙箱 + 模型参数 + 验证标准 + 记忆范围。
// 这是默认组织逐人定义（规格 §2.5.3），不是自由标签。
const PROFILES = {
  daifuku: { capabilities: ['how', 'noodle'], playbooks: ['feedback-triage'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.3, budgetTokens: 20000, memoryScope: 'factory', verificationCriteria: ['反馈已去重并标注来源', '优先级理由可解释'] },
  ranker: { capabilities: ['how', 'noodle'], playbooks: ['priority-ranking'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.2, budgetTokens: 12000, memoryScope: 'factory', verificationCriteria: ['故障与安全优先', '打分理由逐条记录'] },
  router: { capabilities: ['noodle'], playbooks: ['ticket-routing'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.2, budgetTokens: 12000, memoryScope: 'factory', verificationCriteria: ['工单带可验证验收标准', '同一反馈不重复转单'] },
  crumb: { capabilities: ['brainmaxxing', 'noodle'], playbooks: ['rule-patrol'], permissions: ['read-code', 'run-command'], sandboxMode: 'readonly', temperature: 0.2, budgetTokens: 20000, memoryScope: 'global', verificationCriteria: ['巡检覆盖全部存量工单', '同错规则命中可追溯'] },
  linter: { capabilities: ['noodle', 'brainmaxxing'], playbooks: ['rule-patrol'], permissions: ['read-code', 'run-command'], sandboxMode: 'readonly', temperature: 0.1, budgetTokens: 12000, memoryScope: 'global', verificationCriteria: ['只报告规则命中，不擅自改代码'] },
  scribe: { capabilities: ['brainmaxxing'], playbooks: ['lesson-deposit'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.3, budgetTokens: 12000, memoryScope: 'global', verificationCriteria: ['先查签名去重', '规则+lint建议+记忆三件套齐全'] },
  matcha: { capabilities: ['noodle', 'pstack'], playbooks: ['goal-decomposition'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.2, budgetTokens: 50000, memoryScope: 'global', verificationCriteria: ['先复述目标再画组织图', '每张工单有验收标准', '验证与开发不派同一 Agent', '领队不写代码'] },
  explorer: { capabilities: ['how'], playbooks: ['architecture-reading'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.2, budgetTokens: 30000, memoryScope: 'factory', verificationCriteria: ['模块图/依赖/危险区齐全', '不确定处标注，不编造'] },
  builder: { capabilities: ['pstack'], playbooks: ['feature-build', 'bug-fix'], permissions: ['read-code', 'write-code', 'run-command'], sandboxMode: 'worktree', temperature: 0.3, budgetTokens: 80000, memoryScope: 'factory', verificationCriteria: ['逐项自查验收标准', '提交 Proving 前可复现', '不能自证通过'] },
  'app-tester': { capabilities: ['playwright', 'verification'], playbooks: ['browser-proof'], permissions: ['read-code', 'browser', 'run-command'], sandboxMode: 'container', temperature: 0.2, budgetTokens: 40000, memoryScope: 'factory', verificationCriteria: ['走完真实用户路径', '证据可回放'] },
  reviewer: { capabilities: ['bombadil', 'playwright'], playbooks: ['adversarial-explore'], permissions: ['read-code', 'browser', 'run-command'], sandboxMode: 'container', temperature: 0.6, budgetTokens: 40000, memoryScope: 'factory', verificationCriteria: ['覆盖边界与异常输入', '失败给出复现步骤'] },
  recorder: { capabilities: ['playwright', 'verification'], playbooks: ['evidence-recording'], permissions: ['read-code', 'browser'], sandboxMode: 'container', temperature: 0.1, budgetTokens: 20000, memoryScope: 'factory', verificationCriteria: ['证明与工单一一对应', '证据完整可回放'] },
  gatekeeper: { capabilities: ['verification', 'noodle'], playbooks: ['merge-gate'], permissions: ['read-code', 'merge'], sandboxMode: 'readonly', temperature: 0.1, budgetTokens: 12000, memoryScope: 'global', verificationCriteria: ['最新验证报告 passed', '人的 Needs you 点头已确认', '没证明不放行'] },
  gyoza: { capabilities: ['verification', 'playwright'], playbooks: ['verification-report'], permissions: ['read-code', 'browser', 'run-command'], sandboxMode: 'container', temperature: 0.2, budgetTokens: 40000, memoryScope: 'factory', verificationCriteria: ['逐项核验收标准', '不信任开发自述', '任一失败即 failed'] },
  prover: { capabilities: ['verification', 'playwright'], playbooks: ['verification-report'], permissions: ['read-code', 'browser', 'run-command'], sandboxMode: 'container', temperature: 0.2, budgetTokens: 40000, memoryScope: 'factory', verificationCriteria: ['与开发岗不同 Agent', '报告含复现/证据'] },
  'proof-recorder': { capabilities: ['playwright', 'verification'], playbooks: ['evidence-recording'], permissions: ['read-code', 'browser'], sandboxMode: 'container', temperature: 0.1, budgetTokens: 20000, memoryScope: 'factory', verificationCriteria: ['录制覆盖验证全程'] },
  katsu: { capabilities: ['noodle'], playbooks: ['night-dispatch'], permissions: ['read-code', 'run-command'], sandboxMode: 'container', temperature: 0.2, budgetTokens: 60000, memoryScope: 'global', verificationCriteria: ['夜班预算不超限', '阻塞项晨报明示'] },
  scheduler: { capabilities: ['noodle'], playbooks: ['night-dispatch'], permissions: ['read-code', 'run-command'], sandboxMode: 'container', temperature: 0.1, budgetTokens: 20000, memoryScope: 'factory', verificationCriteria: ['按队列与预算派工'] },
  reporter: { capabilities: ['brainmaxxing', 'noodle'], playbooks: ['morning-report'], permissions: ['read-code'], sandboxMode: 'readonly', temperature: 0.3, budgetTokens: 20000, memoryScope: 'global', verificationCriteria: ['处理了什么/什么等你点头分开写'] },
};
function profileFor(id, factory) {
  if (PROFILES[id]) return structuredClone(PROFILES[id]);
  if (id.startsWith('builder')) return structuredClone(PROFILES.builder);
  // 新增成员最小权限默认：只读绑定本流水线能力，再由用户扩权。
  const byFactory = {
    'outer-loop': PROFILES.ranker, 'slop-patrol': PROFILES.linter,
    'build-loop': PROFILES.explorer, 'proof-lab': PROFILES.prover,
    'night-shift': PROFILES.scheduler,
  };
  return structuredClone(byFactory[factory] || PROFILES.explorer);
}
function agent(id, name, factory, roleZh, roleEn, dutyZh, dutyEn, opts = {}) {
  const profile = profileFor(id, factory);
  return {
    id, name, factory, roleZh, roleEn, dutyZh, dutyEn,
    isLead: !!opts.isLead,
    color: opts.color || '#64748b',
    model: opts.model || '',
    temperature: profile.temperature,
    budgetTokens: profile.budgetTokens,
    capabilities: profile.capabilities,
    playbooks: profile.playbooks,
    permissions: profile.permissions,
    sandboxMode: profile.sandboxMode,
    verificationCriteria: profile.verificationCriteria,
    memoryScope: profile.memoryScope,
    skills: opts.skills || [],
    prompt: opts.prompt || `你是 ${name}，在 ${FACTORY_NAMES[factory]} 流水线负责「${roleZh}」。${dutyZh}。没证明不许合并，同一个错误只许犯一次。`,
    enabled: opts.enabled !== false,
  };
}

const DEFAULT_AGENTS = [
  // Outer loop · Daifuku 领队
  agent('daifuku', 'Daifuku', 'outer-loop', '听用户说话', 'Listens to users',
    '听清用户，先排对优先级', 'Hear users, rank what matters',
    { isLead: true, color: '#3b82f6', skills: ['how', 'feedback-triage'] }),
  agent('ranker', 'Ranker', 'outer-loop', '打分排序', 'Scoring',
    '给反馈打分排序，故障与安全优先', 'Score and rank feedback, faults and security first',
    { color: '#f97316', skills: ['feedback-triage'] }),
  agent('router', 'Router', 'outer-loop', '转工单', 'Routing tickets',
    '把高优先级反馈转成带验收标准的工单', 'Turn top feedback into tickets with acceptance criteria',
    { color: '#22c55e', skills: ['noodle'] }),
  // Slop patrol · Crumb 领队
  agent('crumb', 'Crumb', 'slop-patrol', '拔草清垃圾', 'Pulls the weeds',
    '同一个错误只许犯一次', 'Same mistake only once',
    { isLead: true, color: '#f97316', skills: ['brainmaxxing', 'lint'] }),
  agent('linter', 'Linter', 'slop-patrol', '查规则', 'Checking rules',
    '用 lint 规则巡检存量工单与代码', 'Patrol stock tickets and code with lint rules',
    { color: '#22c55e', skills: ['lint'] }),
  agent('scribe', 'Scribe', 'slop-patrol', '沉淀教训', 'Depositing lessons',
    '把失败根因写成规则沉淀进 Memory', 'Deposit failure root causes as rules into Memory',
    { color: '#a855f7', skills: ['brainmaxxing'] }),
  // Build loop · Matcha 领队（九成员）
  agent('matcha', 'Matcha', 'build-loop', '领队，不写代码', 'Leads, writes no code',
    '每张工单都带视频证明', 'Every PR comes with a video proof',
    { isLead: true, color: '#22c55e', skills: ['pstack', 'noodle'],
      prompt: '你是 Matcha，软件工厂领队。只拆活、派活、收活，不写代码：先复述目标，再画组织图，把目标拆成四岗工单并写清验收标准。' }),
  agent('explorer', 'Explorer', 'build-loop', '读代码', 'Reading the code',
    '改代码前先讲清架构', 'Explain the architecture before edits',
    { color: '#eab308', skills: ['how'] }),
  agent('builder-1', 'Builder 1', 'build-loop', '写修复', 'Writing the fix',
    '按 playbook 实现功能并自测', 'Implement per playbook and self-test',
    { color: '#a855f7', skills: ['pstack'] }),
  agent('builder-2', 'Builder 2', 'build-loop', '写修复', 'Writing the fix',
    '按 playbook 实现功能并自测', 'Implement per playbook and self-test',
    { color: '#06b6d4', skills: ['pstack'] }),
  agent('builder-3', 'Builder 3', 'build-loop', '写修复', 'Writing the fix',
    '按 playbook 实现功能并自测', 'Implement per playbook and self-test',
    { color: '#ec4899', skills: ['pstack'] }),
  agent('app-tester', 'App tester', 'build-loop', '真操作', 'Clicking through it',
    '真操作应用走完用户路径', 'Click through the real app end to end',
    { color: '#f43f5e', skills: ['playwright'] }),
  agent('reviewer', 'Reviewer', 'build-loop', '试图搞坏它', 'Trying to break it',
    '专找边界与异常，想办法搞坏它', 'Hunt edge cases and try to break it',
    { color: '#3b82f6', skills: ['bombadil'] }),
  agent('recorder', 'Recorder', 'build-loop', '保存证明', 'Saving the clip',
    '保存验证录像与证据', 'Save proof clips and evidence',
    { color: '#f97316', skills: ['playwright'] }),
  agent('gatekeeper', 'Gatekeeper', 'build-loop', '等你点头', 'Wait for your yes',
    '守门禁：没证明不放行，等用户点头', 'Guard the gate: no proof, no pass; wait for the yes',
    { color: '#22c55e', skills: ['verification-skill'] }),
  // Proof lab · Gyoza 领队
  agent('gyoza', 'Gyoza', 'proof-lab', '只要证明', 'Asks for proof',
    '没证明，不许合并', 'No proof, no merge',
    { isLead: true, color: '#eab308', skills: ['verification-skill', 'playwright'] }),
  agent('prover', 'Prover', 'proof-lab', '逐项验证', 'Verifying',
    '逐项验证验收标准并出报告', 'Verify each acceptance criterion and report',
    { color: '#a855f7', skills: ['verification-skill'] }),
  agent('proof-recorder', 'Recorder', 'proof-lab', '录制证据', 'Recording evidence',
    '录制验证过程作为证据', 'Record the verification as evidence',
    { color: '#06b6d4', skills: ['playwright'] }),
  // Night shift · Katsu 领队
  agent('katsu', 'Katsu', 'night-shift', '夜里干活', 'Works at night',
    '睡醒时，PR 已落地', 'Wake up to landed PRs',
    { isLead: true, color: '#a855f7', skills: ['noodle'] }),
  agent('scheduler', 'Scheduler', 'night-shift', '调度派工', 'Dispatching',
    '夜里按队列与预算调度派工', 'Dispatch the night queue within budget',
    { color: '#3b82f6', skills: ['noodle'] }),
  agent('reporter', 'Reporter', 'night-shift', '写晨报', 'Writing the report',
    '天亮前写好晨报：处理了什么、什么等你点头', 'Write the morning report before dawn',
    { color: '#06b6d4', skills: ['brainmaxxing'] }),
];

const EDITABLE = ['name', 'roleZh', 'roleEn', 'dutyZh', 'dutyEn', 'factory', 'model',
  'temperature', 'budgetTokens', 'capabilities', 'playbooks', 'permissions',
  'sandboxMode', 'verificationCriteria', 'memoryScope',
  'skills', 'prompt', 'enabled', 'color'];

function asList(v) {
  if (Array.isArray(v)) return v.map((s) => String(s).trim()).filter(Boolean);
  return String(v == null ? '' : v).split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
}
function uniq(list) { return [...new Set(list)]; }

class AgentService {
  constructor(store) {
    this.store = store;
    if (!Array.isArray(store.db.agents)) {
      store.db.agents = structuredClone(DEFAULT_AGENTS);
    } else {
      // 旧形状迁移：缺失项目级字段按岗位档案补齐，不覆盖用户已改值。
      let changed = false;
      for (const a of store.db.agents) {
        const profile = profileFor(a.id, a.factory);
        const legacyCaps = asList(a.skills).map((s) => (s === 'verification-skill' ? 'verification' : s))
          .filter((s) => CAPABILITY_REGISTRY[s]);
        const fill = (key, value) => { if (a[key] === undefined) { a[key] = value; changed = true; } };
        fill('temperature', profile.temperature);
        fill('budgetTokens', profile.budgetTokens);
        fill('capabilities', legacyCaps.length ? uniq(legacyCaps) : profile.capabilities);
        fill('playbooks', profile.playbooks.filter((p) =>
          PLAYBOOK_REGISTRY[p].capabilityIds.some((c) => a.capabilities.includes(c))));
        fill('permissions', profile.permissions);
        fill('sandboxMode', profile.sandboxMode);
        fill('verificationCriteria', profile.verificationCriteria);
        fill('memoryScope', profile.memoryScope);
        if (!Array.isArray(a.skills)) { a.skills = []; changed = true; }
      }
      if (changed && store.save) store.save();
    }
  }
  rawList() { return this.store.db.agents; }
  list() { return this.rawList().map((a) => this.enrich(a)); }
  enrich(a) { return { ...structuredClone(a), runtimePlan: this.runtimePlan(a) }; }
  rawGet(id) {
    const a = this.rawList().find((x) => x.id === id);
    if (!a) throw new GateError(`Agent 不存在: ${id}`, 'AGENT_NOT_FOUND', 404);
    return a;
  }
  get(id) { return this.enrich(this.rawGet(id)); }
  leads() {
    return FACTORIES.map((f) => this.list().find((a) => a.isLead && a.factory === f)).filter(Boolean);
  }
  membersOf(factory, { enabledOnly = true } = {}) {
    return this.list().filter((a) => a.factory === factory && (!enabledOnly || a.enabled));
  }
  validateFactory(factory) {
    if (!FACTORIES.includes(factory)) throw new GateError(`流水线不存在: ${factory}`, 'BAD_FACTORY', 400);
  }
  // 运行时装配（规格 §2.5.4 固定顺序）：派生值，不落库。
  runtimePlan(a) {
    const capabilities = (a.capabilities || []).filter((c) => CAPABILITY_REGISTRY[c])
      .map((c) => ({ ...CAPABILITY_REGISTRY[c] }));
    const playbooks = (a.playbooks || []).filter((p) => PLAYBOOK_REGISTRY[p])
      .map((p) => ({ ...PLAYBOOK_REGISTRY[p] }));
    const granted = uniq(a.permissions || []);
    const provided = uniq(capabilities.flatMap((c) => c.tools));
    const blockedTools = [];
    let effective = [];
    for (const tool of granted) {
      if (!provided.includes(tool) && tool !== 'merge') {
        blockedTools.push({ tool, reason: 'no-capability', reasonZh: '已绑定能力不提供此工具', reasonEn: 'No bound capability provides this tool' });
      } else effective.push(tool);
    }
    const sandbox = SANDBOX_MODES[a.sandboxMode] || SANDBOX_MODES.readonly;
    effective = effective.filter((tool) => {
      if (tool !== 'merge' && sandbox.blockedTools.includes(tool)) {
        blockedTools.push({ tool, reason: 'sandbox-clamp', reasonZh: `${sandbox.labelZh}沙箱钳制此工具`, reasonEn: `${sandbox.labelEn} sandbox clamps this tool` });
        return false;
      }
      return true;
    });
    const conditionalTools = [];
    // 职责分离：领队不写代码；写者不合并；merge 仅 Gatekeeper 且需人点头+证明通过。
    if (a.id === 'matcha' && effective.includes('write-code')) {
      effective = effective.filter((t) => t !== 'write-code');
      blockedTools.push({ tool: 'write-code', reason: 'lead-no-code', reasonZh: '领队只拆活派活，不写代码', reasonEn: 'Lead splits work, writes no code' });
    }
    if (effective.includes('merge') || granted.includes('merge')) {
      effective = effective.filter((t) => t !== 'merge');
      if (a.id === 'gatekeeper' && a.enabled) {
        conditionalTools.push({ tool: 'merge', condition: 'human-yes-and-passed-proof',
          conditionZh: '人的 Needs you 点头 + 最新验证 passed 后才可合并',
          conditionEn: 'Only after human yes and latest passed proof' });
      } else if (granted.includes('merge') && !blockedTools.some((b) => b.tool === 'merge')) {
        blockedTools.push({ tool: 'merge', reason: 'separation-of-duties',
          reasonZh: '合并仅 Gatekeeper 条件执行，写者不能自批自合并',
          reasonEn: 'Merge is Gatekeeper-only conditional; writers cannot self-approve' });
      }
    }
    if (!a.enabled) {
      for (const tool of effective) {
        blockedTools.push({ tool, reason: 'disabled', reasonZh: 'Agent 已停用', reasonEn: 'Agent disabled' });
      }
      effective = [];
      conditionalTools.length = 0;
    }
    const warnings = capabilities
      .filter((c) => c.runtimeStatus !== 'local-logic')
      .map((c) => ({ capability: c.id, runtimeStatus: c.runtimeStatus, boundaryZh: c.boundaryZh, boundaryEn: c.boundaryEn }));
    if (a.sandboxMode !== 'readonly') {
      warnings.push({ capability: 'sandbox', runtimeStatus: 'simulated',
        boundaryZh: 'worktree/容器为目标隔离计划；当前 Computers 为本地模拟，未创建真实沙箱',
        boundaryEn: 'Worktree/container is a target plan; Computers is locally simulated, no real sandbox yet' });
    }
    return {
      assemblyOrder: [...ASSEMBLY_ORDER],
      capabilities, playbooks,
      grantedTools: granted, providedTools: provided,
      effectiveTools: effective, conditionalTools, blockedTools,
      sandboxMode: a.sandboxMode,
      model: a.model || '', temperature: a.temperature, budgetTokens: a.budgetTokens,
      verificationCriteria: [...(a.verificationCriteria || [])],
      memoryScope: a.memoryScope,
      memoryInjection: MEMORY_SCOPES[a.memoryScope] || MEMORY_SCOPES.factory,
      promptPreview: [a.prompt,
        `能力: ${(a.capabilities || []).join(', ') || '无'}`,
        `Playbook: ${(a.playbooks || []).join(', ') || '无'}`,
        `有效工具: ${effective.join(', ') || '无'}`,
        `验证标准: ${(a.verificationCriteria || []).join('；') || '无'}`,
        `记忆范围: ${a.memoryScope}`].join('\n'),
      warnings,
      runtimeConnected: capabilities.length > 0 && capabilities.every((c) => c.runtimeStatus === 'local-logic'),
    };
  }
  cleanPatch(body, current) {
    const patch = {};
    for (const k of EDITABLE) if (body[k] !== undefined) patch[k] = body[k];
    if (patch.name !== undefined) {
      patch.name = String(patch.name).trim();
      if (!patch.name) throw new GateError('Agent 名字不能为空', 'NAME_REQUIRED', 400);
    }
    if (patch.factory !== undefined) this.validateFactory(patch.factory);
    if (patch.skills !== undefined) patch.skills = uniq(asList(patch.skills));
    if (patch.capabilities !== undefined) {
      patch.capabilities = uniq(asList(patch.capabilities)
        .map((c) => (c === 'verification-skill' ? 'verification' : c)));
      for (const c of patch.capabilities) {
        if (!CAPABILITY_REGISTRY[c]) throw new GateError(`能力不存在: ${c}`, 'BAD_CAPABILITY', 400);
      }
    }
    if (patch.playbooks !== undefined) {
      patch.playbooks = uniq(asList(patch.playbooks));
      for (const p of patch.playbooks) {
        if (!PLAYBOOK_REGISTRY[p]) throw new GateError(`Playbook 不存在: ${p}`, 'BAD_PLAYBOOK', 400);
      }
    }
    if (patch.permissions !== undefined) {
      patch.permissions = uniq(asList(patch.permissions));
      for (const t of patch.permissions) {
        if (!TOOL_REGISTRY[t]) throw new GateError(`工具权限不存在: ${t}`, 'BAD_PERMISSION', 400);
      }
    }
    if (patch.sandboxMode !== undefined && !SANDBOX_MODES[patch.sandboxMode]) {
      throw new GateError(`沙箱模式不存在: ${patch.sandboxMode}`, 'BAD_SANDBOX_MODE', 400);
    }
    if (patch.memoryScope !== undefined && !MEMORY_SCOPES[patch.memoryScope]) {
      throw new GateError(`记忆范围不存在: ${patch.memoryScope}`, 'BAD_MEMORY_SCOPE', 400);
    }
    if (patch.temperature !== undefined) {
      patch.temperature = Number(patch.temperature);
      if (!Number.isFinite(patch.temperature) || patch.temperature < 0 || patch.temperature > 2) {
        throw new GateError('温度须在 0–2 之间', 'BAD_TEMPERATURE', 400);
      }
    }
    if (patch.budgetTokens !== undefined) {
      patch.budgetTokens = Number(patch.budgetTokens);
      if (!Number.isInteger(patch.budgetTokens) || patch.budgetTokens <= 0) {
        throw new GateError('预算上限须为正整数 tokens', 'BAD_BUDGET', 400);
      }
    }
    if (patch.verificationCriteria !== undefined) {
      patch.verificationCriteria = asList(patch.verificationCriteria);
    }
    // playbook 与能力兼容性按合并后配置校验（只改其一也要成立）。
    const mergedCaps = patch.capabilities || (current && current.capabilities) || [];
    const mergedPlaybooks = patch.playbooks || (current && current.playbooks) || [];
    for (const p of mergedPlaybooks) {
      if (!PLAYBOOK_REGISTRY[p].capabilityIds.some((c) => mergedCaps.includes(c))) {
        throw new GateError(`Playbook ${p} 需要先绑定能力 ${PLAYBOOK_REGISTRY[p].capabilityIds.join('/')}`,
          'PLAYBOOK_CAPABILITY_MISMATCH', 400);
      }
    }
    if (patch.enabled !== undefined) patch.enabled = !!patch.enabled;
    for (const k of ['roleZh', 'roleEn', 'dutyZh', 'dutyEn', 'model', 'prompt', 'color']) {
      if (patch[k] !== undefined) patch[k] = String(patch[k]);
    }
    return patch;
  }
  create(body = {}) {
    const factory = body.factory || 'build-loop';
    this.validateFactory(factory);
    const name = String(body.name || '').trim();
    if (!name) throw new GateError('Agent 名字不能为空', 'NAME_REQUIRED', 400);
    const a = agent(newId('agent'), name, factory,
      body.roleZh || '新成员', body.roleEn || 'New member',
      body.dutyZh || '', body.dutyEn || '',
      { color: body.color || '#64748b', model: body.model || '', skills: [], prompt: body.prompt || '' });
    Object.assign(a, this.cleanPatch(body, a), { id: a.id, isLead: false });
    this.rawList().push(a);
    this.store.save();
    return this.enrich(a);
  }
  update(id, body = {}) {
    const a = this.rawGet(id);
    const patch = this.cleanPatch(body, a);
    if (a.isLead && patch.factory && patch.factory !== a.factory) {
      throw new GateError('Lead 槽位固定在所属流水线，不能移走', 'LEAD_FACTORY_FIXED', 409);
    }
    Object.assign(a, patch);
    this.store.save();
    return this.enrich(a);
  }
  remove(id) {
    const a = this.rawGet(id);
    if (a.isLead) throw new GateError('Lead 是流水线固定槽位，不能删除（可改名或停用）', 'LEAD_NOT_DELETABLE', 409);
    this.store.db.agents = this.rawList().filter((x) => x.id !== id);
    this.store.save();
    return true;
  }
  reset() {
    this.store.db.agents = structuredClone(DEFAULT_AGENTS);
    this.store.save();
    return this.list();
  }
  registry() {
    return {
      capabilities: Object.values(CAPABILITY_REGISTRY),
      playbooks: Object.values(PLAYBOOK_REGISTRY),
      tools: Object.values(TOOL_REGISTRY),
      sandboxModes: Object.values(SANDBOX_MODES),
      memoryScopes: Object.values(MEMORY_SCOPES),
      assemblyOrder: [...ASSEMBLY_ORDER],
    };
  }
}

module.exports = { AgentService, DEFAULT_AGENTS, FACTORIES, FACTORY_NAMES, PROFILES };
