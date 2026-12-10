/* The Missing Offspring — small page behaviours. The comic reads fine without this file. */
(function () {
  var root = document.documentElement;
  if (!/\bjs\b/.test(root.className)) return;
  /* panels ease in as they come into view */
  var items = [].slice.call(document.querySelectorAll('.rv')), ticking = false;
  function check() {
    ticking = false;
    var vh = window.innerHeight || root.clientHeight;
    items = items.filter(function (n) {
      var r = n.getBoundingClientRect();
      if (r.top < vh * 0.94 && r.bottom > -40) { n.classList.add('in'); return false; }
      if (r.bottom <= -40) { n.classList.add('in'); return false; }
      return true;
    });
    if (!items.length) { window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); }
  }
  function ask() { if (!ticking) { ticking = true; (window.requestAnimationFrame || setTimeout)(check); } }
  window.addEventListener('scroll', ask, { passive: true }); window.addEventListener('resize', ask); window.addEventListener('load', ask);
  check();
  /* the verdict board: stamps land one by one when it scrolls into view;
     tap, click or press Enter/Space on a card to lift its stamp or bring it down again */
  var cards = [].slice.call(document.querySelectorAll('.card')), stamped = false;
  function set(c, on) { c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function stampAll() {
    if (stamped || !cards.length) return;
    var r = cards[0].getBoundingClientRect(), vh = window.innerHeight || root.clientHeight;
    if (r.top > vh * 0.7 || r.bottom < 0) return;
    stamped = true;
    cards.forEach(function (c, i) { setTimeout(function () { set(c, true); }, 500 + i * 550); });
  }
  window.addEventListener('scroll', stampAll, { passive: true }); stampAll();
  cards.forEach(function (c) {
    c.addEventListener('click', function () { stamped = true; set(c, !c.classList.contains('on')); });
    c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stamped = true; set(c, !c.classList.contains('on')); } });
  });
})();
