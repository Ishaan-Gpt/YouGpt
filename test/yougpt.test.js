'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { AGENTS, CORE_RULE, phaseForTurn, pickAgent, systemPromptFor } = require('../src/agents');
const { createSession, nextTurn } = require('../src/session');
const server = require('../src/server');

test('core rule forbids giving final answers', () => {
  assert.match(CORE_RULE, /NEVER give a final answer/);
  assert.match(CORE_RULE, /outsource the thinking TO the human/);
});

test('all six agents exist with prompts and demo lines', () => {
  assert.deepEqual(Object.keys(AGENTS).sort(), [
    'analyst', 'critic', 'director', 'exampleSeeker', 'socratic', 'summarizer',
  ]);
  for (const agent of Object.values(AGENTS)) {
    assert.ok(agent.prompt.length > 50, agent.id);
    assert.ok(agent.demo.length >= 3, agent.id);
    assert.ok(agent.demo.every((d) => d.includes('?')), `${agent.id} demo lines must ask`);
  }
});

test('phases advance with user turns', () => {
  assert.equal(phaseForTurn(1).id, 'frame');
  assert.equal(phaseForTurn(3).id, 'diverge');
  assert.equal(phaseForTurn(6).id, 'challenge');
  assert.equal(phaseForTurn(9).id, 'converge');
  assert.equal(phaseForTurn(20).id, 'commit');
});

test('director never repeats the same agent twice in a row', () => {
  const session = createSession({ topic: 't', problem: 'p' });
  let last = null;
  for (let i = 1; i <= 14; i += 1) {
    session.userTurns = i;
    const { agent } = pickAgent(session);
    assert.notEqual(agent.id, last);
    last = agent.id;
  }
});

test('system prompt carries the rule, topic and problem', () => {
  const session = createSession({ topic: 'hackathons', problem: 'picking ideas' });
  const prompt = systemPromptFor(AGENTS.critic, session);
  assert.match(prompt, /NEVER give a final answer/);
  assert.match(prompt, /hackathons/);
  assert.match(prompt, /picking ideas/);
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
