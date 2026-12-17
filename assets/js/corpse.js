// Exquisite Corpse: swap parts between drawings and between their three renderings,
// and look through every drawing. Data: window.CORPSE (all drawings: id, n, media, aspect, cuts),
// window.FOUR (ids of drawings with four parts). Rendering k of drawing d is corpse/d{-b,-c}.webp.
{
  const ALL = window.CORPSE || [];
  const byId = Object.fromEntries(ALL.map(d => [d.id, d]));
  const FOUR = (window.FOUR || []).map(id => byId[id]);
  const PARTS = ['Head', 'Body', 'Legs', 'Feet'];
  // the last rendering of every drawing is the plain line drawing, before it was painted ('-l')
  const src = (d, k) => `corpse/${d.id}${d.sfx[k] ?? ''}.webp`;
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const $ = s => document.querySelector(s);
  const bodyEl = $('#body'), rows = $('#rows'), msg = $('#msg');
  const rnd = n => Math.floor(Math.random() * n);
  // each part: [drawing index into FOUR, rendering index]
  let at = [];
  // each part can slide sideways, so lines crossing a fold can be made to meet; a fraction of the width
  let dx = [0, 0, 0, 0];
  // the parts are narrower than the sheet, so sliding them never pushes them off it
  const IW = 0.72, MAXDX = (1 - IW) / 2;
  // the painted renderings of a drawing (every one but the plain line drawing), and the line drawing's index
  const painted = k => FOUR[k].media.map((m, r) => r).filter(r => FOUR[k].media[r] !== 'no render');
  const plain = k => FOUR[k].media.indexOf('no render');
  const pick = a => a[rnd(a.length)];
  // the renderings each part had before 'No render', so pressing it again puts them back
  let before = null;
  const deal = () => { at = [0, 1, 2, 3].map(() => { const k = rnd(FOUR.length); return [k, pick(painted(k))]; }); dx = [0, 0, 0, 0]; before = null; };

  // each band keeps its own drawing's fold positions, so bands differ in height
  function draw() {
    const w = (bodyEl.clientWidth || 320) * IW;
    bodyEl.innerHTML = at.map(([k, r], i) => {
      const d = FOUR[k], H = w * d.aspect, top = d.cuts[i] * H, h = (d.cuts[i + 1] - d.cuts[i]) * H;
      return `<div class="band-cut" data-band="${i}" tabindex="0" role="slider" aria-label="Slide the ${PARTS[i].toLowerCase()} sideways" aria-valuemin="${-Math.round(MAXDX * 100)}" aria-valuemax="${Math.round(MAXDX * 100)}" aria-valuenow="${Math.round(dx[i] * 100)}" style="height:${Math.round(h)}px"><img src="${src(d, r)}" alt="" draggable="false" style="top:${-Math.round(top)}px;width:${IW * 100}%;left:${((MAXDX + dx[i]) * 100).toFixed(2)}%"></div>`;
    }).join('');
    bodyEl.setAttribute('aria-label', 'A body made of: ' + at.map(([k, r], i) => `${PARTS[i].toLowerCase()} from drawing ${FOUR[k].n} in ${FOUR[k].media[r]}`).join(', '));
    rows.innerHTML = at.map(([k, r], i) => `<li><button type="button" data-row="${i}" data-d="-1" aria-label="Previous ${PARTS[i].toLowerCase()}">‹</button>
      <span><small>${PARTS[i]}</small>No. ${FOUR[k].n}<button type="button" class="style" data-style="${i}" title="Change the rendering">${cap(FOUR[k].media[r])}</button></span>
      <button type="button" data-row="${i}" data-d="1" aria-label="Next ${PARTS[i].toLowerCase()}">›</button></li>`).join('');
    const sameD = at.every(([k]) => k === at[0][0]), sameR = at.every(([, r]) => r === at[0][1]);
    const styles = new Set(at.map(([k, r]) => FOUR[k].media[r])).size;
    const how = m => m === 'no render' ? 'as plain line drawings' : `in ${m}`;
    msg.innerHTML = sameD && sameR ? `All four parts of <b>no. ${FOUR[at[0][0]].n}</b>, ${FOUR[at[0][0]].media[at[0][1]] === 'no render' ? 'as the plain line drawing' : `in ${FOUR[at[0][0]].media[at[0][1]]}`}: the drawing as it was made.`
      : sameD ? `All four parts of <b>no. ${FOUR[at[0][0]].n}</b>, in ${styles} different renderings.`
      : `${new Set(at.map(([k]) => k)).size} drawings in one body, ${styles === 1 ? how(FOUR[at[0][0]].media[at[0][1]]) : `in ${styles} styles`}.`;
    msg.classList.toggle('whole', sameD);
    $('#recentre').hidden = dx.every(v => v === 0);
    const nr = $('#norender'), allPlain = at.every(([k, r]) => r === plain(k));
    if (!allPlain) before = null;
    bodyEl.classList.toggle('plain', allPlain);
    nr.setAttribute('aria-pressed', allPlain); nr.textContent = allPlain ? 'Back to colour' : 'No render';
  }
  const slide = (i, v) => {
    dx[i] = Math.max(-MAXDX, Math.min(MAXDX, v));
    const b = bodyEl.querySelector(`[data-band="${i}"]`); if (!b) return;
    b.firstChild.style.left = ((MAXDX + dx[i]) * 100).toFixed(2) + '%'; b.setAttribute('aria-valuenow', Math.round(dx[i] * 100));
    $('#recentre').hidden = dx.every(x => x === 0);
  };
  // drag a part sideways (vertical swipes still scroll the page); arrow keys nudge it
  let grab = null;
  bodyEl.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-band]'); if (!b) return;
    grab = { i: +b.dataset.band, x: e.clientX, v: dx[+b.dataset.band], w: bodyEl.clientWidth };
    b.setPointerCapture(e.pointerId); b.classList.add('sliding');
  });
  bodyEl.addEventListener('pointermove', e => { if (grab) slide(grab.i, grab.v + (e.clientX - grab.x) / grab.w); });
  const drop = () => { if (!grab) return; bodyEl.querySelector(`[data-band="${grab.i}"]`)?.classList.remove('sliding'); grab = null; };
  bodyEl.addEventListener('pointerup', drop); bodyEl.addEventListener('pointercancel', drop);
  bodyEl.addEventListener('keydown', e => {
    const b = e.target.closest('[data-band]'); if (!b || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault(); slide(+b.dataset.band, dx[+b.dataset.band] + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.05 : 0.01));
  });

  rows.addEventListener('click', e => {
    const st = e.target.closest('[data-style]');
    if (st) { const i = +st.dataset.style, [k, r] = at[i], P = painted(k); at[i] = [k, P[(P.indexOf(r) + 1) % P.length]]; draw(); rows.querySelector(`[data-style="${i}"]`)?.focus(); return; }
    const b = e.target.closest('[data-row]'); if (!b) return;
    const i = +b.dataset.row, k = (at[i][0] + +b.dataset.d + FOUR.length) % FOUR.length;
    // the new drawing comes in the same rendering if it has it, else the plain line drawing if that's what the part was, else its first painted one
    const was = FOUR[at[i][0]].media[at[i][1]], same = FOUR[k].media.indexOf(was);
    at[i] = [k, same >= 0 ? same : painted(k)[0]]; dx[i] = 0;
    draw();
    rows.querySelector(`[data-row="${i}"][data-d="${b.dataset.d}"]`)?.focus();
  });
  $('#shuffle').addEventListener('click', () => { deal(); draw(); });
  $('#recentre').addEventListener('click', () => { dx = [0, 0, 0, 0]; draw(); });
  // a bigger sheet, with the controls underneath
  const big = $('#bigger');
  big.addEventListener('click', () => { const on = bodyEl.closest('.swap').classList.toggle('big'); big.textContent = on ? 'Smaller' : 'Bigger'; big.setAttribute('aria-pressed', on); draw(); if (on) bodyEl.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(draw, 120); });
  $('#whole').addEventListener('click', () => { const k = rnd(FOUR.length), r = pick(painted(k)); at = [[k, r], [k, r], [k, r], [k, r]]; dx = [0, 0, 0, 0]; draw(); });
  // Four styles: one drawing, each part in a different rendering (its three painted styles and the
  // line drawing). Keeps the drawing on screen if all four parts already come from it; pressed again,
  // the styles move to different parts.
  $('#fourstyles').addEventListener('click', () => {
    const full = FOUR.map((d, k) => k).filter(k => FOUR[k].media.length >= 4);
    const k0 = at[0][0], one = at.every(([k]) => k === k0) && full.includes(k0);
    const k = one ? k0 : pick(full), rs = FOUR[k].media.map((m, r) => r).slice(0, 4);
    const was = one ? at.map(([, r]) => r).join() : '';
    let order;
    do { order = [...rs]; for (let i = order.length - 1; i > 0; i--) { const j = rnd(i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
    while (order.join() === was);
    at = order.map(r => [k, r]); if (!one) dx = [0, 0, 0, 0]; before = null; draw();
  });
  // One style: keep the four drawings and put them all in one painted style. Drawings rarely share
  // a style, so it picks the one most of them have, and only parts that don't come in it are swapped
  // for a drawing that does. Once all four share a style, pressing again only moves between styles
  // all four have, so the drawings stay put.
  $('#onestyle').addEventListener('click', () => {
    const count = {};
    at.forEach(([k]) => painted(k).forEach(r => { const m = FOUR[k].media[r]; count[m] = (count[m] || 0) + 1; }));
    const ranked = Object.keys(count).sort((x, y) => count[y] - count[x] || x.localeCompare(y));
    const top = ranked.filter(m => count[m] === count[ranked[0]]);
    const now = FOUR[at[0][0]].media[at[0][1]], same = at.every(([k, r]) => FOUR[k].media[r] === now);
    const m = same && top.includes(now) ? top[(top.indexOf(now) + 1) % top.length] : top[0];
    const has = FOUR.map((d, k) => k).filter(k => FOUR[k].media.includes(m));
    at = at.map(([k], i) => { if (FOUR[k].media.includes(m)) return [k, FOUR[k].media.indexOf(m)]; dx[i] = 0; const kk = pick(has); return [kk, FOUR[kk].media.indexOf(m)]; });
    draw();
  });
  // No render: the same four parts as plain line drawings; pressed again, back to their colours
  $('#norender').addEventListener('click', () => {
    if (before && at.every(([k, r]) => r === plain(k))) { at = at.map(([k], i) => [k, before[i]]); before = null; draw(); return; }
    const keep = at.map(([, r]) => r); at = at.map(([k]) => [k, plain(k)]); draw(); before = keep;
  });
  new ResizeObserver(() => draw()).observe(bodyEl);
  deal(); draw();

  // lightbox, with a tab for each rendering
  const lb = $('#lb'), img = lb.querySelector('img'), tabs = lb.querySelector('.lb-tabs');
  let cur = 0, rend = 0;
  const show = (i, r = -1) => {
    cur = (i + ALL.length) % ALL.length; const d = ALL[cur]; rend = r < 0 ? d.media.length - 1 : Math.min(r, d.media.length - 1);
    img.src = src(d, rend); img.alt = `Exquisite-corpse drawing no. ${d.n}, in ${d.media[rend]}`;
    lb.querySelector('h2').textContent = `No. ${d.n}`;
    tabs.innerHTML = d.media.map((m, k) => `<button type="button" data-rend="${k}" aria-pressed="${k === rend}"><img src="corpse/t/${d.id}${d.sfx[k]}.webp" alt="" loading="lazy"><span>${cap(m)}</span></button>`).join('');
    lb.querySelector('.lb-medium').textContent = d.media.length > 2 ? `The line drawing, and ${d.media.length - 1} renderings of it.` : 'The line drawing, and the same lines on coloured paper; not painted yet.';
    lb.querySelector('[data-swap]').hidden = !FOUR.includes(d);
  };
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]');
    if (o) { show(ALL.findIndex(d => d.id === o.dataset.open)); lb.showModal(); return; }
    // the tabs are redrawn, so put focus back on the new one (else the arrow keys stop working)
    const t = e.target.closest('[data-rend]'); if (t) { show(cur, +t.dataset.rend); tabs.querySelector(`[data-rend="${rend}"]`)?.focus(); return; }
    if (e.target.closest('[data-step]')) show(cur + +e.target.closest('[data-step]').dataset.step);
    if (e.target.closest('[data-close]') || e.target === lb) lb.close();
    if (e.target.closest('[data-swap]')) {
      const k = FOUR.indexOf(ALL[cur]); at = [0, 1, 2, 3].map(() => [k, rend]); dx = [0, 0, 0, 0]; draw(); lb.close();
      document.querySelector('.swap').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });
  lb.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(cur + 1); if (e.key === 'ArrowLeft') show(cur - 1); });
}
