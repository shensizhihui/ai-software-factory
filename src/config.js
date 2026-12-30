'use strict';
const path = require('node:path');

module.exports = {
  port: Number(process.env.PORT || 4173),
  dataFile: process.env.DATA_FILE
    ? path.resolve(process.env.DATA_FILE)
    : path.join(__dirname, '..', 'data', 'factory.json'),
  ai: {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.AI_MODEL || '',
  },
  budgetLimitTokens: Number(process.env.BUDGET_LIMIT_TOKENS || 1000000),
};
