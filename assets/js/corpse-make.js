// "Make your own exquisite corpse": visitors draw one part each (head, body, legs, feet),
// seeing only the strip of lines that pokes over the fold from the part above.
// Talks to the Cloudflare Worker's /api/corpse/ (worker/index.js). On the Worker's own address
// it uses the same origin; anywhere else (GitHub Pages) it calls window.CORPSE_API.
{
  const panel = document.getElementById('make');
  const API = (window.CORPSE_API && location.origin !== window.CORPSE_API && /github\.io$/.test(location.hostname) ? window.CORPSE_API : '') + '/api/corpse/';
  const PARTS = ['head', 'body', 'legs', 'feet'];
  const TASK = ['Draw a head.', 'Draw the body.', 'Draw the legs.', 'Draw the feet.'];
  const $ = id => document.getElementById(id);
  const cv = $('mk-canvas'), cx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const strip = $('mk-strip'), fold = $('mk-fold'), task = $('mk-task'), msg = $('mk-msg'), send = $('mk-send'), tools = $('mk-tools');
  const done = $('mk-done'), grid = $('mk-gallery'), more = $('mk-more'), galNote = $('mk-gal-note');
  const INK = '#1e1a15';
  const OFFLINE = 'The drawing game isn’t switched on here yet. Please come back soon.';

  let slot = null, id = null, tok = null, claiming = null, sitekey = '', tsId = null, busy = false;
  let pen = 6, eraser = false, strokes = [], cur = null, started = false;

  async function call(path, body) {
    const r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    let data = null; try { data = await r.json(); } catch {}
    if (!data) throw Object.assign(new Error(OFFLINE), { offline: true });
    if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { data, status: r.status });
    return data;
  }
  const say = (text, bad) => { msg.textContent = text || ''; msg.classList.toggle('bad', !!bad); };

  /* ── the canvas ── */
  function paint(s) {
    if (s.clear) { cx.clearRect(0, 0, W, H); return; }
    cx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    cx.strokeStyle = INK; cx.fillStyle = INK; cx.lineWidth = s.w; cx.lineCap = 'round'; cx.lineJoin = 'round';
    const p = s.pts;
    if (p.length === 1) { cx.beginPath(); cx.arc(p[0][0], p[0][1], s.w / 2, 0, Math.PI * 2); cx.fill(); }
    else {
      cx.beginPath(); cx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) cx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      cx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); cx.stroke();
    }
    cx.globalCompositeOperation = 'source-over';
  }
  const redraw = () => { cx.clearRect(0, 0, W, H); strokes.forEach(paint); };
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  cv.addEventListener('pointerdown', e => {
    if (slot === null || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    cur = { w: eraser ? 26 : pen, erase: eraser, pts: [at(e)], id: e.pointerId };
    strokes.push(cur); redraw();
    if (!started) { started = true; claim(); }
  });
  cv.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    e.preventDefault();
    for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) cur.pts.push(at(ev));
    redraw();
  });
  const end = e => { if (cur && e.pointerId === cur.id) cur = null; };
  cv.addEventListener('mousedown', e => e.preventDefault()); // no text selection while drawing
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // no scrolling or zooming while drawing (touch-action in the CSS does most of this)
  cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  tools.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pen) { pen = +b.dataset.pen; eraser = false; }
    else if ('eraser' in b.dataset) eraser = !eraser;
    else if ('undo' in b.dataset) { strokes.pop(); redraw(); }
    else if ('clear' in b.dataset) { if (strokes.length && !strokes[strokes.length - 1].clear) { strokes.push({ clear: true }); redraw(); } }
    tools.querySelectorAll('[data-pen]').forEach(x => x.setAttribute('aria-pressed', !eraser && +x.dataset.pen === pen));
    tools.querySelector('[data-eraser]').setAttribute('aria-pressed', eraser);
  });
  // the drawing as an 8-bit greyscale PNG (ink on white): a quarter of the size of the canvas's own RGBA PNG,
  // and less work for the Worker. Falls back to the canvas's PNG where CompressionStream is missing.
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b, s, e) => { let c = 0xffffffff; for (let i = s; i < e; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function greyPNG() {
    if (!window.CompressionStream) return cv.toDataURL('image/png');
    const d = cx.getImageData(0, 0, W, H).data, raw = new Uint8Array(H * (W + 1));
    for (let y = 0, i = 3; y < H; y++) { let o = y * (W + 1) + 1; for (let x = 0; x < W; x++, i += 4) raw[o++] = 255 - ((d[i] * 227) >> 8); }
    const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const chunk = (type, data) => { const c = new Uint8Array(12 + data.length), v = new DataView(c.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i); c.set(data, 8); v.setUint32(8 + data.length, crc(c, 4, 8 + data.length)); return c; };
    const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, W); v.setUint32(4, H); ih[8] = 8;
    const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
    return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  }
  const hasInk = () => { const d = cx.getImageData(0, 0, W, H).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 96 && ++n > 40) return true; return false; };

  /* ── a slot to draw ── */
  async function load() {
    strokes = []; redraw(); started = false; tok = null; claiming = null; slot = null; id = null;
    done.hidden = true; send.hidden = false; send.disabled = true; say(''); $('mk-ts').hidden = false;
    task.textContent = 'Finding you a part to draw…';
    try {
      const n = await call('next');
      slot = n.slot; id = n.id; sitekey = n.sitekey || '';
      task.innerHTML = `<b>${TASK[slot]}</b>${slot < 3 ? ' Carry your lines over the fold so the next person can join on.' : ' Join on to the lines above. This finishes the corpse.'}`;
      strip.hidden = !n.strip;
      if (n.strip) strip.querySelector('img').src = n.strip;
      fold.hidden = slot === 3;
      cv.setAttribute('aria-label', `Drawing area for the ${PARTS[slot]}`);
      send.disabled = false;
      if (sitekey) robot();
    } catch (e) {
      task.textContent = e.offline || !e.status ? OFFLINE : e.message;
      panel.classList.add('offline');
    }
  }
  function claim() {
    if (!id || slot === 0) return;
    claiming = call('claim', { id, slot }).then(r => { tok = r.tok; }).catch(() => {});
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
    if (!hasInk()) { say('Draw something first.', true); return; }
    busy = true; send.disabled = true; say('Sending…');
    try {
      if (claiming) await claiming;
      const ts = sitekey && window.turnstile && tsId !== null ? turnstile.getResponse(tsId) : undefined;
      const r = await call('part', { id, slot, tok, png: await greyPNG(), turnstile: ts });
      say('');
      send.hidden = true; done.hidden = false; $('mk-ts').hidden = true;
      done.querySelector('span').textContent = r.finished ? 'That finished a corpse: it’s at the top of the gallery below.' : `Your ${PARTS[slot]} ${slot > 1 ? 'are' : 'is'} in. Someone else will draw the ${PARTS[slot + 1]}, seeing only the lines over your fold.`;
      slot = null;
      if (r.finished) gallery(true);
    } catch (e) {
      say(e.message, true); send.disabled = false;
      if (e.status === 410) setTimeout(load, 1500);
      if (sitekey && window.turnstile && tsId !== null) turnstile.reset(tsId);
    }
    busy = false;
  });
  $('mk-again').addEventListener('click', () => { load(); (matchMedia('(max-width: 820px)').matches ? task : panel.querySelector('.make')).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });

  /* ── the gallery ── */
  let page = 0;
  const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  async function gallery(fresh) {
    if (fresh) { page = 0; grid.innerHTML = ''; }
    more.hidden = true;
    try {
      const g = await call(`gallery?page=${page}${fresh ? '&t=' + Date.now() : ''}`);
      grid.insertAdjacentHTML('beforeend', g.items.map(c => `<li data-id="${c.id}"><figure><div class="make-stack">${c.parts.map((p, i) => `<img src="${p}" alt="${i ? '' : 'A corpse drawn by four visitors'}" width="640" height="400">`).join('')}</div>
        <figcaption><span>${date(c.t)}</span><button type="button" data-report>Report</button></figcaption></figure></li>`).join(''));
      galNote.textContent = g.total ? '' : 'None finished yet. Draw a part and help make the first.';
      more.hidden = !g.more; page++;
    } catch (e) { if (e.offline || !e.status) panel.classList.add('offline'); else galNote.textContent = e.message; }
  }
  more.addEventListener('click', () => gallery(false));
  grid.addEventListener('click', async e => {
    const b = e.target.closest('[data-report]'); if (!b) return;
    if (!confirm('Report this drawing? It will be hidden until I’ve looked at it.')) return;
    const li = b.closest('li');
    b.disabled = true;
    try { await call('report', { id: li.dataset.id }); li.innerHTML = '<p class="make-gone">Hidden. Thank you for telling me.</p>'; }
    catch (err) { b.disabled = false; alert(err.message); }
  });

  $('mk-flag').addEventListener('click', async () => {
    if (!id || !confirm('Report the drawing above the fold? It will be hidden until I’ve looked at it.')) return;
    try { await call('report', { id }); } catch (e) { alert(e.message); return; }
    load();
  });

  // the lightbox's "Swap its parts" button lives in the other tab
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-swap]')) return;
    document.querySelector('[data-tab="swap"]')?.click();
    document.querySelector('.swap')?.scrollIntoView();
  });

  // start when the tab is first opened
  let ready = false;
  const start = () => { if (ready || panel.hidden) return; ready = true; load(); gallery(true); };
  new MutationObserver(start).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  start();
}
