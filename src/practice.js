'use strict';

// Practice mode: what the agents do with no Gemini key, and what steps in when
// a Gemini call fails halfway. Plain rules, but they work on the words you typed.

const { AGENTS } = require('./agents');

const KINDS = ['belief', 'guess', 'example', 'number', 'open', 'decision'];

const RULES = [
  ['open', /\?\s*$|\b(?:i (?:do not|don'?t) know|not sure|unsure|no idea|i wonder)\b/i],
  ['decision', /\b(?:i will|i'?ll|i'?m going to|i am going to|i(?:'ve| have)? decided|i choose|i(?:'m| am) dropping|i commit)\b/i],
  ['example', /\b(?:for example|for instance|e\.g\.|yesterday|last (?:night|week|month|time|year|sem(?:ester)?)|one time|when i|my (?:friend|mom|mother|dad|father|brother|sister|boss|client|teacher|roommate))\b/i],
  ['guess', /\b(?:probably|maybe|perhaps|i guess|i assume|i think|might|should|everyone|everybody|nobody|no one|always|never|obviously|people (?:want|need|would|will|like|hate))\b/i],
  ['number', /\d|\b(?:percent|half|double|twice|dozen|hundred|thousand|lakh|crore|million)\b/i],
];

/** The Listener by rules: split into sentences, keep the exact words, give each a kind. */
function sortWords(text) {
  const parts = String(text).match(/[^.!?\n]+[.!?]*/g) || [];
  return parts
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3)
    .slice(0, 6)
    .map((quote) => ({ quote, kind: (RULES.find(([, re]) => re.test(quote)) || ['belief'])[0] }));
}

const FUZZY = /\b(better|good|best|easy|easier|simple|success(?:ful)?|quality|value|smart(?:er)?|useful|productive|happy|impact|fun|important|useless|perfect|real|proper(?:ly)?|serious|interesting|scalable|unique|powerful)\b/i;
const ABSOLUTE = /\b(everyone|everybody|nobody|no one|always|never|obviously|nothing|everything|impossible|only)\b/i;
const VAGUE = /\b(a lot|lots|many|most|often|sometimes|expensive|cheap|soon|few|huge|small|big|too much|too many|long|slow|fast)\b/i;

/** A piece of their own sentence, copied exactly, short enough to quote. */
function snippet(text, max = 11) {
  const sentences = String(text).match(/[^.!?\n]+/g) || [''];
  const s = sentences.map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] || '';
  const words = s.split(/\s+/);
  return words.length <= max ? s : `${words.slice(0, max).join(' ').replace(/[,;:]$/, '')}…`;
}

const wordIn = (re, text) => (String(text).match(re) || [])[0];

const SMALLER = {
  director: 'Let’s make it easier. In a few words, what do you want in the end?',
  socratic: 'Let’s make it easier. Which word in your last message matters most?',
  critic: 'Let’s make it easier. What is one small thing that could go wrong?',
  analyst: 'Let’s make it easier. Which one part of this worries you most?',
  exampleSeeker: 'Let’s make it easier. Who is one person this affects?',
  summarizer: 'Let’s make it easier. Which one thing you said matters most to you?',
};

/** One question from one agent, built around what the person just wrote. */
function ask(agent, session, text, { smaller = false } = {}) {
  if (smaller) return SMALLER[agent.id];
  const fallback = agent.demo[session.userTurns % agent.demo.length];
  const said = snippet(text);
  const asked = (line) => session.turns.some((t) => t.question === line);
  const lines = {
    director: () => said && `“${said}”. How will you know this is solved?`,
    socratic: () => {
      const w = wordIn(FUZZY, text);
      return w ? `You said “${w}”. What do you mean by “${w}” here?` : said && `“${said}”. What makes you say that?`;
    },
    critic: () => {
      const w = wordIn(ABSOLUTE, text);
      return w ? `You said “${w}”. Can you think of one case where that isn’t true?` : said && `“${said}”. What would change your mind about this?`;
    },
    analyst: () => {
      const w = wordIn(VAGUE, text);
      return w ? `You said “${w}”. About how much is that, in numbers?` : null;
    },
    exampleSeeker: () => said && `“${said}”. Can you tell me about one time this really happened?`,
    summarizer: () => {
      const mine = session.marks.map((m) => m.quote).concat(sortWords(text).map((m) => m.quote));
      const unique = [...new Set(mine)].filter((q) => q.split(/\s+/).length <= 28).slice(-4);
      return unique.length > 1 ? `Here is what you have said so far:\n${unique.map((q) => `- ${q}`).join('\n')}\n${fallback}` : null;
    },
  };
  const line = lines[agent.id]();
  return line && !asked(line) ? line : fallback;
}

/** Why this question is worth answering now, said to the person in plain words. */
function noteFor(agent, text) {
  const fuzzy = wordIn(FUZZY, text);
  return {
    director: 'It helps to be clear about what you want in the end.',
    socratic: fuzzy ? `“${fuzzy}” can mean different things to different people.` : 'It helps to find the reason behind what you said.',
    critic: 'It is better to find a weak spot now than later.',
    analyst: 'A big problem is easier to see in parts and numbers.',
    exampleSeeker: 'One real example tells you more than a guess.',
    summarizer: 'You have said a lot, so this is a good time to look back.',
  }[agent.id];
}

// Fixed headings, so the finished page never gains a word that isn't theirs.
const PAGE = [
  ['decision', 'What I will do'],
  ['belief', 'What I believe'],
  ['example', 'What really happened'],
  ['number', 'The numbers'],
  ['guess', 'What I think, but have not checked'],
  ['open', 'What I still don’t know'],
];

function pageFrom(marks) {
  return PAGE
    .map(([kind, heading]) => ({
      kind, heading,
      lines: [...new Set(marks.filter((m) => m.kind === kind && !m.dropped).map((m) => m.quote))],
    }))
    .filter((s) => s.lines.length);
}

module.exports = { KINDS, PAGE, sortWords, snippet, ask, noteFor, pageFrom, AGENTS };
