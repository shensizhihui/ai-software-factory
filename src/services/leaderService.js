'use strict';
const { GateError } = require('../domain/stateMachine');

const ORG_CHART = {
  leader: 'Matcha（领队，只拆活不写代码）',
  roles: [
    { role: 'understand', agent: 'Scout', scope: '架构摸底（how）' },
    { role: 'build', agent: 'Builder', scope: '功能实现（pstack playbooks）' },
    { role: 'verify', agent: 'Prover', scope: '验证证明（Playwright + bombadil）' },
    { role: 'memory', agent: 'Scribe', scope: '规则沉淀（brainmaxxing）' },
  ],
};

const LEADER_PROMPT = [
  '你是软件工厂的领队。先用自己的话复述目标，再画组织图，最后把目标拆成工单。',
  '规则：你不写代码；每张工单必须有可验证的验收标准；一个 Agent 管一摊；',
  '验证工单与开发工单不得派给同一个 Agent。',
  '只输出 JSON：{"tickets":[{"title":"","description":"","acceptanceCriteria":[""],"role":"understand|build|verify|memory","assignee":""}]}',
].join('\n');

/** 本地规则降级拆活：四岗流水线模板（示例骨架，验收标准须人工补全细化） */
function ruleBasedSplitEn(goal) {
  return [
    { title: `Map the code: ${goal}`, description: 'Module map, dependencies, danger zones first (how).', acceptanceCriteria: ['Module map and dependency list produced', 'Blast radius marked'], role: 'understand', assignee: 'Scout' },
    { title: `Build: ${goal}`, description: 'Implement per playbook; obey memory rules; report honestly if stuck.', acceptanceCriteria: [`Goal reproducible by real operation: ${goal}`, 'Related tests pass'], role: 'build', assignee: 'Builder' },
    { title: `Prove: ${goal}`, description: 'Do not trust the builder: verify each criterion with evidence.', acceptanceCriteria: ['Every criterion has a check result', 'Failures have repro steps'], role: 'verify', assignee: 'Prover' },
    { title: `Remember: ${goal}`, description: 'Deposit failures and corrections as rules + lint hints + memory.', acceptanceCriteria: ['New lessons deposited or confirmed none'], role: 'memory', assignee: 'Scribe' },
  ];
}
function ruleBasedSplit(goal) {
  return [
    {
      title: `架构摸底：${goal}`,
      description: '先摸清再动手：模块图、依赖关系、危险区清单（how 岗位）。',
      acceptanceCriteria: ['产出模块图与依赖清单', '标注改动牵动的范围'],
      role: 'understand',
      assignee: 'Scout',
    },
    {
      title: `功能实现：${goal}`,
      description: '按选定 playbook 实现；遵守项目记忆规则；做不完如实上报。',
      acceptanceCriteria: [`目标可被真操作复现：${goal}`, '相关测试全部通过'],
      role: 'build',
      assignee: 'Builder',
    },
    {
      title: `验证证明：${goal}`,
      description: '不信任开发岗自述：按验收标准逐项真操作并留证据（Playwright 录制为下一期）。',
      acceptanceCriteria: ['每条验收标准有对应检查结果', '失败项有复现步骤'],
      role: 'verify',
      assignee: 'Prover',
    },
    {
      title: `规则沉淀：${goal}`,
      description: '把本轮失败与纠正沉淀为规则 + lint 建议 + 记忆条目。',
      acceptanceCriteria: ['新教训已写入记忆规则或确认无新教训'],
      role: 'memory',
      assignee: 'Scribe',
    },
  ];
}

class LeaderService {
  constructor({ tickets, budget, ai }) {
    this.tickets = tickets;
    this.budget = budget;
    this.ai = ai;
  }

  /** 目标 -> 父工单 + 组织图 + 子工单。AI 可用时用模型拆，失败/无 key 降级本地规则。 */
  async splitGoal(goalInput, lang = 'zh') {
    const goal = String(goalInput || '').trim();
    if (!goal) throw new GateError('目标不能为空', 'GOAL_REQUIRED', 400);

    let drafts = null;
    let source = 'local-rules';
    if (this.ai.configured) {
      const text = await this.ai.chat([
        { role: 'system', content: LEADER_PROMPT },
        { role: 'user', content: `目标：${goal}` },
      ]);
      if (text) {
        try {
          const parsed = JSON.parse(text.replace(/^```json?|```$/gm, '').trim());
          if (Array.isArray(parsed.tickets) && parsed.tickets.length) {
            drafts = parsed.tickets;
            source = 'ai';
          }
        } catch {
          drafts = null; // 解析失败降级，不假装成功
        }
      }
    }
    if (!drafts) drafts = lang === 'en' ? ruleBasedSplitEn(goal) : ruleBasedSplit(goal);

    const parent = this.tickets.create({
      title: `目标：${goal}`,
      description: '领队拆活的父工单，子工单全部合并后人工确认关闭。',
      acceptanceCriteria: ['全部子工单进入 Merged'],
      role: 'leader',
      assignee: 'Matcha',
      budgetTokens: 50000,
    });
    this.budget.charge(parent, 'split_goal');

    const tickets = drafts.map((d) =>
      this.tickets.create({ ...d, parentId: parent.id })
    );
    return { goal, source, orgChart: ORG_CHART, parent, tickets };
  }
}

module.exports = { LeaderService, ruleBasedSplit, ORG_CHART };
