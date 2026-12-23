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
  director: 'Smaller, then. Finish this in under ten words: I want to know whether... What comes next?',
  socratic: 'Smaller, then. Pick one word from what you wrote. What does that word mean to you?',
  critic: 'Smaller, then. What is one small thing that could go wrong with it?',
  analyst: 'Smaller, then. Name just one part of this. What does it depend on?',
  exampleSeeker: 'Smaller, then. Think of one person this touches. What did they last say about it?',
  summarizer: 'Smaller, then. Which one line of yours matters most to you?',
};

/** One question from one agent, built around what the person just wrote. */
function ask(agent, session, text, { smaller = false } = {}) {
  if (smaller) return SMALLER[agent.id];
  const fallback = agent.demo[session.userTurns % agent.demo.length];
  const said = snippet(text);
  const asked = (line) => session.turns.some((t) => t.question === line);
  const lines = {
    director: () => said && `“${said}”. What would you have to decide for this to be finished?`,
    socratic: () => {
      const w = wordIn(FUZZY, text);
      return w ? `You wrote “${w}”. What would someone actually see if that were true?` : said && `“${said}”. Why do you believe that?`;
    },
    critic: () => {
      const w = wordIn(ABSOLUTE, text);
      return w ? `You wrote “${w}”. Who or what is the first exception you can name?` : said && `“${said}”. What would have to be true for that to be wrong?`;
    },
    analyst: () => {
      const w = wordIn(VAGUE, text);
      return w ? `You wrote “${w}”. Roughly what number is that, and where did you get it?` : null;
    },
    exampleSeeker: () => said && `“${said}”. When did you last see that happen with your own eyes?`,
    summarizer: () => {
      const mine = session.marks.map((m) => m.quote).concat(sortWords(text).map((m) => m.quote));
      const unique = [...new Set(mine)].filter((q) => q.split(/\s+/).length <= 28).slice(-4);
      return unique.length > 1 ? `Your words so far:\n${unique.map((q) => `- ${q}`).join('\n')}\n${fallback}` : null;
    },
  };
  const line = lines[agent.id]();
  return line && !asked(line) ? line : fallback;
}

/** What the Director says to the agent it hands over to. */
function noteFor(agent, text) {
  const said = snippet(text, 8);
  const quoted = said ? `“${said}”` : 'that';
  return {
    director: `I'll take this one. ${quoted} still needs a frame.`,
    socratic: `${quoted} has a word in it nobody has pinned down. Start there.`,
    critic: `They said ${quoted} as if it were settled. Push on it.`,
    analyst: `${quoted} is one lump. Get them to take it apart.`,
    exampleSeeker: `${quoted} has nothing real under it yet. Ask for a case.`,
    summarizer: 'They have said enough to lose track. Read it back to them.',
  }[agent.id];
}

// Fixed headings, so the finished page never gains a word that isn't theirs.
const PAGE = [
  ['open', 'What I am still asking'],
  ['belief', 'What I believe'],
  ['guess', 'What I am assuming'],
  ['example', 'What I have seen'],
  ['number', 'What I can count'],
  ['decision', 'What I have decided'],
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
