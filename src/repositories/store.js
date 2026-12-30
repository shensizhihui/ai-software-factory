'use strict';
/**
 * JSON 文件仓储。接口刻意保持简单，后续可替换为 Postgres 实现而不动服务层。
 * dataFile 传 ':memory:' 时纯内存（测试用）。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function emptyDb() {
  return {
    tickets: [],
    verifications: [],
    memoryRules: [],
    feedback: [],
    patrolRuns: [],
    nightQueue: [],
    nightSettings: { enabled: false, startTime: '22:30', budgetTokens: 200000 },
    nightReports: [],
    profile: {
      displayName: 'You',
      taglineZh: '定目标，拍板说了算',
      taglineEn: 'Sets the goal, has the last word',
      avatarType: 'text', avatarValue: '', avatarColor: '#b45309',
    },
    budget: { spentTokens: 0, entries: [] },
    agents: null, // null = 未配置，AgentService 首次启动种入默认五岗组织
  };
}

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

class Store {
  constructor(dataFile) {
    this.dataFile = dataFile;
    this.db = emptyDb();
    if (dataFile && dataFile !== ':memory:' && fs.existsSync(dataFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8')); this.db = { ...emptyDb(), ...parsed, nightSettings: { ...emptyDb().nightSettings, ...(parsed.nightSettings||{}) }, profile: { ...emptyDb().profile, ...(parsed.profile||{}) } };
      } catch {
        this.db = emptyDb();
      }
    }
  }

  save() {
    if (!this.dataFile || this.dataFile === ':memory:') return;
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    fs.writeFileSync(this.dataFile, JSON.stringify(this.db, null, 2));
  }
}

module.exports = { Store, newId, emptyDb };
