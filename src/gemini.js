'use strict';

// Minimal Gemini REST client. The key comes only from GEMINI_API_KEY in the
// environment (a Cloudflare secret in production). It is never logged,
// stored, or sent anywhere except to Google in the x-goog-api-key header.

// The light model comes first because an answer has to be quick.
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_FALLBACK = 'gemini-3.8-flash';
const TIMEOUT_MS = 25_000;
const FIRST_WORD_MS = 7_000; // slower than this, and the other model gets a try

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

// Thinking takes time the person can feel, so ask for as little as each model allows.
function thinkingFor(model) {
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  if (/^gemini-3.*lite|^gemini-3\.6-flash/.test(model)) return { thinkingLevel: 'minimal' };
  if (/^gemini-[3-9]/.test(model)) return { thinkingLevel: 'low' };
  return null;
}
const plain = new Set(); // models that turned a setting down once: don't offer it again

function buildBody({ system, messages, schema, model, bare }) {
  const generationConfig = { maxOutputTokens: 3072 };
  if (!bare) {
    const thinkingConfig = thinkingFor(model);
    if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;
    if (schema) generationConfig.responseFormat = { text: { mimeType: 'APPLICATION_JSON', schema } };
  }
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    generationConfig,
  };
}

async function open({ model, key, fetchImpl, stream, ...ask }) {
  let res;
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), stream ? FIRST_WORD_MS : TIMEOUT_MS);
  try {
    res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(buildBody({ model, bare: plain.has(model), ...ask })),
        signal: late.signal,
      }
    );
  } catch {
    clearTimeout(timer);
    throw new GeminiError('down', 'Gemini did not answer in time.', 0);
  }
  if (res.ok) return { res, timer };
  clearTimeout(timer);
  const detail = await res.text().catch(() => '');
  if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|API key not valid|API key expired/i.test(detail)) {
    throw new GeminiError('key', 'Google turned the Gemini key away.', res.status);
  }
  throw new GeminiError(res.status === 429 ? 'busy' : 'down', `Gemini answered ${res.status}.`, res.status);
}

const textOf = (data) => (data?.candidates?.[0]?.content?.parts || []).filter((x) => !x.thought).map((x) => x.text || '').join('');
function empty(data) {
  if (data?.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST/.test(data?.candidates?.[0]?.finishReason || '')) {
    return new GeminiError('refused', 'Gemini would not answer that.', 200);
  }
  return new GeminiError('down', 'Gemini sent back an empty reply.', 200);
}

async function callOnce(ask) {
  const { res, timer } = await open(ask);
  const data = await res.json().catch(() => ({}));
  clearTimeout(timer);
  const text = textOf(data).trim();
  if (!text) throw empty(data);
  return text;
}

/** Calls onText with everything written so far, each time a piece arrives. When it answers false, that is enough.
    Resolves with the whole text. */
async function streamOnce({ onText, signal, ...ask }) {
  const { res, timer } = await open({ ...ask, stream: true });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = ''; let text = ''; let last = null; let enough = false;
  const stop = setTimeout(() => reader.cancel().catch(() => {}), TIMEOUT_MS);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += done ? '\n' : decoder.decode(value, { stream: true });
      const lines = rest.split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        try { last = JSON.parse(line.slice(5)); } catch { continue; }
        const piece = textOf(last);
        if (!piece) continue;
        clearTimeout(timer);
        text += piece;
        if (onText(text) === false || signal?.aborted) { enough = true; break; }
      }
      if (done || enough) break;
    }
  } catch {
    if (!text) throw new GeminiError('down', 'The line to Gemini dropped.', 0);
  } finally {
    clearTimeout(timer); clearTimeout(stop);
    if (enough) reader.cancel().catch(() => {});
  }
  if (!text.trim()) throw empty(last);
  return text;
}

/** Try the first model, and the second when the first is busy, slow or gone. */
async function withFallback(call, { env = process.env, fetchImpl = fetch, ...rest }) {
  const key = keyFrom(env);
  if (!key) throw new GeminiError('key', 'GEMINI_API_KEY is not set.', 0);
  const first = env.GEMINI_MODEL || DEFAULT_MODEL;
  const second = env.GEMINI_FALLBACK_MODEL || (first === DEFAULT_FALLBACK ? DEFAULT_MODEL : DEFAULT_FALLBACK);
  const ask = { key, fetchImpl, ...rest };
  try {
    return await call({ ...ask, model: first });
  } catch (err) {
    if (err.code === 'key' || err.code === 'refused') throw err;
    // 400: this model may not know a setting, so ask again without the extras, and remember that.
    if (err.status === 400 && !plain.has(first)) {
      plain.add(first);
      return call({ ...ask, model: first });
    }
    return call({ ...ask, model: second });
  }
}

/** One question to Gemini, answered in one piece. */
const generate = (ask) => withFallback(callOnce, ask);
/** One question to Gemini, answered word by word through onText. */
const stream = (ask) => withFallback(streamOnce, ask);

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

module.exports = { generate, stream, hasKey, readJson, GeminiError, DEFAULT_MODEL, DEFAULT_FALLBACK };
