/* The story: one page, told by scroll. */
(function () {
  'use strict';
  var root = document.documentElement;
  var still = root.classList.contains('still');
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var lenis = null;

  YouGptMarks.fill();
  if (hasGsap) { gsap.registerPlugin(ScrollTrigger); root.classList.remove('plain'); }
  else root.classList.add('plain');

  /* ---------- smooth scroll: wheels only, touch keeps its own ---------- */
  if (hasGsap && !still && window.Lenis) {
    lenis = new Lenis({ duration: 1.1, easing: function (t) { return 1 - Math.pow(1 - t, 4); }, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  function scrollTo(target, done) {
    if (lenis) lenis.scrollTo(target, { duration: 1.3, onComplete: done });
    else {
      window.scrollTo({ top: typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY, behavior: still ? 'auto' : 'smooth' });
      if (done) setTimeout(done, still ? 0 : 600);
    }
  }
  $$('a[href="#top"]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); scrollTo(0); });
  });

  /* ---------- chapters: a tall section with one pinned screen ---------- */
  function pick(list, i) { list.forEach(function (el, k) { el.classList.toggle('on', k === i); el.classList.toggle('past', k < i); }); }
  function chapter(sel, onProgress) {
    var el = $(sel);
    if (!el) return null;
    var c = {
      el: el,
      at: function (p) { return function () { return el.getBoundingClientRect().top + scrollY + p * (el.offsetHeight - innerHeight); }; }
    };
    if (hasGsap) ScrollTrigger.create({
      trigger: el, start: 'top top', end: 'bottom bottom',
      onUpdate: function (s) { onProgress(s.progress); }, onRefresh: function (s) { onProgress(s.progress); }
    });
    return c;
  }
  function wrapWords(el) {
    var out = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) return walk(n);
        if (n.nodeType !== 3) return;
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) return frag.appendChild(document.createTextNode(' '));
          var s = document.createElement('span'); s.className = 'w'; s.textContent = w; out.push(s); frag.appendChild(s);
        });
        node.replaceChild(frag, n);
      });
    })(el);
    return out;
  }

  // Normally: the reply fills the page while you shrink.
  var usualLines = $$('.usual .swap span');
  var replyWords = still || !hasGsap ? [] : wrapWords($('.reply'));
  var prompt = $('.prompt');
  var usual = chapter('.usual', function (p) {
    pick(usualLines, p < 0.3 ? 0 : p < 0.66 ? 1 : 2);
    var shown = Math.round(Math.max(0, Math.min(1, (p - 0.2) / 0.62)) * replyWords.length);
    replyWords.forEach(function (w, i) { w.classList.toggle('on', i < shown); });
    if (!still) prompt.style.transform = 'scale(' + (1 - 0.5 * Math.max(0, Math.min(1, (p - 0.28) / 0.5))).toFixed(3) + ')';
  });

  var turnEl = $('.turn');
  var turn = chapter('.turn', function (p) { turnEl.classList.toggle('thinks', p > 0.3); });

  // The cast: one screen, six agents.
  var cast = $$('.who'), castNav = $('.cast-nav');
  var AT = 1 / cast.length;
  cast.forEach(function (who, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = YouGptMarks.svg(who.dataset.agent);
    b.setAttribute('aria-label', $('h3', who).textContent);
    b.addEventListener('click', function () {
      if (hasGsap) scrollTo(castCh.at((i + 0.45) * AT)());
    });
    castNav.appendChild(b);
  });
  var castButtons = $$('button', castNav);
  var castCh = chapter('.cast', function (p) {
    var i = Math.min(cast.length - 1, Math.floor(p / AT));
    pick(cast, i); pick(castButtons, i);
    castButtons.forEach(function (b, k) { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  });

  // Five phases: one sentence, rewritten.
  var drafts = $$('.drafts p'), names = $$('.phase-names li');
  var phases = chapter('.phases', function (p) {
    var i = Math.min(4, Math.floor(p * 5));
    pick(drafts, i); pick(names, i);
  });

  /* ---------- reveals ---------- */
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    $$('[data-reveal]').forEach(function (el) { io.observe(el); });
  } else $$('[data-reveal]').forEach(function (el) { el.classList.add('is-in'); });

  /* ---------- the header ---------- */
  var hero = $('.hero'), finale = $('.finale');
  function chrome() {
    var past = scrollY > hero.offsetHeight * 0.7;
    var atEnd = finale.getBoundingClientRect().top < innerHeight * 0.5;
    root.classList.toggle('past-hero', past && !atEnd);
    root.classList.toggle('at-end', atEnd);
  }
  addEventListener('scroll', chrome, { passive: true });
  chrome();

  /* ---------- the Gatekeeper, for real ---------- */
  var gateText = $('#gate-text'), verdict = $('.gate-verdict'), gateBox = $('.gate');
  function judge() {
    var text = gateText.value.trim();
    verdict.textContent = '';
    if (!text) { gateBox.dataset.ok = ''; verdict.textContent = 'Go on, write something.'; return; }
    var r = YouGptGate.check(text, {});
    gateBox.dataset.ok = r.ok ? 'yes' : 'no';
    if (r.ok) { verdict.textContent = 'It gets through. It only asks.'; return; }
    var first = r.reasons[0];
    var b = document.createElement('b'); b.textContent = 'Stopped. '; verdict.appendChild(b);
    verdict.appendChild(document.createTextNode(first.say + ' '));
    if (first.match) { var s = document.createElement('s'); s.textContent = first.match; verdict.appendChild(s); }
  }
  gateText.addEventListener('input', judge);
  $$('[data-draft]').forEach(function (b) { b.addEventListener('click', function () { gateText.value = b.dataset.draft; judge(); }); });
  judge();

  /* ---------- the dot ---------- */
  var live = YouGptDot.start();
  if (live) {
    YouGptDot.plan([
      ['hero', function () { return 0; }],
      ['usual-1', usual.at(0.03)], ['usual-2', usual.at(0.44)], ['usual-3', usual.at(0.74)],
      ['turn', turn.at(0.42)],
      ['director', castCh.at(0.03)]
    ].concat(['socratic', 'critic', 'analyst', 'exampleSeeker', 'summarizer'].map(function (id, i) { return [id === 'socratic' ? 'socratic' : id, castCh.at((i + 1) * AT + 0.035)]; }))
      .concat(['p1', 'p2', 'p3', 'p4', 'p5'].map(function (id, i) { return [id, phases.at(i / 5 + 0.045)]; }))
      .concat([['finale', function () { return Math.min(finale.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight); }]]));
    ScrollTrigger.addEventListener('refresh', YouGptDot.measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }

  /* ---------- the intro: three dots, waiting. The last one is you. ---------- */
  var intro = $('#intro');
  function reveal() { root.classList.add('ready'); }
  function introDone() { root.dataset.intro = 'done'; try { sessionStorage.setItem('yougpt-intro', '1'); } catch (e) { /* private mode */ } }
  if (!live || root.dataset.intro !== 'long') { reveal(); introDone(); }
  else {
    var release = YouGptDot.hold();
    var p = YouGptDot.centre($('[data-stop="intro"]'));
    var from = { x: p.x, y: p.y, r: 0.5 };
    var to = null;
    YouGptDot.draw(from);
    if (lenis) lenis.stop();
    var tl = gsap.timeline({ onComplete: end });
    var ended = false;
    function end() {
      if (ended) return;
      ended = true;
      tl.kill(); reveal(); introDone(); release();
      if (lenis) lenis.start();
      ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(function (n) { removeEventListener(n, skip); });
    }
    function skip() { end(); }
    ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(function (n) { addEventListener(n, skip, { passive: true }); });
    var draw = function () { YouGptDot.draw(from); };
    tl.to('#intro i:nth-child(1)', { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, 0.1)
      .to('#intro i:nth-child(2)', { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, 0.28)
      .to(from, { r: p.r, duration: 0.35, ease: 'back.out(2)', onUpdate: draw }, 0.46)
      .to(from, { r: p.r * 1.5, duration: 0.3, ease: 'power2.inOut', yoyo: true, repeat: 1, onUpdate: draw }, 0.85)
      .add(function () { reveal(); to = YouGptDot.centre($('[data-stop="hero"]')); }, 1.25)
      .to(intro, { opacity: 0, duration: 0.4, ease: 'power2.out' }, 1.25)
      .to({ t: 0 }, {
        t: 1, duration: 0.85, ease: 'power3.inOut',
        onUpdate: function () {
          if (!to) return;
          var t = this.targets()[0].t;
          YouGptDot.draw({ x: p.x + (to.x - p.x) * t, y: p.y + (to.y - p.y) * t - Math.sin(Math.PI * t) * 40, r: p.r + (to.r - p.r) * t });
        }
      }, 1.25);
  }

  window.YouGptStory = {
    stop: function () { if (lenis) lenis.stop(); },
    start: function (at) {
      if (hasGsap) ScrollTrigger.refresh();
      if (lenis) { lenis.start(); lenis.resize(); lenis.scrollTo(at || 0, { immediate: true, force: true }); } else window.scrollTo(0, at || 0);
    },
    toStart: function () { scrollTo(0, function () { $('#thought').focus({ preventScroll: true }); }); }
  };
})();
