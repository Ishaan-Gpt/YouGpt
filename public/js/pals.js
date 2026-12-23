/* The characters: YouGpt, and the four helpers who answer.
   All drawn by hand on a 120 by 120 grid, moved by CSS, and still when you ask for less motion.
   Usage: <span class="pal" data-pal="you" data-mood="think"></span> then YouGptPals.fill(). */
(function () {
  'use strict';

  // body: the shape. eyes: [left x, right x, y, size]. mouth: y. extra goes on top, back goes behind.
  var CAST = {
    you: {
      name: 'YouGpt',
      color: '#1f1e1b', eyes: [45, 77, 50, 12], mouth: 74, light: true,
      body: '<path d="M46 12h30c20 0 34 15 34 36v8c0 21-14 36-34 36H52c-4 7-11 13-21 15 3-6 4-11 3-17C20 86 12 73 12 56v-8c0-21 14-36 34-36z"/>'
    },
    step: {
      name: 'Step', job: 'Turns talk into the next small step.',
      color: '#3d78f2', eyes: [43, 71, 54, 10], mouth: 73, feet: [42, 72],
      back: '<g class="wave"><path d="M96 74V18" stroke="#1f1e1b" stroke-width="4" stroke-linecap="round"/><path d="M97 19l19 8-19 9z" fill="#ff6f52"/></g>',
      body: '<circle cx="57" cy="60" r="41"/>'
    },
    spark: {
      name: 'Spark', job: 'Brings ideas you can use.',
      color: '#17a07c', eyes: [46, 74, 52, 11], mouth: 74, feet: [46, 74],
      back: '<path class="sway" d="M60 26C58 12 70 6 76 12c5 6-3 11-7 7" fill="none" stroke="#17a07c" stroke-width="7" stroke-linecap="round"/>',
      body: '<path d="M60 20c23 0 35 20 35 44 0 22-14 36-35 36S25 86 25 64c0-24 12-44 35-44z"/>'
    },
    frank: {
      name: 'Frank', job: 'Gives you an honest opinion.',
      color: '#f2654a', eyes: [46, 74, 62, 10], mouth: 82, feet: [40, 80], brows: true,
      body: '<path d="M48 26c5-10 19-10 24 0l33 58c5 9-1 18-11 18H26c-10 0-16-9-11-18z"/>'
    },
    scout: {
      name: 'Scout', job: 'Knows facts, numbers and real examples.',
      color: '#ec6b9f', eyes: [42, 70, 54, 11], mouth: 75, feet: [42, 68],
      body: '<path d="M56 18c8 0 11 7 18 9s15 1 18 8-3 12-3 19 6 13 2 20-12 6-17 11-8 13-17 13-12-7-19-11-15-3-18-10 3-13 2-20-6-13-2-20 11-6 17-9 10-10 19-10z"/>',
      extra: '<g class="wave"><circle cx="96" cy="74" r="13" fill="#fff" fill-opacity=".75" stroke="#1f1e1b" stroke-width="4"/><path d="M104 84l9 11" stroke="#1f1e1b" stroke-width="6" stroke-linecap="round"/></g>'
    }
  };
  var ORDER = ['spark', 'scout', 'frank', 'step'];

  function eye(x, y, r) {
    return '<g class="eye"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff"/>' +
      '<g class="pupil"><circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.56).toFixed(1) + '" fill="#1f1e1b"/>' +
      '<circle cx="' + (x + r * 0.2).toFixed(1) + '" cy="' + (y - r * 0.24).toFixed(1) + '" r="' + (r * 0.19).toFixed(1) + '" fill="#fff"/></g></g>';
  }
  function svg(id) {
    var c = CAST[id], e = c.eyes, mid = (e[0] + e[1]) / 2, m = c.mouth, ink = c.light ? '#fff' : '#1f1e1b';
    var out = '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">';
    if (c.feet) {
      out += '<g class="feet" stroke="' + c.color + '" stroke-width="9" stroke-linecap="round">' +
        '<path d="M' + c.feet[0] + ' 96v16"/><path d="M' + c.feet[1] + ' 96v16"/></g>';
    }
    out += '<g class="all">' + (c.back || '') + '<g fill="' + c.color + '">' + c.body + '</g>';
    out += '<g class="eyes">' + eye(e[0], e[2], e[3]) + eye(e[1], e[2], e[3]) + '</g>';
    out += '<g class="glad" fill="none" stroke="' + ink + '" stroke-width="5" stroke-linecap="round">' +
      [e[0], e[1]].map(function (x) { return '<path d="M' + (x - 9) + ' ' + (e[2] + 3) + 'q9 -12 18 0"/>'; }).join('') + '</g>';
    if (c.brows) out += '<g class="brows" stroke="#1f1e1b" stroke-width="4" stroke-linecap="round"><path d="M35 47l15 5"/><path d="M85 47l-15 5"/></g>';
    out += '<g class="cheeks" fill="#ff8f7a" opacity="' + (c.light ? 0.95 : 0.45) + '"><circle cx="' + (e[0] - 9) + '" cy="' + (m - 4) + '" r="5"/><circle cx="' + (e[1] + 9) + '" cy="' + (m - 4) + '" r="5"/></g>';
    out += '<path class="smile" d="M' + (mid - 7) + ' ' + (m - 3) + 'q7 8 14 0" fill="none" stroke="' + ink + '" stroke-width="4" stroke-linecap="round"/>';
    out += '<ellipse class="speech" cx="' + mid + '" cy="' + m + '" rx="7" ry="6" fill="' + (c.light ? '#fff' : '#1f1e1b') + '"/>';
    return out + (c.extra || '') + '</g></svg>';
  }

  function make(id, mood) {
    var el = document.createElement('span');
    el.className = 'pal'; el.dataset.pal = id;
    if (mood) el.dataset.mood = mood;
    dress(el);
    return el;
  }
  function dress(el) {
    el.innerHTML = svg(el.dataset.pal);
    el.setAttribute('aria-hidden', 'true');
    // Nobody blinks at the same moment.
    el.style.setProperty('--late', (-Math.random() * 5).toFixed(2) + 's');
  }
  function fill(root) {
    (root || document).querySelectorAll('[data-pal]').forEach(function (el) { if (!el.firstChild) dress(el); });
  }
  /** Turn one character into another. */
  function become(el, id) { if (el.dataset.pal !== id) { el.dataset.pal = id; dress(el); hop(el); } }
  function hop(el) {
    el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop');
  }

  // Eyes follow the pointer, a little. Only the big ones, only with a mouse.
  if (window.matchMedia && matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var due = false, px = 0, py = 0;
    addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (due) return;
      due = true;
      requestAnimationFrame(function () {
        due = false;
        document.querySelectorAll('.pal[data-look]').forEach(function (el) {
          var r = el.getBoundingClientRect();
          if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
          var dx = px - r.left - r.width / 2, dy = py - r.top - r.height * 0.42, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) * 4.5;
          el.style.setProperty('--lx', (dx / d * k).toFixed(2) + 'px');
          el.style.setProperty('--ly', (dy / d * k).toFixed(2) + 'px');
        });
      });
    }, { passive: true });
  }

  window.YouGptPals = { cast: CAST, order: ORDER, make: make, fill: fill, become: become, hop: hop };
})();
