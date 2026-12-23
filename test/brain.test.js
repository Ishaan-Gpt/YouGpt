'use strict';

// How it thinks, with Gemini played by a stand-in. No real key and no network.

const test = require('node:test');
const assert = require('node:assert');
const { createSession, nextTurn, writePage, publicSession } = require('../src/session');
const { TEAM } = require('../src/agents');
const { HOW, read } = require('../src/brain');
const { lookup } = require('../src/lookup');

const env = { GEMINI_API_KEY: 'test-key-not-real' };
const GOOD = 'LOOK: no\nLEAD: frank\nSAY: Don’t build it yet.\n\n1. Ask ten people.\n2. Do it by hand.\nALSO: scout | Many hostels need a permission.\nNEXT: Who do I ask? | What does it cost? | Write the message';

/** Answers each call with the next text, cut into small pieces like a real stream. */
function gemini(...texts) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const text = texts[Math.min(calls.length, texts.length - 1)];
    calls.push({ url, ...JSON.parse(init.body) });
    const data = (t) => JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] });
    if (!url.includes('stream')) return new Response(data(text));
    return new Response(text.match(/[\s\S]{1,7}/g).map((t) => `data: ${data(t)}\r\n\r\n`).join(''));
  };
  return { calls, fetchImpl, env };
}

test('it is told to help, and to ask rarely', () => {
  assert.match(HOW, /Give real answers/);
  assert.match(HOW, /Never answer with only a question/);
  assert.match(HOW, /Never make up a number/);
  assert.deepEqual(Object.keys(TEAM), ['spark', 'scout', 'frank', 'step']);
});

test('the words arrive while they are written, and never a label with them', async () => {
  const g = gemini(GOOD);
  const seen = [];
  const { message } = await nextTurn(createSession({}), { text: 'I want to build an app.' }, { ...g, emit: (e) => seen.push(e) });
  assert.ok(seen.length > 5);
  assert.ok(seen.every((e) => e.type === 'text' && e.lead === 'frank' && message.text.startsWith(e.text)), 'only the start of the real reply');
  assert.ok(message.text.endsWith('2. Do it by hand.'));
  assert.deepEqual(message.also, { id: 'scout', text: 'Many hostels need a permission.' });
  assert.deepEqual(message.next, ['Who do I ask?', 'What does it cost?', 'Write the message']);
  assert.equal(g.calls.length, 1, 'one call per answer');
});

test('it reads the whole chat, and what the person said is never dropped', async () => {
  const s = createSession({});
  const g = gemini(GOOD);
  await nextTurn(s, { text: 'I live in Kolkata.' }, g);
  for (let i = 0; i < 20; i += 1) await nextTurn(s, { text: `line ${i}` }, g);
  const { contents } = g.calls.at(-1);
  assert.ok(contents.map((c) => c.role).every((r, i) => r === (i % 2 ? 'model' : 'user')), 'turns alternate');
  assert.match(contents[0].parts[0].text, /Kolkata/);
  assert.match(contents.at(-1).parts[0].text, /^line 19/);
  assert.match(contents.at(-2).parts[0].text, /^LOOK: no\nLEAD: frank\nSAY: /, 'its own replies keep the format');
});

test('a fact worth looking up is looked up, with a link', async () => {
  const g = gemini('LOOK: population of Kolkata\nLEAD: scout\nSAY: never shown', 'LOOK: no\nLEAD: scout\nSAY: About 4.5 million in the city itself.\nALSO: none\nNEXT: none');
  const seen = [];
  const page = { title: 'Kolkata', url: 'https://en.wikipedia.org/wiki/Kolkata', text: 'Kolkata has 4.5 million people.' };
  const { message } = await nextTurn(createSession({}), { text: 'How many people live there?' }, { ...g, emit: (e) => seen.push(e), lookup: async (q) => { assert.equal(q, 'population of Kolkata'); return [page]; } });
  assert.deepEqual(seen[0], { type: 'look', query: 'population of Kolkata' });
  assert.ok(!seen.some((e) => /never shown/.test(e.text)));
  assert.match(g.calls[1].contents.at(-1).parts[0].text, /<looked_up>\nKolkata: Kolkata has 4.5 million/);
  assert.deepEqual(message.sources, [{ title: page.title, url: page.url }]);
  assert.deepEqual([message.also, message.next], [null, []]);
});

