/* Ears and a mouth, both from the browser itself.
   Listening turns speech into text (Chrome, Edge, Safari). Speaking reads a reply out loud.
   Only the text ever reaches YouGpt. */
(function () {
  'use strict';
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var synth = window.speechSynthesis;
  var LANG = navigator.language || 'en-IN';

  var SAY = {
    'not-allowed': 'The microphone is blocked. Allow it for this site in your browser, then try again.',
    'service-not-allowed': 'Voice is turned off in this browser. You can type instead.',
    'audio-capture': 'No microphone was found. You can type instead.',
    'network': 'Voice needs the internet, and the connection dropped. Try again.',
    'language-not-supported': 'Voice doesn’t work in your browser’s language yet. You can type instead.',
    'none': 'Voice doesn’t work in this browser. Open YouGpt in Chrome to talk, or type instead.'
  };
  function join(a, b) { return (a + ' ' + b).replace(/\s+/g, ' ').trim(); }

  /** listen({ onText, onDone, onQuiet, onError, silence }) -> { done(), cancel() }
      silence: finish by itself after this many quiet milliseconds. Without it, wait for done(). */
  function listen(o) {
    if (!Recognition) { setTimeout(function () { o.onError(SAY.none, 'none'); }, 0); return { done: function () {}, cancel: function () {} }; }
    var kept = '', now = '', over = false, wanted = null, error = null, empty = 0, timer = null, rec = null;

    function finish(how) {
      if (over) return;
      over = true; clearTimeout(timer);
      if (how === 'done') o.onDone(join(kept, now));
      else if (how === 'quiet') o.onQuiet();
      else if (how === 'error') o.onError(SAY[error] || 'Voice stopped working. Try again, or type instead.', error);
    }
    function start() {
      if (over) return;
      rec = new Recognition();
      rec.lang = LANG; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onresult = function (e) {
        if (over) return;
        now = '';
        for (var i = 0; i < e.results.length; i++) now += e.results[i][0].transcript;
        empty = 0;
        o.onText(join(kept, now));
        if (o.silence) { clearTimeout(timer); timer = setTimeout(done, o.silence); }
      };
      rec.onerror = function (e) { if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error; };
      rec.onend = function () {
        if (over) return;
        if (wanted) return finish(wanted);
        kept = join(kept, now); now = '';
        if (error) return finish('error');
        // The browser stops after each sentence. Keep going until the person is done.
        if (!kept && ++empty > 2) return finish('quiet');
        setTimeout(start, 120);
      };
      try { rec.start(); } catch (e) { error = 'not-allowed'; finish('error'); }
    }
    function done() {
      if (over || wanted) return;
      wanted = 'done'; clearTimeout(timer);
      try { rec.stop(); } catch (e) { /* already stopped */ }
      setTimeout(function () { finish('done'); }, 700); // in case the browser never says it ended
    }
    function cancel() { if (over) return; over = true; clearTimeout(timer); try { rec.abort(); } catch (e) { /* already stopped */ } }
    start();
    return { done: done, cancel: cancel };
  }

  var voice = null;
  function pickVoice() {
    if (!synth || !synth.getVoices) return;
    var all = synth.getVoices(), base = LANG.slice(0, 2).toLowerCase();
    var same = all.filter(function (v) { return v.lang.replace('_', '-').toLowerCase() === LANG.toLowerCase(); });
    var near = all.filter(function (v) { return v.lang.slice(0, 2).toLowerCase() === base; });
    var list = same.length ? same : near;
    voice = list.find(function (v) { return /natural|google|premium|enhanced/i.test(v.name); }) || list[0] || null;
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice); }

  /** Read something out loud. The promise ends when it has been said, or was stopped. */
  var stopNow = null;
  function speak(text) {
    hush();
    if (!synth || !window.SpeechSynthesisUtterance) return Promise.resolve(false);
    var clean = String(text).replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '').replace(/[“”"]/g, '').replace(/\n+/g, '. ').replace(/([.?!:])\.\s/g, '$1 ');
    var parts = clean.match(/[^.?!]+[.?!]*/g) || [clean]; // short pieces: some browsers cut long ones off
    return new Promise(function (resolve) {
      var ended = false, i = 0, timer;
      function end(ok) { if (ended) return; ended = true; clearTimeout(timer); stopNow = null; resolve(ok); }
      function next() {
        if (ended) return;
        var part = (parts[i++] || '').trim();
        if (!part) return i < parts.length ? next() : end(true);
        var u = new SpeechSynthesisUtterance(part);
        u.lang = voice ? voice.lang : LANG; if (voice) u.voice = voice;
        u.onend = function () { clearTimeout(timer); next(); };
        u.onerror = function () { end(false); };
        timer = setTimeout(function () { synth.cancel(); end(false); }, 5000 + part.length * 130);
        synth.speak(u);
      }
      stopNow = function () { end(false); synth.cancel(); };
      next();
    });
  }
  function hush() { if (stopNow) stopNow(); }

  window.YouGptVoice = {
    canListen: !!Recognition, canSpeak: !!(synth && window.SpeechSynthesisUtterance),
    listen: listen, speak: speak, hush: hush, none: SAY.none
  };
})();
