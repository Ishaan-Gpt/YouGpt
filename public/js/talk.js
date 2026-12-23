/* A spoken conversation. It answers out loud, listens, thinks, and answers again.
   It takes turns: it listens when it has stopped speaking. Tap the character to skip to your turn. */
(function () {
  'use strict';
  var app = window.YouGptApp, voice = window.YouGptVoice, pals = window.YouGptPals;
  var $ = function (s) { return document.querySelector(s); };
  var box = $('#talk'), pal = $('#talk .pal'), stateLine = $('.talk-state'), words = $('.talk-words');
  var pauseBtn = $('[data-talk-pause]'), sendBtn = $('[data-talk-send]');
  var on = false, state = '', ear = null, round = 0;

  var LOOK = {
    ask: ['Speaking', 'talk'], listen: ['Your turn. Speak now.', 'listen'],
    think: ['Thinking', 'think'], pause: ['Paused', '']
  };
  function set(next, line) {
    state = next; box.dataset.state = next;
    stateLine.textContent = line || LOOK[next][0];
    pal.dataset.mood = LOOK[next][1];
    pauseBtn.textContent = next === 'pause' ? 'Continue' : 'Pause';
    sendBtn.hidden = true;
  }
  function put(text, mine) {
    words.textContent = ''; words.classList.toggle('mine', !!mine);
    if (text) { var s = document.createElement('span'); s.textContent = text; words.appendChild(s); }
    words.scrollTop = words.scrollHeight;
  }
  function quiet() { if (ear) { ear.cancel(); ear = null; } voice.hush(); }

  async function ask() {
    var mine = ++round, last = app.lastReply(), text = last.text;
    pals.become(pal, last.lead);
    set('ask', pals.cast[last.lead].name + ' is speaking'); put(text);
    if (!voice.canSpeak) await new Promise(function (r) { setTimeout(r, 1200); });
    else await voice.speak(text);
    if (on && mine === round) hear();
  }
  function hear() {
    var mine = ++round;
    set('listen');
    ear = voice.listen({
      silence: 2200,
      onText: function (t) { if (mine !== round) return; put(t, true); sendBtn.hidden = !t; },
      onDone: function (t) { ear = null; if (mine === round) { if (t) think(t); else rest('I didn’t hear anything.'); } },
      onQuiet: function () { ear = null; if (mine === round) rest('I didn’t hear anything.'); },
      onError: function (text) { ear = null; if (mine === round) { rest('Voice stopped'); put(text); } }
    });
  }
  async function think(text) {
    var mine = ++round;
    set('think'); put(text, true);
    var next = await app.answer({ text: text, spoken: true });
    if (!on || mine !== round) return;
    if (next) ask();
    else { rest('That didn’t work'); put(app.trouble() || 'Your message was not sent.'); }
  }
  function rest(line) { round++; quiet(); set('pause', line); }

  $('[data-talk]').addEventListener('click', function () {
    if (!voice.canListen) return app.toast(voice.none);
    app.hush(); on = true;
    app.open(box); pauseBtn.focus({ preventScroll: true });
    ask();
  });
  $('[data-talk-tap]').addEventListener('click', function () {
    if (state === 'ask') { voice.hush(); hear(); } // skip to your turn
    else if (state === 'listen') { if (ear && !sendBtn.hidden) ear.done(); }
    else if (state === 'pause') ask();
  });
  sendBtn.addEventListener('click', function () { if (ear) ear.done(); });
  pauseBtn.addEventListener('click', function () {
    if (state === 'pause') return ask();
    if (state === 'think') app.stop();
    rest('Paused');
  });
  function end() {
    if (!on) return;
    on = false; round++; quiet(); // an answer already on its way still arrives in the chat
    app.close(box);
  }
  $('[data-talk-end]').addEventListener('click', end);
  addEventListener('keydown', function (e) { if (e.key === 'Escape') end(); });
  // Never keep listening on a page nobody is looking at.
  document.addEventListener('visibilitychange', function () { if (document.hidden && on && state !== 'think') rest('Paused'); });
})();
