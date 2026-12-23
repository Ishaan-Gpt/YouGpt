'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const server = require('../src/server');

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

test('practice mode is honest: useful notes on a few things, and a plain no to the rest', async () => {
  const { id, mode } = await (await post('/api/session', {})).json();
  assert.equal(mode, 'demo');
  const url = `/api/session/${id}`;
  const one = await (await post(`${url}/message`, { text: 'I want to build an app.' })).json();
  assert.match(one.message.text, /Don’t start with the code/);
  const two = await (await post(`${url}/message`, { text: 'What is the capital of France?' })).json();
  assert.match(two.message.text, /AI isn’t connected/);

  const back = await (await fetch(base + url)).json();
  assert.deepEqual([back.turns.length, back.userTurns, back.turns[0].ask], [2, 2, 'I want to build an app.']);
  assert.match((await (await post(`${url}/page`, {})).json()).error, /needs the AI/);

  await fetch(base + url, { method: 'DELETE' });
  assert.equal((await fetch(base + url)).status, 404);
});

test('a stream ends with the whole reply', async () => {
  const { id } = await (await post('/api/session', {})).json();
  const res = await post(`/api/session/${id}/message`, { text: 'I want to build an app.' }, { Accept: 'application/x-ndjson' });
  const events = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(events.at(-1).type, 'done');
  assert.ok(events.at(-1).message.text);
});

test('the site opens, and says who is on the team', async () => {
  assert.match(await (await fetch(`${base}/`)).text(), /What are you working on\?/);
  const { agents } = await (await fetch(`${base}/api/agents`)).json();
  assert.deepEqual(agents.map((a) => a.name), ['Spark', 'Scout', 'Frank', 'Step']);
});

test('other sites cannot use this one, and errors stay human', async () => {
  assert.equal((await post('/api/session', {}, { Origin: 'https://evil.example' })).status, 403);
  const { id } = await (await post('/api/session', {})).json();
  assert.match((await (await post(`/api/session/${id}/message`, { text: '  ' })).json()).error, /Type or say something/);
  assert.equal((await post(`/api/session/${id}/message`, { text: 'x'.repeat(4001) })).status, 413);
});

test('.env is read, and the shell still wins', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yougpt-')), '.env');
  fs.writeFileSync(file, '# note\nGEMINI_API_KEY="abc"\nGEMINI_MODEL=\nPORT=1\n');
  const env = { PORT: '9' };
  assert.equal(server.loadEnvFile(file, env), true);
  assert.deepEqual(env, { PORT: '9', GEMINI_API_KEY: 'abc' });
});
