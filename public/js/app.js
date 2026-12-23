/* The chat: arrive, talk with the team, leave, come back, keep a summary. */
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
  var PRACTICE = 'Practice mode: a few ready notes only, until the AI is connected.';

  // The open chat. A new object each time, so late replies never land in the wrong one.
  function blank() { return { id: null, answers: 0, busy: null, last: null, latest: null }; }
  var chat = blank();
  var waiting = {}; // chat id -> the reply still on its way

  /* ---------- small things ---------- */
  var toastTimer;
  function toast(text) {
    var t = $('#toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function copy(text) {
    var no = 'This browser won’t let the page copy. Select the text and copy it yourself.';
    if (!navigator.clipboard) return toast(no);
    navigator.clipboard.writeText(text).then(function () { toast('Copied.'); }, function () { toast(no); });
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
  function show(inChat) {
    app.classList.toggle('in-chat', inChat);
    welcome.hidden = inChat; thread.hidden = !inChat;
    var c = inChat && chats().find(function (x) { return x.id === chat.id; });
    document.title = c ? c.title.slice(0, 40) + ' - YouGpt' : 'YouGpt: a small team that helps you think';
    offerSummary();
  }
  function offerSummary() { $('[data-finish]').hidden = thread.hidden || chat.answers < 2; }

  /* ---------- drawing the conversation ---------- */
  /** The few marks a reply may use: paragraphs, lists, **bold**, `code` and fences. Always set as text, never as HTML. */
  function inline(el, text) {
    text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).forEach(function (part) {
      if (/^\*\*.+\*\*$/.test(part)) el.appendChild(make('strong', '', part.slice(2, -2)));
      else if (/^`.+`$/.test(part)) el.appendChild(make('code', '', part.slice(1, -1)));
      else if (part) el.appendChild(document.createTextNode(part.replace(/\*\*/g, '')));
    });
    return el;
  }
  function rich(text) {
    var out = document.createDocumentFragment(), list = null, para = null, code = null;
    text.split('\n').forEach(function (line) {
      if (/^\s*```/.test(line)) {
        if (code) code = null; else { code = make('code'); var pre = make('pre'); pre.appendChild(code); out.appendChild(pre); }
        list = para = null; return;
      }
      if (code) { code.textContent += (code.textContent ? '\n' : '') + line; return; }
      var item = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/);
      if (item) {
        var tag = item[1] ? 'UL' : 'OL';
        if (!list || list.tagName !== tag) { list = make(tag.toLowerCase()); if (item[2]) list.start = +item[2]; out.appendChild(list); }
        list.appendChild(inline(make('li'), item[3])); para = null;
      } else if (!line.trim()) { para = null; }
      else if (para) { para.appendChild(make('br')); inline(para, line.trim()); }
      else { list = null; para = inline(make('p'), line.trim()); out.appendChild(para); }
    });
    return out;
  }
  function plain(text) { return text.replace(/\*\*|```\w*\n?|`/g, '').trim(); }

  function addMine(text) {
    $$('.mine.latest', turns).forEach(function (t) { t.classList.remove('latest'); });
    var li = make('li', 'turn mine latest');
    li.appendChild(make('span', 'sr', 'You said:'));
    li.appendChild(make('p', 'words', text));
    var b = button('change', 'Change', function () { change(text); });
    b.setAttribute('aria-label', 'Change this message');
    b.prepend(icon('pen')); li.appendChild(b);
    turns.appendChild(li);
    return li;
  }
  /** A reply starts with whoever leads it. The words are filled in as they arrive. */
  function addReply(lead) {
    $$('.theirs.latest', turns).forEach(function (t) { t.classList.remove('latest'); });
    var li = make('li', 'turn theirs latest'), body = make('div');
    var pal = pals.make(lead, 'talk');
    body.append(make('p', 'name', pals.cast[lead].name), make('div', 'reply'));
    li.setAttribute('aria-busy', 'true');
    li.append(pal, body); turns.appendChild(li);
    pals.hop(pal);
    return li;
  }
  function write(li, text) { $('.reply', li).replaceChildren(rich(text)); }
  /** Everything that comes after the words: a second voice, where a fact came from, and what to do next. */
  function complete(li, m) {
    var pal = $('.pal', li), body = li.lastChild;
    pal.removeAttribute('data-mood'); pal.dataset.look = '';
    li.removeAttribute('aria-busy');
    write(li, m.text);
    if (m.sources.length) {
      var from = make('p', 'sources', 'Looked up on Wikipedia: ');
      m.sources.forEach(function (s, i) {
        if (!/^https:\/\//.test(s.url)) return;
        var a = make('a', '', s.title); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
        from.append(i ? ', ' : '', a);
      });
      body.appendChild(from);
    }
    if (m.also) {
      var also = make('div', 'also'), words = make('div');
      words.append(make('p', 'name', pals.cast[m.also.id].name), inline(make('p'), m.also.text));
      also.append(pals.make(m.also.id), words); body.appendChild(also);
    }
    if (!m.care) {
      if (m.next.length) {
        var next = make('div', 'next'); next.setAttribute('role', 'group'); next.setAttribute('aria-label', 'You could say');
        m.next.forEach(function (t) { next.appendChild(button('', t, function () { answer({ text: t }); })); });
        body.appendChild(next);
      }
      var acts = make('div', 'acts');
      acts.append(button('', 'Simpler', function () { answer({ again: 'simpler' }); }), button('', 'Tell me more', function () { answer({ again: 'more' }); }));
      acts.appendChild(button('', 'Copy', function () { copy(plain(m.text)); }));
      if (voice.canSpeak) {
        acts.appendChild(button('', 'Listen', function () {
          pal.dataset.mood = 'talk';
          voice.speak(plain(m.text)).then(function () { pal.removeAttribute('data-mood'); });
        }));
      }
      body.appendChild(acts);
    }
    chat.latest = m;
  }

  /* ---------- while it works ---------- */
  function thinking() {
    var li = make('li', 'wait'), box = make('div'), pal = pals.make('you', 'think');
    var line = make('p', 'wait-say', 'Thinking'), crew = make('div', 'wait-crew');
    line.setAttribute('role', 'status'); crew.setAttribute('aria-hidden', 'true');
    pals.order.forEach(function (id) { crew.appendChild(pals.make(id, 'busy')); });
    box.append(line, crew); li.append(pal, box); turns.appendChild(li);
    var slow = setTimeout(function () { line.textContent = 'Still thinking. This one is taking longer than usual.'; }, 7000);
    return {
      look: function (query) { clearTimeout(slow); crew.remove(); pals.become(pal, 'scout'); line.textContent = 'Scout is looking up “' + query + '”'; },
      remove: function () { clearTimeout(slow); li.remove(); }
    };
  }

  /* ---------- one message ---------- */
  function setBusy(on) {
    form.classList.toggle('busy', on);
    $$('.next button, .acts button, .change, [data-finish]').forEach(function (b) { b.disabled = on; });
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

  /** A place on the server for this chat, asked for early so the first message doesn't wait for it. */
  function prepare() {
    if (chat.id || chat.making) return;
    var here = chat;
    here.making = api.create();
    here.making.catch(function () { here.making = null; });
  }

  /** Send something. The words show while they are being written. Resolves with the whole reply, or null if it didn't work out. */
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

    function hear(e) {
      if (chat !== here || stop.signal.aborted) return;
      if (e.type === 'look') { wait.look(e.query); return toEnd(true); }
      if (e.type !== 'text') return;
      if (!shown) { wait.remove(); shown = addReply(e.lead); }
      write(shown, e.text);
      // Keep up with the words, until the top of the reply would leave the screen.
      if (shown.getBoundingClientRect().top > scroller.getBoundingClientRect().top + 12) toEnd(false);
    }
    function undo(err) {
      delete waiting[here.id];
      if (chat !== here) return null;
      saved.set('sent', null);
      wait.remove(); here.busy = null;
      if (shown) shown.remove();
      if (mine) mine.remove();
      if (removed) removed.forEach(function (el) { turns.appendChild(el); });
      ['.mine', '.theirs'].forEach(function (s) { var prior = $$(s, turns).pop(); if (prior) prior.classList.add('latest'); });
      if (ask.text && !say.value) { say.value = ask.text; grow(); if (ask.edit) form.dataset.edit = '1'; }
      setBusy(false);
      if (!turns.children.length) show(false);
      if (err.code === 'stopped') { if ($('#talk').hidden) toast(ask.text ? 'Stopped. Your message is back in the box.' : 'Stopped.'); }
      else if (err.code === 'gone') {
        forget(here.id);
        complain('This chat is no longer saved. Tap Try again to start a new one with this message.', !!ask.text);
        here.id = here.making = null; here.answers = 0;
      } else complain(err.code ? err.message : 'Something went wrong. Your message is still here. Send it again.', true);
      here.error = err.code === 'stopped' ? '' : $('span', trouble).textContent;
      return null;
    }

    try {
      if (!here.id) {
        prepare();
        here.id = (await Promise.race([here.making, stopped])).id;
        remember(here.id, ask.text);
        if (chat === here) { setHash(here.id); show(true); }
      }
      if (ask.text) saved.set('sent', { id: here.id, text: ask.text });
      var work = api.message(here.id, ask, hear, stop.signal);
      waiting[here.id] = work.catch(function () {});
      var done = await Promise.race([work, stopped]);
      delete waiting[here.id];
      if (chat !== here) return null;
      saved.set('sent', null);
      wait.remove(); here.busy = null;
      here.answers = done.userTurns;
      if (done.mode === 'demo') modeLine.textContent = PRACTICE;
      var atEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 60;
      if (!shown) { shown = addReply(done.message.lead); atEnd = true; }
      complete(shown, done.message);
      setBusy(false); offerSummary(); remember(here.id, ask.text || '');
      if (atEnd && shown.getBoundingClientRect().height < scroller.clientHeight * 0.8) toEnd(true);
      if (fine && $('#talk').hidden) say.focus({ preventScroll: true });
      return done.message;
    } catch (err) { return undo(err); }
  }
  /** Change the last message: put it back in the box. Sending it goes on from there. */
  function change(text) {
    if (chat.busy) return;
    say.value = text; form.dataset.edit = '1'; grow(); tools();
    say.focus(); say.setSelectionRange(text.length, text.length);
    toast('Change your message, then send it again.');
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
  $('#starters').addEventListener('pointerdown', function (e) { if (!e.target.closest('.again')) prepare(); });
  $('#starters').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && !b.classList.contains('again')) answer({ text: b.textContent });
  });
  function begin() {
    scroller.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    say.focus({ preventScroll: true });
  }
  // The phone keyboard makes the chat shorter. Keep the last words in view.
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

  /* ---------- the summary ---------- */
  var page = null;
  function lineRow(text, i) {
    var li = make('li'); li.style.setProperty('--i', i);
    var b = button('', 'Remove', function () { b.textContent = li.classList.toggle('gone') ? 'Put back' : 'Remove'; });
    li.append(make('span', '', text), b);
    return li;
  }
  async function finish() {
    if (chat.busy || !chat.id) return;
    hush();
    var b = $('[data-finish]'); b.disabled = true; b.textContent = 'Writing';
    try {
      page = (await api.page(chat.id)).page;
      var box = $('#done-page'), i = 0; box.textContent = '';
      if (page.title) box.appendChild(make('h3', '', page.title));
      page.sections.forEach(function (s) {
        box.appendChild(make('h4', '', s.heading));
        var ul = make('ul'); s.lines.forEach(function (l) { ul.appendChild(lineRow(l, i++)); }); box.appendChild(ul);
      });
      open($('#done')); $('#done').scrollTop = 0; $('#done-title').focus({ preventScroll: true });
    } catch (e) { complain(e.message || 'The summary could not be made. Tap Summary to try again.', false); }
    b.disabled = false; b.textContent = 'Summary';
  }
  function pageText() {
    var out = page.title ? [page.title, ''] : [];
    $$('#done-page ul').forEach(function (ul) {
      var lines = $$('li:not(.gone) span', ul).map(function (m) { return '- ' + m.textContent; });
      if (lines.length) out = out.concat(ul.previousSibling.textContent, lines, '');
    });
    return out.join('\n').trim();
  }
  $('[data-finish]').addEventListener('click', finish);
  $('[data-copy]').addEventListener('click', function () { copy(pageText()); });
  $('[data-download]').hidden = !!api.noDownload;
  $('[data-download]').addEventListener('click', function () {
    var a = make('a'); a.href = URL.createObjectURL(new Blob([pageText() + '\n'], { type: 'text/plain' })); a.download = 'yougpt-summary.txt';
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
      here.answers = s.userTurns;
      s.turns.forEach(function (t) {
        if (t.ask) addMine(t.ask);
        complete(addReply(t.lead), t);
      });
      if (s.mode === 'demo') modeLine.textContent = PRACTICE;
      offerSummary(); toEnd(false);
      // The page was closed before the last message got its reply.
      var lost = saved.get('sent');
      if (lost && lost.id === id) {
        saved.set('sent', null);
        if (!s.turns.some(function (t) { return t.ask === lost.text; })) { say.value = lost.text; grow(); complain('Your last message was not sent. It is back in the box.', true); }
      }
      if (!s.turns.length && !say.value) complain('This chat is empty. Send a message to start it.', false);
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
    /** What to say out loud next: the last reply, or a first line. */
    lastReply: function () { return chat.latest ? { lead: chat.latest.lead, text: plain(chat.latest.text) } : { lead: 'you', text: 'Hi. What are you working on?' }; },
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
