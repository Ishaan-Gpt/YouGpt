'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const server = require('../src/server');
const { createSession, nextTurn } = require('../src/session');

delete process.env.GEMINI_API_KEY;
let base;
test.before(async () => {
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const post = (p, body, headers = {}) =>
  fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const raw = (line) => new Promise((resolve, reject) => {
  const s = net.connect(server.address().port, '127.0.0.1', () => s.write(`GET ${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
  let out = '';
  s.on('data', (d) => { out += d; }).on('end', () => resolve(out)).on('error', reject);
});

test('odd addresses never take the server down', async () => {
  for (const p of ['//', '///x', '/%', '/..%2f..%2fpackage.json', '/fonts', '/_headers', 'http://', '//evil.example/']) await raw(p);
  assert.match(await raw('//'), /200 OK/);
  assert.ok(!(await raw('/..%2fpackage.json')).includes('"scripts"'));
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
});

test('a tapped phase starts there and then moves on by itself', async () => {
  const s = createSession({});
  assert.equal((await nextTurn(s, { text: 'one two three' })).phase.id, 'frame');
  assert.equal((await nextTurn(s, { text: 'one two three', phase: 'challenge' })).phase.id, 'challenge');
  const seen = [];
  for (let i = 0; i < 9; i += 1) seen.push((await nextTurn(s, { text: `this is line number ${i}` })).phase.id);
  const order = ['challenge', 'converge', 'commit'];
  assert.ok(seen.every((p, i) => order.indexOf(p) >= (i ? order.indexOf(seen[i - 1]) : 0)), seen.join());
  assert.equal(seen.at(-1), 'commit');
});

test('the helpers take turns, even when every message looks the same', async () => {
  const s = createSession({});
  const agents = [];
  for (let i = 0; i < 14; i += 1) agents.push((await nextTurn(s, { text: `Everyone wants thing ${i} a lot, it is better.` })).message.agentId);
  assert.ok(new Set(agents).size >= 5, agents.join());
  assert.ok(agents.every((a, i) => i < 2 || a !== agents[i - 1] || a !== agents[i - 2]), agents.join());
});

test('asking by name, asking smaller, resuming, crossing out, writing up, erasing', async () => {
  const { id } = await (await post('/api/session', { problem: 'exams' })).json();
  const url = `/api/session/${id}`;
  const one = await (await post(`${url}/message`, { text: 'The syllabus is huge. I will start on Monday.', agent: 'critic' })).json();
  assert.equal(one.message.agentId, 'critic');
  assert.equal(one.marks.length, 2);
  const small = await (await post(`${url}/message`, { smaller: true })).json();
  assert.match(small.message.text, /easier/);
  assert.equal(small.userTurns, 1);
  const other = await (await post(`${url}/message`, { agent: 'analyst' })).json();
  assert.equal(other.message.agentId, 'analyst');
  assert.equal(other.userTurns, 1, 'asking someone else is not a new answer');

  const back = await (await fetch(base + url)).json();
  assert.equal(back.turns.length, 3);
  await post(`${url}/mark`, { id: one.marks[0].id, dropped: true });
  const { page } = await (await post(`${url}/page`, {})).json();
  assert.deepEqual(page.sections, [{ kind: 'decision', heading: 'What I will do', lines: ['I will start on Monday.'] }]);

  await fetch(base + url, { method: 'DELETE' });
  assert.equal((await fetch(base + url)).status, 404);
});

test('steps stream as they happen', async () => {
  const { id } = await (await post('/api/session', {})).json();
  const res = await post(`/api/session/${id}/message`, { text: 'I think this is a better idea.' }, { Accept: 'application/x-ndjson' });
  const events = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(events[0].type, 'question', 'the question comes first');
  assert.equal(events[0].message.text, events.at(-1).message.text);
  assert.equal(events.at(-1).type, 'done');
});

test('other sites cannot use this one, and errors stay human', async () => {
  assert.equal((await post('/api/session', {}, { Origin: 'https://evil.example' })).status, 403);
  const { id } = await (await post('/api/session', {})).json();
  assert.match((await (await post(`/api/session/${id}/message`, { text: '  ' })).json()).error, /Type or say something/);
  assert.equal((await post(`/api/session/${id}/message`, { text: 'x'.repeat(2001) })).status, 413);
});

test('.env is read, and the shell still wins', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yougpt-')), '.env');
  fs.writeFileSync(file, '# note\nGEMINI_API_KEY="abc"\nGEMINI_MODEL=\nPORT=1\n');
  const env = { PORT: '9' };
  assert.equal(server.loadEnvFile(file, env), true);
  assert.deepEqual(env, { PORT: '9', GEMINI_API_KEY: 'abc' });
});
