'use strict';

const { TEAM } = require('./agents');
const brain = require('./brain');
const practice = require('./practice');
const gemini = require('./gemini');
const wiki = require('./lookup');

const LIMITS = { text: 4000, turns: 80 };

class TurnError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'TurnError';
    this.code = code;
    this.status = status;
  }
}

function createSession({ id } = {}) {
  return {
    id: id || crypto.randomUUID(),
    turns: [], // { text, again, lead, reply, also: { id, text }, next, sources, care }
    page: null,
    createdAt: new Date().toISOString(),
  };
}

/** Chats from the first version held questions only. They still open, and can go on from there. */
function upToDate(session) {
  session.turns = session.turns.map((t) => (t.reply !== undefined ? t
    : { text: t.text, again: t.text ? undefined : 'more', lead: 'step', reply: t.question || '', care: t.care }));
}

/* ---------- if someone is in danger, everything else stops ---------- */

const DANGER = /\b(?:kill(?:ing)? myself|suicid(?:e|al)|end(?:ing)? my (?:own )?life|hurt(?:ing)? myself|self[- ]?harm|(?:want|wanna) (?:to )?die|better off dead|don['’]?t (?:want to|wanna) (?:be alive|live(?=\s*(?:[.!?,;]|$|any ?more|like this|and\b|but\b)))|khudkh?ushi|marna chaht[aei]|mar ja(?:na|u|oon|un) chaht[aei]|jeena nahi chaht[aei]|jaan de d)/i;
const CARE = {
  lead: 'step', care: true,
  reply: 'I’m glad you told me. Let’s leave everything else for now, because you matter more than this.\n\nIf you might be in danger, please call your local emergency number now, or go to someone you trust and tell them what you told me. findahelpline.com lists free helplines in your country.\n\nIs there someone who can be with you right now?',
};

/**
 * One message in, one reply back. Nothing is saved until the whole reply is in,
 * so a failed or stopped one never eats a message.
 * `emit` hears { type: 'look', query } and { type: 'text', lead, text } on the way.
 */
async function nextTurn(session, input, { env = process.env, fetchImpl, lookup = wiki.lookup, emit = () => {}, signal } = {}) {
  const { text: raw = '', again: wants, edit = false, spoken = false } = typeof input === 'string' || input == null ? { text: input } : input;
  const text = String(raw || '').trim();
  const live = gemini.hasKey(env) ? { env, ...(fetchImpl && { fetchImpl }) } : null;
  upToDate(session);

  const again = !text && ['simpler', 'more'].includes(wants) ? wants : undefined;
  if (!text && !(again && session.turns.length)) throw new TurnError('empty', 'Type or say something first.');
  if (text.length > LIMITS.text) throw new TurnError('long', `That message is too long. Keep it under ${LIMITS.text} letters, and send the rest next.`, 413);

  const next = edit ? rewind(session) : { ...session, turns: session.turns.slice() };
  if (next.turns.length >= LIMITS.turns) throw new TurnError('full', 'This chat is full. Tap Summary to keep what matters, then start a new one.', 409);

  let out;
  if (DANGER.test(text)) out = CARE;
  else if (!live) out = practice.reply(text);
  else out = await brain.reply(next, text, live, { again, spoken, lookup, emit, signal });
  if (out.danger) out = CARE;
  if (signal?.aborted) throw new TurnError('stopped', 'Stopped. Nothing was saved.', 409);

  next.turns.push({ text, again, ...out });
  Object.assign(session, next);
  return { message: shown(session.turns.at(-1)), mode: live ? 'gemini' : 'demo', userTurns: said(session) };
}

const said = (session) => session.turns.filter((t) => t.text).length;

/** Take back the person's last message and everything that came after it. */
function rewind(session) {
  const at = session.turns.findLastIndex((t) => t.text);
  if (at < 0) throw new TurnError('empty', 'There is no message to change yet.');
  return { ...session, turns: session.turns.slice(0, at) };
}

/** One reply as the page draws it. */
function shown(t) {
  return { lead: TEAM[t.lead] ? t.lead : 'step', text: t.reply, also: t.also || null, next: t.next || [], sources: t.sources || [], care: Boolean(t.care) };
}

/** The page to keep: what was decided, what to do next, what is worth knowing. */
async function writePage(session, { env = process.env, fetchImpl } = {}) {
  upToDate(session);
  if (!session.turns.length) throw new TurnError('empty', 'Send a message first. The summary is made from this chat.');
  if (!gemini.hasKey(env)) throw new TurnError('practice', 'The summary needs the AI, and it isn’t connected yet.', 409);
  session.page = await brain.sumUp(session, { env, ...(fetchImpl && { fetchImpl }) });
  return session.page;
}

/** What the page needs to pick a chat up again after a reload. */
function publicSession(session, env = process.env) {
  upToDate(session);
  return {
    id: session.id,
    turns: session.turns.map((t) => ({ ask: t.text, ...shown(t) })),
    userTurns: said(session),
    mode: gemini.hasKey(env) ? 'gemini' : 'demo',
  };
}

const publicTeam = () => Object.values(TEAM).map(({ id, name, job }) => ({ id, name, job }));

module.exports = { LIMITS, TurnError, createSession, nextTurn, writePage, publicSession, publicTeam };
