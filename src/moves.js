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
  first_step: { agent: 'director', when: 'they have decided something but it has no day or first action', how: 'Ask for the one thing still missing from their plan: the day, or the first action.' },
  obstacle: { agent: 'director', when: 'they have a plan and have not said what could stop it', how: 'Ask what is most likely to get in the way.' },

  define: { agent: 'socratic', when: 'a word carries the whole sentence and could mean many things (better, success, ready, too late)', how: 'Quote that one word and ask what it means here.' },
  reason: { agent: 'socratic', when: 'they state something with no reason', how: 'Ask what makes them believe it. Not a bare “why”: point at the exact claim.' },
  root: { agent: 'socratic', when: 'they gave a cause that sounds like the first one that came to mind', how: 'Ask how they know that is the real cause.' },
  contradiction: { agent: 'socratic', when: 'two things they said do not fit together', how: 'Put the two next to each other, kindly, and ask about the gap between them. Only if they really pull apart.' },
  feeling: { agent: 'socratic', when: 'a fear or a feeling is steering the thinking', how: 'Ask what exactly the feeling they named is about. Never name a feeling they did not.' },

  weakest: { agent: 'critic', when: 'the whole thing rests on one claim about the world that nobody has tested (never on a feeling)', how: 'Ask what happens to the plan if that claim is not true.' },
  change_mind: { agent: 'critic', when: 'they are very sure of a fact (never of a feeling)', how: 'Ask what they would have to see to change their mind.' },
  went_wrong: { agent: 'critic', when: 'they are leaning towards a choice', how: 'Ask them to picture it one year later, gone badly, and to say what went wrong.' },
  other_side: { agent: 'critic', when: 'someone real would disagree, and that person has not been heard', how: 'Name that person from their story and ask what they would say.' },
  exception: { agent: 'critic', when: 'they said always, never, everyone or no one', how: 'Ask for one time or one person where it was not so.' },

  parts: { agent: 'analyst', when: 'the problem is one big lump', how: 'Ask which parts it has, or which single part is hardest.' },
  number: { agent: 'analyst', when: 'an amount, a time or a chance is vague or was never checked', how: 'Ask for the one rough number that matters most here.' },
  tradeoff: { agent: 'analyst', when: 'they talk only about what they gain, or only about what they lose', how: 'Ask about the side they left out.' },

  real_case: { agent: 'exampleSeeker', when: 'they talk in general', how: 'Ask what happened the last time it was real.' },
  worked_before: { agent: 'exampleSeeker', when: 'they say they can’t do something', how: 'Ask what was different at a time when they did manage it, even a little.' },
  test: { agent: 'exampleSeeker', when: 'they are guessing about something they could check', how: 'Ask how they could find out. Let them invent the check.' },

  mirror: { agent: 'summarizer', when: 'they have said a lot, or their view has moved', how: 'Lay out 2 to 4 of their own lines, exactly as written, then ask what stands out or what is missing.' },
  then_and_now: { agent: 'summarizer', when: 'what they say now differs from how they started', how: 'Put an early line next to a new one, and ask what changed.' },
  missing: { agent: 'summarizer', when: 'something obvious has not been mentioned at all', how: 'Ask what part of this they have not talked about yet.' },
};

// What each step of a chat is for, and when it is finished.
const STAGES = {
  frame: {
    goal: 'Get the real problem and what a good result looks like, in the human’s own words.',
    done: 'you can tell what they are trying to work out and what they want out of it. Said or clearly implied both count, and so does a yes-or-no choice once you know what pulls them each way',
    longest: 3,
    moves: ['outcome', 'real_problem', 'define', 'feeling', 'own_part'],
  },
  diverge: {
    goal: 'Get the facts under the problem: real cases, amounts, causes, people, what they already tried.',
    done: 'there is at least one real case or number, and you can name the belief that everything rests on',
    longest: 5,
    moves: ['real_case', 'number', 'root', 'reason', 'parts', 'define', 'own_options', 'worked_before', 'feeling', 'contradiction'],
  },
  challenge: {
    goal: 'Test the claim that everything rests on.',
    done: 'the claim that matters most has been tested against a fact, a case or the other side, and they kept it, changed it or dropped it',
    longest: 5,
    moves: ['weakest', 'contradiction', 'change_mind', 'exception', 'other_side', 'went_wrong', 'tradeoff', 'test', 'number'],
  },
  converge: {
    goal: 'Let them hear their own thinking and say what they now think.',
    done: 'they have said in their own words what they think now',
    longest: 3,
    moves: ['mirror', 'then_and_now', 'missing', 'tradeoff', 'contradiction', 'commit'],
  },
  commit: {
    goal: 'A decision in their own words, with a first step.',
    done: 'they have said what they will do and when, or that they decided not to act, or that they are finished',
    moves: ['commit', 'first_step', 'obstacle', 'missing'],
  },
};

module.exports = { MOVES, STAGES };
