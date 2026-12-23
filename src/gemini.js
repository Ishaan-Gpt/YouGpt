'use strict';

// Minimal Gemini REST client. The key comes only from GEMINI_API_KEY in the
// environment (a Cloudflare secret in production). It is never logged,
// stored, or sent anywhere except to Google in the x-goog-api-key header.

const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_FALLBACK = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 25_000;

class GeminiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'GeminiError';
    this.code = code; // key | busy | refused | down
    this.status = status;
  }
}

function keyFrom(env = process.env) {
  return String((env && env.GEMINI_API_KEY) || '').trim();
}
function hasKey(env = process.env) {
  return Boolean(keyFrom(env));
}

// Thinking tokens count as output, so keep thinking short and the cap roomy.
function thinkingFor(model, effort = 'low') {
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  if (/^gemini-[3-9]/.test(model)) return { thinkingLevel: effort };
  return null;
}

function buildBody({ system, user, schema, model, bare, effort }) {
  const generationConfig = { maxOutputTokens: effort === 'medium' ? 6144 : 3072 };
  if (!bare) {
    const thinkingConfig = thinkingFor(model, effort);
    if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;
    if (schema) generationConfig.responseFormat = { text: { mimeType: 'APPLICATION_JSON', schema } };
  }
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig,
  };
}

async function callOnce({ model, key, fetchImpl, ...ask }) {
  let res;
  try {
    res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(buildBody({ model, ...ask })),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }
    );
  } catch {
    throw new GeminiError('down', 'Gemini did not answer in time.', 0);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|API key not valid|API key expired/i.test(detail)) {
      throw new GeminiError('key', 'Google turned the Gemini key away.', res.status);
    }
    throw new GeminiError(res.status === 429 ? 'busy' : 'down', `Gemini answered ${res.status}.`, res.status);
  }
  const data = await res.json().catch(() => ({}));
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .filter((p) => !p.thought)
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (!text) {
    if (data.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST/.test(candidate?.finishReason || '')) {
      throw new GeminiError('refused', 'Gemini would not answer that.', 200);
    }
    throw new GeminiError('down', 'Gemini sent back an empty reply.', 200);
  }
  return text;
}

/** One question to Gemini. Falls back to a lighter model when the first is busy or gone. */
async function generate({ system, user, schema, effort, env = process.env, fetchImpl = fetch }) {
  const key = keyFrom(env);
  if (!key) throw new GeminiError('key', 'GEMINI_API_KEY is not set.', 0);
  const first = env.GEMINI_MODEL || DEFAULT_MODEL;
  const second = env.GEMINI_FALLBACK_MODEL || (first === DEFAULT_FALLBACK ? DEFAULT_MODEL : DEFAULT_FALLBACK);
  const ask = { key, fetchImpl, system, user, schema, effort };
  try {
    return await callOnce({ ...ask, model: first });
  } catch (err) {
    if (err.code === 'key' || err.code === 'refused') throw err;
    // 400: this model may not know a setting, so ask again without the extras.
    if (err.status === 400) return callOnce({ ...ask, model: first, bare: true });
    return callOnce({ ...ask, model: second });
  }
}

/** Models sometimes wrap JSON in a fence or a sentence. Returns null if there is none. */
function readJson(text) {
  const s = String(text || '');
  const from = s.indexOf('{');
  const to = s.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  try {
    return JSON.parse(s.slice(from, to + 1));
  } catch {
    return null;
  }
}

module.exports = { generate, hasKey, readJson, GeminiError, DEFAULT_MODEL, DEFAULT_FALLBACK };
