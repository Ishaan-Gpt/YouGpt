/* Runs before the first paint, so nothing flashes.
   long: first visit this session. short: seen it. none: reduced motion or ?shot. */
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    d.classList.toggle('still', still);
    d.dataset.intro = still || /shot/.test(location.search) || location.hash === '#think'
      ? 'none' : sessionStorage.getItem('yougpt-intro') ? 'short' : 'long';
    if (location.hash === '#think') d.classList.add('in-room');
  } catch (e) { d.dataset.intro = 'none'; }
  // If the scripts never start, show everything anyway.
  setTimeout(function () { if (!d.classList.contains('ready')) { d.dataset.intro = 'none'; d.classList.add('ready', 'plain'); } }, 5000);
})();
