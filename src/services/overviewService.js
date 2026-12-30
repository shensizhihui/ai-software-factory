'use strict';
/** Factory map 总览聚合：第一眼回答「几件事等你 · 其余在跑」。全部真实数据。 */
const LEAD_BOTS = [
  { id: 'daifuku', name: 'Daifuku', color: '#3b82f6', dutyZh: '听用户说话', dutyEn: 'Listens to users', factory: 'outer-loop' },
  { id: 'crumb', name: 'Crumb', color: '#f97316', dutyZh: '拔草清垃圾', dutyEn: 'Pulls the weeds', factory: 'slop-patrol' },
  { id: 'matcha', name: 'Matcha', color: '#22c55e', dutyZh: '领队，不写代码', dutyEn: 'Leads, writes no code', factory: 'build-loop' },
  { id: 'gyoza', name: 'Gyoza', color: '#eab308', dutyZh: '只要证明', dutyEn: 'Asks for proof', factory: 'proof-lab' },
  { id: 'katsu', name: 'Katsu', color: '#a855f7', dutyZh: '夜里干活', dutyEn: 'Works at night', factory: 'night-shift' },
];
const REPOS = [
  { name: 'poteto/how', url: 'https://github.com/poteto/how', dutyZh: '改代码前先讲清', dutyEn: 'Explain code before edits' },
  { name: 'poteto/brainmaxxing', url: 'https://github.com/poteto/brainmaxxing', dutyZh: '教训沉淀得住', dutyEn: 'Lessons that stick' },
  { name: 'cursor/plugins', url: 'https://github.com/cursor/plugins/tree/main/pstack', dutyZh: 'pstack 全部技能', dutyEn: 'pstack, all her skills' },
  { name: 'verification-skill', url: 'https://github.com/poteto/verification-skill-example', dutyZh: '整个应用的功能地图', dutyEn: 'A map of the whole app' },
  { name: 'poteto/noodle', url: 'https://github.com/poteto/noodle', dutyZh: '终端里编排 Agent', dutyEn: 'Agents from a terminal' },
];

function monthKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }

class OverviewService {
  constructor({ store, feedback, patrol, proof, night, budget, agents }) {
    Object.assign(this, { store, feedback, patrol, proof, night, budget, agents });
  }
  overview() {
    const db = this.store.db;
    const tickets = db.tickets;
    const needsYou = tickets.filter((t) => t.status === 'needs_you').length;
    const working = tickets.filter((t) => ['building', 'proving'].includes(t.status)).length;
    const now = new Date();
    const months = [];
    for (let i = 4; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: monthKey(d), label: d.toLocaleString('en', { month: 'short' }), merged: 0 });
    }
    for (const t of tickets) {
      if (t.status !== 'merged') continue;
      const at = t.mergedAt || t.updatedAt;
      const m = months.find((x) => x.key === monthKey(new Date(at)));
      if (m) m.merged += 1;
    }
    const thisMonth = months[4].merged;
    const lastMonth = months[3].merged;
    const proof = this.proof.stats();
    const leadName = (factory, fallback) => {
      const lead = this.agents && this.agents.leads().find((a) => a.factory === factory);
      return lead ? lead.name : fallback;
    };
    const factories = [
      { id: 'outer-loop', name: 'Outer loop', lead: leadName('outer-loop', 'Daifuku'), working: this.feedback.summary().inbox, needYou: 0, output: this.feedback.summary().converted, outputLabel: 'converted' },
      { id: 'slop-patrol', name: 'Slop patrol', lead: leadName('slop-patrol', 'Crumb'), working: this.patrol.summary().activeRules, needYou: 0, output: this.patrol.summary().totalRules, outputLabel: 'rules' },
      { id: 'build-loop', name: 'Build loop', lead: leadName('build-loop', 'Matcha'), working, needYou: needsYou, output: tickets.filter((t) => t.status === 'merged').length, outputLabel: 'merged' },
      { id: 'proof-lab', name: 'Proof lab', lead: leadName('proof-lab', 'Gyoza'), working: proof.provingTickets, needYou: needsYou, output: proof.passed, outputLabel: 'proofs passed' },
      { id: 'night-shift', name: 'Night shift', lead: leadName('night-shift', 'Katsu'), working: this.night.summary().queued, needYou: 0, output: db.nightReports.length, outputLabel: 'morning reports', enabled: this.night.settings().enabled },
    ];
    return {
      needsYou, working,
      leadBots: this.agents ? this.agents.leads().map((a) => ({
        id: a.id, name: a.name, color: a.color, factory: a.factory, enabled: a.enabled, model: a.model,
        roleZh: a.roleZh, roleEn: a.roleEn, dutyZh: a.roleZh, dutyEn: a.roleEn,
        capabilities: a.capabilities, playbooks: a.playbooks, sandboxMode: a.sandboxMode,
        effectiveTools: a.runtimePlan.effectiveTools, conditionalTools: a.runtimePlan.conditionalTools,
        runtimeWarnings: a.runtimePlan.warnings,
      })) : LEAD_BOTS,
      repos: REPOS, factories,
      dataBand: {
        mergedThisMonth: thisMonth,
        ratioVsLastMonth: lastMonth ? thisMonth / lastMonth : null,
        rejectRate: proof.rejectRate,
        months,
      },
      budget: this.budget.summary(),
      profile: db.profile,
    };
  }
}
module.exports = { OverviewService, LEAD_BOTS, REPOS };
