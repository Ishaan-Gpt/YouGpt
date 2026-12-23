'use strict';

// One API for both hosts. It speaks web-standard Request and Response, so the
// Node server and the Cloudflare Worker run exactly the same code.

const session = require('./session');
const { PHASES } = require('./agents');
const gemini = require('./gemini');

const MAX_BODY = 20_000;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/** Turn any failure into words a person can act on. Never leaks what Google said. */
function explain(err) {
  if (err instanceof session.TurnError) return { status: err.status, body: { error: err.message, code: err.code } };
  if (err instanceof gemini.GeminiError) {
    const say = {
      key: 'YouGpt can’t connect to its AI. The owner of this site needs to check the Gemini key.',
      busy: 'YouGpt is busy right now. Wait a minute, then send it again.',
      refused: 'YouGpt couldn’t read that message. Try saying it another way.',
      down: 'YouGpt didn’t get a reply in time. Your message is still here. Send it again.',
    }[err.code];
    return { status: err.code === 'busy' ? 429 : 502, body: { error: say, code: err.code } };
  }
  return { status: 500, body: { error: 'Something went wrong on our side. Your message is still here. Send it again.', code: 'server' } };
}

async function readBody(req) {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new session.TurnError('long', 'That is too long to send in one go.', 413);
  if (!text) return {};
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' ? body : {};
  } catch {
    throw new session.TurnError('json', 'Invalid JSON');
  }
}

const busy = new Set();
let lastCheck = { at: 0, body: null };

/**
 * host = { env, store: { get, put, delete }, allow(req): Promise<boolean>, newId?, fetchImpl? }
 */
async function handle(req, host) {
  const { env, store } = host;
  try {
    const url = new URL(req.url);
    const path = url.pathname;
    const mode = gemini.hasKey(env) ? 'gemini' : 'demo';

    if (path === '/api/health') {
      if (url.searchParams.get('check') !== '1') return json(200, { ok: true, mode });
      return json(200, await checkGemini(host, mode));
    }
    if (path === '/api/agents') {
      return json(200, {
        agents: session.publicAgents(),
        subagents: session.publicSubagents(),
        phases: PHASES.map(({ id, label }) => ({ id, label })),
        mode,
      });
    }

    // Only this site's own pages may start or change a session.
    const origin = req.headers.get('origin');
    if (req.method !== 'GET' && origin && new URL(origin).host !== url.host) {
      return json(403, { error: 'Open YouGpt itself to do that.', code: 'origin' });
    }

    if (path === '/api/session' && req.method === 'POST') {
      if (!(await host.allow(req))) return tooFast();
      const body = await readBody(req);
      const made = session.createSession({ ...body, id: host.newId });
      await store.put(made.id, made);
      return json(201, { id: made.id, mode });
    }

    const m = path.match(/^\/api\/session\/([\w-]{8,64})(?:\/(message|page|mark))?$/);
    if (!m) return json(404, { error: 'Not found' });
    const [, id, action] = m;
    const saved = await store.get(id);
    if (!saved) return json(404, { error: 'This chat is no longer saved. Start a new one.', code: 'gone' });

    if (!action && req.method === 'GET') return json(200, session.publicSession(saved, env));
    if (!action && req.method === 'DELETE') {
      await store.delete(id);
      return json(200, { ok: true });
    }
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

    const body = await readBody(req);
    if (action === 'mark') {
      const marks = session.dropMark(saved, body.id, body.dropped);
      await store.put(id, saved);
      return json(200, { marks });
    }

    if (!(await host.allow(req))) return tooFast();
    if (busy.has(id)) return json(409, { error: 'YouGpt is still reading your last message.', code: 'working' });
    busy.add(id);
    const options = { env, ...(host.fetchImpl && { fetchImpl: host.fetchImpl }) };

    if (action === 'page') {
      try {
        const page = await session.writePage(saved, options);
        await store.put(id, saved);
        return json(200, { page });
      } finally {
        busy.delete(id);
      }
    }

    const run = async (emit, signal) => {
      try {
        const done = await session.nextTurn(saved, body, { ...options, emit, signal });
        await store.put(id, saved);
        return done;
      } finally {
        busy.delete(id);
      }
    };
    if (!/ndjson/.test(req.headers.get('accept') || '')) return json(200, await run(() => {}));
    return stream(run);
  } catch (err) {
    const { status, body } = explain(err);
    if (status === 500) console.error('YouGpt:', err && err.message);
    return json(status, body);
  }
}

const tooFast = () => json(429, { error: 'You are sending messages very fast. Wait a minute, then send it again.', code: 'fast' });

/** Each step goes out as its own line of JSON the moment it happens. */
function stream(run) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event) => writer.write(encoder.encode(`${JSON.stringify(event)}\n`)).catch(() => {});
  // The person pressed stop or left: let the turn end without saving it.
  const left = new AbortController();
  writer.closed.catch(() => left.abort());
  run(send, left.signal)
    .then((done) => send({ type: 'done', ...done }))
    .catch((err) => {
      const { status, body } = explain(err);
      if (status === 500) console.error('YouGpt:', err && err.message);
      return send({ type: 'error', ...body });
    })
    .finally(() => writer.close().catch(() => {}));
  return new Response(readable, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}

/** /api/health?check=1 asks Gemini for one word, so the owner can see that the key really works. */
async function checkGemini(host, mode) {
  if (mode === 'demo') return { ok: true, mode, gemini: 'No key yet. The agents are in practice mode.' };
  if (Date.now() - lastCheck.at < 60_000) return lastCheck.body;
  let body;
  try {
    await gemini.generate({ system: 'Answer with one word.', user: 'Say ready.', env: host.env, ...(host.fetchImpl && { fetchImpl: host.fetchImpl }) });
    body = { ok: true, mode, gemini: 'Working. The agents are live.' };
  } catch (err) {
    body = { ok: false, mode, gemini: explain(err).body.error };
  }
  lastCheck = { at: Date.now(), body };
  return body;
}

module.exports = { handle };
