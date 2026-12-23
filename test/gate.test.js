'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { check } = require('../src/gate');
const practice = require('../src/practice');

const theirWords = 'I want to build an app for hostel food. Everyone hates the mess food. I never asked anyone.';

test('the gate stops replies that do the thinking', () => {
  const leaks = [
    'You should interview ten students first. Does that work?',
    'I suggest a WhatsApp bot. What do you think?',
    'The answer is distribution. Do you agree?',
    'How about building a rating app?',
    'What if you built a menu tracker instead?',
    'Here are some ideas to start with. Which one do you like?',
    '1. A rating app\n2. A menu bot\nWhich one do you want?',
    'Start by launching a small survey. When will you do it?',
    'Try a landing page. What would it say?',
    'Focus on one hostel. Which one?',
    'I think you should quit. Do you agree?',
    'What you need to do is call him. When will you?',
    'It seems that you need to rest. When will you?',
    'Option A is cheaper. Which do you pick?',
  ];
  for (const draft of leaks) assert.equal(check(draft, { theirWords }).ok, false, draft);
});

test('the gate lets real questions through', () => {
  const fine = [
    'You wrote “Everyone hates the mess food”. Who is the first person you can name who does not?',
    'What does “build” mean here, in plain words?',
    'Pick the claim you are least sure of. What is it standing on?',
    'I won’t answer that one for you. What do you already suspect?',
    'What if you’re wrong about that?',
    'What would you need to see to say it is going well?',
    'Your father said you should go. What would you do if he had said nothing?',
    'Nobody asked, but you took it that you should stay. What made you think so?',
    'Start by telling me what “done” looks like. What would you see?',
  ];
  for (const draft of fine) assert.deepEqual(check(draft, { theirWords }).reasons, [], draft);
});

test('the gate catches words they never said', () => {
  const r = check('You wrote “students will pay for this”. Why?', { theirWords });
  assert.equal(r.reasons[0].code, 'misquote');
  const mirror = check('Your words:\n- Everyone hates the mess food\n- Students will pay\nWhat is missing?', { theirWords, agentId: 'summarizer' });
  assert.equal(mirror.reasons[0].code, 'misquote');
});

test('every built-in question passes the gate', () => {
  const lines = [...Object.values(practice.ANYTIME).flat(), ...Object.values(practice.TO_PERSON).flat(), ...practice.EASIER];
  for (const [, line] of lines) assert.deepEqual(check(line, {}).reasons, [], line);
});

test('the listener sorts by rules and keeps the exact words', () => {
  const marks = practice.sortWords('Everyone hates the mess food. Yesterday my friend skipped dinner. It costs 60 rupees. I will ask five people tomorrow. Do they care?');
  assert.deepEqual(marks.map((m) => m.kind), ['guess', 'example', 'number', 'decision', 'open']);
});
