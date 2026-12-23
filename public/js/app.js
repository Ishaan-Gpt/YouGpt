/* The chat: arrive, answer one question at a time, leave, come back, finish with your page. */
(function () {
  'use strict';
  var api = window.YouGptApi, pals = window.YouGptPals, voice = window.YouGptVoice;
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function make(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(id) { var t = document.createElement('template'); t.innerHTML = '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; return t.content.firstChild; }
  function button(cls, text, onClick) { var b = make('button', cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; }
  var fine = matchMedia('(pointer: fine)').matches;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saved = {
    get: function (k) { try { return JSON.parse(localStorage.getItem('yougpt-' + k)); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem('yougpt-' + k); else localStorage.setItem('yougpt-' + k, JSON.stringify(v)); } catch (e) { /* private browsing */ } }
  };
  pals.fill();

  var app = $('#app'), scroller = $('#scroll'), welcome = $('#welcome'), thread = $('#thread'), turns = $('#turns');
  var form = $('#composer'), say = $('#say'), trouble = $('#trouble'), modeLine = $('#mode');
  var sendBtn = $('.send[type=submit]'), stopBtn = $('[data-stop]'), micBtn = $('[data-mic]'), talkBtn = $('[data-talk]'), micCancel = $('[data-mic-cancel]');

  var STEPS = {
    frame: ['Say the problem', 'Tell YouGpt what you need to figure out.'],
    diverge: ['Look closer', 'Add details, numbers and real examples.'],
    challenge: ['Check it', 'Look for what could be wrong.'],
    converge: ['Put it together', 'Look back at what you have said.'],
    commit: ['Decide', 'Say what you will do. Then tap Finish.']
  };
  var ORDER = Object.keys(STEPS);
  var PRACTICE = 'Practice mode: simple questions only, until the AI is connected.';

  // The open chat. A new object each time, so late replies never land in the wrong one.
  function blank() { return { id: null, answers: 0, marks: [], phase: 'frame', busy: null, last: null, latest: null }; }
  var chat = blank();
  var waiting = {}; // chat id -> the reply still on its way

  /* ---------- small things ---------- */
  var toastTimer;
  function toast(text) {
    var t = $('#toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function copy(text) {
    if (!navigator.clipboard) return toast('This browser won’t let the page copy. Select the text and copy it yourself.');
    navigator.clipboard.writeText(text).then(function () { toast('Copied.'); }, function () { toast('This browser won’t let the page copy. Select the text and copy it yourself.'); });
  }
  function toEnd(smooth) {
    requestAnimationFrame(function () { scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth && !calm ? 'smooth' : 'auto' }); });
  }
  function complain(text, retry) {
    trouble.hidden = !text;
    $('span', trouble).textContent = text || '';
    $('button', trouble).hidden = !retry;
  }

  /* ---------- the list of chats, kept on this device ---------- */
  function chats() { return (saved.get('chats') || []).filter(function (c) { return c && c.id; }); }
  function remember(id, title) {
    var list = chats(), old = list.find(function (c) { return c.id === id; });
    list = list.filter(function (c) { return c.id !== id; });
    list.unshift({ id: id, title: old ? old.title : title.replace(/\s+/g, ' ').trim().slice(0, 80), at: Date.now() });
    saved.set('chats', list.slice(0, 200));
    showChats();
  }
  function forget(id) { saved.set('chats', chats().filter(function (c) { return c.id !== id; })); showChats(); }
  function dayOf(at) {
    var now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return at >= start ? 'Today' : at >= start - 864e5 ? 'Yesterday' : 'Earlier';
  }
  function showChats() {
    var box = $('#chats'), list = chats(), day = null, ul;
    box.textContent = '';
    if (!list.length) box.appendChild(make('p', 'none', 'No chats yet. Your chats will show up here.'));
    list.forEach(function (c) {
      if (dayOf(c.at) !== day) { day = dayOf(c.at); box.appendChild(make('h2', '', day)); ul = make('ul'); box.appendChild(ul); }
      var li = make('li', c.id === chat.id ? 'on' : '');
      var open = button('open', c.title, function () { menu(false); go(c.id); });
      if (c.id === chat.id) open.setAttribute('aria-current', 'page');
      var bin = button('bin', '', function () { askDelete(li, c); });
      bin.appendChild(icon('bin')); bin.setAttribute('aria-label', 'Delete “' + c.title + '”');
      li.append(open, bin); ul.appendChild(li);
    });
    // Welcome back: offer the last chat on the first screen.
    var again = $('.again'); if (again) again.remove();
    if (list.length) {
      var b = button('again', 'Continue: ' + list[0].title, function () { go(list[0].id); });
      $('#starters').prepend(b);
    }
  }
  function askDelete(li, c) {
    li.textContent = '';
    var no = button('sure-btn', 'Keep', showChats);
    li.append(make('span', 'sure', 'Delete this chat?'), button('sure-btn yes', 'Delete', async function () {
      this.disabled = true;
      try { await api.erase(c.id); } catch (e) { if (e.code !== 'gone') { showChats(); return toast('That chat was not deleted. Try again.'); } }
      forget(c.id);
      if (c.id === chat.id) go(null);
      toast('Chat deleted.');
    }), no);
    no.focus();
  }

  /* ---------- the menu on a phone ---------- */
  var narrow = matchMedia('(max-width: 860px)');
  function menu(open) {
    if (open === root.classList.contains('menu-open')) return;
    root.classList.toggle('menu-open', open);
    $('[data-menu]').setAttribute('aria-expanded', String(open));
    $('#main').inert = open;
    (open ? $('.side-close') : $('[data-menu]')).focus({ preventScroll: true });
  }
  $('[data-menu]').addEventListener('click', function () { menu(true); });
  $$('[data-menu-close]').forEach(function (b) { b.addEventListener('click', function () { menu(false); }); });
  if (narrow.addEventListener) narrow.addEventListener('change', function () { menu(false); });

  /* ---------- where you are ---------- */
  function showSteps() {
    var now = Math.max(0, ORDER.indexOf(chat.phase));
    $$('.steps-bar i').forEach(function (x, i) { x.classList.toggle('on', i <= now); });
    $('.steps-now').textContent = 'Step ' + (now + 1) + ' of 5: ' + STEPS[ORDER[now]][0];
    var list = $('#steps-list ol'); list.textContent = '';
    ORDER.forEach(function (id, i) {
      var li = make('li', i === now ? 'on' : ''); li.append(make('b', '', STEPS[id][0]), document.createTextNode(STEPS[id][1])); list.appendChild(li);
    });
    $('[data-finish]').hidden = thread.hidden || !chat.marks.length;
  }
  function stepsOpen(open) { $('#steps-list').hidden = !open; $('[data-steps]').setAttribute('aria-expanded', String(open)); }
  $('[data-steps]').addEventListener('click', function (e) { e.stopPropagation(); stepsOpen($('#steps-list').hidden); });
  document.addEventListener('click', function (e) { if (!e.target.closest('#steps-list')) stepsOpen(false); });

  function show(inChat) {
    app.classList.toggle('in-chat', inChat);
    welcome.hidden = inChat; thread.hidden = !inChat; $('[data-steps]').hidden = !inChat;
    say.placeholder = inChat ? 'Type your answer' : 'Type your problem';
    var c = inChat && chats().find(function (x) { return x.id === chat.id; });
    document.title = c ? c.title.slice(0, 40) + ' - YouGpt' : 'YouGpt: it asks, you think';
    showSteps();
  }

  /* ---------- drawing the conversation ---------- */
  // The person's own words are always on yellow, wherever they show up.
  function withQuotes(el, text) {
    text.split(/(“[^”]+”)/).forEach(function (part) {
      if (part[0] === '“') el.appendChild(make('mark', '', part.slice(1, -1)));
      else if (part) el.appendChild(document.createTextNode(part));
    });
    return el;
  }
  function questionBody(text) {
    var box = make('div', 'question'), list = null;
    text.split(/\n+/).forEach(function (line) {
      var item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (item) {
        if (!list) { list = make('ul'); box.appendChild(list); }
        var li = make('li'); li.appendChild(make('mark', '', item[1].replace(/^[“"]|[”"]$/g, ''))); list.appendChild(li);
      } else if (line.trim()) { list = null; box.appendChild(withQuotes(make('p'), line.trim())); }
    });
    return box;
  }
  function addMine(text) {
    $$('.mine.latest', turns).forEach(function (t) { t.classList.remove('latest'); });
    var li = make('li', 'turn mine latest');
    li.appendChild(make('span', 'sr', 'You said:'));
    li.appendChild(make('p', 'words', text));
    var b = button('change', 'Change my answer', function () { change(text); });
    b.prepend(icon('pen')); li.appendChild(b);
    turns.appendChild(li);
    return li;
  }
  function addAsk(m) {
    $$('.ask.latest, .last-step', turns).forEach(function (t) { if (t.classList.contains('last-step')) t.remove(); else t.classList.remove('latest'); });
    var li = make('li', 'turn ask latest'), body = make('div');
    var pal = pals.make('you'); pal.dataset.look = '';
    body.appendChild(make('span', 'sr', 'YouGpt asks:'));
    body.appendChild(questionBody(m.text));
    if (!m.care) {
      var acts = make('div', 'acts');
      acts.appendChild(button('', 'Make it easier', function () { answer({ smaller: true }); }));
      acts.appendChild(button('', 'Ask something else', function () { another(); }));
      if (voice.canSpeak) {
        var hear = button('', 'Listen', function () {
          pal.dataset.mood = 'talk';
          voice.speak(m.text).then(function () { pal.removeAttribute('data-mood'); });
        });
        hear.prepend(icon('sound')); acts.appendChild(hear);
      }
      body.appendChild(acts);
    }
    li.append(pal, body); turns.appendChild(li);
    if (m.note && !m.care) why(li, m.note);
    chat.latest = m;
    pals.hop(pal);
    if (m.ready && !m.care) lastStep();
    return li;
  }
  function why(li, note) {
    var old = $('.reason p', li);
    if (old) { old.textContent = note; return; }
    var d = make('details', 'reason');
    d.append(make('summary', '', 'Why this question?'), make('p', '', note));
    li.lastChild.appendChild(d);
  }
  function lastStep() {
    var li = make('li', 'last-step');
    li.append(make('p', '', 'You sound ready. Tap Finish to get your page, or keep going.'), button('ink', 'Finish', finish));
    turns.appendChild(li);
    $('[data-finish]').classList.add('call');
  }

  /* ---------- while it works ---------- */
  // Usually about a second, so there is nothing to read here: YouGpt thinks, and three helpers hop.
  function thinking() {
    var li = make('li', 'wait'), box = make('div');
    var line = make('p', 'wait-say', 'Thinking'), crew = make('div', 'wait-crew');
    line.setAttribute('role', 'status'); crew.setAttribute('aria-hidden', 'true');
    pals.order.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3).forEach(function (id) { crew.appendChild(pals.make(id, 'busy')); });
    box.append(line, crew); li.append(pals.make('you', 'think'), box); turns.appendChild(li);
    var slow = setTimeout(function () { line.textContent = 'Still thinking. This one is taking longer than usual.'; }, 6000);
    return { remove: function () { clearTimeout(slow); li.remove(); } };
  }

  /* ---------- one answer ---------- */
  function setBusy(on) {
    form.classList.toggle('busy', on);
    $$('.acts button, .change, [data-finish], .last-step button').forEach(function (b) { b.disabled = on; });
    tools();
  }
  function tools() {
    var busy = !!chat.busy, has = !!say.value.trim(), hears = !!ear;
    stopBtn.hidden = !busy;
    sendBtn.hidden = busy || (!has && !hears);
    micBtn.hidden = busy || hears;
    talkBtn.hidden = busy || has || hears;
    micCancel.hidden = !hears;
  }

  /** A place on the server for this chat, asked for early so the first answer doesn't wait for it. */
  function prepare() {
    if (chat.id || chat.making) return;
    var here = chat;
    here.making = api.create('');
    here.making.catch(function () { here.making = null; });
  }

  /** Send something. Resolves with the next question, or null if it didn't work out.
      The question shows as soon as it is written. What the server still notes down after that arrives quietly. */
  async function answer(ask) {
    if (chat.busy) return null;
    hush();
    var here = chat, stop = new AbortController(), mine = null, removed = null, shown = null;
    var stopped = new Promise(function (_, no) { stop.signal.addEventListener('abort', function () { var e = new Error(''); e.code = 'stopped'; no(e); }); });
    stopped.catch(function () { /* handled below */ });
    complain('');
    here.last = ask;
    if (thread.hidden) show(true);
    if (ask.edit) removed = takeBack();
    if (ask.text) { mine = addMine(ask.text); say.value = ''; grow(); saved.set('draft', null); }
    here.busy = stop; setBusy(true);
    var wait = thinking(); toEnd(true);

    function undo(err) {
      delete waiting[here.id];
      if (chat !== here) return null;
      saved.set('sent', null);
      wait.remove(); here.busy = null;
      if (shown) shown.remove();
      if (mine) { mine.remove(); var prior = $$('.mine', turns).pop(); if (prior) prior.classList.add('latest'); }
      if (removed) removed.forEach(function (el) { turns.appendChild(el); });
      if (ask.text && !say.value) { say.value = ask.text; grow(); if (ask.edit) form.dataset.edit = '1'; }
      setBusy(false);
      if (!turns.children.length) show(false);
      if (err.code === 'stopped') { if ($('#talk').hidden) toast('Stopped. Your message is back in the box.'); }
      else if (err.code === 'gone') {
        forget(here.id);
        complain('This chat is no longer saved. Tap Try again to start a new one with this message.', !!ask.text);
        here.id = here.making = null; here.answers = 0; here.marks = []; here.phase = 'frame';
      } else complain(err.code ? err.message : 'Something went wrong. Your message is still here. Send it again.', true);
      here.error = err.code === 'stopped' ? '' : $('span', trouble).textContent;
      return null;
    }
    function put(e) {
      wait.remove(); here.busy = null;
      here.phase = e.phase.id;
      shown = addAsk(e.message);
      setBusy(false); showSteps();
      var li = shown;
      // Show the whole question. If it is long, start at its top.
      requestAnimationFrame(function () {
        var box = li.getBoundingClientRect().height;
        if (box > scroller.clientHeight * 0.8) li.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); else toEnd(true);
      });
      if (fine && $('#talk').hidden) say.focus({ preventScroll: true });
    }
    function settle(done) {
      delete waiting[here.id];
      if (chat !== here) return;
      saved.set('sent', null);
      here.answers = done.userTurns; here.marks = done.marks; here.phase = done.phase.id;
      if (done.mode === 'demo') modeLine.textContent = PRACTICE;
      if (chat.latest) { chat.latest.waiting = done.message.waiting; chat.latest.agentId = done.message.agentId; }
      if (shown && done.message.note && !done.message.care) why(shown, done.message.note);
      showSteps(); remember(here.id, ask.text || '');
    }

    try {
      if (here.saving) await Promise.race([here.saving, stopped]); // the notes on the last answer come first
      if (!here.id) {
        prepare();
        here.id = (await Promise.race([here.making, stopped])).id;
        remember(here.id, ask.text);
        if (chat === here) { setHash(here.id); show(true); }
      }
      if (ask.text) saved.set('sent', { id: here.id, text: ask.text });
      var early, written = new Promise(function (yes) { early = yes; });
      var work = api.message(here.id, ask, function (e) { if (e.type === 'question') early(e); }, stop.signal);
      waiting[here.id] = work.catch(function () {});
      var first = await Promise.race([written, work, stopped]);
      if (chat !== here) return null;
      put(first);
      here.saving = work.then(function (done) { settle(done); }, function (e) { undo(e); }).then(function () { here.saving = null; });
      return first.message;
    } catch (err) { return undo(err); }
  }
  /** Another question that is already written, if there is one. */
  function another() {
    if (chat.saving) return chat.saving.then(another); // the spare question is still on its way
    var ready = chat.latest && chat.latest.waiting && chat.latest.waiting[0];
    var others = ['socratic', 'exampleSeeker', 'critic', 'analyst', 'director'].filter(function (a) { return !chat.latest || a !== chat.latest.agentId; });
    // Go through the ready ones once, then have a new one written.
    var used = chat.latest && (chat.latest.used || 0);
    var total = chat.latest && chat.latest.waiting ? chat.latest.waiting.length : 0;
    if (ready && used < total) return swap(ready.agentId, used + 1);
    return answer({ agent: others[Math.floor(Math.random() * others.length)] });
  }
  async function swap(agent, used) {
    if (chat.busy) return;
    var here = chat, old = $('.ask.latest', turns);
    if (here.saving) await here.saving;
    here.busy = new AbortController(); setBusy(true);
    try {
      var done = await api.message(here.id, { swap: agent }, function () {});
      if (chat !== here) return;
      // The next one to offer is the one that has waited longest.
      var list = done.message.waiting; list.push(list.shift());
      done.message.used = used;
      if (old) old.remove();
      here.busy = null; addAsk(done.message); setBusy(false); toEnd(true);
    } catch (e) { if (chat !== here) return; here.busy = null; setBusy(false); complain(e.message, false); }
  }
  /** Change the last answer: put it back in the box. Sending it asks again from there. */
  function change(text) {
    if (chat.busy) return;
    say.value = text; form.dataset.edit = '1'; grow(); tools();
    say.focus(); say.setSelectionRange(text.length, text.length);
    toast('Change your answer, then send it again.');
  }
  function takeBack() {
    var mine = $('.mine.latest', turns), gone = [];
    while (mine && mine.nextSibling) { gone.unshift(mine.nextSibling); mine.nextSibling.remove(); }
    if (mine) { gone.unshift(mine); mine.remove(); }
    return gone;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (ear) return ear.done();
    var text = say.value.trim();
    if (chat.busy) return;
    if (!text) { form.classList.remove('nudge'); void form.offsetWidth; form.classList.add('nudge'); say.focus(); return; }
    var edit = form.dataset.edit === '1' && chat.answers > 0;
    delete form.dataset.edit;
    answer(edit ? { text: text, edit: true } : { text: text });
  });
  form.addEventListener('click', function (e) { if (e.target === form) say.focus(); });
  stopBtn.addEventListener('click', function () { if (chat.busy) chat.busy.abort(); });
  $('[data-retry]').addEventListener('click', function () {
    if (say.value.trim()) form.requestSubmit(); else if (chat.last && !chat.last.text) answer(chat.last);
  });
  function grow() { say.style.height = 'auto'; say.style.height = Math.min(say.scrollHeight, innerHeight * 0.34) + 'px'; }
  say.addEventListener('input', function () {
    grow(); tools(); saved.set('draft', say.value || null);
    if (!say.value) delete form.dataset.edit;
  });
  say.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && fine) { e.preventDefault(); form.requestSubmit(); }
  });
  say.addEventListener('focus', prepare);
  micBtn.addEventListener('pointerdown', prepare); talkBtn.addEventListener('pointerdown', prepare);
  $('#starters').addEventListener('pointerdown', prepare);
  $('#starters').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && !b.classList.contains('again')) answer({ text: b.textContent });
  });
  function begin() {
    scroller.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    say.focus({ preventScroll: true });
  }
  // The phone keyboard makes the chat shorter. Keep the question in view.
  if ('ResizeObserver' in window) {
    var tall = 0;
    new ResizeObserver(function () { if (scroller.clientHeight < tall && !thread.hidden) toEnd(false); tall = scroller.clientHeight; }).observe(scroller);
  }

  /* ---------- say one message ---------- */
  var ear = null;
  function hush() { voice.hush(); if (ear) stopEar(true); }
  function stopEar(cancel) {
    if (!ear) return;
    if (cancel) ear.cancel();
    ear = null; form.classList.remove('hears'); $('.hearing').hidden = true; tools();
  }
  micBtn.addEventListener('click', function () {
    if (!voice.canListen) return complain(voice.none, false);
    voice.hush(); complain('');
    var before = say.value.trim();
    var put = function (t) { say.value = (before + ' ' + t).trim(); grow(); say.scrollTop = say.scrollHeight; };
    ear = voice.listen({
      onText: put,
      onDone: function (t) { put(t); stopEar(); if (say.value.trim()) form.requestSubmit(); },
      onQuiet: function () { stopEar(); complain('I didn’t hear anything. Tap the microphone to try again.', false); },
      onError: function (text) { stopEar(); complain(text, false); }
    });
    form.classList.add('hears'); $('.hearing').hidden = false; tools();
  });
  micCancel.addEventListener('click', function () { stopEar(true); say.value = saved.get('draft') || ''; grow(); tools(); });

  /* ---------- finish ---------- */
  var page = null;
  function lineRow(text, i) {
    var li = make('li'); li.style.setProperty('--i', i);
    var words = make('span'); words.appendChild(make('mark', '', text));
    var b = button('', 'Remove', async function () {
      var off = !li.classList.contains('gone');
      var m = chat.marks.filter(function (x) { return x.quote === text; });
      li.classList.toggle('gone', off); b.textContent = off ? 'Put back' : 'Remove';
      try { for (var k = 0; k < m.length; k++) chat.marks = (await api.mark(chat.id, m[k].id, off)).marks; }
      catch (e) { li.classList.toggle('gone', !off); b.textContent = off ? 'Remove' : 'Put back'; toast('That change was not saved. Try again.'); }
    });
    li.append(words, b);
    return li;
  }
  async function finish() {
    if (chat.busy || !chat.id) return;
    hush();
    if (chat.saving) await chat.saving;
    var b = $('[data-finish]'); b.disabled = true; b.textContent = 'Making your page';
    try {
      page = (await api.page(chat.id)).page;
      var box = $('#done-page'), i = 0; box.textContent = '';
      if (page.title) box.appendChild(make('h3', '', page.title));
      page.sections.forEach(function (s) {
        box.appendChild(make('h4', '', s.heading));
        var ul = make('ul'); s.lines.forEach(function (l) { ul.appendChild(lineRow(l, i++)); }); box.appendChild(ul);
      });
      open($('#done')); $('#done').scrollTop = 0; $('#done-title').focus({ preventScroll: true });
    } catch (e) { complain(e.message || 'Your page could not be made. Tap Finish to try again.', false); }
    b.disabled = false; b.textContent = 'Finish'; b.classList.remove('call');
  }
  function pageText() {
    var out = page.title ? [page.title, ''] : [];
    $$('#done-page ul').forEach(function (ul) {
      var lines = $$('li:not(.gone) mark', ul).map(function (m) { return '- ' + m.textContent; });
      if (lines.length) out = out.concat(ul.previousSibling.textContent, lines, '');
    });
    return out.join('\n').trim();
  }
  $('[data-finish]').addEventListener('click', finish);
  $('[data-copy]').addEventListener('click', function () { copy(pageText()); });
  $('[data-download]').hidden = !!api.noDownload;
  $('[data-download]').addEventListener('click', function () {
    var a = make('a'); a.href = URL.createObjectURL(new Blob([pageText() + '\n'], { type: 'text/plain' })); a.download = 'my-page.txt';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  });

  // Full-screen layers. The app behind one can't be reached until it closes.
  var from = null;
  function open(el) { from = document.activeElement; el.hidden = false; app.inert = true; }
  function close(el) { if (el.hidden) return; el.hidden = true; app.inert = false; if (from && from.isConnected) from.focus({ preventScroll: true }); }
  $$('[data-done-close]').forEach(function (b) { b.addEventListener('click', function () { close($('#done')); toEnd(false); }); });
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('#done').hidden) close($('#done'));
    else if (ear) stopEar(true);
    else if (!$('#steps-list').hidden) stepsOpen(false);
    else menu(false);
  });

  /* ---------- coming and going ---------- */
  function setHash(id, replace) {
    var to = id ? '#c-' + id : location.pathname + location.search;
    try { history[replace ? 'replaceState' : 'pushState'](null, '', to); } catch (e) { /* framed */ }
  }
  /** Open a chat by id, or the first screen with null. */
  async function go(id, quiet) {
    hush(); close($('#done')); complain(''); delete form.dataset.edit;
    if (id && id === chat.id) return;
    chat = blank(); var here = chat;
    turns.textContent = '';
    say.value = id ? '' : saved.get('draft') || ''; grow();
    if (!quiet) setHash(id);
    here.id = id;
    show(!!id); showChats(); setBusy(false);
    if (!id) { scroller.scrollTop = 0; if (fine) say.focus({ preventScroll: true }); return; }
    var wait = null;
    if (waiting[id]) { wait = thinking(); await waiting[id]; }
    try {
      var s = await api.load(id);
      if (chat !== here) return;
      turns.textContent = '';
      here.marks = s.marks; here.phase = s.phase.id;
      here.answers = s.turns.filter(function (t) { return t.text; }).length;
      s.turns.forEach(function (t) {
        if (t.text) addMine(t.text);
        addAsk({ agentId: t.agentId, text: t.question, note: t.note, care: t.care, waiting: t.waiting, ready: t.ready });
      });
      if (s.mode === 'demo') modeLine.textContent = PRACTICE;
      showSteps(); toEnd(false);
      // The page was closed before the last message got its reply.
      var lost = saved.get('sent');
      if (lost && lost.id === id) {
        saved.set('sent', null);
        if (!s.turns.some(function (t) { return t.text === lost.text; })) { say.value = lost.text; grow(); complain('Your last message was not sent. It is back in the box.', true); }
      }
      if (!s.turns.length && !say.value) complain('This chat is empty. Send your problem to start it.', false);
      tools();
    } catch (e) {
      if (chat !== here) return;
      if (wait) wait.remove();
      if (e.code === 'gone') { forget(id); go(null); toast('That chat is no longer saved.'); }
      else complain(e.message, false);
    }
  }
  function toHow() {
    menu(false);
    if (chat.id || !thread.hidden) go(null, true);
    requestAnimationFrame(function () { $('#how').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
  }
  $$('[data-new]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); menu(false); if (thread.hidden) begin(); else go(null); }); });
  $$('[data-how]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); if (!thread.hidden) setHash(null); toHow(); }); });
  function route() {
    var m = location.hash.match(/^#c-([\w-]{8,64})$/);
    if (m) go(m[1], true);
    else if (location.hash === '#how') toHow();
    else if (chat.id) go(null, true);
  }
  addEventListener('popstate', route);

  window.YouGptApp = {
    answer: answer, begin: begin, copy: copy, toast: toast, open: open, close: close, hush: hush,
    /** What YouGpt would say next: the last question, or the first one. */
    lastQuestion: function () { return chat.latest ? chat.latest.text : 'What do you need to figure out?'; },
    trouble: function () { return chat.error || ''; },
    busy: function () { return chat.busy; }, stop: function () { if (chat.busy) chat.busy.abort(); }
  };

  /* ---------- start ---------- */
  var draft = saved.get('draft'); if (typeof draft === 'string') { say.value = draft; }
  showChats(); show(false); grow(); tools(); route();
  api.agents().then(function (d) {
    if (d.mode === 'demo') modeLine.textContent = PRACTICE; else if (d.note) modeLine.textContent = d.note;
  }).catch(function () { /* the first message will say what is wrong */ });
})();
