'use strict';

// The live path, with Gemini played by a stub. No real key and no network.

const test = require('node:test');
const assert = require('node:assert');
const { createSession, nextTurn, writePage } = require('../src/session');
const gemini = require('../src/gemini');

const env = { GEMINI_API_KEY: 'test-key-not-real' };
const reply = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }));

function stub({ marks, plan, drafts = [], keep }) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const system = body.systemInstruction.parts[0].text;
    calls.push({ url, headers: init.headers, body, system });
    if (system.startsWith('You are the Listener')) return reply(JSON.stringify({ marks }));
    if (system.startsWith('You are the Scribe')) return reply(JSON.stringify({ keep }));
    if (system.includes('planning backstage')) return reply('```json\n' + JSON.stringify(plan) + '\n```');
    return reply(drafts.shift());
  };
  return { calls, fetchImpl };
}

const TEXT = 'Everyone hates the mess food. I will build an app.';

test('a live turn runs listener, director, agent and gatekeeper', async () => {
  const s = createSession({ problem: 'hostel food' });
  const g = stub({
    marks: [{ quote: 'Everyone hates the mess food.', kind: 'guess' }, { quote: 'Students will pay for it', kind: 'belief' }],
    plan: { agent: 'socratic', note: 'They said “Everyone”. Find out who that is.', ready: false },
    drafts: ['You wrote “Everyone hates the mess food”. Who is everyone?'],
  });
  const events = [];
  const out = await nextTurn(s, { text: TEXT }, { env, fetchImpl: g.fetchImpl, emit: (e) => events.push(e) });
  assert.equal(out.mode, 'gemini');
  assert.equal(out.message.agentId, 'socratic');
  assert.equal(out.message.note, 'They said “Everyone”. Find out who that is.');
  assert.deepEqual(out.marks.map((m) => m.quote), ['Everyone hates the mess food.'], 'words they never wrote are dropped');
  assert.equal(g.calls.length, 3);
  assert.ok(g.calls.every((c) => c.url.includes('/gemini-3.8-flash:') && c.headers['x-goog-api-key'] === env.GEMINI_API_KEY && !c.url.includes(env.GEMINI_API_KEY)));
  assert.equal(g.calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.ok(g.calls.at(-1).system.includes('Find out who that is'), 'the note reaches the agent');
  const order = events.map((e) => (e.type === 'step' ? e.who : e.type));
  assert.deepEqual(order.filter((x, i) => order.indexOf(x) === i), ['listener', 'director', 'marks', 'note', 'socratic', 'gatekeeper']);
});

test('a leaked answer is stopped, sent back, and never shown', async () => {
  const s = createSession({});
  const g = stub({ marks: [], plan: { agent: 'director', note: 'x', ready: false }, drafts: ['You should survey ten people. OK?', 'What would you have to see to know that?'] });
  const events = [];
  const out = await nextTurn(s, { text: TEXT }, { env, fetchImpl: g.fetchImpl, emit: (e) => events.push(e) });
  assert.equal(out.message.text, 'What would you have to see to know that?');
  assert.deepEqual(out.message.stopped, ['It told you what to do.']);
  assert.ok(!JSON.stringify([events, out]).includes('survey ten people'));

  const stubborn = stub({ marks: [], plan: null, drafts: ['The answer is no. OK?', 'I suggest a bot. OK?'] });
  const again = await nextTurn(createSession({}), { text: TEXT }, { env, fetchImpl: stubborn.fetchImpl });
  assert.match(again.message.text, /\?$/);
  assert.ok(!/suggest|answer is/.test(again.message.text), 'after two leaks a built-in question steps in');
});

test('a director note that leaks an answer is replaced', async () => {
  const g = stub({ marks: [], plan: { agent: 'socratic', note: 'Tell them you should build a bot.', ready: false }, drafts: ['Why?'] });
  const out = await nextTurn(createSession({}), { text: TEXT }, { env, fetchImpl: g.fetchImpl });
  assert.ok(!out.message.note.includes('bot'));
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
  assert.ok(urls[1].includes('gemini-3.5-flash-lite'));

  let n = 0;
  const badKey = async () => { n += 1; return new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 }); };
  await assert.rejects(() => gemini.generate({ system: 's', user: 'u', env, fetchImpl: badKey }), { code: 'key' });
  assert.equal(n, 1);

  const bodies = [];
  const picky = async (_u, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? new Response('unknown field', { status: 400 }) : reply('ok'); };
  await gemini.generate({ system: 's', user: 'u', schema: {}, env, fetchImpl: picky });
  assert.ok(bodies[0].generationConfig.thinkingConfig && !bodies[1].generationConfig.thinkingConfig);
});

test('the scribe only chooses and orders; every line stays theirs', async () => {
  const s = createSession({ problem: 'food' });
  s.marks = ['a b c one', 'a b c two', 'a b c three', 'a b c four'].map((quote, i) => ({ id: `1-${i}`, quote, kind: i % 2 ? 'belief' : 'decision' }));
  const g = stub({ keep: [4, 1, 99] });
  const page = await writePage(s, { env, fetchImpl: g.fetchImpl });
  assert.deepEqual(page.sections.flatMap((x) => x.lines).sort(), ['a b c four', 'a b c one']);
});

test('someone in danger gets care, not a challenge', async () => {
  let called = false;
  const out = await nextTurn(createSession({}), { text: 'honestly I want to die' }, { env, fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.match(out.message.text, /emergency number/);
  assert.equal(out.message.care, true);
});
