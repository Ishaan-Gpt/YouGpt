'use strict';

// How a good thinking partner pushes a person's thinking.
// Every question YouGpt asks is one of these moves, aimed at something the
// person really said. The live brain picks moves by reading the whole chat.
// Practice mode picks them with rules. Both use this one list.

const MOVES = {
  outcome: { agent: 'director', when: 'it is not clear what a good end result looks like', how: 'Ask what they would see or have if this went well. Make it concrete.' },
  real_problem: { agent: 'director', when: 'what they brought looks like a symptom, or like somebody else’s goal', how: 'Ask what is behind it, or what made this matter now.' },
  own_part: { agent: 'director', when: 'they mostly talk about things or people they do not control', how: 'Ask which part of it is in their own hands.' },
  own_options: { agent: 'director', when: 'they feel stuck between too few choices, or they never named any', how: 'Ask what they have already thought of or ruled out. Never name an option yourself.' },
  commit: { agent: 'director', when: 'they lean one way but have not said it plainly', how: 'Ask what they will do, said in one sentence.' },
  first_step: { agent: 'director', when: 'they have decided something but it has no day or first action', how: 'Ask what they will do first, or on which day.' },
  obstacle: { agent: 'director', when: 'they have a plan and have not said what could stop it', how: 'Ask what is most likely to stop them, and what they would do then.' },

  define: { agent: 'socratic', when: 'a word carries the whole sentence and could mean many things (better, success, ready, too late)', how: 'Quote that one word and ask what it means here.' },
  reason: { agent: 'socratic', when: 'they state something with no reason', how: 'Ask what makes them believe it. Not a bare “why”: point at the exact claim.' },
  root: { agent: 'socratic', when: 'they gave a cause that sounds like the first one that came to mind', how: 'Ask how they know that is the real cause, or what sits behind it.' },
  contradiction: { agent: 'socratic', when: 'two things they said do not fit together', how: 'Put both next to each other in their own words, kindly, and ask how both can be true.' },
  feeling: { agent: 'socratic', when: 'a fear or a feeling is steering the thinking', how: 'Take the feeling seriously, then ask what exactly it is about.' },

  weakest: { agent: 'critic', when: 'the whole thing rests on one claim nobody has tested', how: 'Quote that claim and ask what happens to the plan if it is not true.' },
  change_mind: { agent: 'critic', when: 'they are very sure', how: 'Ask what they would have to see to change their mind.' },
  went_wrong: { agent: 'critic', when: 'they are leaning towards a choice', how: 'Ask them to picture it one year later, gone badly, and to say what went wrong.' },
  other_side: { agent: 'critic', when: 'someone real would disagree, and that person has not been heard', how: 'Name that person from their story and ask what they would say.' },
  exception: { agent: 'critic', when: 'they said always, never, everyone or no one', how: 'Ask for one time or one person where it was not so.' },

  parts: { agent: 'analyst', when: 'the problem is one big lump', how: 'Ask which parts it has, or which single part is hardest.' },
  number: { agent: 'analyst', when: 'an amount, a time or a chance is vague or was never checked', how: 'Ask for a rough number, or where the number came from.' },
  tradeoff: { agent: 'analyst', when: 'they talk only about what they gain, or only about what they lose', how: 'Ask about the side they left out.' },

  real_case: { agent: 'exampleSeeker', when: 'they talk in general', how: 'Ask for the last time it really happened, and what happened then.' },
  worked_before: { agent: 'exampleSeeker', when: 'they say they can’t do something', how: 'Ask about a time when they did manage it, even a little, and what was different.' },
  test: { agent: 'exampleSeeker', when: 'they are guessing about something they could check', how: 'Ask how they could find out. Let them invent the check.' },

  mirror: { agent: 'summarizer', when: 'they have said a lot, or their view has moved', how: 'Lay out 2 to 4 of their own lines, exactly as written, then ask what stands out or what is missing.' },
  then_and_now: { agent: 'summarizer', when: 'what they say now differs from how they started', how: 'Quote an early line and a new one, and ask what changed.' },
  missing: { agent: 'summarizer', when: 'something obvious has not been mentioned at all', how: 'Ask whether there is anything they have been avoiding. Do not say what it is.' },
};

// What each step of a chat is for, and when it is finished.
const STAGES = {
  frame: {
    goal: 'Get the real problem and what a good result looks like, in the human’s own words.',
    done: 'they have said both what the problem is and what they want instead',
    moves: ['outcome', 'real_problem', 'define', 'feeling', 'own_part'],
  },
  diverge: {
    goal: 'Get the facts under the problem: real cases, amounts, causes, people, what they already tried.',
    done: 'there is at least one real example or number, and the main cause or belief is on the table',
    moves: ['real_case', 'number', 'root', 'reason', 'parts', 'define', 'own_options', 'worked_before', 'feeling', 'contradiction'],
  },
  challenge: {
    goal: 'Test the claim that everything rests on.',
    done: 'the claim that matters most has been tested against a fact, a case or the other side, and they kept it, changed it or dropped it',
    moves: ['weakest', 'contradiction', 'change_mind', 'exception', 'other_side', 'went_wrong', 'tradeoff', 'test', 'number'],
  },
  converge: {
    goal: 'Let them hear their own thinking and say what they now think.',
    done: 'they have said in their own words what they think now',
    moves: ['mirror', 'then_and_now', 'missing', 'tradeoff', 'contradiction', 'commit'],
  },
  commit: {
    goal: 'A decision in their own words, with a first step.',
    done: 'they have said what they will do and when, or that they decided not to act, or that they are finished',
    moves: ['commit', 'first_step', 'obstacle', 'missing'],
  },
};

module.exports = { MOVES, STAGES };
