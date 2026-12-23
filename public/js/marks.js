/* Every agent is a punctuation mark. The ink is theirs, the round dot is you.
   Drawn by hand on a 400 by 400 grid. `dot` is where you sit: [x, y, radius]. */
(function () {
  'use strict';
  var INK = {
    director: '<circle cx="200" cy="112" r="50"/>',
    socratic: '<path class="s" fill="none" stroke="#17160f" stroke-width="68" d="M104 146a96 96 0 1 1 140 85c-32 17-44 32-44 61"/>',
    critic: '<path d="M150 22h100l-19 232h-62z"/>',
    analyst: '<path class="s" fill="none" stroke="#17160f" stroke-width="54" stroke-linejoin="miter" d="M146 53H73v294h73M254 53h73v294h-73"/>',
    exampleSeeker: '<path class="s" fill="none" stroke="#17160f" stroke-width="52" d="M200 118V28M271 159l78-45M271 241l78 45M200 282v90M129 241l-78 45M129 159l-78-45"/>',
    summarizer:
      '<path d="M40 150c0-62 28-101 78-118l12 27c-25 12-39 28-43 48a40 40 0 1 1-47 43zM152 150c0-62 28-101 78-118l12 27c-25 12-39 28-43 48a40 40 0 1 1-47 43z" transform="translate(-22 -6) scale(.84)"/>' +
      '<path d="M40 150c0-62 28-101 78-118l12 27c-25 12-39 28-43 48a40 40 0 1 1-47 43zM152 150c0-62 28-101 78-118l12 27c-25 12-39 28-43 48a40 40 0 1 1-47 43z" transform="rotate(180 200 200) translate(-22 -6) scale(.84)"/>',
    listener: '<path d="M262 176c8 88-30 146-106 178l-17-33c42-22 64-50 67-84 33-3 56-28 56-61z"/>',
    gatekeeper: '<path d="M262 24h72L138 376H66z"/>',
    scribe: '<path fill-rule="evenodd" d="M172 28h170v44h-28v300h-44V72h-34v300h-44V226h-20a99 99 0 0 1 0-198zM172 79a48 48 0 1 0 0 96 48 48 0 1 0 0-96z"/>'
  };
  var DOT = {
    director: [200, 288, 50], socratic: [200, 356, 42], critic: [200, 334, 48], analyst: [200, 200, 50],
    exampleSeeker: [200, 200, 46], summarizer: [200, 200, 40], listener: [200, 176, 62],
    gatekeeper: [292, 316, 44], scribe: [172, 127, 48]
  };
  function svg(id, opts) {
    opts = opts || {};
    var d = DOT[id];
    return '<svg class="mark" viewBox="0 0 400 400" aria-hidden="true" focusable="false"><g class="ink" fill="#17160f">' + INK[id] + '</g>' +
      '<circle class="you-dot" fill="#ffd02f"' + (opts.stop ? ' data-stop="' + opts.stop + '"' : '') +
      ' cx="' + d[0] + '" cy="' + d[1] + '" r="' + d[2] + '"/></svg>';
  }
  function fill(root) {
    (root || document).querySelectorAll('[data-mark]').forEach(function (el) {
      if (!el.firstChild) el.innerHTML = svg(el.dataset.mark, { stop: el.dataset.stopName });
    });
  }
  window.YouGptMarks = { svg: svg, fill: fill };
})();
