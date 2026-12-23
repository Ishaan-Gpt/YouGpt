/* The dot is you. It lives in one place at a time: a `data-stop` element.
   Docked, the stop draws the dot itself, so it scrolls with the page and never lags.
   Between two stops, one fixed circle flies from the first to the second as you scroll. */
(function () {
  'use strict';
  var root = document.documentElement;
  var dot, stops = [], home = null, y = -1, on = false, paused = false;
  var BASE = 400;

  function centre(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
  }
  function draw(p) {
    dot.style.transform = 'translate3d(' + (p.x - BASE / 2).toFixed(1) + 'px,' + (p.y - BASE / 2).toFixed(1) + 'px,0) scale(' + (p.r * 2 / BASE).toFixed(4) + ')';
  }
  function dock(stop) {
    if (home === stop) return;
    if (home) home.el.classList.remove('is-home');
    home = stop;
    if (stop) stop.el.classList.add('is-home');
    dot.style.visibility = stop ? 'hidden' : 'visible';
  }
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /** list: [[name, function returning the scroll position where the dot lands there], ...] in page order */
  function plan(list) {
    stops = list.map(function (item) {
      return { el: document.querySelector('[data-stop="' + item[0] + '"]'), land: item[1], at: 0 };
    }).filter(function (s) { return s.el; });
    measure();
  }
  function measure() { stops.forEach(function (s) { s.at = s.land(); }); }

  function tick(_time, delta) {
    if (!on || paused || !stops.length) return;
    var now = window.scrollY, vh = window.innerHeight;
    if (y < 0 || Math.abs(now - y) > vh * 4) y = now;
    else y += (now - y) * (1 - Math.exp(-(delta || 16) / 90));
    if (Math.abs(now - y) < 0.5) y = now;

    var i = 0;
    while (i < stops.length - 1 && stops[i + 1].at <= y) i++;
    var here = stops[i], next = stops[i + 1];
    if (!next) return dock(here);
    var travel = Math.min(vh * 0.62, (next.at - here.at) * 0.6);
    var t = (y - (next.at - travel)) / travel;
    if (t <= 0) return dock(here);
    dock(null);
    var a = centre(here.el), b = centre(next.el), e = ease(Math.min(1, t));
    draw({
      x: a.x + (b.x - a.x) * e,
      y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * Math.min(60, vh * 0.06),
      r: Math.max(1, a.r * Math.pow(Math.max(1, b.r) / Math.max(1, a.r), e))
    });
  }

  window.YouGptDot = {
    start: function () {
      dot = document.getElementById('dot');
      if (root.classList.contains('still') || !window.gsap) return false;
      root.classList.add('dot-live');
      on = true;
      gsap.ticker.add(tick);
      return true;
    },
    plan: plan, measure: measure, centre: centre, draw: draw,
    /** Take the dot by hand (the intro does). Returns a function that lets it go. */
    hold: function () { paused = true; dock(null); return function () { paused = false; y = -1; }; }
  };
})();
