'use strict';

// Practice mode: what the site says when there is no Gemini key. It can't think,
// so it doesn't pretend to. It has a few short, useful notes on what people ask
// most, and for everything else it says plainly that the AI is not connected.

const NOTES = [
  {
    when: /\b(app|website|site|software|startup|product)\b/i,
    lead: 'frank',
    reply: 'Don’t start with the code. Start with ten people who have the problem.\n\n1. Write down who it is for, in one sentence.\n2. Ask ten of them how they deal with it today, and what that costs them.\n3. Do it by hand for three of them, with WhatsApp or a form.\n4. Build only the one part they came back for.\n\nIf nobody comes back when it is free and done by hand, an app won’t change that.',
    also: { id: 'step', text: 'Start with step 1. If the sentence says “everyone”, it is not finished yet.' },
  },
  {
    when: /\b(job|career|resign|quit|offer|salary|boss)\b/i,
    lead: 'step',
    reply: 'Split it into two questions, because they have different answers: do you want to leave this one, and is the next one better?\n\n- **Leaving:** write down the three things you’d be glad to never deal with again. If one honest talk could fix them, have that talk first.\n- **The next one:** compare pay after tax and rent, who your boss would be, and what you’d be able to do in two years.\n\nDon’t resign before the new offer is in writing.',
    also: { id: 'frank', text: 'A bad week is not a reason. The same bad week for six months is.' },
  },
  {
    when: /\b(exams?|study|studying|syllabus|revision)\b/i,
    lead: 'step',
    reply: 'The start is the hard part, so make it too small to refuse.\n\n1. Pick one topic. Not a chapter, a topic.\n2. Put the phone in another room and set 15 minutes.\n3. Try an old exam question on it before you read anything. You will see what is missing.\n4. Read only that part.\n\nTesting yourself works better than reading the same page again, even when it feels worse.',
    also: { id: 'frank', text: 'A perfect timetable is also a way of not studying.' },
  },
  {
    when: /\bideas?\b/i,
    lead: 'spark',
    reply: 'Don’t choose the best idea. Choose the one you can test the fastest.\n\nFor each one, write what you could show someone by Sunday. Cross out every idea where the answer is “nothing”. From the rest, take the one you have already told a friend about without being asked.\n\nThe others go in a list you open again in a month.',
  },
];

const SORRY = 'I can’t give you a real answer to that yet, because my AI isn’t connected on this site. Until it is, I only have a few ready notes: on building an app, changing jobs, studying, and choosing between ideas.';

function reply(text) {
  const note = NOTES.find((n) => n.when.test(text));
  if (!note) return { lead: 'step', reply: SORRY, next: ['I want to build an app', 'Should I change my job?', 'I can’t start studying'] };
  return { lead: note.lead, reply: note.reply, also: note.also };
}

module.exports = { reply, SORRY };