test('when nothing is found it answers anyway, and is told to say so', async () => {
  const g = gemini('LOOK: some odd thing', GOOD);
  const { message } = await nextTurn(createSession({}), { text: 'x y z' }, { ...g, lookup: async () => { throw new Error('down'); } });
  assert.match(g.calls[1].contents.at(-1).parts[0].text, /couldn’t check it/);
  assert.deepEqual(message.sources, []);
  assert.ok(message.text);
});

test('Wikipedia pages come back with their own address, and nothing else does', async () => {
  const fetchImpl = async (url) => new Response(JSON.stringify(url.includes('list=search')
    ? { query: { search: [{ pageid: 1, title: 'A', snippet: 'the <span class="x">match</span> &amp; more' }, { pageid: 2, title: 'B', snippet: '' }] } }
    : { query: { pages: { 1: { fullurl: 'https://en.wikipedia.org/wiki/A', extract: 'About A.' }, 2: { fullurl: 'https://evil.example/B', extract: 'B' } } } }));
  assert.deepEqual(await lookup('a', { fetchImpl }), [{ title: 'A', url: 'https://en.wikipedia.org/wiki/A', text: 'About A.\nAlso on that page: the match & more' }]);
});

test('made-up links and sloppy formats are cleaned', async () => {
  const say = async (t) => (await nextTurn(createSession({}), { text: 'hello there' }, gemini(t))).message;
  assert.equal((await say('LEAD: spark\nSAY: See [this page](https://made.up/x).\nNEXT: none')).text, 'See this page.');
  assert.equal((await say('Just a plain reply with no labels at all, because models forget things sometimes.')).lead, 'step');
  assert.equal((await say('**LOOK:** no\n**LEAD:** scout\n**SAY:** Hi.\n**ALSO:** scout | me again')).also, null, 'nobody adds to their own reply');
  assert.equal(read('LOOK: no\nLEAD: step\nSAY: Hello\nALS', false).SAY.text, 'Hello');
});

test('simpler, more, spoken and changed messages', async () => {
  const s = createSession({});
  const g = gemini(GOOD);
  await nextTurn(s, { text: 'First thing.' }, g);
  const again = await nextTurn(s, { again: 'simpler' }, g);
  assert.equal(again.userTurns, 1);
  assert.match(g.calls.at(-1).contents.at(-1).parts[0].text, /much shorter and simpler/);
  await nextTurn(s, { text: 'Second thing.', spoken: true }, g);
  assert.match(g.calls.at(-1).contents.at(-1).parts[0].text, /listening to this/);
  await nextTurn(s, { text: 'A better second thing.', edit: true }, g);
  assert.deepEqual(publicSession(s, env).turns.map((t) => t.ask), ['First thing.', '', 'A better second thing.']);
});

test('the summary holds only its own sections', async () => {
  const s = createSession({});
  const g = gemini(GOOD, 'Here: {"title":"Hostel food app","decided":["You will ask ten people."],"steps":[],"know":["It costs ₹0."],"open":[],"extra":["x"]}');
  await nextTurn(s, { text: 'I want to build an app.' }, g);
  const page = await writePage(s, g);
  assert.equal(page.title, 'Hostel food app');
  assert.deepEqual(page.sections.map((x) => x.heading), ['What you decided', 'Good to know']);
});

test('a chat from the first version still opens and goes on', async () => {
  const s = { ...createSession({}), turns: [{ text: 'Old message', question: 'Old question?', agentId: 'critic' }], marks: [], mind: {} };
  assert.equal(publicSession(s, env).turns[0].text, 'Old question?');
  assert.equal((await nextTurn(s, { text: 'And now?' }, gemini(GOOD))).userTurns, 2);
});

test('danger that only the model sees gets care too', async () => {
  const { message } = await nextTurn(createSession({}), { text: 'I took all of them just now.' }, gemini('LOOK: no\nLEAD: danger\nSAY: x'));
  assert.equal(message.care, true);
  assert.match(message.text, /emergency number/);
});
