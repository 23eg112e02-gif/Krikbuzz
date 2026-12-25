// Provider chain with hard timeouts. Returns null on any failure so callers must have a fallback.
import { env } from '../../config/env.js';

const providers = () => [
  env.groqKey && (async (system, user, signal) => {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.groqKey}` },
      body: JSON.stringify({ model: env.groqModel, temperature: 0.4, max_completion_tokens: 400,
        ...(env.groqModel.includes('gpt-oss') && { reasoning_effort: 'low' }),
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`groq ${res.status}`);
    return (await res.json()).choices?.[0]?.message?.content;
  }),
  env.geminiKey && (async (system, user, signal) => {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.geminiKey },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }] }),
    });
    if (!res.ok) throw new Error(`gemini ${res.status}`);
    return (await res.json()).candidates?.[0]?.content?.parts?.map((p) => p.text).join('');
  }),
].filter(Boolean);

export const llmEnabled = () => Boolean(env.groqKey || env.geminiKey);

export async function complete(system, user, { timeoutMs = 4000 } = {}) {
  const signal = AbortSignal.timeout(timeoutMs); // one deadline for the whole chain
  for (const call of providers()) {
    try {
      const out = (await call(system, user, signal))?.trim();
      if (out) return out;
    } catch (err) {
      console.warn('llm:', err.message);
    }
  }
  return null;
}
