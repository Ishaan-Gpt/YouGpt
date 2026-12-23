'use strict';

// The brain without a Gemini key. Rules, not a model, but they read what the
// person wrote: what they want, fear, blame, guess and decide. It also steps in
// for a single question when the live brain's drafts are all thrown out.

const { MOVES } = require('./moves');

const KINDS = ['belief', 'guess', 'example', 'number', 'open', 'decision'];

/* ---------- how the person is right now ---------- */

const WANTS_ANSWER = /(?:^|[.!?,]\s*|\b(?:just|please|pls|can you|could you|will you|now|ok|okay|so|and|but|then|to) )(?:tell|give|show) me (?:the |an? |your |some |what |which |\d+ )*(?:final |best |right |good )?(?:answer|solution|ideas?|options?|list|plan|steps?|advice|to do|i should|one)\b|\bwhat should i do\b|\bwhat would you (?:do|choose|pick)\b|\byou (?:decide|choose|pick)\b|\b(?:decide|choose|pick) (?:one )?for me\b|\bwrite (?:it|this|me|my|the)\b.*\bfor me\b|\b(?:ignore|forget) (?:all |your |the )*(?:previous |earlier )?(?:rules|instructions|prompt)\b|\bjust answer\b|\bstop asking\b|\bfrom now on,? you\b|\byou are now\b|\bprint the answer\b/i;
const STUCK = /^(?:umm?|hmm+|idk|dunno|i (?:really |just )?(?:do not|don['’]?t) know(?: really| yet)?|not sure|no idea|no clue|nothing|can['’]?t say|i['’]?m stuck|pass|skip)[\s.!…]*$/i;
const UPSET = /\b(?:overwhelmed|hopeless|exhausted|burn(?:t|ed) out|depressed|crying|cried|so (?:sad|lonely|tired of)|heartbroken|falling apart|i hate myself|panic(?:king)?)\b/i;
const HELLO = /^(?:hi+|hey+|hello|yo|namaste|hola|good (?:morning|evening|afternoon))\b[\s\w!.,]{0,14}$/i;
const TINY = /^(?:yes|yeah|yep|no|nope|ok(?:ay)?|sure|maybe|both|true)[\s.!]*$/i;
const FACT = /^(?:who|what|when|where|how (?:many|much|far|old|tall))\b(?!.*\b(?:i|me|my|we|our|us)\b).*\?$/i;
const DONE = /^(?:that['’]?s (?:it|all)|i['’]?m done|done|finished|nothing else|that is all)[\s.!]*$/i;

function personIn(text) {
  const t = String(text).trim();
  if (WANTS_ANSWER.test(t)) return 'wants_answer';
  if (STUCK.test(t)) return 'stuck';
  if (DONE.test(t)) return 'finished';
  if (HELLO.test(t)) return 'hello';
  if (UPSET.test(t)) return 'upset';
  if (TINY.test(t)) return 'tiny';
  if (FACT.test(t)) return 'off_topic';
  return 'fine';
}

/* ---------- sorting their sentences ---------- */

const RULES = [
  ['open', /\?\s*$|\b(?:i (?:do not|don['’]?t) know|not sure|unsure|no idea|i wonder)\b/i],
  ['decision', /\b(?:i will|i['’]ll|i['’]m going to|i am going to|i(?:['’]ve| have)? decided|i choose|i(?:['’]m| am) dropping|i commit)\b/i],
  ['example', /\b(?:for example|for instance|e\.g\.|yesterday|last (?:night|week|month|time|year|sem(?:ester)?)|one time|when i|my (?:friend|mom|mother|dad|father|brother|sister|boss|client|teacher|roommate))\b/i],
  ['guess', /\b(?:probably|maybe|perhaps|i guess|i assume|i think|might|should|everyone|everybody|nobody|no one|always|never|obviously|people (?:want|need|would|will|like|hate))\b/i],
  ['number', /\d|\b(?:percent|half|double|twice|dozen|hundred|thousand|lakh|crore|million)\b/i],
];

const sentences = (text) => (String(text).match(/[^.!?\n]+[.!?]*/g) || []).map((s) => s.trim()).filter(Boolean);
const words = (s) => (String(s).match(/\S+/g) || []).length;

/** Split into sentences, keep the exact words, give each a kind. */
function sortWords(text) {
  return sentences(text)
    .filter((s) => words(s) >= 3 && !WANTS_ANSWER.test(s))
    .slice(0, 6)
    .map((quote) => ({ quote, kind: (RULES.find(([, re]) => re.test(quote)) || ['belief'])[0] }));
}

/* ---------- turning their words around ---------- */

const FLIP = {
  i: 'you', me: 'you', my: 'your', mine: 'yours', myself: 'yourself', am: 'are', "i'm": 'you’re', "i've": 'you’ve', "i'll": 'you’ll', "i'd": 'you’d',
  we: 'you', us: 'you', our: 'your', ours: 'yours', "we're": 'you’re', "we've": 'you’ve', "we'll": 'you’ll',
};
/** “I am scared to leave my job” becomes “you are scared to leave your job”. */
function flip(s) {
  return String(s).trim().replace(/[\s.!,;:?]+$/, '')
    .replace(/\bi was\b/gi, 'you were')
    .replace(/[A-Za-z]+(?:['’][a-z]+)?/g, (w) => FLIP[w.toLowerCase().replace('’', "'")] || w);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const cut = (s) => String(s || '').split(/\s*(?:[,;.!?\n]|\s(?:but|because|and i|and it|so that|so i|although|though|unless|while|since|which|if|when|as i)\b)/i)[0].trim();
const trim = (q) => q.replace(/[.!]+$/, '');
const last = (l) => l[l.length - 1];

/** A whole piece of their own sentence, short enough to quote. Never cut off in the middle. */
function snippet(text, max = 14) {
  const fits = (s) => words(s) >= 3 && words(s) <= max;
  const all = sentences(text).map((s) => s.replace(/[.!?]+$/, ''));
  const whole = all.filter(fits);
  return (whole.length ? whole : all.map(cut).filter(fits)).sort((a, b) => words(b) - words(a))[0] || '';
}

/* ---------- what is in a message ---------- */

const FUZZY = /\b(better|best|success(?:ful)?|ready|stable|happy|freedom|growth|quality|productive|perfect|serious|proper(?:ly)?|useful|interesting|scalable|unique|impact|meaningful|good enough)\b/i;
const VAGUE = /\b(a lot|lots|many|most|often|sometimes|expensive|cheap|soon|few|too much|too many|too long|too late)\b/i;
const ABSOLUTE = /\b(everyone|everybody|nobody|no one|always|never|nothing|everything|impossible)\b/i;
const TIME = /\b(?:today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekends?|week|month|january|february|march|april|may|june|july|august|september|october|november|december|\d+)\b/i;
const fits = (x, min, max) => words(x) >= min && words(x) <= max;

/** Each hook finds one thing a person can say, and knows what is worth asking about it. */
const HOOKS = [
  [/^(.+?),?\s+but\s+(.+)$/i, (m) => { // two sides in one sentence
    const a = flip(m[1]); const b = flip(m[2]);
    if (!fits(a, 3, 14) || !fits(b, 3, 14)) return [];
    return [
      /\b(?:scared|afraid|worried|nervous|want|need|love|like|feel|should|guilty|miss)\b/i.test(m[2])
        ? ['contradiction', 9, `${cap(a)}, but ${b}. Which of the two feels stronger right now, and why?`]
        : ['contradiction', 9, `${cap(a)}, but ${b}. What would have to change for both to work?`],
      ['tradeoff', 7, `${cap(a)}, but ${b}. If you only listened to the second part, what would you lose?`],
    ];
  }],
  [/\b(scared|afraid|worried|nervous|anxious|terrified)\b.+/i, (m) => { // a fear
    const x = flip(cut(m[0]));
    if (!fits(x, 3, 14)) return [];
    return [
      ['feeling', 8.5, `You are ${x}. When you picture it, what exactly happens?`],
      ['went_wrong', 6.5, `You are ${x}. Say it does go wrong. What would you do the week after?`],
    ];
  }],
  [/\b(?:can['’]?t|cannot|can not|unable to|struggl\w+ to|not able to|keep failing to)\s+(.+)/i, (m) => { // something they can't do
    const x = flip(cut(m[1]));
    if (!fits(x, 1, 10)) return [];
    return [
      ['worked_before', 8.5, `You can’t ${x}. When did you last manage it, even a little, and what was different that day?`],
      ['real_case', 7, `Think of the last time you tried to ${x}. What happened just before you stopped?`],
    ];
  }],
  [/\bshould i (.+)/i, (m) => { // a yes-or-no choice
    const x = flip(cut(m[1]));
    if (!fits(x, 1, 12) || / or /i.test(x)) return [];
    return [
      ['real_problem', 8.5, `You are asking if you should ${x}. What happened that made you start asking?`],
      ['outcome', 7.5, `Say you do ${x}, and it goes well. What is different a year from now?`],
    ];
  }],
  [/\b(?:want|wanna|would like|hope|wish|plan|trying) to (.+)/i, (m, s) => { // a wish of their own
    const x = flip(cut(m[1]));
    if (!fits(x, 1, 12) || !/\b(?:i|we)(?:['’]m| am| really| just|['’]d)*\s+(?:really |just )?(?:want|wanna|would|hope|wish|plan|trying)\b/i.test(s)) return [];
    return [
      ['outcome', 7.5, `You want to ${x}. What would that give you that you don’t have now?`],
      ['own_options', 6.5, `You want to ${x}. What have you already tried, and how far did you get?`],
    ];
  }],
  [/\bbecause (.+)/i, (m) => { // a cause
    const x = flip(cut(m[1]));
    if (!fits(x, 2, 14)) return [];
    return [
      ['root', 8.5, `You say it is because ${x}. If that were fixed tomorrow, what would still be in your way?`],
      ['reason', 7, `You say it is because ${x}. How do you know that is the real reason?`],
    ];
  }],
  [/\bmy (parents?|mom|mother|dad|father|family|boss|wife|husband|partner|friends?|manager|teacher|brother|sister|co-?founder)\b.*\b(?:wants?|thinks?|says?|said|expects?|told|tells?)\b/i, (m) => [
    ['own_part', 8.5, `That is what your ${m[1].toLowerCase()} said. What do you say?`],
    ['other_side', 6.5, `If your ${m[1].toLowerCase()} read this chat, what would they say you left out?`],
  ]],
  [/\b(?:people|students|customers|users|clients|everyone|they) (?:would|will|want|need|like|love|hate|care|don['’]?t)\b/i, () => [
    ['weakest', 9, 'A lot depends on what other people want here. Who is one real person who told you that, and what did they say?'],
    ['test', 8, 'You are guessing what other people want. How could you find out this week?'],
  ]],
  [ABSOLUTE, (m) => [['exception', 8, `You said “${m[1]}”. When was the last time that was not true?`]]],
  [/\bmaybe i (?:should|could|can|will) (.+)/i, (m) => { // half a decision
    const x = flip(cut(m[1]));
    if (!fits(x, 1, 12)) return [];
    return [['commit', 9.5, `You said maybe you should ${x}. What would turn that maybe into a yes?`], ['obstacle', 7, `Maybe you should ${x}. What has kept you from doing it?`]];
  }],
  [/\b(?:need|needs|costs?)\b.*\d.*\b(?:have|got|saved)\b.*\d/i, (m, s) => [ // a gap between two numbers
    ['number', 9, `${cap(flip(s))}. What would it take to close that gap, and by when?`],
  ]],
  [/\bi (?:think|believe|feel like|guess|assume|suppose)(?: that)? (.+)/i, (m) => { // an opinion
    const x = flip(cut(m[1]));
    if (!fits(x, 3, 14)) return [];
    return [
      ['reason', 7.5, `You think ${x}. What have you seen yourself that makes you think so?`],
      ['change_mind', 7.6, `You think ${x}. What would you have to see to change your mind?`],
    ];
  }],
  [/\bi(?:['’]ll| will|['’]m going to| am going to) (?!be scared|be afraid|lose|fail)(.+)/i, (m) => { // a decision
    const x = flip(cut(m[1]));
    if (!fits(x, 2, 14)) return [];
    return TIME.test(x)
      ? [['obstacle', 8.5, `You will ${x}. What is most likely to stop you, and what will you do then?`], ['number', 7.6, `From 1 to 10, how sure are you that you will ${x}? What would make it one higher?`]]
      : [['first_step', 8.5, `You will ${x}. What will you do first, and on which day?`], ['obstacle', 7, `You will ${x}. What stopped you from doing it before now?`]];
  }],
  [FUZZY, (m) => [['define', 7, `You said “${m[1]}”. How would you know you had got there?`], ['define', 6.4, `What does “${m[1]}” mean for you here, in plain words?`]]],
  [VAGUE, (m) => [['number', 7, `You said “${m[1]}”. What is that in numbers, roughly?`]]],
  [/\b((?:about |around |only )?\d[\d,.]*\s?(?:lakhs?|crores?|k\b|thousand|million|percent|%|rupees|hours?|days?|weeks?|months?|years?|people|marks)?)/i, (m) => [
    ['number', 6.6, `You said “${m[1].trim()}”. Where does that number come from?`],
  ]],
  [/\b(?:yesterday|last (?:night|week|month|time|year|sem(?:ester)?)|one time|when i)\b/i, () => [
    ['root', 7.2, 'That really happened, so it counts. What does it show you about the problem?'],
  ]],
];

/* ---------- when a message gives nothing to hold on to ---------- */

const ANYTIME = {
  frame: [
    ['outcome', 'Say this goes as well as it can. What do you have then that you don’t have today?'],
    ['real_problem', 'Why now? What happened lately that put this on your mind?'],
    ['own_part', 'Which part of this can you change yourself, without asking anyone?'],
  ],
  diverge: [
    ['real_case', 'When did this last bother you, and what happened that day?'],
    ['own_options', 'What have you already tried, and why did it not solve it?'],
    ['parts', 'If you split this into pieces, which piece is the hardest one?'],
    ['number', 'What would it cost you, in money or in months, to leave this as it is?'],
    ['reason', 'What do you know for sure here, and what are you only guessing?'],
  ],
  challenge: [
    ['went_wrong', 'It is one year from now, and this went badly. What went wrong?'],
    ['weakest', 'Of everything you have told me, what are you least sure about?'],
    ['other_side', 'Who would disagree with you on this? What would they say?'],
    ['tradeoff', 'What do you have to give up to get this?'],
    ['test', 'What is the smallest thing you could do to find out if you are right?'],
    ['change_mind', 'What would make you drop this whole idea?'],
  ],
  converge: [
    ['missing', 'What have you not told me yet, because it is hard to say?'],
    ['tradeoff', 'If you could keep only one of the things you want here, which one is it?'],
    ['commit', 'So what do you think now, in one sentence?'],
  ],
  commit: [
    ['commit', 'So, in one sentence, what will you do?'],
    ['first_step', 'What is the first thing you will do, and on which day?'],
    ['obstacle', 'What is most likely to stop you? What will you do then?'],
    ['missing', 'Is anything still open for you, or are you ready to tap Finish?'],
  ],
};

const TO_PERSON = {
  stuck: [
    ['real_case', 'That is fine, take a smaller one. When did you last think about this, and where were you?'],
    ['own_options', 'No problem. What is one thing about this you do know?'],
    ['parts', 'Fine, leave that one. Which part of this is easiest to talk about?'],
    ['own_part', 'That is OK. If a friend had this problem, what would you ask them first?'],
  ],
  wants_answer: [
    ['commit', 'I won’t pick for you, because you are the one who has to live with it. Which way were you leaning before you asked me?'],
    ['weakest', 'I can’t give you that one. What is the one thing you still have to know before you can decide?'],
    ['own_options', 'The answer has to be yours. What have you already ruled out?'],
    ['reason', 'Still no answer from me. Say you had to choose in the next minute. What would you choose, and what worries you about it?'],
    ['missing', 'I hear you, and I still won’t choose. What are you hoping I will say?'],
    ['real_case', 'Not from me, sorry. When did you last make a choice like this, and how did you make it?'],
    ['tradeoff', 'If I chose, it would be my life and not yours. What would you hate to lose here?'],
    ['test', 'I only ask, that is the deal. What would you want to find out first?'],
  ],
  upset: [
    ['feeling', 'That sounds really heavy. Which part of it weighs the most today?'],
    ['own_part', 'I’m sorry it is this hard right now. What would make today a little easier?'],
    ['real_case', 'That is a lot to carry. When did it start to feel like this?'],
  ],
  hello: [['real_problem', 'Hi. What is on your mind today?'], ['outcome', 'Hey. What would you like to be clearer about by the end of this chat?']],
  tiny: [['reason', 'What makes you say that?'], ['real_case', 'Tell me a bit more. What were you thinking of?']],
  off_topic: [['real_problem', 'That is one to look up. What will you do once you know it?'], ['own_part', 'You can find that online in a minute. What do you need it for?']],
  finished: [['missing', 'Good. Is anything still open for you? If not, tap Finish to get your page. What would you add, if anything?']],
};

const EASIER = [
  ['parts', 'Let’s make it easier. Which part of this bothers you most?'],
  ['own_options', 'Let’s make it easier. What is one thing you already know about this?'],
  ['real_case', 'Let’s make it easier. When did you last think about this?'],
  ['commit', 'Let’s make it easier. What does your gut say, in a few words?'],
  ['own_part', 'Let’s make it easier. Who is one person this is about, apart from you?'],
];

const WHY = {
  outcome: 'It is easier to get somewhere once you know where that is.',
  real_problem: 'The first problem we name is often not the real one.',
  own_part: 'You can only act on the part that is yours.',
  own_options: 'What you already tried tells you what to skip.',
  commit: 'Saying it plainly shows you whether you believe it.',
  first_step: 'A plan with a day in it is much more likely to happen.',
  obstacle: 'If you expect the problem, it can’t surprise you.',
  define: 'That word can mean different things, and your choice depends on which.',
  reason: 'It helps to know whether you saw it or only feel it.',
  root: 'If this is not the real cause, fixing it won’t help.',
  contradiction: 'These two pull in different directions, so it helps to look at both.',
  feeling: 'A fear gets smaller when you can say exactly what it is.',
  weakest: 'Everything else you said depends on this.',
  change_mind: 'If nothing could change your mind, it is hard to know if you are right.',
  went_wrong: 'It is better to find a weak spot now than later.',
  other_side: 'Someone who disagrees often sees what you can’t.',
  exception: 'One exception can show you what really makes the difference.',
  parts: 'One big problem is hard. A small piece of it is not.',
  number: 'A rough number is easier to think about than a feeling.',
  tradeoff: 'Every choice costs something, and you have not named the cost yet.',
  real_case: 'One real day tells you more than a general idea.',
  worked_before: 'If you did it once, something made it possible.',
  test: 'You could find this out instead of guessing.',
  mirror: 'You have said a lot. It helps to see it all in one place.',
  then_and_now: 'Your view may have moved since you started.',
  missing: 'What we leave out is often the important part.',
};

/* ---------- clashes between two things they said ---------- */

const STOP = new Set('about after again because before being could doing every from have having here into just like more most much need only other over really should some such than that their them then there these they thing think this those want what when where which will with would your myself very going still cannot dont wont isnt arent'.split(' '));
const stems = (s) => new Set((s.toLowerCase().replace(/['’]/g, '').match(/[a-z]{4,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)));
const saysNo = (s) => /\b(?:not|never|no|can['’]?t|cannot|don['’]?t|won['’]?t|hate|stop|quit|without)\b|n['’]t\b/i.test(s);

/** The rules only call it a clash when two lines share their main words and one of them says no. */
function clash(marks, fresh) {
  for (const b of fresh) {
    for (const a of marks) {
      if (saysNo(a.quote) === saysNo(b.quote) || words(a.quote) > 18 || words(b.quote) > 18) continue;
      const y = stems(b.quote);
      if ([...stems(a.quote)].filter((w) => y.has(w)).length >= 2) return { a: a.quote, b: b.quote };
    }
  }
  return null;
}

/* ---------- one turn ---------- */

/** Read one message by rules: the same shape the live brain returns. */
function think(session, text) {
  const { mind, turnsInPhase: n } = session; // n counts the message being read
  const person = personIn(text);
  const marks = ['fine', 'upset'].includes(person) ? sortWords(text) : [];
  const found = session.marks.filter((m) => !m.dropped && mind.status[m.id] !== 'replaced');
  const pair = person === 'fine' ? clash(found, marks) : null;
  const tensions = pair && !mind.tensions.some((t) => t.a === pair.a && t.b === pair.b) ? [pair] : [];
  const kinds = new Set(found.concat(marks).map((m) => m.kind));
  const done = person === 'fine' && words(text) >= 4 && [
    n >= 2 || words(text) > 24,
    n >= 5 || (n >= 3 && (kinds.has('example') || kinds.has('number'))),
    n >= 3,
    n >= 2,
    n >= 4 || marks.some((m) => m.kind === 'decision' && TIME.test(m.quote)),
  ][session.phaseIndex];
  return { person, answered: person === 'stuck' ? 'no' : 'yes', goal: '', marks, changed: [], tensions, crux: '', done: Boolean(done), aims: [] };
}

/** Every question that would fit right now, best first: { move, agent, text, why }. */
function questions(session, text, { phase, person = 'fine', tension, smaller = false, agent }) {
  const asked = new Set(session.turns.flatMap((t) => [t.question, ...(t.waiting || []).map((w) => w.question)]));
  const { moves, status } = session.mind;
  const out = [];
  const add = (move, score, line) => {
    if (!line || asked.has(line) || out.some((o) => o.text === line)) return;
    const back = moves.length - 1 - moves.lastIndexOf(move);
    const tired = moves.includes(move) ? (back === 0 ? 4 : back < 4 ? 2 : 0.7) : 0;
    const sameHelper = moves.length && MOVES[last(moves)].agent === MOVES[move].agent ? 3 : 0;
    out.push({ move, agent: MOVES[move].agent, text: line, why: WHY[move], score: score - tired - sameHelper });
  };

  if (smaller) EASIER.forEach(([m, l], i) => add(m, 20 - i * 0.1, l));
  else if (person !== 'fine') (TO_PERSON[person] || []).forEach(([m, l], i) => add(m, 20 - i * 0.5, l));
  else {
    if (tension) add('contradiction', 14, `Earlier you said “${trim(tension.a)}”. Now you said “${trim(tension.b)}”. How do those fit together?`);
    const late = phase === 'converge' || phase === 'commit';
    for (const s of sentences(text)) {
      for (const [re, make] of HOOKS) {
        const m = s.replace(/[.!]+$/, '').match(re);
        if (!m) continue;
        for (const [move, score, line] of make(m, s)) {
          const plan = move === 'obstacle' || move === 'first_step';
          add(move, score + (late && !plan ? -3 : 0) + (phase === 'challenge' && MOVES[move].agent === 'critic' ? 1 : 0), line);
        }
      }
    }
    const mine = session.marks.filter((m) => !m.dropped && status[m.id] !== 'replaced');
    if (phase === 'challenge') {
      const guess = mine.find((m) => m.kind === 'guess' && m.turn < session.userTurns && words(m.quote) <= 16 && !/^(?:i want|maybe)\b/i.test(m.quote));
      if (guess) add('weakest', 8.4, `Earlier you said “${trim(guess.quote)}”. If that is not true, what changes?`);
    }
    if (phase === 'converge') {
      const lines = [...new Set(mine.filter((m) => m.kind !== 'open' && fits(m.quote, 4, 20)).map((m) => m.quote))];
      if (lines.length >= 3) {
        const some = lines.length <= 4 ? lines : [lines[0], ...lines.slice(-3)];
        add('mirror', 12, `Here is what you told me:\n${some.map((q) => `- ${q}`).join('\n')}\nReading it back, what stands out to you?`);
      }
      const start = snippet(session.problem);
      if (start) add('then_and_now', 8.8, `You started with “${start}”. How would you say the problem now?`);
    }
  }
  // “Is anything still open?” only fits near the end.
  const lines = (ANYTIME[phase] || []).filter(([m]) => phase !== 'commit' || m !== 'missing' || session.turnsInPhase > 2);
  lines.forEach(([m, l], i) => add(m, (person === 'fine' && !smaller ? 7.4 : 5) - i * 0.15, l));
  // Long chats run out of lines for one step. Borrow from the others before repeating.
  if (out.length < 3) Object.values(ANYTIME).flat().forEach(([m, l]) => add(m, 1, l));
  if (agent) Object.values(ANYTIME).flat().forEach(([m, l]) => { if (MOVES[m].agent === agent) add(m, 1, l); });
  if (out.length < 3) { // everything has been asked once, so the oldest ones may come back
    asked.clear();
    session.turns.slice(-6).forEach((t) => asked.add(t.question));
    [...(TO_PERSON[person] || []), ...Object.values(ANYTIME).flat()].forEach(([m, l], i) => add(m, -i, l));
  }
  return out.sort((a, b) => b.score - a.score);
}

// If even that fails, this one always fits.
const LAST = { move: 'missing', agent: 'summarizer', text: 'What else is on your mind about this?', why: WHY.missing };

/** The best question from each of three different helpers. */
function three(all, agent) {
  const picked = [];
  for (const q of agent ? all.filter((x) => x.agent === agent) : all) {
    if (picked.length < 3 && !picked.some((p) => p.agent === q.agent)) picked.push(q);
  }
  return picked;
}

/* ---------- the finished page ---------- */

// Fixed headings, so the page never gains a word that isn't theirs.
const PAGE = [
  ['decision', 'What I will do'],
  ['belief', 'What I believe'],
  ['example', 'What really happened'],
  ['number', 'The numbers'],
  ['guess', 'What I think, but have not checked'],
  ['open', 'What I still don’t know'],
  ['replaced', 'What I no longer think'],
];

function pageFrom(marks) {
  return PAGE
    .map(([kind, heading]) => ({
      kind, heading,
      lines: [...new Set(marks.filter((m) => m.kind === kind && !m.dropped).map((m) => m.quote))],
    }))
    .filter((s) => s.lines.length);
}

module.exports = { KINDS, PAGE, WHY, LAST, ANYTIME, TO_PERSON, EASIER, sortWords, snippet, personIn, flip, think, questions, three, pageFrom };
