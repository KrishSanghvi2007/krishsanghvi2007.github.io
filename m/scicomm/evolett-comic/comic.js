/* The Missing Offspring — the page-turning booklet.
   Without this file (or with ?static=1) the pages stack and scroll, so nothing here is needed to read the comic. */
(function () {
  var root = document.documentElement;
  if (!/\bjs\b/.test(root.className)) return;
  var stage = document.getElementById('stage'), pagesEl = document.getElementById('pages');
  var leaves = [].slice.call(document.querySelectorAll('.leaf')), N = leaves.length;
  var prevB = document.getElementById('prev'), nextB = document.getElementById('next'), zoomB = document.getElementById('zoom'), count = document.getElementById('count');
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var S = { spread: false, view: 0, zoom: false, busy: false, pw: 0, tall: false }, views = [], geo = {};
  var DUR = 680;

  /* ---- which pages make up each view ---- */
  function makeViews(spread) {
    var v = [], i;
    if (!spread) { for (i = 0; i < N; i++) v.push([i]); return v; }
    v.push([0]); i = 1;                       // the cover sits alone, then open spreads
    while (i < N) { if (i + 1 < N) { v.push([i, i + 1]); i += 2; } else { v.push([i]); i++; } }
    return v;
  }
  function viewOf(page) { for (var k = 0; k < views.length; k++) if (views[k].indexOf(page) >= 0) return k; return 0; }
  var isRight = function (i) { return i % 2 === 0; };   // page 1 (index 0) is a right-hand page

  /* ---- fit the page or spread to the stage ---- */
  function layout() {
    var W = stage.clientWidth, H = stage.clientHeight, pad = W < 520 ? 0 : 12;
    var page = views.length ? views[S.view][0] : 0;
    var spread = W >= 760 && H >= 440 && W / H >= 1.15;
    S.tall = !spread && H < 500;              // a phone on its side: fit the width and let the page scroll
    if (spread !== S.spread || !views.length) { S.spread = spread; views = makeViews(spread); S.view = viewOf(page); }
    var pw = spread ? Math.min((W - 2 * pad) / 2, (H - 2 * pad) / 1.5) : S.tall ? Math.min(W - 2 * pad, 560) : Math.min(W - 2 * pad, (H - 2 * pad) / 1.5);
    if (S.zoom) pw *= spread ? 1.75 : 1.9;
    pw = Math.floor(pw); var ph = Math.round(pw * 1.5);
    var one = views[S.view].length === 1;
    var cw = spread && !(S.zoom && one) ? 2 * pw : pw;
    var fullW = Math.max(W, cw + 2 * pad), fullH = Math.max(H, ph + 2 * pad);
    var ox = Math.round((fullW - cw) / 2), oy = S.tall || S.zoom ? (ph + 2 * pad > H ? pad : Math.round((H - ph) / 2)) : Math.round((fullH - ph) / 2);
    pagesEl.style.width = fullW + 'px'; pagesEl.style.height = fullH + 'px';
    geo = { W: W, H: H, pw: pw, ph: ph, ox: ox, oy: oy, cw: cw };
    leaves.forEach(function (l, i) {
      l.style.width = pw + 'px'; l.style.height = ph + 'px'; l.style.top = oy + 'px';
      l.style.left = (cw === 2 * pw && isRight(i) ? ox + pw : ox) + 'px';
      l.classList.toggle('left', spread && !isRight(i)); l.classList.toggle('right', spread && isRight(i));
    });
    stage.classList.toggle('zoomed', S.zoom); stage.classList.toggle('tall', S.tall && !S.zoom);
    shift();
  }
  /* a lone cover is centred by sliding the whole book half a page */
  function shiftFor(v) {
    if (!S.spread || S.zoom || views[v].length !== 1) return 'none';
    return 'translateX(' + (isRight(views[v][0]) ? -1 : 1) * geo.pw / 2 + 'px)';
  }
  function shift(v) { pagesEl.style.transform = shiftFor(v == null ? S.view : v); }

  /* ---- show the current view ---- */
  function render(arrive) {
    var now = views[S.view];
    leaves.forEach(function (l, i) {
      var on = now.indexOf(i) >= 0;
      l.classList.toggle('show', on); l.classList.remove('turning'); l.style.transform = ''; l.style.transformOrigin = '';
      if (on) l.removeAttribute('aria-hidden'); else l.setAttribute('aria-hidden', 'true');
      if (!on) l.classList.remove('arrived'); else if (arrive) l.classList.add('arrived');
    });
    var a = now[0] + 1, b = now[now.length - 1] + 1;
    count.textContent = (a === b ? a : a + '–' + b) + ' / ' + N;
    count.setAttribute('aria-label', (a === b ? 'Page ' + a : 'Pages ' + a + ' and ' + b) + ' of ' + N + '. ' + now.map(function (i) { return leaves[i].getAttribute('data-title'); }).join('. '));
    prevB.disabled = S.view === 0; nextB.disabled = S.view === views.length - 1;
    zoomB.setAttribute('aria-pressed', S.zoom ? 'true' : 'false'); zoomB.setAttribute('aria-label', S.zoom ? 'Zoom out' : 'Zoom in');
    try { history.replaceState(null, '', '#p' + a); } catch (e) {}
    if (arrive) stampCards(now);
  }

  /* ---- turning ---- */
  function anim(el, frames, origin) {
    el.style.transformOrigin = origin; el.classList.add('turning');
    return el.animate(frames, { duration: DUR, easing: 'cubic-bezier(.35,.05,.25,1)', fill: 'forwards' });
  }
  function shade(el, from, to) { var s = el.querySelector('.shade'); return s ? s.animate([{ opacity: from }, { opacity: to }], { duration: DUR, easing: 'ease-in-out' }) : null; }
  function turn(dir) {
    if (S.busy) return;
    var to = S.view + dir; if (to < 0 || to >= views.length) return;
    hideTip();
    if (S.zoom) { S.zoom = false; layout(); stage.scrollLeft = stage.scrollTop = 0; }
    var cur = views[S.view], nxt = views[to], anims = [];
    if (reduce.matches || !leaves[0].animate) { S.view = to; layout(); render(true); stage.scrollTop = 0; return; }
    S.busy = true;
    nxt.forEach(function (i) { leaves[i].classList.add('show'); leaves[i].removeAttribute('aria-hidden'); });
    if (S.spread) {
      // one sheet turns on the spine: its front is a page of the old spread, its back a page of the new one
      var front = leaves[cur.filter(function (i) { return dir > 0 ? isRight(i) : !isRight(i); })[0]];
      var back = leaves[nxt.filter(function (i) { return dir > 0 ? !isRight(i) : isRight(i); })[0]];
      var under = leaves[nxt.filter(function (i) { return dir > 0 ? isRight(i) : !isRight(i); })[0]];
      var a = dir > 0 ? -180 : 180;
      if (front) { anims.push(anim(front, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(' + a + 'deg)' }], dir > 0 ? 'left center' : 'right center')); anims.push(shade(front, 0, 0.45)); }
      if (back) { anims.push(anim(back, [{ transform: 'rotateY(' + -a + 'deg)' }, { transform: 'rotateY(0deg)' }], dir > 0 ? 'right center' : 'left center')); anims.push(shade(back, 0.45, 0)); }
      if (under) anims.push(shade(under, 0.3, 0));
      shift(to);
    } else if (dir > 0) {
      // single page: the page lifts away over its left edge
      anims.push(anim(leaves[cur[0]], [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-70deg)', opacity: 1, offset: 0.75 }, { transform: 'rotateY(-96deg)', opacity: 0 }], 'left center'));
      anims.push(shade(leaves[cur[0]], 0, 0.5)); anims.push(shade(leaves[nxt[0]], 0.35, 0));
    } else {
      anims.push(anim(leaves[nxt[0]], [{ transform: 'rotateY(-96deg)', opacity: 0 }, { transform: 'rotateY(-70deg)', opacity: 1, offset: 0.25 }, { transform: 'rotateY(0deg)', opacity: 1 }], 'left center'));
      anims.push(shade(leaves[nxt[0]], 0.5, 0)); anims.push(shade(leaves[cur[0]], 0, 0.35));
    }
    anims = anims.filter(Boolean);
    var done = false, finish = function () {
      if (done) return; done = true;
      anims.forEach(function (x) { try { x.cancel(); } catch (e) {} });
      S.view = to; S.busy = false; layout(); render(true); stage.scrollTop = 0;
    };
    Promise.all(anims.map(function (x) { return x.finished; })).then(finish, finish);
    setTimeout(finish, DUR + 250);
  }
  var tip = document.getElementById('tip');
  function hideTip() { if (tip) tip.classList.add('gone'); }
  function go(page) { if (S.busy) return; hideTip(); if (S.zoom) S.zoom = false; S.view = viewOf(Math.max(0, Math.min(N - 1, page))); layout(); render(true); stage.scrollLeft = stage.scrollTop = 0; }

  /* ---- zoom: tap the page (or the button) to read closely, tap again to step back ---- */
  function setZoom(on, cx, cy) {
    if (S.busy || on === S.zoom) return;
    var r = stage.getBoundingClientRect(), g = geo;
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height * 0.3; }
    var tx = S.spread && views[S.view].length === 1 && !S.zoom ? (isRight(views[S.view][0]) ? -1 : 1) * g.pw / 2 : 0;
    var first = leaves[views[S.view][0]], fl = parseFloat(first.style.left) - (S.spread && g.cw === 2 * g.pw && isRight(views[S.view][0]) ? g.pw : 0);
    var u = (cx - r.left + stage.scrollLeft - fl - tx) / g.cw, v = (cy - r.top + stage.scrollTop - g.oy) / g.ph;
    if (views[S.view].length === 1 && S.spread && on) u = (cx - r.left + stage.scrollLeft - parseFloat(first.style.left) - tx) / g.pw;
    if (on) hideTip();
    S.zoom = on; layout(); render(false);
    if (on) {
      u = Math.max(0, Math.min(1, u)); v = Math.max(0, Math.min(1, v));
      stage.scrollLeft = geo.ox + u * geo.cw - (cx - r.left); stage.scrollTop = geo.oy + v * geo.ph - (cy - r.top);
    } else { stage.scrollLeft = 0; stage.scrollTop = 0; }
  }

  /* ---- the verdict board: stamps land one by one when its page arrives ---- */
  var stampedOnce = false;
  function setCard(c, on) { c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function stampCards(now) {
    if (stampedOnce) return;
    var cards = []; now.forEach(function (i) { cards = cards.concat([].slice.call(leaves[i].querySelectorAll('.card'))); });
    if (!cards.length) return;
    stampedOnce = true;
    cards.forEach(function (c, i) { setTimeout(function () { setCard(c, true); }, (reduce.matches ? 0 : 600) + i * (reduce.matches ? 0 : 550)); });
  }
  [].forEach.call(document.querySelectorAll('.card'), function (c) {
    c.addEventListener('click', function () { stampedOnce = true; setCard(c, !c.classList.contains('on')); });
    c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); stampedOnce = true; setCard(c, !c.classList.contains('on')); } });
  });

  /* ---- controls ---- */
  prevB.addEventListener('click', function () { turn(-1); });
  nextB.addEventListener('click', function () { turn(1); });
  zoomB.addEventListener('click', function () { setZoom(!S.zoom); });
  window.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var onButton = e.target && e.target.closest && e.target.closest('button');
    var k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown') turn(1);
    else if (k === 'ArrowLeft' || k === 'PageUp') turn(-1);
    else if (k === ' ' && !onButton) turn(e.shiftKey ? -1 : 1);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(N - 1);
    else if (k === 'z' || k === 'Z' || k === '+' || k === '=') setZoom(!S.zoom);
    else if (k === 'Escape' && S.zoom) setZoom(false);
    else return;
    e.preventDefault();
  });
  /* swipe to turn; tap the page to zoom; tap the outer edges to turn */
  var down = null;
  stage.addEventListener('pointerdown', function (e) { if (e.isPrimary === false) { down = null; return; } down = { x: e.clientX, y: e.clientY, t: Date.now(), target: e.target, sl: stage.scrollLeft, st: stage.scrollTop }; });
  stage.addEventListener('pointercancel', function () { down = null; });
  stage.addEventListener('pointerup', function (e) {
    if (!down) return;
    var d = down; down = null;
    var dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Date.now() - d.t, moved = Math.hypot(dx, dy);
    var scrolled = Math.abs(stage.scrollLeft - d.sl) + Math.abs(stage.scrollTop - d.st) > 6;
    if (!S.zoom && Math.abs(dx) > 44 && Math.abs(dx) > 1.4 * Math.abs(dy) && dt < 900 && e.pointerType !== 'mouse') { turn(dx < 0 ? 1 : -1); return; }
    if (moved > 9 || dt > 600 || scrolled) return;
    if (d.target.closest && d.target.closest('.card')) return;
    var sel = window.getSelection && String(window.getSelection()); if (sel) return;
    if (S.zoom) { setZoom(false); return; }
    var r = stage.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width;
    if (fx < 0.14) turn(-1); else if (fx > 0.86) turn(1); else setZoom(true, e.clientX, e.clientY);
  });
  var raf = 0;
  window.addEventListener('resize', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { if (!S.busy) { layout(); render(false); } }); });

  /* ---- start ---- */
  var m = /^#p(\d+)$/.exec(location.hash), start = m ? Math.max(1, Math.min(N, +m[1])) - 1 : 0;
  layout(); S.view = viewOf(start); layout(); render(true);
  if (start > 0 || S.tall) hideTip();
  window.addEventListener('load', function () {
    // fetch every page's pictures now, so no turn waits on the network
    var seen = {};
    [].forEach.call(document.querySelectorAll('.leaf image'), function (im) { var h = im.getAttribute('href'); if (h && !seen[h]) { seen[h] = 1; new Image().src = h; } });
    try { window.focus(); } catch (e) {}
  });
  window.__book = { state: S, turn: turn, go: go };
})();
