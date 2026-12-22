// "Make your own exquisite corpse": visitors draw one part each (head, body, legs, feet),
// seeing only the strip of lines that pokes over the fold from the part above.
// Talks to the Cloudflare Worker's /api/corpse/ (worker/index.js). On the Worker's own address
// it uses the same origin; anywhere else (GitHub Pages) it calls window.CORPSE_API.
//
// The drawing is a list of strokes, replayed in order. Each stroke is drawn at full strength on a
// scratch canvas, then laid on the sheet at its ink strength, so a stroke never darkens where it
// crosses itself. Everything is ink of one colour at different strengths: the Worker stores grey.
{
  const panel = document.getElementById('make');
  const API = (window.CORPSE_API && location.origin !== window.CORPSE_API && /github\.io$/.test(location.hostname) ? window.CORPSE_API : '') + '/api/corpse/';
  const PARTS = ['head', 'body', 'legs', 'feet'];
  const TASK = ['Draw a head.', 'Draw the body.', 'Draw the legs.', 'Draw the feet.'];
  const $ = id => document.getElementById(id);
  const make = panel.querySelector('.make');
  const cv = $('mk-canvas'), cx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const strip = $('mk-strip'), fold = $('mk-fold'), task = $('mk-task'), msg = $('mk-msg'), send = $('mk-send'), tools = $('mk-tools');
  const done = $('mk-done'), grid = $('mk-gallery'), more = $('mk-more'), galNote = $('mk-gal-note');
  const sizeIn = $('mk-size'), dot = $('mk-dot'), bigBtn = tools.querySelector('[data-big]');
  const INK = '#1e1a15';
  const TONES = [1, 0.5, 0.2];                       // black, grey, light wash
  const OFFLINE = 'The drawing game isn’t switched on here yet. Please come back soon.';
  const UNREACHABLE = 'This browser couldn’t reach the drawing game. Some networks, ad blockers and privacy settings block it; try again, or try another network or browser.';
  const DRAFT = 'corpse-draft-v1', MAX_URL = 150 * 1024;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let slot = null, id = null, tok = null, stripSrc = null, claiming = null, sitekey = '', tsId = null, busy = false;
  let tool = 'pen', tone = 0, strokes = [], redo = [], cur = null, started = false, penSeen = false, saveOK = true;
  const SIZE = { pen: 6, brush: 12, pencil: 3, line: 6, eraser: 26, fill: 0 };

  async function call(path, body) {
    let r = null;
    const tries = !body || path === 'claim' ? 3 : 1;   // reads get two more tries; a drawing is never sent twice
    for (let i = 0; i < tries && !r; i++) {
      if (i) await new Promise(ok => setTimeout(ok, 1200 * i));
      const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), 15000);
      try { r = await fetch(API + path, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), cache: 'no-store', signal: ctl ? ctl.signal : undefined }); }
      catch (err) { console.warn('drawing game: could not reach', API + path, err); }
      finally { if (t) clearTimeout(t); }
    }
    if (!r) throw Object.assign(new Error(UNREACHABLE), { offline: true, net: true });
    let data = null; try { data = await r.json(); } catch {}
    if (!data) throw Object.assign(new Error(OFFLINE), { offline: true });
    if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { data, status: r.status });
    return data;
  }
  const say = (text, bad) => { msg.textContent = text || ''; msg.classList.toggle('bad', !!bad); };

  /* ── drawing ── */
  const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [base, bx] = layer(), [scr, sx] = layer();   // base: every finished stroke; scr: one stroke at a time
  // pencil grain: a small repeating pattern of gaps, so pencil looks soft but still compresses well
  const grain = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const k = c.getContext('2d'), d = k.createImageData(16, 16);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 256; i++) d.data[i * 4 + 3] = rnd() < 0.5 ? rnd() * 140 : 0;
    k.putImageData(d, 0, 0); return sx.createPattern(c, 'repeat');
  })();

  function trace(g, s) {
    const p = s.pts;
    g.strokeStyle = g.fillStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
    if (s.tool === 'brush') {
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], p[0][2] / 2, 0, Math.PI * 2); g.fill(); return; }
      for (let i = 1; i < p.length; i++) {
        g.lineWidth = (p[i - 1][2] + p[i][2]) / 2;
        g.beginPath(); g.moveTo(p[i - 1][0], p[i - 1][1]); g.lineTo(p[i][0], p[i][1]); g.stroke();
      }
      return;
    }
    g.lineWidth = s.w;
    if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.w / 2, 0, Math.PI * 2); g.fill(); return; }
    g.beginPath(); g.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(p[p.length - 1][0], p[p.length - 1][1]); g.stroke();
  }
  // lay one stroke onto a canvas
  function render(s, g) {
    if (s.clear) { g.clearRect(0, 0, W, H); return; }
    sx.clearRect(0, 0, W, H);
    if (s.tool === 'fill') { if (!fillMask(g, s)) return; }
    else trace(sx, s);
    if (s.tool === 'pencil') { sx.globalCompositeOperation = 'destination-out'; sx.fillStyle = grain; sx.fillRect(0, 0, W, H); sx.globalCompositeOperation = 'source-over'; }
    g.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    g.globalAlpha = s.tool === 'eraser' ? 1 : s.tool === 'pencil' ? TONES[s.tone] * 0.85 : TONES[s.tone];
    g.drawImage(scr, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  // flood fill: the empty area around the tap, grown by a pixel to tuck under soft line edges
  function fillMask(g, s) {
    const d = g.getImageData(0, 0, W, H).data;
    const x0 = Math.round(s.pts[0][0]), y0 = Math.round(s.pts[0][1]);
    if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return false;
    const LIM = 110, seen = new Uint8Array(W * H);
    if (d[(y0 * W + x0) * 4 + 3] >= LIM) return false;
    const stack = [y0 * W + x0]; seen[y0 * W + x0] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % W;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const j of nb) if (j >= 0 && j < W * H && !seen[j] && d[j * 4 + 3] < LIM) { seen[j] = 1; stack.push(j); }
    }
    const out = sx.createImageData(W, H), o = out.data;
    for (let i = 0; i < W * H; i++) {
      if (!seen[i]) { const x = i % W; if (!((x > 0 && seen[i - 1]) || (x < W - 1 && seen[i + 1]) || (i >= W && seen[i - W]) || (i < W * H - W && seen[i + W]))) continue; }
      o[i * 4] = 30; o[i * 4 + 1] = 26; o[i * 4 + 2] = 21; o[i * 4 + 3] = 255;
    }
    sx.putImageData(out, 0, 0);
    return true;
  }
  const rebuild = () => { bx.clearRect(0, 0, W, H); strokes.forEach(s => render(s, bx)); show(); };
  function show() { cx.clearRect(0, 0, W, H); cx.drawImage(base, 0, 0); if (cur) render(cur, cx); }
  const commit = s => { strokes.push(s); redo = []; render(s, bx); show(); saveSoon(); buttons(); };

  const at = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * W / r.width * 10) / 10, Math.round((e.clientY - r.top) * H / r.height * 10) / 10]; };
  const touches = new Set();
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') touches.add(e.pointerId);
    if (slot === null || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch' && penSeen) return;              // a hand resting on the screen while drawing with a stylus
    if (e.pointerType === 'touch' && touches.size > 1) {           // a second finger: this was a pinch, not a line
      if (cur) { cur = null; show(); }
      return;
    }
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    if (!started) { started = true; claim(); }
    if (msg.dataset.hint) { delete msg.dataset.hint; say(''); }    // the fill hint has done its job
    const p = at(e);
    if (tool === 'fill') {
      const i = (Math.round(p[1]) * W + Math.round(p[0])) * 4 + 3;
      if (bx.getImageData(0, 0, W, H).data[i] >= 110) { say('Fill works inside an empty area: tap between the lines.'); msg.dataset.hint = '1'; return; }
      commit({ tool: 'fill', tone, pts: [p] });
      return;
    }
    cur = { tool, tone, w: SIZE[tool], pts: [tool === 'brush' ? [...p, width(e, 0, 0.5)] : p], id: e.pointerId, t: e.timeStamp };
    if (tool === 'line') cur.pts.push(p);
    show();
  });
  // the brush: pressure from a stylus; with a finger or mouse, slower strokes give thicker lines
  function width(e, dist, start) {
    const sz = SIZE.brush;
    if (e.pointerType === 'pen' && e.pressure > 0) return Math.max(0.6, sz * (0.15 + 1.6 * e.pressure));
    const dt = Math.max(1, e.timeStamp - (cur ? cur.t : e.timeStamp));
    const v = dist / dt;                                            // canvas pixels per millisecond
    return sz * Math.min(1.5, Math.max(0.3, 1.5 - v * 0.55)) * (start ?? 1);
  }
  cv.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    e.preventDefault();
    if (cur.tool === 'line') {
      let [x, y] = at(e); const [a, b] = cur.pts[0];
      if (e.shiftKey) { const ang = Math.round(Math.atan2(y - b, x - a) / (Math.PI / 12)) * Math.PI / 12, r = Math.hypot(x - a, y - b); x = a + r * Math.cos(ang); y = b + r * Math.sin(ang); }
      cur.pts[1] = [x, y]; show(); return;
    }
    for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) {
      const p = at(ev), q = cur.pts[cur.pts.length - 1];
      const dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (dist < 0.6) continue;
      if (cur.tool === 'brush') { const w = width(ev, dist); p.push(Math.round((q[2] * 0.7 + w * 0.3) * 10) / 10); cur.t = ev.timeStamp; }
      cur.pts.push(p);
    }
    show();
  });
  const end = e => {
    touches.delete(e.pointerId);
    if (!cur || e.pointerId !== cur.id) return;
    const s = cur; cur = null; delete s.id; delete s.t;
    if (s.tool === 'brush' && s.pts.length > 2) s.pts[s.pts.length - 1][2] *= 0.5;   // taper the tail
    commit(s);
  };
  cv.addEventListener('mousedown', e => e.preventDefault());       // no text selection while drawing
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', e => { touches.delete(e.pointerId); if (cur && e.pointerId === cur.id) { cur = null; show(); } });
  cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  /* ── tools ── */
  function undo() { if (!strokes.length) return; redo.push(strokes.pop()); rebuild(); saveSoon(); buttons(); }
  function again() { if (!redo.length) return; strokes.push(redo.pop()); rebuild(); saveSoon(); buttons(); }
  function clear() { if (strokes.length && !strokes[strokes.length - 1].clear) commit({ clear: true }); }
  function pick(t) {
    tool = t;
    tools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
    sizeIn.disabled = t === 'fill';
    if (t !== 'fill') sizeIn.value = SIZE[t];
    tools.querySelectorAll('[data-tone]').forEach(b => b.disabled = t === 'eraser');
    cv.dataset.tool = t;
    sizing();
  }
  function sizing() {
    const v = tool === 'fill' ? 0 : SIZE[tool];
    sizeIn.setAttribute('aria-valuetext', tool === 'fill' ? 'Not used by fill' : `${v} pixels`);
    const px = v * cv.getBoundingClientRect().width / W;
    dot.style.setProperty('--d', Math.max(2, Math.min(32, px)) + 'px');
  }
  function buttons() {
    tools.querySelector('[data-undo]').disabled = !strokes.length;
    tools.querySelector('[data-redo]').disabled = !redo.length;
    tools.querySelector('[data-clear]').disabled = !strokes.length || !!strokes[strokes.length - 1].clear;
  }
  sizeIn.addEventListener('input', () => { if (tool !== 'fill') SIZE[tool] = +sizeIn.value; sizing(); });
  tools.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.tool) pick(b.dataset.tool);
    else if (b.dataset.tone) { tone = +b.dataset.tone; tools.querySelectorAll('[data-tone]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (tool === 'eraser') pick('pen'); }
    else if ('undo' in b.dataset) undo();
    else if ('redo' in b.dataset) again();
    else if ('clear' in b.dataset) clear();
    else if ('big' in b.dataset) big(!make.classList.contains('big'));
  });
  const KEYS = { p: 'pen', b: 'brush', n: 'pencil', l: 'line', f: 'fill', e: 'eraser' };
  document.addEventListener('keydown', e => {
    if (panel.hidden || e.target.closest('input,textarea,select,[contenteditable]') || e.altKey) return;
    if (!make.classList.contains('big') && !panel.contains(document.activeElement) && document.activeElement !== document.body) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? again() : undo(); }
    else if (mod && k === 'y') { e.preventDefault(); again(); }
    else if (mod) return;
    else if (KEYS[k]) pick(KEYS[k]);
    else if (k === '[' || k === ']') { if (tool !== 'fill') { SIZE[tool] = Math.max(1, Math.min(40, SIZE[tool] + (k === ']' ? 2 : -2))); sizeIn.value = SIZE[tool]; sizing(); } }
    else if (k === 'escape' && make.classList.contains('big') && !document.fullscreenElement) big(false);
  });

  /* ── a bigger sheet ── */
  function big(on) {
    make.classList.toggle('big', on);
    document.documentElement.classList.toggle('make-big', on);
    bigBtn.setAttribute('aria-pressed', on);
    bigBtn.textContent = on ? 'Back to the page' : 'Enlarge';
    if (on && make.requestFullscreen && !document.fullscreenElement) {
      make.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        if (matchMedia('(pointer: coarse)').matches) screen.orientation?.lock?.('landscape').catch(() => {});
      }).catch(() => {});
    }
    if (!on && document.fullscreenElement === make) { screen.orientation?.unlock?.(); document.exitFullscreen().catch(() => {}); }
    if (!on) make.scrollIntoView({ block: 'start' });
    requestAnimationFrame(sizing);
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && make.classList.contains('big')) big(false); });
  addEventListener('resize', sizing);

  /* ── keeping an unfinished drawing if the page is closed or reloaded ── */
  let saveT = 0;
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 400); };
  function save() {
    if (slot === null) return;
    try {
      if (!strokes.length || strokes[strokes.length - 1].clear) localStorage.removeItem(DRAFT);
      else localStorage.setItem(DRAFT, JSON.stringify({ id, slot, tok, strip: stripSrc, strokes, t: Date.now() }));
      saveOK = true;
    } catch { saveOK = false; }
  }
  const forget = () => { try { localStorage.removeItem(DRAFT); } catch {} };
  const draft = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT)); return d && Array.isArray(d.strokes) && d.strokes.length && Date.now() - d.t < 3 * 864e5 ? d : null; } catch { return null; } };
  addEventListener('pagehide', save);
  addEventListener('beforeunload', e => { if (slot !== null && strokes.length && !saveOK) { e.preventDefault(); e.returnValue = ''; } });

  // the drawing as an 8-bit greyscale PNG (ink on white): a quarter of the size of the canvas's own RGBA PNG,
  // and less work for the Worker. Falls back to the canvas's PNG where CompressionStream is missing.
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b, s, e) => { let c = 0xffffffff; for (let i = s; i < e; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function greyPNG() {
    if (!window.CompressionStream) return base.toDataURL('image/png');
    const d = bx.getImageData(0, 0, W, H).data, raw = new Uint8Array(H * (W + 1));
    for (let y = 0, i = 3; y < H; y++) { let o = y * (W + 1) + 1; for (let x = 0; x < W; x++, i += 4) raw[o++] = 255 - ((d[i] * 227) >> 8); }
    const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const chunk = (type, data) => { const c = new Uint8Array(12 + data.length), v = new DataView(c.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i); c.set(data, 8); v.setUint32(8 + data.length, crc(c, 4, 8 + data.length)); return c; };
    const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, W); v.setUint32(4, H); ih[8] = 8;
    const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
    return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  }
  // the Worker counts a part as drawn once 40 pixels are darker than mid-grey
  const hasInk = () => { const d = bx.getImageData(0, 0, W, H).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 107 && ++n > 40) return true; return false; };

  /* ── a slot to draw ── */
  function setSlot(s, i, src) {
    slot = s; id = i; stripSrc = src || null;
    task.innerHTML = `<b>${TASK[slot]}</b>${slot < 3 ? ' Carry your lines over the fold so the next person can join on.' : ' Join on to the lines above. This finishes the corpse.'}`;
    strip.hidden = !stripSrc;
    if (stripSrc) strip.querySelector('img').src = stripSrc;
    fold.hidden = slot === 3;
    cv.setAttribute('aria-label', `Drawing area for the ${PARTS[slot]}`);
  }
  async function load(fresh) {
    strokes = []; redo = []; cur = null; rebuild(); buttons(); started = false; tok = null; claiming = null; slot = null; id = null;
    done.hidden = true; send.hidden = false; send.disabled = true; say(''); $('mk-ts').hidden = false;
    task.textContent = 'Finding you a part to draw…';
    if (fresh) forget();
    try {
      const n = await call('next');
      sitekey = n.sitekey || '';
      const d = draft();
      if (d && [0, 1, 2, 3].includes(d.slot)) {
        setSlot(d.slot, d.id, d.strip); tok = d.tok || null; strokes = d.strokes; rebuild(); buttons(); started = true;
        if (slot > 0 && Date.now() - d.t > 9 * 6e4) claim();         // the old claim has run out: ask again
        msg.classList.remove('bad');
        msg.innerHTML = 'Your unfinished drawing is back. <button type="button" class="linkish" data-fresh>Start a new part instead</button>';
      } else setSlot(n.slot, n.id, n.strip);
      send.disabled = false;
      if (sitekey) robot();
    } catch (e) {
      task.textContent = e.net ? UNREACHABLE : e.offline || !e.status ? OFFLINE : e.message;
      panel.classList.add('offline');
      if (e.net) { const b = document.createElement('button'); b.type = 'button'; b.className = 'linkish'; b.textContent = 'Try again'; b.onclick = () => { panel.classList.remove('offline'); load(false); gallery(true); }; task.append(' ', b); }
    }
  }
  msg.addEventListener('click', e => { if (e.target.closest('[data-fresh]') && confirm('Throw away this drawing and start a new part?')) load(true); });
  function claim() {
    if (!id || slot === 0) return;
    claiming = call('claim', { id, slot }).then(r => { if (r.tok) { tok = r.tok; saveSoon(); } }).catch(() => {});
  }
  function robot() {
    const go = () => { if (tsId === null) tsId = turnstile.render('#mk-ts', { sitekey }); else turnstile.reset(tsId); };
    if (window.turnstile) return go();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = go;
    document.head.appendChild(s);
  }

  send.addEventListener('click', async () => {
    if (slot === null || busy) return;
    if (!hasInk()) { say('Draw something first. Light wash on its own is too faint to count.', true); return; }
    busy = true; send.disabled = true; say('Sending…');
    try {
      const png = await greyPNG();
      if (png.length > MAX_URL) throw new Error('This drawing has too much fine detail to send. Try fewer pencil or wash areas.');
      if (claiming) await claiming;
      const ts = sitekey && window.turnstile && tsId !== null ? turnstile.getResponse(tsId) : undefined;
      const r = await call('part', { id, slot, tok, png, turnstile: ts });
      say(''); forget();
      if (make.classList.contains('big')) big(false);
      send.hidden = true; done.hidden = false; $('mk-ts').hidden = true;
      done.querySelector('span').textContent = r.finished ? 'That finished a corpse: it’s at the top of the gallery below.' : `Your ${PARTS[slot]} ${slot > 1 ? 'are' : 'is'} in. Someone else will draw the ${PARTS[slot + 1]}, seeing only the lines over your fold.`;
      slot = null;
      if (r.finished) gallery(true);
    } catch (e) {
      say(e.message, true); send.disabled = false;
      if (e.status === 410) { forget(); setTimeout(() => load(true), 1500); }
      if (sitekey && window.turnstile && tsId !== null) turnstile.reset(tsId);
    }
    busy = false;
  });
  $('mk-again').addEventListener('click', () => { load(true); (matchMedia('(max-width: 820px)').matches ? task : make).scrollIntoView({ block: 'start', behavior: reduce.matches ? 'auto' : 'smooth' }); });

  /* ── the gallery ── */
  let page = 0;
  const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const stack = parts => parts.map((p, i) => `<img src="${p}" alt="${i ? '' : 'A corpse drawn by four visitors'}" width="640" height="400">`).join('');
  async function gallery(fresh) {
    if (fresh) { page = 0; grid.innerHTML = ''; }
    more.hidden = true;
    try {
      const g = await call(`gallery?page=${page}${fresh ? '&t=' + Date.now() : ''}`);
      grid.insertAdjacentHTML('beforeend', g.items.map(c => `<li data-id="${c.id}" data-t="${c.t}"><figure><div class="make-stack" role="button" tabindex="0" aria-label="See this corpse larger">${stack(c.parts)}</div>
        <figcaption><span>${date(c.t)}</span><button type="button" data-report>Report</button></figcaption></figure></li>`).join(''));
      galNote.textContent = g.total ? '' : 'None finished yet. Draw a part and help make the first.';
      more.hidden = !g.more; page++;
    } catch (e) { if (e.offline || !e.status) panel.classList.add('offline'); else galNote.textContent = e.message; }
  }
  more.addEventListener('click', () => gallery(false));
  const view = $('mk-view');
  function open(li) {
    view.querySelector('.make-stack').innerHTML = li.querySelector('.make-stack').innerHTML;
    view.querySelector('.mv-bar span').textContent = 'Drawn by four visitors · ' + date(+li.dataset.t);
    view.dataset.id = li.dataset.id;
    view.showModal();
  }
  grid.addEventListener('click', async e => {
    const st = e.target.closest('.make-stack'); if (st) { open(st.closest('li')); return; }
    const b = e.target.closest('[data-report]'); if (!b) return;
    if (!confirm('Report this drawing? It will be hidden until I’ve looked at it.')) return;
    const li = b.closest('li');
    b.disabled = true;
    try { await call('report', { id: li.dataset.id }); li.innerHTML = '<p class="make-gone">Hidden. Thank you for telling me.</p>'; }
    catch (err) { b.disabled = false; alert(err.message); }
  });
  grid.addEventListener('keydown', e => { const st = e.target.closest('.make-stack'); if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(st.closest('li')); } });
  view.addEventListener('click', e => { if (e.target === view || e.target.closest('[data-close]')) view.close(); });
  const saveFigure = async imgs => {
    const c = document.createElement('canvas'); c.width = W; c.height = H * imgs.length;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await Promise.all(imgs.map(im => im.decode().catch(() => {})));
    imgs.forEach((im, i) => { if (im.naturalWidth) g.drawImage(im, 0, i * H, W, H); });
    const a = document.createElement('a'); a.download = `exquisite-corpse-${view.dataset.id}.png`; a.href = c.toDataURL('image/png'); a.click();
  };
  $('mk-dl').addEventListener('click', () => { const imgs = [...view.querySelectorAll('.make-stack img')]; if (imgs.length !== 4 || !window.askFirst?.({ id: 'corpse', title: 'Exquisite corpse', get: 'drawing', imgs: imgs.map(i => i.src), run: () => saveFigure(imgs) })) saveFigure(imgs); });

  $('mk-flag').addEventListener('click', async () => {
    if (!id || !confirm('Report the drawing above the fold? It will be hidden until I’ve looked at it.')) return;
    try { await call('report', { id }); } catch (e) { alert(e.message); return; }
    load(true);
  });

  // the lightbox's "Swap its parts" button lives in the other tab
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-swap]')) return;
    document.querySelector('[data-tab="swap"]')?.click();
    document.querySelector('.swap')?.scrollIntoView();
  });

  // start when the tab is first opened
  let ready = false;
  const start = () => { if (ready || panel.hidden) return; ready = true; pick('pen'); load(); gallery(true); };
  new MutationObserver(start).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  start();
}
