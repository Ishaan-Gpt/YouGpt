/* The room: one question at a time, and a page that only holds your words. */
(function () {
  'use strict';
  var root = document.documentElement;
  var still = root.classList.contains('still');
  var api = window.YouGptApi, marks = window.YouGptMarks;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function make(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var store = {
    get: function (k) { try { return localStorage.getItem('yougpt-' + k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem('yougpt-' + k); else localStorage.setItem('yougpt-' + k, v); } catch (e) { /* private mode */ } }
  };

  var story = $('#story'), room = $('#room'), talk = $('#talk'), turnsEl = $('#turns'), working = $('#working');
  var composer = $('#composer'), answer = $('#answer'), sendBtn = $('.send'), trouble = $('.trouble');
  var pageEl = $('#page'), pageBody = $('#page-body'), pageBtn = $('.page-btn'), track = $('.track'), namesEl = $('#names');
  var NAMES = { listener: 'Listener', gatekeeper: 'Gatekeeper', scribe: 'Scribe' };
  var KINDS = [
    ['open', 'Still asking'], ['belief', 'What you believe'], ['guess', 'What you’re assuming'],
    ['example', 'What you’ve seen'], ['number', 'What you can count'], ['decision', 'What you’ve decided']
  ];
  var PRACTICE = 'Practice mode. These questions come from simple rules, not from an AI model.';
  var s = fresh(), agents = [], phases = [], busy = false, last = null, written = null;
  function fresh() { return { id: null, count: 0, marks: [], phase: 'frame', want: null }; }

  /* ---------- the cast, from the server ---------- */
  var ready = api.agents().then(function (data) {
    agents = data.agents; phases = data.phases;
    agents.forEach(function (a) { NAMES[a.id] = a.name; });
    phases.forEach(function (p) {
      var li = make('li'), b = make('button', '', p.label);
      b.type = 'button'; b.dataset.phase = p.id;
      b.addEventListener('click', function () { wantPhase(p.id); });
      li.appendChild(b); track.appendChild(li);
    });
    agents.forEach(function (a) {
      var b = make('button', 'name');
      b.type = 'button';
      b.innerHTML = marks.svg(a.id);
      b.appendChild(make('span', '', a.name));
      b.addEventListener('click', function () { openNames(false); go({ agent: a.id }); });
      namesEl.appendChild(b);
    });
    if (data.mode === 'demo') {
      $('[data-mode-note]').textContent = 'Practice mode: simple rules pick the questions until a Gemini key is added.';
      $('[data-mode-line]').textContent = PRACTICE;
    } else if (data.note) $('[data-mode-line]').textContent = data.note;
    $('[data-mode-line]').hidden = !(data.mode === 'demo' || data.note);
    showPhase();
  }).catch(function () { /* the first answer will say what is wrong */ });

  function showPhase() {
    var now = phases.findIndex(function (p) { return p.id === s.phase; });
    $$('button', track).forEach(function (b, i) {
      b.classList.toggle('on', i === now); b.classList.toggle('past', i < now);
      b.classList.toggle('want', b.dataset.phase === s.want);
      if (i === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }
  function wantPhase(id) {
    s.want = s.want === id || id === s.phase ? null : id;
    showPhase();
    var p = phases.find(function (x) { return x.id === s.want; });
    answer.placeholder = p ? 'Your next answer goes to ' + p.label : 'Think out loud';
    if (matchMedia('(pointer: fine)').matches) answer.focus();
  }

  /* ---------- turns ---------- */
  // Your words are always set in the serif, on yellow, wherever they show up.
  function withQuotes(el, text) {
    text.split(/(\u201c[^\u201d]+\u201d)/).forEach(function (part) {
      if (/^\u201c/.test(part)) el.appendChild(make('q', 'mine-q', part.slice(1, -1)));
      else if (part) el.appendChild(document.createTextNode(part));
    });
    return el;
  }
  function questionBody(text) {
    var box = make('div', 'q'), list = null;
    text.split(/\n+/).forEach(function (line) {
      var item = line.match(/^\s*(?:[-*\u2022]|\d+[.)])\s+(.*)$/);
      if (item) {
        if (!list) { list = make('ul'); box.appendChild(list); }
        var li = make('li'); li.appendChild(make('span', 'mine-q', item[1].replace(/^[\u201c"]|[\u201d"]$/g, ''))); list.appendChild(li);
      } else if (line.trim()) { list = null; box.appendChild(withQuotes(make('p'), line.trim())); }
    });
    if (text.length > 150) box.classList.add('long');
    return box;
  }
  function addMine(text) { var p = make('p', 'mine', text); turnsEl.appendChild(p); return p; }
  function addQuestion(m) {
    $$('.said.now', turnsEl).forEach(function (t) { t.classList.remove('now'); });
    var t = make('article', 'said now');
    var mark = make('div', 'said-mark'); mark.innerHTML = marks.svg(m.agentId); t.appendChild(mark);
    var body = make('div', 'said-body'); t.appendChild(body);
    body.appendChild(make('h2', 'said-who', m.agentName));
    var q = questionBody(m.text); q.tabIndex = -1; body.appendChild(q);
    if (m.note && !m.care) {
      var d = make('details', 'said-note');
      d.appendChild(make('summary', '', 'See the note behind this'));
      var line = make('p'); line.appendChild(make('b', '', m.agentId === 'director' ? 'The Director’s own note: ' : 'Director to ' + m.agentName + ': '));
      d.appendChild(withQuotes(line, m.note));
      if (m.stopped && m.stopped.length) {
        d.appendChild(make('p', '', 'The Gatekeeper sent ' + (m.stopped.length === 1 ? 'one draft' : 'two drafts') + ' back. ' + m.stopped[0]));
      }
      body.appendChild(d);
    }
    turnsEl.appendChild(t);
    return t;
  }
  function toEnd(smooth) {
    requestAnimationFrame(function () { talk.scrollTo({ top: talk.scrollHeight, behavior: smooth && !still ? 'smooth' : 'auto' }); });
  }
  function opening() {
    turnsEl.textContent = '';
    addQuestion({ agentId: 'director', agentName: 'Director', text: 'What are you trying to figure out?' });
  }

  /* ---------- while they work: the real steps, as they happen ---------- */
  var SAY = {
    listener: 'The Listener is sorting your words', director: 'The Director is choosing who asks next',
    gatekeeper: 'The Gatekeeper is checking it for answers'
  };
  var line = [], pumping = null;
  function step(who, say) {
    var box = $('.working-marks');
    $$('.on', box).forEach(function (m) { m.classList.remove('on'); });
    var m = $('[data-who="' + who + '"]', box);
    if (!m) { m = make('span'); m.dataset.who = who; m.innerHTML = marks.svg(who); box.appendChild(m); m.offsetWidth; }
    m.classList.add('on');
    $('.working-say').textContent = say || SAY[who] || 'The ' + NAMES[who] + ' is writing';
  }
  // Fast steps are held just long enough to read. Slow ones show the moment they start.
  function queue(event) {
    if (event.type === 'marks') { s.fresh = event.marks; return; }
    if (event.type !== 'step' && event.type !== 'gate') return;
    line.push(event);
    if (!pumping) pumping = pump();
  }
  async function pump() {
    while (line.length) {
      var e = line.shift();
      if (e.type === 'gate') step('gatekeeper', 'The Gatekeeper sent it back. ' + e.say);
      else step(e.who);
      await new Promise(function (r) { setTimeout(r, still ? 0 : e.type === 'gate' ? 900 : 420); });
    }
    pumping = null;
  }

  /* ---------- one answer ---------- */
  function setBusy(b) {
    busy = b;
    room.classList.toggle('is-busy', b);
    working.hidden = !b;
    if (b) { $('.working-marks').textContent = ''; $('.working-say').textContent = ''; line = []; }
    $$('[data-smaller], [data-someone], .send').forEach(function (x) { x.disabled = b; });
    helps();
  }
  function helps() { composer.classList.toggle('first', !s.count); }

  async function go(ask) {
    if (busy) return;
    last = ask;
    trouble.hidden = true;
    var mine = ask.text ? addMine(ask.text) : null;
    if (ask.text) { answer.value = ''; grow(); store.set('draft', null); }
    setBusy(true); toEnd(true);
    try {
      if (!s.id) {
        s.id = (await api.create(ask.text)).id;
        store.set('session', s.id);
      }
      var body = Object.assign({}, ask);
      if (ask.text && s.want) body.phase = s.want;
      var done = await api.message(s.id, body, queue);
      while (pumping) await pumping;
      if (done.mode === 'demo') { $('[data-mode-line]').textContent = PRACTICE; $('[data-mode-line]').hidden = false; }
      s.count += 1; s.marks = done.marks; s.phase = done.phase.id;
      if (ask.text) { s.want = null; answer.placeholder = 'Think out loud'; written = null; }
      setBusy(false);
      var t = addQuestion(Object.assign({}, done.message));
      showPhase(); showPage(ask.text ? s.fresh : null); toEnd(true);
      if (matchMedia('(pointer: fine)').matches) answer.focus({ preventScroll: true });
      else $('.q', t).focus({ preventScroll: true });
    } catch (err) {
      setBusy(false);
      if (mine) mine.remove();
      if (err.code === 'gone') {
        s = fresh(); store.set('session', null);
        $('span', trouble).textContent = 'That session is no longer saved. Send this again to start a new one.';
      } else $('span', trouble).textContent = err.code ? err.message : 'Something broke. Your words are still here.';
      if (ask.text && !answer.value) { answer.value = ask.text; grow(); }
      trouble.hidden = false;
      helps(); toEnd(true);
    }
  }
  composer.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = answer.value.trim();
    if (!text) { nudge($('.write')); answer.focus(); return; }
    go({ text: text });
  });
  $('[data-retry]').addEventListener('click', function () {
    var text = answer.value.trim();
    if (text) go({ text: text }); else if (last && !last.text) go(last);
  });
  $('[data-smaller]').addEventListener('click', function () { go({ smaller: true }); });
  $('[data-someone]').addEventListener('click', function () { openNames(namesEl.hidden); });
  function openNames(open) { namesEl.hidden = !open; $('[data-someone]').setAttribute('aria-expanded', String(open)); if (open) toEnd(true); }

  function grow() { answer.style.height = 'auto'; answer.style.height = Math.min(answer.scrollHeight, innerHeight * 0.34) + 'px'; }
  function nudge(el) { el.classList.remove('nudge'); el.offsetWidth; el.classList.add('nudge'); }
  answer.addEventListener('input', function () { grow(); store.set('draft', answer.value || null); });
  answer.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); composer.requestSubmit(); }
  });
  // Keep the question in view when the phone keyboard opens.
  if ('ResizeObserver' in window) {
    var tall = 0;
    new ResizeObserver(function () { if (talk.clientHeight < tall) toEnd(false); tall = talk.clientHeight; }).observe(talk);
  }

  /* ---------- your page ---------- */
  function showPage(freshMarks) {
    var kept = s.marks.filter(function (m) { return !m.dropped; });
    $$('[data-count]').forEach(function (b) { b.textContent = kept.length; });
    if (freshMarks && freshMarks.length) { pageBtn.classList.remove('bump'); pageBtn.offsetWidth; pageBtn.classList.add('bump'); }
    pageBody.textContent = '';
    var w = $('[data-write]');
    w.disabled = kept.length < 3;
    w.textContent = written ? 'Back to every line' : 'Write it up';
    if (written) return showWritten();
    if (!s.marks.length) { pageBody.appendChild(make('p', 'empty', 'Nothing here yet. As you answer, your own sentences land on this page. Nobody else’s can.')); return; }
    KINDS.forEach(function (k) {
      var mine = s.marks.filter(function (m) { return m.kind === k[0]; });
      if (!mine.length) return;
      pageBody.appendChild(make('h3', '', k[1]));
      var ul = make('ul');
      mine.forEach(function (m) {
        var li = make('li'), b = make('button', 'own');
        b.type = 'button';
        b.appendChild(make('span', '', m.quote));
        b.classList.toggle('dropped', !!m.dropped);
        b.classList.toggle('new', !!(freshMarks || []).find(function (f) { return f.id === m.id; }));
        b.setAttribute('aria-pressed', String(!!m.dropped));
        b.setAttribute('aria-label', (m.dropped ? 'Bring back: ' : 'Cross out: ') + m.quote);
        b.addEventListener('click', function () { drop(m); });
        li.appendChild(b); ul.appendChild(li);
      });
      pageBody.appendChild(ul);
    });
    pageBody.appendChild(make('p', 'hint', 'Tap a line to cross it out.'));
  }
  async function drop(m) {
    m.dropped = !m.dropped; showPage();
    try { s.marks = (await api.mark(s.id, m.id, m.dropped)).marks; }
    catch (e) { m.dropped = !m.dropped; showPage(); say('That didn’t save. Try again.'); }
  }
  function showWritten() {
    if (written.title) pageBody.appendChild(make('p', 'written-title', written.title));
    written.sections.forEach(function (sec) {
      pageBody.appendChild(make('h3', '', sec.heading));
      sec.lines.forEach(function (l) { pageBody.appendChild(make('p', 'written', l)); });
    });
    pageBody.appendChild(make('p', 'hint', 'The Scribe chose and ordered these lines. You wrote every one.'));
  }
  $('[data-write]').addEventListener('click', async function () {
    if (written) { written = null; showPage(); return; }
    var b = this; b.disabled = true; b.textContent = 'Writing it up'; say('');
    try { written = (await api.page(s.id)).page; pageBody.scrollTop = 0; } catch (e) { say(e.message); }
    showPage();
  });
  function asText() {
    var out = [];
    if (written) {
      if (written.title) out.push('# ' + written.title, '');
      written.sections.forEach(function (x) { out.push('## ' + x.heading); x.lines.forEach(function (l) { out.push('- ' + l); }); out.push(''); });
    } else KINDS.forEach(function (k) {
      var mine = s.marks.filter(function (m) { return m.kind === k[0] && !m.dropped; });
      if (mine.length) { out.push('## ' + k[1]); mine.forEach(function (m) { out.push('- ' + m.quote); }); out.push(''); }
    });
    return out.join('\n').trim();
  }
  function say(t) { $('.page-status').textContent = t; }
  $('[data-copy]').addEventListener('click', function () {
    var text = asText();
    if (!text) return say('Nothing to copy yet.');
    if (!navigator.clipboard) return say('This browser won’t let the page copy.');
    navigator.clipboard.writeText(text).then(function () { say('Copied.'); }, function () { say('This browser won’t let the page copy.'); });
  });
  $('[data-download]').addEventListener('click', function () {
    var text = asText();
    if (!text) return say('Nothing to download yet.');
    var a = make('a'); a.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/markdown' })); a.download = 'my-thinking.md';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  });
  if (api.noDownload) $('[data-download]').hidden = true;
  var sure = null;
  $('[data-erase]').addEventListener('click', async function () {
    var b = this;
    if (!sure) { b.textContent = 'Erase it for good?'; sure = setTimeout(function () { sure = null; b.textContent = 'Erase session'; }, 4000); return; }
    clearTimeout(sure); sure = null; b.textContent = 'Erase session';
    try { if (s.id) await api.erase(s.id); }
    catch (e) { if (e.code !== 'gone') return say('It is not erased yet. Try again.'); }
    s = fresh(); written = null; store.set('session', null); store.set('draft', null); answer.value = ''; grow();
    trouble.hidden = true; opening(); showPhase(); showPage(); helps(); openPage(false); resumeLink();
  });

  var narrow = matchMedia('(max-width: 999px)');
  function openPage(open) {
    pageEl.classList.toggle('open', open);
    pageBtn.setAttribute('aria-expanded', String(open));
    talk.inert = composer.inert = open && narrow.matches;
    pageEl.inert = narrow.matches && !open;
    if (narrow.matches) (open ? $('.page-close') : pageBtn).focus({ preventScroll: true });
  }
  pageBtn.addEventListener('click', function () { openPage(!pageEl.classList.contains('open')); });
  $('.page-close').addEventListener('click', function () { openPage(false); });
  narrow.addEventListener('change', function () { pageEl.classList.remove('open'); talk.inert = composer.inert = false; pageEl.inert = narrow.matches; });
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || room.hidden) return;
    if (pageEl.classList.contains('open')) openPage(false); else if (!namesEl.hidden) openNames(false);
  });

  /* ---------- in and out: the dot opens, the room is inside ---------- */
  var sheet = make('div'); sheet.id = 'sheet'; document.body.appendChild(sheet);
  function through(from, swap, to) {
    if (still || !window.gsap) { swap(); return; }
    var a = YouGptDot.centre(from), hole = { r: Math.max(6, a.r) }, x = a.x, y = a.y, R = Math.hypot(innerWidth, innerHeight);
    var cut = function () { sheet.style.clipPath = 'circle(' + hole.r.toFixed(1) + 'px at ' + x + 'px ' + y + 'px)'; };
    cut(); sheet.style.visibility = 'visible';
    gsap.to(hole, {
      r: R, duration: 0.5, ease: 'power3.in', onUpdate: cut,
      onComplete: function () {
        swap();
        var b = to ? YouGptDot.centre(to()) : { x: innerWidth / 2, y: 0, r: 0 };
        x = b.x; y = b.y;
        gsap.to(hole, { r: Math.max(0, b.r), duration: 0.6, ease: 'power3.out', delay: 0.05, onUpdate: cut, onComplete: function () { sheet.style.visibility = 'hidden'; } });
      }
    });
  }
  var y = 0;
  function show(inRoom) {
    if (inRoom) y = scrollY;
    root.classList.toggle('in-room', inRoom);
    room.hidden = !inRoom; story.hidden = inRoom;
    document.title = inRoom ? 'Thinking, in YouGpt' : 'YouGpt: you are the GPT';
    var tale = window.YouGptStory;
    if (inRoom) { if (tale) tale.stop(); window.scrollTo(0, 0); pageEl.inert = narrow.matches; helps(); }
    else if (tale) tale.start(y); else window.scrollTo(0, y);
  }
  function enter(from, text) {
    if (!turnsEl.firstChild) opening();
    showPage();
    var draft = store.get('draft');
    if (text) { turnsEl.textContent = ''; s = fresh(); written = null; showPage(); showPhase(); }
    else if (draft && !answer.value) answer.value = draft;
    through(from, function () {
      show(true);
      try { if (location.hash !== '#think') history.pushState(null, '', '#think'); } catch (e) { /* framed */ }
      grow(); toEnd(false);
      if (!text && matchMedia('(pointer: fine)').matches) answer.focus({ preventScroll: true });
    }, function () { return sendBtn; });
    if (text) go({ text: text });
  }
  function leave() {
    resumeLink();
    through($('[data-leave]'), function () { show(false); });
    try { if (location.hash === '#think') history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* framed */ }
  }
  $('[data-leave]').addEventListener('click', leave);
  addEventListener('hashchange', function () {
    if (location.hash === '#think' && room.hidden) enter($('.logo b'));
    else if (location.hash !== '#think' && !room.hidden) { resumeLink(); show(false); }
  });

  /* ---------- ways in from the story ---------- */
  var ask = $('#start'), thought = $('#thought');
  function growThought() { thought.style.height = 'auto'; thought.style.height = thought.scrollHeight + 'px'; }
  thought.addEventListener('input', growThought);
  thought.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask.requestSubmit(); } });
  ask.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = thought.value.trim();
    if (!text) { nudge($('.ask-row')); thought.focus(); return; }
    thought.value = ''; growThought();
    enter($('button', ask), text);
  });
  $$('[data-to-start]').forEach(function (b) {
    b.addEventListener('click', function () { var id = store.get('session'); if (id && !s.id) resume(b); else enter(b); });
  });
  function resumeLink() { $('.resume').hidden = !store.get('session'); }
  $('[data-resume]').addEventListener('click', function () { resume(this); });
  async function resume(from) {
    if (s.id) return enter(from);
    try {
      await ready;
      var saved = await api.load(store.get('session'));
      s = { id: saved.id, count: saved.turns.length, marks: saved.marks, phase: saved.phase.id, want: null };
      written = null; turnsEl.textContent = '';
      if (!saved.turns.length) opening();
      saved.turns.forEach(function (t) { if (t.text) addMine(t.text); addQuestion({ agentId: t.agentId, agentName: t.agentName, text: t.question, note: t.note, stopped: t.stopped, care: t.care }); });
      showPhase();
      enter(from);
    } catch (e) {
      if (e.code === 'gone') { store.set('session', null); resumeLink(); }
      enter(from);
    }
  }
  resumeLink();
  if (location.hash === '#think') {
    if (store.get('session')) resume($('.logo b')); else enter($('.logo b'));
  }
})();
