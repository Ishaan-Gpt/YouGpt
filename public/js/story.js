/* The part under the first screen: one example chat that plays as you scroll, and the helpers. */
(function () {
  'use strict';
  var pals = window.YouGptPals, app = window.YouGptApp;
  var $ = function (s) { return document.querySelector(s); };
  var scroller = $('#scroll'), how = $('#how'), stage = $('.stage');

  // The example has four steps. Where you are in the section decides which one shows.
  var due = false;
  function place() {
    due = false;
    if ($('#welcome').hidden) return;
    var room = how.offsetHeight - scroller.clientHeight;
    if (room <= 0) return;
    var p = (scroller.getBoundingClientRect().top - how.getBoundingClientRect().top) / room;
    var step = String(Math.max(0, Math.min(3, Math.floor(p * 4))));
    if (stage.dataset.step !== step) stage.dataset.step = step;
  }
  scroller.addEventListener('scroll', function () { if (!due) { due = true; requestAnimationFrame(place); } }, { passive: true });
  addEventListener('resize', place);

  // The helpers. Tap one and it hops.
  pals.order.forEach(function (id, i) {
    var c = pals.cast[id], li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    li.className = 'will'; li.style.setProperty('--i', i % 3);
    var pal = pals.make(id); pal.dataset.look = '';
    var words = document.createElement('span'), name = document.createElement('b'), job = document.createElement('span');
    name.textContent = c.name; job.textContent = c.job; job.className = 'job';
    words.append(name, job); b.append(pal, words); li.appendChild(b); $('#crew').appendChild(li);
    b.addEventListener('click', function () { pals.hop(pal); });
  });

  var arrive = Array.prototype.slice.call(document.querySelectorAll('.never > div, .never-chat .b, .crew > h2, .crew > p, .explain > *, .faq details, .last > *'));
  arrive.forEach(function (el) { el.classList.add('will'); });
  arrive = document.querySelectorAll('.will');
  if ('IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('here'); seen.unobserve(e.target); } });
    }, { root: scroller, rootMargin: '0px 0px -8% 0px' });
    arrive.forEach(function (el) { seen.observe(el); });
  } else arrive.forEach(function (el) { el.classList.add('here'); });

  $('[data-copy-line]').addEventListener('click', function () { app.copy($('.explain blockquote').textContent); });
  $('[data-begin]').addEventListener('click', function () { app.begin(); });
  place();
})();
