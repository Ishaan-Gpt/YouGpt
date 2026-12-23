'use strict';

const crypto = require('node:crypto');
const { AGENTS, pickAgent, systemPromptFor } = require('./agents');
const gemini = require('./gemini');

// In-memory sessions. Restarting the server clears them, by design:
// your thinking lives in the conversation, not in a database.
const sessions = new Map();

function createSession({ topic = '', problem = '' } = {}) {
  const session = {
    id: crypto.randomUUID(),
    topic: String(topic).slice(0, 300),
    problem: String(problem).slice(0, 2000),
    history: [], // {role: 'user'|'agent', agentId?, text}
    userTurns: 0,
    agentCursor: 0,
    lastAgentId: null,
    phaseOverride: null,
    phaseLabel: 'Frame',
    createdAt: new Date().toISOString(),
  };
  sessions.set(session.id, session);
  return session;
}

function getSession(id) {
  return sessions.get(id) || null;
}

function demoReply(agent, session) {
  const lines = agent.demo;
  const line = lines[session.userTurns % lines.length];
  if (agent.id === 'summarizer') {
    const mine = session.history.filter((m) => m.role === 'user').map((m) => `- ${m.text}`);
    return (mine.length ? `Your words so far:\n${mine.join('\n')}\n` : '') + line;
  }
  return line;
}

async function nextTurn(session, userText) {
  const text = String(userText || '').trim();
  if (!text) throw new Error('Say something first. You are the GPT here.');
  session.history.push({ role: 'user', text });
  session.userTurns += 1;

  const { agent, phase } = pickAgent(session);
  session.phaseLabel = phase.label;

  let reply;
  let mode = 'demo';
  if (gemini.hasKey()) {
    mode = 'gemini';
    reply = await gemini.generate({
      systemPrompt: systemPromptFor(agent, session),
      history: session.history.slice(0, -1).slice(-20),
      userText: text,
    });
  } else {
    reply = demoReply(agent, session);
  }

  const message = { role: 'agent', agentId: agent.id, text: reply };
  session.history.push(message);
  return {
    message: { ...message, agentName: agent.name, agentEmoji: agent.emoji },
    phase: { id: phase.id, label: phase.label },
    mode,
    userTurns: session.userTurns,
  };
}

function publicAgents() {
  return Object.values(AGENTS).map(({ id, name, emoji, role }) => ({ id, name, emoji, role }));
}

module.exports = { createSession, getSession, nextTurn, publicAgents, demoReply };
