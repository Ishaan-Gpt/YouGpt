'use strict';

// The live path, with Gemini played by a stub. No real key and no network.

const test = require('node:test');
const assert = require('node:assert');
const { createSession, nextTurn } = require('../src/session');
const gemini = require('../src/gemini');

const env = { GEMINI_API_KEY: 'test-key-not-real' };
const reply = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }));

const TEXT = 'Everyone hates the mess food. I will build an app.';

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
  assert.equal(await gemini.generate({ system: 's', messages: [{ role: 'user', text: 'u' }], env, fetchImpl: busy }), 'ok');
  assert.ok(urls[1].includes('gemini-3.8-flash'));

  let n = 0;
  const badKey = async () => { n += 1; return new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 }); };
  await assert.rejects(() => gemini.generate({ system: 's', messages: [{ role: 'user', text: 'u' }], env, fetchImpl: badKey }), { code: 'key' });
  assert.equal(n, 1);

  const bodies = [];
  const picky = async (_u, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? new Response('unknown field', { status: 400 }) : reply('ok'); };
  await gemini.generate({ system: 's', messages: [{ role: 'user', text: 'u' }], schema: {}, env, fetchImpl: picky });
  assert.ok(bodies[0].generationConfig.thinkingConfig && !bodies[1].generationConfig.thinkingConfig);
  await gemini.generate({ system: 's', messages: [{ role: 'user', text: 'u' }], env: { ...env, GEMINI_MODEL: 'picky-2' }, fetchImpl: async (u, i) => picky(u, i) });
});

test('living far from home is not a crisis, and a crisis is not missed', async () => {
  for (const text of ['I don\'t want to live far from my parents.', 'I dont want to live in Pune', 'This deadline is killing me']) {
    assert.notEqual((await nextTurn(createSession({}), { text }, { env: {} })).message.care, true, text);
  }
  for (const text of ['I don’t want to live anymore', 'I don\'t want to live.', 'i wanna die', 'mai marna chahta hu']) {
    assert.equal((await nextTurn(createSession({}), { text }, { env: {} })).message.care, true, text);
  }
});

test('someone in danger gets care, not advice', async () => {
  let called = false;
  const out = await nextTurn(createSession({}), { text: 'honestly I want to die' }, { env, fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.match(out.message.text, /emergency number/);
  assert.equal(out.message.care, true);
});
