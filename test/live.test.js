'use strict';

// The live path, with Gemini played by a stub. No real key and no network.

const test = require('node:test');
const assert = require('node:assert');
const { createSession, nextTurn, writePage } = require('../src/session');
const gemini = require('../src/gemini');

const env = { GEMINI_API_KEY: 'test-key-not-real' };
const reply = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }));

function stub({ keep }) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const system = body.systemInstruction.parts[0].text;
    calls.push({ url, headers: init.headers, body, system });
    if (system.startsWith('You are the Scribe')) return reply(JSON.stringify({ keep }));
    throw new Error('unexpected call');
  };
  return { calls, fetchImpl };
}

const TEXT = 'Everyone hates the mess food. I will build an app.';

test('changing the last answer takes back everything that came from it', async () => {
  const s = createSession({});
  const off = { env: {} };
  await nextTurn(s, { text: 'First thing I believe.' }, off);
  await nextTurn(s, { text: 'Second thing I believe.' }, off);
  await nextTurn(s, { smaller: true }, off);
  const out = await nextTurn(s, { text: 'A better second thing.', edit: true }, off);
  assert.deepEqual(s.turns.map((t) => t.text), ['First thing I believe.', 'A better second thing.']);
  assert.deepEqual(out.marks.map((m) => m.quote), ['First thing I believe.', 'A better second thing.']);
  assert.equal(out.userTurns, 2);
});

test('a stopped turn is not saved', async () => {
  const s = createSession({});
  const before = JSON.stringify(s);
  await assert.rejects(() => nextTurn(s, { text: TEXT }, { env: {}, signal: AbortSignal.abort() }), { code: 'stopped' });
  assert.equal(JSON.stringify(s), before);
});

test('a failed call never eats the answer', async () => {
  const s = createSession({});
  const before = JSON.stringify(s);
  const down = async () => new Response('nope', { status: 503 });
  await assert.rejects(() => nextTurn(s, { text: TEXT }, { env, fetchImpl: down }), (e) => e instanceof gemini.GeminiError && e.code === 'down');
  assert.equal(JSON.stringify(s), before);
});

test('busy model falls back, bad key does not, unknown setting is retried bare', async () => {
  const urls = [];
  const busy = async (url) => { urls.push(url); return urls.length === 1 ? new Response('', { status: 429 }) : reply('ok'); };
  assert.equal(await gemini.generate({ system: 's', user: 'u', env, fetchImpl: busy }), 'ok');
  assert.ok(urls[1].includes('gemini-3.8-flash'));

  let n = 0;
  const badKey = async () => { n += 1; return new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 }); };
  await assert.rejects(() => gemini.generate({ system: 's', user: 'u', env, fetchImpl: badKey }), { code: 'key' });
  assert.equal(n, 1);

  const bodies = [];
  const picky = async (_u, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? new Response('unknown field', { status: 400 }) : reply('ok'); };
  await gemini.generate({ system: 's', user: 'u', schema: {}, env, fetchImpl: picky });
  assert.ok(bodies[0].generationConfig.thinkingConfig && !bodies[1].generationConfig.thinkingConfig);
  await gemini.generate({ system: 's', user: 'u', env: { ...env, GEMINI_MODEL: 'picky-2' }, fetchImpl: async (u, i) => picky(u, i) });
});

test('the scribe only chooses and orders; every line stays theirs', async () => {
  const s = createSession({ problem: 'food' });
  s.marks = ['a b c one', 'a b c two', 'a b c three', 'a b c four'].map((quote, i) => ({ id: `1-${i}`, quote, kind: i % 2 ? 'belief' : 'decision' }));
  const g = stub({ keep: [4, 1, 99] });
  const page = await writePage(s, { env, fetchImpl: g.fetchImpl });
  assert.deepEqual(page.sections.flatMap((x) => x.lines).sort(), ['a b c four', 'a b c one']);
});

test('living far from home is not a crisis, and a crisis is not missed', async () => {
  for (const text of ['I don\'t want to live far from my parents.', 'I dont want to live in Pune', 'This deadline is killing me']) {
    assert.notEqual((await nextTurn(createSession({}), { text }, { env: {} })).message.care, true, text);
  }
  for (const text of ['I don’t want to live anymore', 'I don\'t want to live.', 'i wanna die', 'mai marna chahta hu']) {
    assert.equal((await nextTurn(createSession({}), { text }, { env: {} })).message.care, true, text);
  }
});

test('someone in danger gets care, not a challenge', async () => {
  let called = false;
  const out = await nextTurn(createSession({}), { text: 'honestly I want to die' }, { env, fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.match(out.message.text, /emergency number/);
  assert.equal(out.message.care, true);
});
