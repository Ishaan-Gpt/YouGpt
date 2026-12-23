'use strict';

let sessionId = null;
let phaseOverride = null;
const $ = (id) => document.getElementById(id);

async function loadAgents() {
  const data = await (await fetch('/api/agents')).json();
  $('mode').textContent =
    data.mode === 'gemini'
      ? 'Live agents via Gemini.'
      : 'Demo mode: set GEMINI_API_KEY on the server for live agents.';
  $('agents').innerHTML = data.agents
    .map((a) => `<div class="agent-card"><div>${a.emoji}</div><h3>${a.name}</h3><p>${a.role}</p></div>`)
    .join('');
  $('phases').innerHTML = data.phases
    .map((p) => `<button type="button" class="phase" data-phase="${p.id}">${p.label}</button>`)
    .join('');
  document.querySelectorAll('.phase').forEach((el) =>
    el.addEventListener('click', () => {
      phaseOverride = el.dataset.phase;
      markPhase(phaseOverride);
    })
  );
}

function markPhase(id) {
  document.querySelectorAll('.phase').forEach((el) =>
    el.classList.toggle('active', el.dataset.phase === id)
  );
}

function addMessage(kind, who, text) {
  const div = document.createElement('div');
  div.className = `msg ${kind}`;
  div.innerHTML = `<div class="who"></div><div class="body"></div>`;
  div.querySelector('.who').textContent = who;
  div.querySelector('.body').textContent = text;
  $('messages').appendChild(div);
  div.scrollIntoView({ behavior: 'smooth' });
}

$('start').addEventListener('click', async () => {
  const topic = $('topic').value.trim();
  const problem = $('problem').value.trim();
  const res = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, problem }),
  });
  const data = await res.json();
  sessionId = data.id;
  $('setup').hidden = true;
  $('chat').hidden = false;
  $('canvas').hidden = false;
  markPhase('frame');
  addMessage(
    'agent',
    '🎬 Director',
    `Topic: ${topic || '(you tell me)'}. Problem: ${problem || '(you tell me)'}. ` +
      'I will not solve this for you. Start: what do you already believe about it, and why?'
  );
  $('input').focus();
});

$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('input').value.trim();
  if (!text || !sessionId) return;
  $('input').value = '';
  addMessage('user', '🧠 You, the GPT', text);
  const li = document.createElement('li');
  li.textContent = text;
  $('my-words').appendChild(li);
  const res = await fetch(`/api/session/${sessionId}/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, phase: phaseOverride }),
  });
  const data = await res.json();
  if (data.error) return addMessage('agent', '⚠️ YouGpt', data.error);
  markPhase(data.phase.id);
  addMessage('agent', `${data.message.agentEmoji} ${data.message.agentName}`, data.message.text);
});

loadAgents();
