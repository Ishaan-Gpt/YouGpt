'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { AGENTS, CORE_RULE } = require('../src/agents');
const { createSession, nextTurn } = require('../src/session');
const server = require('../src/server');

test('core rule forbids giving final answers', () => {
  assert.match(CORE_RULE, /NEVER give a final answer/);
  assert.match(CORE_RULE, /outsource the thinking TO the human/);
});

test('all six agents exist', () => {
  assert.deepEqual(Object.keys(AGENTS).sort(), ['analyst', 'critic', 'director', 'exampleSeeker', 'socratic', 'summarizer']);
});

test('demo mode turn asks a question and records history', async () => {
  delete process.env.GEMINI_API_KEY;
  const session = createSession({ topic: 't', problem: 'p' });
  const result = await nextTurn(session, 'I think the problem is distribution.');
  assert.equal(result.mode, 'demo');
  assert.match(result.message.text, /\?/);
  assert.equal(session.turns.length, 1);
  assert.equal(session.turns[0].text, 'I think the problem is distribution.');
  assert.equal(session.userTurns, 1);
});

test('empty user text is rejected', async () => {
  const session = createSession({});
  await assert.rejects(() => nextTurn(session, '   '), /Type or say something/);
});

test('server health, agents and session flow', async () => {
  delete process.env.GEMINI_API_KEY;
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'demo');

    const agents = await (await fetch(`${base}/api/agents`)).json();
    assert.equal(agents.agents.length, 6);
    assert.equal(agents.phases.length, 5);

    const created = await (
      await fetch(`${base}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'exams', problem: 'I cannot start studying' }),
      })
    ).json();
    assert.ok(created.id);

    const turn = await (
      await fetch(`${base}/api/session/${created.id}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'I avoid it because the syllabus feels huge.' }),
      })
    ).json();
    assert.match(turn.message.text, /\?/);
    assert.ok(turn.phase.label);

    const home = await (await fetch(`${base}/`)).text();
    assert.match(home, /YouGpt asks/i);
  } finally {
    server.close();
  }
});
