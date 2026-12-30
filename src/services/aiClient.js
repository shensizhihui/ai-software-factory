'use strict';
/**
 * 模型可插拔层：OpenAI 兼容 chat/completions。
 * 无 AI_API_KEY / AI_MODEL 时 configured=false，调用方走本地规则降级，不假装调用了 AI。
 */
class AiClient {
  constructor(aiConfig) {
    this.config = aiConfig;
  }

  get configured() {
    return Boolean(this.config.apiKey && this.config.model);
  }

  /** @returns {Promise<string|null>} 模型回复文本；未配置或失败返回 null */
  async chat(messages, { timeoutMs = 20000 } = {}) {
    if (!this.configured) return null;
    try {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({ model: this.config.model, messages, temperature: 0.2 }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || null;
    } catch {
      return null;
    }
  }
}

module.exports = { AiClient };
