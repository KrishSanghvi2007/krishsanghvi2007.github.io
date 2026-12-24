// Shared behaviour: search palette, galleries, the selective-disappearance demo,
// and the viewer's way back (Esc, or the back link).
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* search palette: "/" or Ctrl/Cmd-K */
  const dlg = $('dialog.palette');
  if (dlg) {
    const input = $('input', dlg), list = $('ol', dlg);
    const INDEX = window.INDEX || [];
    let sel = 0, hits = [];
    let marks = [];
    // the index comes the first time the box is opened; until it's here, titles and lines are looked through
    const load = () => { if (load.on || !window.FIND) return; load.on = true; const s = document.createElement('script'); s.src = window.FIND; s.onload = () => { if (dlg.open) draw(); }; s.onerror = () => { load.on = false; s.remove(); }; document.head.append(s); };
    const draw = () => {
      const q = input.value.trim(), F = window.Find?.data && window.Find; marks = [];
      if (!q) hits = INDEX.slice(0, 10);
      else if (F) { const r = F.search(F.data, q); hits = r.hits; marks = r.marks; }
      else { const w = q.toLowerCase().split(/\s+/); hits = INDEX.filter(e => w.every(x => `${e.t} ${e.d} ${e.k}`.toLowerCase().includes(x))).slice(0, 12); }
      sel = Math.min(sel, Math.max(hits.length - 1, 0));
      list.innerHTML = hits.length ? hits.map((e, i) => `<li><a href="${esc(e.h)}" data-sec="${esc(e.s)}" role="option" aria-selected="${i === sel}"><span class="dot"></span><b>${esc(e.t)}</b><small>${esc(e.k)} · ${marks.length ? F.snippet(e, marks, esc) : esc(e.d)}</small></a></li>`).join('')
        : `<li class="empty">Nothing matches “${esc(q)}”.</li>`;
    };
    const open = () => { if (dlg.open) return; input.value = ''; sel = 0; load(); draw(); dlg.showModal(); input.focus(); };
    input.addEventListener('input', () => { sel = 0; draw(); list.scrollTop = 0; });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(hits.length, 1); draw(); $('[aria-selected=true]', list)?.scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); $('[aria-selected=true]', list)?.click(); }
      if (e.key === 'Escape') { e.preventDefault(); dlg.close(); }
    });
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('li a')) dlg.close(); });
    document.addEventListener('click', e => { if (e.target.closest('[data-find]')) { e.preventDefault(); open(); } });
    document.addEventListener('keydown', e => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); open(); }
    });
  }

  /* viewer: Esc goes back (works whenever focus is outside the piece) */
  const back = $('[data-back]');
  if (back) document.addEventListener('keydown', e => { if (e.key === 'Escape') location.href = back.href; });
  // page-turning keys pressed before the piece has focus are passed on to it (the comic turns its pages this way)
  const frame = back && $('.vmain iframe');
  if (frame) document.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || e.target.closest('input,textarea,select')) return;
    try { frame.contentWindow.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true })); e.preventDefault(); } catch {}
  });

  /* galleries: previous / next and arrow keys */
  const step = (g, d) => {
    const items = [...g.children], x = g.scrollLeft;
    let i = items.findIndex(it => it.offsetLeft - g.offsetLeft >= x - 4); if (i < 0) i = 0;
    const t = items[Math.max(0, Math.min(items.length - 1, i + d))];
    g.scrollTo({ left: t.offsetLeft - g.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-gal]'); if (b) step($('.gallery', b.closest('.gal-wrap')), +b.dataset.gal); });
  /* flat edition shelves: a page at a time, buttons greyed at the ends */
  $$('.shelf-ctl').forEach(c => {
    const row = document.getElementById(c.querySelector('[data-shelf]').getAttribute('aria-controls')), [l, r] = c.querySelectorAll('[data-shelf]');
    const ends = () => { l.disabled = row.scrollLeft < 4; r.disabled = row.scrollLeft + row.clientWidth > row.scrollWidth - 4; };
    c.addEventListener('click', e => { const b = e.target.closest('[data-shelf]'); if (b) row.scrollBy({ left: +b.dataset.shelf * row.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    row.addEventListener('scroll', ends, { passive: true }); addEventListener('resize', ends); ends();
  });
  $$('.gallery').forEach(g => g.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(g, e.key === 'ArrowRight' ? 1 : -1); } }));

  /* selective disappearance: improvement with age that no individual has */
  const sim = $('[data-sim]');
  if (sim) {
    const svg = $('svg', sim);
    let cohort = [];
    const N = 80, AGES = 10;
    const rnd = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / 1.2; };
    const make = () => {
      cohort = Array.from({ length: N }, () => {
        const v = rnd();                                   // each individual's fixed trait value
        const hazard = 0.04 + 0.5 / (1 + Math.exp(3 * v)); // low values die sooner
        let death = 1; while (death < AGES && Math.random() > hazard) death++;
        return { v, death };
      });
    };
    const draw = () => {
      const W = svg.clientWidth || 600, H = svg.clientHeight || 360, pad = { l: 44, r: 16, t: 18, b: 34 };
      const X = a => pad.l + (a - 1) / (AGES - 1) * (W - pad.l - pad.r);
      const lo = Math.min(...cohort.map(c => c.v)) - .2, hi = Math.max(...cohort.map(c => c.v)) + .2;
      const Y = v => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
      const mean = [];
      for (let a = 1; a <= AGES; a++) { const alive = cohort.filter(c => c.death >= a); if (alive.length >= 3) mean.push([a, alive.reduce((s, c) => s + c.v, 0) / alive.length, alive.length]); }
      const css = getComputedStyle(sim);
      const ink = css.getPropertyValue('--ink').trim() || '#222', ch = css.getPropertyValue('--accent').trim() || '#1f477a';
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = `
        <line x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}" stroke="currentColor" opacity=".4"/>
        <line x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${H - pad.b}" stroke="currentColor" opacity=".4"/>
        <text x="${(W + pad.l) / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="currentColor">Age</text>
        <text x="14" y="${H / 2}" text-anchor="middle" font-size="13" fill="currentColor" transform="rotate(-90 14 ${H / 2})">Trait</text>
        ${cohort.map(c => `<line x1="${X(1)}" x2="${X(Math.max(1.15, c.death))}" y1="${Y(c.v)}" y2="${Y(c.v)}" stroke="${ink}" stroke-opacity=".18" stroke-width="1.4"/>`).join('')}
        <polyline points="${mean.map(([a, v]) => `${X(a)},${Y(v)}`).join(' ')}" fill="none" stroke="${ch}" stroke-width="3" stroke-linejoin="round"/>
        ${mean.map(([a, v, n]) => `<circle cx="${X(a)}" cy="${Y(v)}" r="3.5" fill="${ch}"><title>Age ${a}: ${n} alive, average ${v.toFixed(2)}</title></circle>`).join('')}`;
    };
    make();
    new ResizeObserver(draw).observe(svg);
    $('[data-sim-run]', sim)?.addEventListener('click', () => { make(); draw(); });
  }
}

/* Videos: if the browser can't stream a file straight from its URL (some sandboxed previews can't),
   fetch it whole and play it from memory instead. Also: tabs on the With AI page. */
{
  const viaBlob = async v => {
    if (v.dataset.blob) return; v.dataset.blob = '1';
    const s = v.querySelector('source'), url = s ? s.getAttribute('src') : v.getAttribute('src');
    if (!url) return;
    const note = document.createElement('p'); note.className = 'vid-note muted small'; note.textContent = 'Loading the film…';
    v.closest('figure, .video')?.after(note);
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(r.status);
      const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; note.textContent = `Loading the film… ${total ? Math.round(100 * got / total) + '%' : (got / 1e6).toFixed(1) + ' MB'}`; }
      const was = !v.paused || v.dataset.want;
      v.src = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' })); note.remove();
      if (was) v.play().catch(() => {});
    } catch (e) { note.textContent = 'This film would not load here. '; const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open it on its own'; note.append(a); }
  };
  for (const v of document.querySelectorAll('video')) {
    v.querySelector('source')?.addEventListener('error', () => viaBlob(v));
    v.addEventListener('error', () => viaBlob(v));
    v.addEventListener('play', () => { v.dataset.want = '1'; setTimeout(() => { if (v.readyState < 2 && !v.dataset.blob) viaBlob(v); }, 3000); });
  }

  // films: square thumbnails that open one player in a dialog
  const box = document.getElementById('filmbox');
  if (box) {
    const v = box.querySelector('video'), cap = box.querySelector('.fb-cap');
    const stop = () => { v.pause(); v.removeAttribute('src'); v.load(); };
    document.addEventListener('click', e => {
      const b = e.target.closest('.film-thumb'); if (!b) return;
      delete v.dataset.blob; delete v.dataset.want;
      v.poster = b.querySelector('img').src; v.src = b.dataset.film; v.loop = !!b.dataset.loop;
      box.querySelector('.video').style.aspectRatio = b.dataset.ratio || ''; box.classList.toggle('wide', !!b.dataset.ratio);
      cap.innerHTML = ''; const t = document.createElement('b'); t.textContent = b.dataset.title; cap.append(t); if (b.dataset.desc) { const d = document.createElement('small'); d.textContent = ' · ' + b.dataset.desc; cap.append(d); }
      box.querySelectorAll('.vid-note').forEach(n => n.remove());
      box.showModal(); v.play().catch(() => {});
    });
    box.querySelector('[data-close]').addEventListener('click', () => box.close());
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
    box.addEventListener('close', stop);
  }

  // pictures: small thumbnails that open full size
  const zb = document.getElementById('zoombox');
  if (zb) {
    const zi = zb.querySelector('img'), zc = zb.querySelector('.zb-cap');
    document.addEventListener('click', e => {
      const b = e.target.closest('.zoom'); if (!b) return;
      zi.src = b.dataset.full; zi.alt = b.dataset.cap || ''; zc.textContent = b.dataset.dl ? b.dataset.cap || '' : '';
      const dl = zb.querySelector('[data-dl]'); if (dl) { dl.hidden = !b.dataset.dl; if (b.dataset.dl) dl.href = b.dataset.dl; }
      zb.showModal();
    });
    zb.querySelector('[data-close]').addEventListener('click', () => zb.close());
    zb.addEventListener('click', e => { if (e.target === zb || e.target === zi) zb.close(); });
  }

  const tabs = document.querySelector('[data-tabs]');
  if (tabs) {
    const btns = [...tabs.querySelectorAll('[data-tab]')], panels = btns.map(b => document.getElementById(b.dataset.tab));
    const show = id => {
      if (!panels.some(p => p && p.id === id)) id = btns[0].dataset.tab;
      btns.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id));
      panels.forEach(p => p && (p.hidden = p.id !== id));
    };
    const fromHash = () => { const h = location.hash.slice(1), el = h && document.getElementById(h); const p = el && panels.find(p => p && p.contains(el)); show(p ? p.id : btns[0].dataset.tab); if (el && p && el !== p) el.scrollIntoView(); };
    btns.forEach(b => b.addEventListener('click', () => { show(b.dataset.tab); history.replaceState(null, '', '#' + b.dataset.tab); }));
    addEventListener('hashchange', fromHash); fromHash();
  }
}
