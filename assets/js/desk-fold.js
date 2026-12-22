// The desk is drawn on a sheet of paper, so the sheet can be crumpled, folded, torn, or turned into origami.
// Pull the corner and one of the four happens, picked at random (no repeats until all four have been seen).
// Each time it opens out again the same desk comes back a little different.
//   crumple: things in the wrong places · the colour come off · the bulb gone
//   fold:    strips slid out of line · squares in the wrong order · squares upside down
//   tear:    ragged pieces to put back · origami: back to front, or any of the crumpled ones
// The puzzles show the live desk (the fly still flies across the pieces). desk.js lends us D.api.
import * as THREE from 'three';

const A = window.DESK?.api, bar = document.getElementById('paperbar'), corner = document.getElementById('corner'), over = document.getElementById('paper');
if (A && bar && corner && over) {
  const gl = A.renderer.domElement, body = document.body;
  const seams = Object.assign(document.createElement('canvas'), { className: 'seams' }), board = Object.assign(document.createElement('canvas'), { className: 'board' });
  const grips = Object.assign(document.createElement('div'), { className: 'grips' }), dark = Object.assign(document.createElement('div'), { className: 'dark', hidden: true });
  over.append(board, grips, dark, seams);
  const size = () => [A.stage.clientWidth, A.stage.clientHeight];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const moved = n => { let a; const id = [...Array(n).keys()]; do a = mix(id); while (a.filter((v, i) => v === i).length > n / 4); return a; };

  /* ───────── the eight other desks ───────── */
  const msg = bar.querySelector('p'), say = t => { msg.textContent = t; };
  let now = null, busy = false, solved = false;

  // things in the wrong places
  const shuffle = {
    say: 'Everything fell off, and I put it back in the wrong places. It all still opens.',
    in() {
      const box = new THREE.Box3(), v = new THREE.Vector3(), on = A.things.filter(g => g.position.y < 0.1 && g !== A.fly);
      this.was = [...A.things, ...Object.values(A.decor)].filter(g => g !== A.fly).map(g => [g, g.position.clone(), g.rotation.clone(), g.userData.baseY]);
      const all = [...on, A.decor.mug, A.decor.pot].map(g => { box.setFromObject(g).getSize(v); return { g, w: v.x, h: v.y, cx: (box.min.x + box.max.x) / 2 - g.position.x }; });
      // Tall things stay in the back row, so nothing hides behind anything.
      for (const [row, z] of [[all.filter(o => o.h > 0.2), -0.46], [all.filter(o => o.h <= 0.2), 0.32]]) {
        const order = moved(row.length).map(i => row[i]), sum = order.reduce((a, o) => a + o.w, 0), L = -1.66, gap = Math.max(0.01, (3.32 - sum) / (order.length + 1));
        let x = L + gap;
        for (const o of order) { o.g.position.x = x + o.w / 2 - o.cx; o.g.position.z = z + (Math.random() - 0.5) * 0.14; x += o.w + gap; }
      }
      const shelf = [...A.things.filter(g => g.position.y > 1.29 && g.position.y < 1.32), A.decor.books], xs = shelf.map(g => g.position.x);
      shelf.forEach((g, i) => { g.position.x = xs[(i + 1) % xs.length]; });
      A.pinboard.rotation.z = -0.07;
    },
    out() { for (const [g, p, r, y] of this.was) { g.position.copy(p); g.rotation.copy(r); g.userData.baseY = y; } },
  };

  // the colour come off: the ink lines stay, and pointing at a thing paints it again
  const sketch = {
    in() {
      const paper = new THREE.MeshToonMaterial({ color: '#fbf5e8', gradientMap: A.toonRamp, side: THREE.DoubleSide }), flat = new THREE.MeshBasicMaterial({ color: '#fbf5e8' });
      this.bg = A.scene.background.clone(); A.scene.background.set('#fbf5e8'); this.was = [];
      A.scene.traverse(o => {
        if (!o.isMesh || o.userData.hull || o.material.transparent && o.material.opacity === 0) return;
        this.was.push([o, o.material, o.visible]);
        if (o.material.transparent) o.visible = false; else o.material = o.material.isMeshBasicMaterial ? flat : paper;
      });
      this.left = new Set(A.things); this.tell();
    },
    tell() { say(this.left.size ? `The colour has come off. Point at a thing to paint it again. ${this.left.size} to go.` : ''); },
    back(g) { for (const [o, m, v] of this.was) if (!g || o.userData.owner === g) { o.material = m; o.visible = v; } A.wake(); },
    point(g) { if (!this.left.delete(g)) return; this.back(g); this.tell(); if (!this.left.size) { this.out(); win('All painted. Good as new.'); } },
    out() { this.back(); A.scene.background.copy(this.bg); A.wake(); },
  };

  // the bulb gone: a torch follows the pointer, and the lamp is somewhere on the desk
  const torch = {
    say: 'The light has gone. Take this torch and find the lamp.',
    in() { A.lamp(false); dark.hidden = false; const [w, h] = size(); this.at(w * 0.62, h * 0.62); },
    at(x, y) { dark.style.setProperty('--x', x + 'px'); dark.style.setProperty('--y', y + 'px'); },
    lamp(on) { if (on) { dark.hidden = true; win('Found it.'); } },
    out() { dark.hidden = true; if (!A.lampOn()) A.lamp(true); },
  };
  addEventListener('pointermove', e => { if (now === torch) torch.at(e.clientX, e.clientY); });
  addEventListener('pointerdown', e => { if (now === torch) torch.at(e.clientX, e.clientY); });

  // folded in four, like an exquisite corpse: slide the strips until the lines meet
  const strips = {
    say: 'Folded in four, and the folds don’t meet. Slide the strips sideways until the desk lines up.', live: true, folds: [1, 4],
    in() {
      this.x = [0, 1, -1, 1].map((s, i) => i && s * (0.09 + Math.random() * 0.2) * (Math.random() < 0.5 ? -1 : 1));
      grips.replaceChildren(...this.x.map((_, i) => {
        const b = document.createElement('div'); b.className = 'strip'; if (!i) return b;
        b.tabIndex = 0; b.setAttribute('role', 'slider'); b.setAttribute('aria-label', `Strip ${i + 1} of 4`); b.setAttribute('aria-valuemin', -50); b.setAttribute('aria-valuemax', 50);
        const set = v => { this.x[i] = ((v + 0.5) % 1 + 1) % 1 - 0.5; b.setAttribute('aria-valuenow', Math.round(this.x[i] * 100)); A.wake(); };
        const settle = () => { if (Math.abs(this.x[i]) < 0.016) { set(0); b.classList.add('home'); } else b.classList.remove('home'); if (this.x.every(v => v === 0)) win('The lines meet. Good as new.'); };
        let from = null;
        b.addEventListener('pointerdown', e => { from = [e.clientX, this.x[i]]; b.setPointerCapture(e.pointerId); });
        b.addEventListener('pointermove', e => { if (from) set(from[1] + (e.clientX - from[0]) / size()[0]); });
        for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { if (from) { from = null; settle(); } });
        b.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); set(this.x[i] + d * (e.shiftKey ? 0.05 : 0.012)); settle(); } });
        set(this.x[i]); return b;
      }));
    },
    paint(c, w, h) {
      const W = gl.width, H = gl.height;
      this.x.forEach((v, i) => { const y = i * h / 4, x = v * w; for (const k of [-1, 0, 1]) if (x + k * w < w && x + k * w > -w) c.drawImage(gl, 0, i * H / 4, W, H / 4, x + k * w, y, w, h / 4 + 0.5); });
    },
  };

  // folded like a map, and put back wrong. mode 'order': swap squares; mode 'turn': some are upside down
  const squares = (mode, line, done) => ({
    say: line, live: true, get folds() { return A.portrait() ? [2, 4] : [3, 3]; },
    in() {
      const [nx, ny] = this.n = this.folds, n = nx * ny;
      this.at = mode === 'order' ? moved(n) : [...Array(n).keys()];
      this.up = this.at.map(() => false); if (mode === 'turn') mix(this.at).slice(0, Math.ceil(n * 0.6)).forEach(i => { this.up[i] = true; });
      this.sel = -1; let down = null;
      const name = i => `Square ${this.at[i] + 1}${this.up[i] ? ', upside down' : ''}, in place ${i + 1}`;
      const redo = () => { [...grips.children].forEach((b, i) => { b.setAttribute('aria-label', name(i)); b.classList.toggle('sel', i === this.sel); }); A.wake(); };
      const swap = (a, b) => { [this.at[a], this.at[b]] = [this.at[b], this.at[a]]; this.sel = -1; redo(); check(); };
      const check = () => { if (this.at.every((v, i) => v === i) && !this.up.includes(true)) win(done); };
      grips.replaceChildren(...this.at.map((_, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'square';
        Object.assign(b.style, { left: i % nx * 100 / nx + '%', top: (i / nx | 0) * 100 / ny + '%', width: 100 / nx + '%', height: 100 / ny + '%' });
        if (mode === 'turn') b.addEventListener('click', () => { this.up[i] = !this.up[i]; redo(); check(); });
        else {
          b.addEventListener('pointerdown', e => { down = [i, e.clientX, e.clientY]; });
          b.addEventListener('click', () => { if (this.sel < 0) { this.sel = i; redo(); } else if (this.sel === i) { this.sel = -1; redo(); } else swap(this.sel, i); });
        }
        return b;
      }));
      // dragging one square onto another swaps them too
      grips.onpointerup = e => {
        if (!down || mode !== 'order') return; const [i, x, y] = down; down = null;
        const r = grips.getBoundingClientRect(), j = clamp((e.clientX - r.left) / r.width * nx | 0, 0, nx - 1) + nx * clamp((e.clientY - r.top) / r.height * ny | 0, 0, ny - 1);
        if (Math.hypot(e.clientX - x, e.clientY - y) > 12 && j !== i) swap(i, j);
      };
      redo();
    },
    paint(c, w, h) {
      const [nx, ny] = this.n, W = gl.width / nx, H = gl.height / ny, a = w / nx, b = h / ny;
      this.at.forEach((v, i) => {
        c.save(); c.translate((i % nx + 0.5) * a, ((i / nx | 0) + 0.5) * b); if (this.up[i]) c.rotate(Math.PI);
        c.drawImage(gl, v % nx * W, (v / nx | 0) * H, W, H, -a / 2, -b / 2, a + 0.5, b + 0.5);
        // a pencilled page number, so that two bits of plain wall can be told apart
        c.font = `italic ${Math.round(Math.min(a, b) * 0.13)}px "EB Garamond",Garamond,Georgia,serif`; c.textAlign = 'right'; c.lineWidth = 4; c.strokeStyle = 'rgba(251,246,234,.75)'; c.fillStyle = 'rgba(60,48,38,.85)';
        c.strokeText(v + 1, a / 2 - 14, b / 2 - 14); c.fillText(v + 1, a / 2 - 14, b / 2 - 14); c.restore();
      });
    },
  });
  const order = squares('order', 'Folded up like a map, and put back wrong. Swap the squares to rebuild the desk: drag one onto another, or tap two.', 'That’s the desk. Good as new.');
  const turn = squares('turn', 'Some of the squares went back upside down. Tap them to turn them round.', 'The right way up again.');

  // torn up: ragged pieces to drag back. All in fractions of the page: pts is the outline, c its middle, d how far it has strayed
  const torn = {
    say: 'Torn up. Drag the pieces back where they belong.', live: true,
    cut() {
      const [nx, ny] = A.portrait() ? [2, 3] : [3, 2], r = () => Math.random() - 0.5, V = [], H = {}, U = {};
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) V.push([i / nx + (i && i < nx ? r() * 0.3 / nx : 0), j / ny + (j && j < ny ? r() * 0.3 / ny : 0)]);
      const v = (i, j) => V[j * (nx + 1) + i], rag = (a, b, flat) => { const n = 9, o = [a]; for (let k = 1; k < n; k++) { const t = k / n, w = flat ? 0 : 0.022; o.push([a[0] + (b[0] - a[0]) * t + r() * w, a[1] + (b[1] - a[1]) * t + r() * w]); } return o; };
      for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) H[i + ',' + j] = rag(v(i, j), v(i + 1, j), !j || j === ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) U[i + ',' + j] = rag(v(i, j), v(i, j + 1), !i || i === nx);
      const back = (e, end) => [end, ...e.slice(1).reverse()], P = []; this.joins = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const pts = [...H[i + ',' + j], ...U[i + 1 + ',' + j], ...back(H[i + ',' + (j + 1)], v(i + 1, j + 1)), ...back(U[i + ',' + j], v(i, j + 1))], c = [0, 1].map(k => pts.reduce((a, q) => a + q[k], 0) / pts.length);
        // it strays towards the middle of the page, so that it can always be reached
        const d = [(c[0] < 0.4 ? 1 : c[0] > 0.6 ? -1 : r() < 0 ? -1 : 1) * (0.08 + Math.random() * 0.16), (c[1] < 0.4 ? 1 : c[1] > 0.6 ? -1 : r() < 0 ? -1 : 1) * (0.06 + Math.random() * 0.16)];
        P.push({ pts, c, d, a: r() * 0.7, home: false });
        if (j) this.joins.push([H[i + ',' + j][4], 1]); if (i) this.joins.push([U[i + ',' + j][4], 0]);
      }
      return P;
    },
    in() {
      this.p = this.cut(); this.top = this.p.map((_, i) => i); let held = null;
      const settle = (q, close) => { if (!close) return; q.d = [0, 0]; q.a = 0; q.home = true; this.top = [this.p.indexOf(q), ...this.top.filter(i => this.p[i] !== q)]; name(); A.wake(); if (this.p.every(o => o.home)) { marks = [{ tape: this.joins }]; drawSeams(); win('Taped back together. Nearly as good as new.'); } };
      const near = q => Math.hypot(q.d[0], q.d[1]) < 0.045;
      const name = () => [...grips.children].forEach((b, i) => { b.setAttribute('aria-label', `Piece ${i + 1} of ${this.p.length}, ${this.p[i].home ? 'in place' : 'out of place: press Enter to put it back'}`); });
      const under = e => { const [w, h] = size(), c = board.getContext('2d'); return [...this.top].reverse().map(i => this.p[i]).find(q => { if (q.home) return false; const x = e.clientX - (q.c[0] + q.d[0]) * w, y = e.clientY - (q.c[1] + q.d[1]) * h, k = Math.cos(-q.a), s = Math.sin(-q.a), path = new Path2D(); q.pts.forEach((t, n) => path[n ? 'lineTo' : 'moveTo']((t[0] - q.c[0]) * w, (t[1] - q.c[1]) * h)); c.save(); c.resetTransform(); const inn = c.isPointInPath(path, x * k - y * s, x * s + y * k); c.restore(); return inn; }); };
      grips.replaceChildren(...this.p.map(q => { const b = document.createElement('button'); b.type = 'button'; b.className = 'scrap'; b.addEventListener('click', e => { if (!e.detail) settle(q, true); }); return b; })); name();
      grips.onpointerdown = e => { const q = under(e); if (!q) return; e.preventDefault(); held = { q, x: e.clientX, y: e.clientY, d: [...q.d], a: q.a }; const i = this.p.indexOf(q); this.top = [...this.top.filter(k => k !== i), i]; grips.setPointerCapture(e.pointerId); grips.classList.add('held'); };
      grips.onpointermove = e => { if (!held) { grips.classList.toggle('can', !!under(e)); return; } const [w, h] = size(), q = held.q; q.d = [held.d[0] + (e.clientX - held.x) / w, held.d[1] + (e.clientY - held.y) / h]; q.a = held.a * Math.min(1, Math.hypot(...q.d) / 0.2); A.wake(); };
      grips.onpointerup = grips.onpointercancel = () => { if (!held) return; const { q } = held; held = null; grips.classList.remove('held'); q.d = [Math.max(-q.c[0] + 0.05, Math.min(0.95 - q.c[0], q.d[0])), Math.max(-q.c[1] + 0.05, Math.min(0.95 - q.c[1], q.d[1]))]; settle(q, near(q)); A.wake(); };
    },
    paint(c, w, h) {
      c.fillStyle = '#6d4a31'; c.fillRect(0, 0, w, h);
      for (const i of this.top) {
        const q = this.p[i]; c.save(); c.translate((q.c[0] + q.d[0]) * w, (q.c[1] + q.d[1]) * h); c.rotate(q.a); c.beginPath(); q.pts.forEach((t, n) => c[n ? 'lineTo' : 'moveTo']((t[0] - q.c[0]) * w, (t[1] - q.c[1]) * h)); c.closePath();
        c.save(); if (!q.home) { c.shadowColor = 'rgba(20,10,4,.6)'; c.shadowBlur = 18; c.shadowOffsetY = 6; } c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = '#fbf6ea'; c.fillStyle = '#fbf6ea'; c.stroke(); c.fill(); c.restore();
        c.clip(); c.drawImage(gl, -q.c[0] * w, -q.c[1] * h, w, h); c.restore();
      }
    },
  };
  // opened out from the wrong side
  const mirror = {
    say: 'I unfolded it from the wrong side, so it has come out back to front. Even the writing.',
    in() { A.flip = -1; gl.style.transform = 'scaleX(-1)'; }, out() { A.flip = 1; gl.style.transform = ''; },
  };
  const KIND = { crumple: [shuffle, sketch, torch], fold: [strips, order, turn], tear: [torn], origami: [mirror, shuffle, sketch, torch] }, ALL = { shuffle, sketch, torch, strips, order, turn, torn, mirror };
  const nameOf = st => Object.keys(ALL).find(k => ALL[k] === st);

  /* ───────── painting the puzzles over the desk ───────── */
  const paintNow = () => { if (!now?.paint || solved) return; const c = board.getContext('2d'); now.paint(c, board.width, board.height); };
  A.after = paintNow;
  const fitAll = () => { const [w, h] = size(), k = Math.min(devicePixelRatio || 1, 1.5); for (const c of [board, seams]) { c.width = Math.round(w * k); c.height = Math.round(h * k); } if (now?.n && String(now.n) !== String(now.folds)) smooth(true); else { drawSeams(); A.wake(); } };
  // the page as it looks at this moment, puzzle and all
  const photo = () => {
    A.draw(); const c = document.createElement('canvas'); c.width = Math.min(gl.width, 2048); c.height = Math.round(c.width * gl.height / gl.width);
    const x = c.getContext('2d'); if (now?.paint && !solved) now.paint(x, c.width, c.height); else { if (A.flip < 0) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(gl, 0, 0, c.width, c.height); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };

  /* ───────── the marks a fold or a crumple leaves ───────── */
  let marks = [];
  const drawSeams = () => {
    const c = seams.getContext('2d'), W = seams.width, H = seams.height; c.clearRect(0, 0, W, H);
    for (const m of marks) {
      if (m.tris) for (const [a, b, d, s] of m.tris) { c.fillStyle = s > 0 ? `rgba(255,252,240,${s})` : `rgba(70,48,26,${-s})`; c.beginPath(); c.moveTo(a[0] * W, a[1] * H); c.lineTo(b[0] * W, b[1] * H); c.lineTo(d[0] * W, d[1] * H); c.fill(); }
      if (m.lines) for (const [a, b] of m.lines) for (const [o, col] of [[0, 'rgba(70,48,26,.3)'], [1.5, 'rgba(255,252,240,.55)']]) { c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.moveTo(a[0] * W + o, a[1] * H + o); c.lineTo(b[0] * W + o, b[1] * H + o); c.stroke(); }
      if (m.tape) for (const [[x, y], flat] of m.tape) { const L = Math.max(W, H) * 0.055; c.save(); c.translate(x * W, y * H); c.rotate((flat ? Math.PI / 2 : 0) + Math.sin(x * 40 + y * 9) * 0.25); c.fillStyle = 'rgba(244,232,190,.62)'; c.fillRect(-L, -L * 0.3, 2 * L, L * 0.6); c.strokeStyle = 'rgba(120,96,50,.25)'; c.strokeRect(-L, -L * 0.3, 2 * L, L * 0.6); c.restore(); }
      if (m.folds) for (const [n, up] of [[m.folds[0], 0], [m.folds[1], 1]]) for (let i = 1; i < n; i++) {
        const p = i / n * (up ? H : W), r = 0.02 * Math.max(W, H), g = up ? c.createLinearGradient(0, p - r, 0, p + r) : c.createLinearGradient(p - r, 0, p + r, 0);
        g.addColorStop(0, 'rgba(70,48,26,0)'); g.addColorStop(0.49, 'rgba(70,48,26,.2)'); g.addColorStop(0.5, 'rgba(255,252,240,.6)'); g.addColorStop(0.53, 'rgba(255,252,240,.18)'); g.addColorStop(1, 'rgba(255,252,240,0)');
        c.fillStyle = g; if (up) c.fillRect(0, p - r, W, 2 * r); else c.fillRect(p - r, 0, 2 * r, H);
      }
    }
  };

  /* ───────── the sheet itself ───────── */
  const stageScene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30), D0 = 1 / Math.tan(Math.PI / 12);
  stageScene.background = new THREE.Color('#6d4a31');
  stageScene.add(new THREE.AmbientLight('#ffffff', 0.38 * Math.PI)); const lit = new THREE.DirectionalLight('#ffffff', 1.02 * Math.PI); lit.position.set(-0.35, 0.95, 0.77); stageScene.add(lit);
  const shade = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(20,10,4,.65)'); g.addColorStop(1, 'rgba(20,10,4,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); })();
  stageScene.add(shade);
  // tris: [[u,v] × 3]; where(u, v, t, tri) says where a corner of the sheet is at time t
  const sheet = (tris, where) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(tris.length * 9), uv = new Float32Array(tris.length * 6);
    tris.forEach((t, i) => t.forEach(([u, v], k) => { uv[i * 6 + k * 2] = u; uv[i * 6 + k * 2 + 1] = 1 - v; }));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const front = new THREE.MeshPhongMaterial({ flatShading: true, shininess: 0, specular: '#000000' }), back = new THREE.MeshPhongMaterial({ color: '#f3ead6', flatShading: true, shininess: 0, specular: '#000000', side: THREE.BackSide });
    const o = new THREE.Group(); o.add(new THREE.Mesh(g, front), new THREE.Mesh(g, back)); o.children.forEach(m => { m.frustumCulled = false; });
    return { o, front, set(t) { tris.forEach((tr, i) => tr.forEach(([u, v], k) => { const p = where(u, v, t, i); pos.set(p, i * 9 + k * 3); })); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }, free() { g.dispose(); front.map?.dispose(); front.dispose(); back.dispose(); } };
  };
  const crumpled = () => {
    const asp = gl.width / gl.height, ny = asp < 1 ? 13 : 9, nx = Math.max(6, Math.round(ny * asp)), P = [], r = () => Math.random() - 0.5;
    const f = [...Array(9)].map(() => (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 1.8)), ph = [r() * 6, r() * 6, r() * 6];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = clamp(i / nx + (i && i < nx ? r() * 0.7 / nx : 0), 0, 1), v = clamp(j / ny + (j && j < ny ? r() * 0.7 / ny : 0), 0, 1), x = (u - 0.5) * 2 * asp, y = (0.5 - v) * 2;
      const b = new THREE.Vector3(Math.sin(f[0] * x + f[1] * y + ph[0]), Math.sin(f[2] * x + f[3] * y + ph[1]), Math.sin(f[4] * x + f[5] * y + ph[2])).normalize().multiplyScalar(0.27 + Math.random() * 0.2);
      P.push({ uv: [u, v], x, y, b, k: r() });
    }
    const tris = [], own = []; const at = (i, j) => P[j * (nx + 1) + i];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); for (const t of (i + j) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) { tris.push(t.map(p => p.uv)); own.push(t); } }
    const S = sheet(tris, () => [0, 0, 0]), pos = S.o.children[0].geometry.attributes.position;
    S.set = t => { const e = ease(t), w = Math.min(1, t * 5) * (1 - e) * 0.42; own.forEach((tr, i) => tr.forEach((p, k) => pos.setXYZ(i * 3 + k, p.x + (p.b.x - p.x) * e, p.y + (p.b.y - p.y) * e, p.b.z * e + p.k * w))); pos.needsUpdate = true; S.o.children[0].geometry.computeVertexNormals(); };
    S.mark = { tris: tris.map(t => [...t, r() * 0.13]) }; return S;
  };
  // an accordion fold: strips lean alternately until they lie on top of one another
  const folded = ([nx, ny]) => {
    const asp = gl.width / gl.height, tall = nx === 1, n = tall ? ny : nx, tris = [], of = [];
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, q = tall ? [[0, a], [0, b], [1, b], [1, a]] : [[a, 0], [a, 1], [b, 1], [b, 0]]; tris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); of.push(i, i); }
    const L = (tall ? 2 : 2 * asp) / n;
    const S = sheet(tris, (u, v, t, k) => {
      const i = of[k], th = ease(t) * 1.5, s = (tall ? v : u) * n - i, along = (i + s - n / 2) * L * Math.cos(th), z = (i % 2 ? 1 - s : s) * L * Math.sin(th);
      return tall ? [(u - 0.5) * 2 * asp, -along, z] : [along, (0.5 - v) * 2, z];
    });
    S.mark = { folds: [nx, ny] }; S.tall = tall; return S;
  };

  // torn: each piece is its own little sheet; they fly into a heap, and out again to wherever the puzzle wants them
  const tornUp = to => {
    const asp = gl.width / gl.height, P = to?.p || torn.cut(), o = new THREE.Group(), front = new THREE.MeshPhongMaterial({ flatShading: true, shininess: 0, specular: '#000000', side: THREE.DoubleSide }), edge = new THREE.MeshBasicMaterial({ color: '#fbf6ea', side: THREE.DoubleSide }), geos = [];
    const X = q => (q[0] - 0.5) * 2 * asp, Y = q => (0.5 - q[1]) * 2, bits = [];
    const make = P => { bits.splice(0).forEach(b => o.remove(b.g)); P.forEach((q, i) => {
      const flat = q.pts.map(t => new THREE.Vector2(X(t) - X(q.c), Y(t) - Y(q.c))), geo = new THREE.BufferGeometry(), pos = [], uv = [];
      for (const f of THREE.ShapeUtils.triangulateShape(flat, [])) for (const k of f) { pos.push(flat[k].x, flat[k].y, 0); uv.push(q.pts[k][0], 1 - q.pts[k][1]); }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); geos.push(geo);
      const g = new THREE.Group(), rim = new THREE.Mesh(geo, edge); rim.scale.setScalar(1.025); rim.position.z = -0.004; g.add(new THREE.Mesh(geo, front), rim); o.add(g);
      const a = i * 2.4; bits.push({ g, q, heap: [Math.cos(a) * 0.22, Math.sin(a) * 0.16 - 0.1, i * 0.02, Math.sin(i * 7) * 2.2], late: i * 0.07 });
    }); };
    make(P);
    return { o, front, T: [950, 260, 1000], swap(st) { if (st?.p) make(st.p); },
      set(t, opening) { for (const b of bits) { const u = clamp((t - b.late * (1 - t)) / (1 - b.late * (1 - t)), 0, 1), e = ease(u), d = opening && b.q.d ? b.q.d : [0, 0], x0 = X(b.q.c) + d[0] * 2 * asp, y0 = Y(b.q.c) - d[1] * 2, r0 = opening ? -(b.q.a || 0) : 0; b.g.position.set(x0 + (b.heap[0] - x0) * e, y0 + (b.heap[1] - y0) * e, b.heap[2] * (0.2 + e) + Math.sin(u * Math.PI) * 0.5); b.g.rotation.set(Math.sin(u * Math.PI) * (b.late * 3 - 0.4), Math.sin(u * Math.PI) * 0.7 * (b.heap[0] > 0 ? 1 : -1), r0 + (b.heap[3] - r0) * e); b.g.scale.setScalar(1 - 0.35 * e); } },
      free() { geos.forEach(g => g.dispose()); front.map?.dispose(); front.dispose(); edge.dispose(); } };
  };
  // origami: real creases. Work in (a, b): a runs along the long side of the sheet, b across it.
  // A fold turns whatever lies on one side of a line about that line; later folds act on the folded sheet.
  const origami = what => {
    const asp = gl.width / gl.height, wide = asp >= 1, L = Math.max(asp, 1), B = Math.min(asp, 1), k8 = Math.PI / 8, flat = Math.PI * 0.985, keel = 0.13 * B, up = 1.25;
    const F = what === 'plane' ? [
      { p: [L, 0], n: [Math.SQRT1_2, Math.SQRT1_2], max: flat, t: [0, 0.3] }, { p: [L, 0], n: [Math.SQRT1_2, -Math.SQRT1_2], max: flat, t: [0.06, 0.36] },
      { p: [L, 0], n: [Math.sin(k8), Math.cos(k8)], max: flat, t: [0.36, 0.62] }, { p: [L, 0], n: [Math.sin(k8), -Math.cos(k8)], max: flat, t: [0.42, 0.68] },
      { p: [0, keel], n: [0, 1], max: up, t: [0.7, 1], soft: 1 }, { p: [0, -keel], n: [0, -1], max: up, t: [0.7, 1], soft: 1 }, { p: [0, 0], n: [0, 1], max: -up, t: [0.7, 1], soft: 1 }, { p: [0, 0], n: [0, -1], max: -up, t: [0.7, 1], soft: 1 },
    ] : [[1, 1], [-1, -1], [-1, 1], [1, -1]].map(([x, y], i) => { const h = Math.hypot(1 / L, 1 / B); return { p: [x * L, 0], n: [x / L / h, y / B / h], max: Math.PI * (0.985 - i * 0.006), t: [i * 0.22, i * 0.22 + 0.34] }; });
    let polys = [{ v: [[-L, -B], [L, -B], [L, B], [-L, B]].map(q => [q, q]), ops: [] }]; const creases = [], side = (f, q) => (q[0] - f.p[0]) * f.n[0] + (q[1] - f.p[1]) * f.n[1];
    F.forEach((f, fi) => { polys = polys.flatMap(P => {
      const A1 = [], A0 = [], cut = [];
      P.v.forEach((v, i) => { const w = P.v[(i + 1) % P.v.length], a = side(f, v[1]), b = side(f, w[1]); (a > 1e-7 ? A1 : A0).push(v); if (Math.abs(a) <= 1e-7) A1.push(v); if ((a > 1e-7 && b < -1e-7) || (a < -1e-7 && b > 1e-7)) { const t = a / (a - b), m = v.map((q, k) => q.map((c, d) => c + (w[k][d] - c) * t)); A1.push(m); A0.push(m); cut.push(m[0]); } });
      if (cut.length === 2) creases.push(cut); const out = [];
      if (A1.length > 2 && A1.some(v => side(f, v[1]) > 1e-6)) out.push({ v: f.soft ? A1 : A1.map(([q, c]) => { const r = side(f, c); return [q, [c[0] - 2 * r * f.n[0], c[1] - 2 * r * f.n[1]]]; }), ops: [...P.ops, fi] });
      if (A0.length > 2 && A0.some(v => side(f, v[1]) < -1e-6)) out.push({ v: A0, ops: P.ops }); return out;
    }); });
    const uvOf = q => wide ? [q[0] / asp / 2 + 0.5, 0.5 - q[1] / 2] : [q[1] / asp / 2 + 0.5, 0.5 - q[0] / 2], tris = [], own = [];
    for (const P of polys) for (let i = 1; i < P.v.length - 1; i++) { const t = [P.v[0], P.v[i], P.v[i + 1]].map(v => v[0]); if (Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) < 1e-6) continue; tris.push(t.map(uvOf)); own.push([t, P.ops]); }
    const pt = (q, ops, t) => { let [a, b] = q, z = 0; for (const i of ops) { const f = F[i], th = ease(clamp((t - f.t[0]) / (f.t[1] - f.t[0]), 0, 1)) * f.max, r = side(f, [a, b]), r2 = r * Math.cos(th) - z * Math.sin(th); z = r * Math.sin(th) + z * Math.cos(th); a += (r2 - r) * f.n[0]; b += (r2 - r) * f.n[1]; } return wide ? [a, b, z] : [b, a, z]; };
    const S = sheet(tris, () => [0, 0, 0]), pos = S.o.children[0].geometry.attributes.position; S.o.children.forEach((m, i) => { m.material.side = i ? (wide ? THREE.BackSide : THREE.FrontSide) : (wide ? THREE.FrontSide : THREE.BackSide); });
    S.set = t => { own.forEach(([tr, ops], i) => tr.forEach((q, k) => pos.setXYZ(i * 3 + k, ...pt(q, ops, t)))); pos.needsUpdate = true; S.o.children[0].geometry.computeVertexNormals(); };
    S.mark = { lines: creases.map(c => c.map(uvOf)) }; S.turn = 0.5;
    if (what === 'plane') { S.T = [1500, 1300, 1400]; S.pose = (o, k, b) => {
      const e = ease(clamp((k - 0.6) / 0.4, 0, 1)), far = L + 1.6, go = b < 0.5 ? far * (b * 2) ** 2 : -far * ((1 - b) * 2) ** 2, bank = Math.sin(b * Math.PI * 2) * 0.5;
      o.scale.setScalar(1 - 0.42 * e); if (wide) { o.position.set(go, Math.sin(b * Math.PI * 2) * 0.35, 0); o.rotation.set(-0.5 * e + bank, -0.12 * e, 0.16 * e + bank * 0.4); } else { o.position.set(Math.sin(b * Math.PI * 2) * 0.12, go, 0); o.rotation.set(0.12 * e, 0.5 * e + bank, -0.16 * e); }
    }; } else { S.T = [1300, 900, 1200]; S.pose = (o, k, b) => { const e = ease(k); o.scale.setScalar(1 - 0.35 * e); o.rotation.set(0.1 * e, ease(b) * Math.PI * 2, 0.08 * e * Math.sin(b * Math.PI)); o.position.set(0, Math.sin(b * Math.PI) * 0.18, 0); }; }
    return S;
  };

  // k runs 0 → 1 (closing), there is a pause b (0 → 1) in which the desk changes, then k runs back to 0 (opening)
  const run = (kind, state, how) => new Promise(done => {
    const change = () => { now?.out?.(); clear(); solved = false; now = state; state?.in?.(); };
    A.calm(); if (A.reduce) { change(); done(); return; }
    const S = kind === 'crumple' ? crumpled() : kind === 'tear' ? tornUp() : kind === 'origami' ? origami(how || (Math.random() < 0.62 ? 'plane' : 'letter')) : folded(state?.folds || [3, 1]); S.front.map = photo(); gl.style.transform = '';
    stageScene.add(S.o); const W = gl.width / gl.height; cam.aspect = W; cam.position.set(0, 0, D0); cam.updateProjectionMatrix(); over.classList.add('moving');
    const T = S.T || (kind === 'crumple' ? [850, 420, 1050] : [700, 160, 900]), spin = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random()); let last = 0, e = 0, mid = false;
    A.play = t => {
      e += Math.min(200, t - (last || t)); last = t; const b = clamp((e - T[0]) / T[1], 0, 1); let k = e < T[0] ? e / T[0] : e < T[0] + T[1] ? 1 : 1 - (e - T[0] - T[1]) / T[2];
      if (e >= T[0] && b >= (S.turn || 0) && !mid) {
        mid = true; change(); const old = S.front.map; S.swap?.(state);
        if (S.swap && state?.live) { A.draw(); const c = document.createElement('canvas'); c.width = Math.min(gl.width, 2048); c.height = Math.round(c.width * gl.height / gl.width); c.getContext('2d').drawImage(gl, 0, 0, c.width, c.height); S.front.map = new THREE.CanvasTexture(c); S.front.map.colorSpace = THREE.SRGBColorSpace; } else S.front.map = photo();
        gl.style.transform = ''; old.dispose(); marks = !state || !S.mark ? [] : kind === 'crumple' ? [...marks.filter(m => m.tris).slice(-1), S.mark] : [S.mark]; drawSeams();
      }
      const end = mid && k <= 0; k = clamp(k, 0, 1); S.set(k, mid);
      if (S.pose) S.pose(S.o, k, b);
      else if (kind === 'crumple') { S.o.rotation.set(ease(k) * spin * 0.22, ease(k) * spin * 0.3, ease(k) * spin * 0.9 + (b > 0 && b < 1 ? Math.sin(b * Math.PI) * 0.5 : 0)); S.o.position.y = Math.abs(Math.sin(b * Math.PI * 2)) * 0.16 * (1 - b); }
      else if (kind === 'fold') { const tilt = Math.sin(Math.min(1, k * 1.15) * Math.PI / 2); S.o.rotation.set(S.tall ? -0.62 * tilt : -0.12 * tilt, S.tall ? 0.2 * tilt : 0.5 * tilt, 0.05 * tilt); }
      shade.position.set(S.o.position.x + 0.04, S.o.position.y * 0.4 - 0.1 * k, -0.6); shade.scale.set(2 * W * (1 - k) * 1.2 + 1.6, 2.4 * (1 - k) + 1.5, 1);
      A.renderer.render(stageScene, cam);
      if (end) { A.play = null; stageScene.remove(S.o); S.free(); if (now === mirror) gl.style.transform = 'scaleX(-1)'; A.draw(); paintNow(); over.classList.remove('moving'); A.wake(); done(); }
    };
  });
  const clear = () => { grips.replaceChildren(); grips.className = 'grips'; grips.onpointerup = grips.onpointerdown = grips.onpointermove = grips.onpointercancel = null; dark.hidden = true; };

  /* ───────── the corner of the page, and the note beside it ───────── */
  const seen = new Set((() => { try { return JSON.parse(localStorage.getItem('desk-pages') || '[]'); } catch { return []; } })());
  const btn = Object.fromEntries([...bar.querySelectorAll('[data-do]')].map(b => [b.dataset.do, b])), tally = bar.querySelector('small');
  const ui = () => {
    const puzzle = !!now?.live && !solved; body.classList.toggle('puzzling', puzzle); over.classList.toggle('on', puzzle);
    btn.smooth.hidden = !now && !marks.length; tally.textContent = seen.size ? `${seen.size} of 8 desks found` : ''; corner.setAttribute('aria-expanded', !bar.hidden);
  };
  const show = v => { bar.hidden = !v; ui(); };
  // a bag of the four, drawn in a random order; and within each, desks not seen before come first
  let bag = [];
  async function go(kind, want, how) {
    if (busy) return; busy = true; bar.hidden = true; body.classList.add('folding');
    if (!KIND[kind]) { if (!bag.length) bag = mix(Object.keys(KIND)); if (KIND[bag[0]].every(s => s === now)) bag.push(bag.shift()); kind = bag.shift(); }
    const list = KIND[kind].filter(s => s !== now), fresh = list.filter(s => !seen.has(nameOf(s))), st = ALL[want] || mix(fresh.length ? fresh : list)[0];
    await run(kind, st, how);
    if (A.reduce) { marks = [kind === 'crumple' ? crumpled().mark : kind === 'fold' ? { folds: st.folds } : kind === 'origami' ? origami('plane').mark : {}]; drawSeams(); }
    seen.add(nameOf(st)); try { localStorage.setItem('desk-pages', JSON.stringify([...seen])); } catch {}
    body.classList.remove('folding'); busy = false; if (now.say) say(now.say); else now.tell?.(); show(true); A.wake();
  }
  async function smooth(quick) {
    if (busy) return; busy = true; bar.hidden = true;
    if (quick === true) { now?.out?.(); now = null; clear(); } else { body.classList.add('folding'); await run('fold', null); }
    marks = []; drawSeams(); solved = false; body.classList.remove('folding'); busy = false; show(false); A.wake(); if (quick !== true) corner.focus({ preventScroll: true });
  }
  function win(t) {
    if (solved) return; solved = true; say(t + (seen.size === 8 ? ' And that’s all eight desks.' : ' Again?'));
    if (now.live) { clear(); board.classList.add('gone'); setTimeout(() => { board.getContext('2d').clearRect(0, 0, board.width, board.height); board.classList.remove('gone'); }, A.reduce ? 0 : 700); }
    show(true);
  }
  A.onPoint = g => { if (now === sketch && !busy) sketch.point(g); };
  A.onLamp = on => { if (now === torch && !busy) torch.lamp(on); };
  btn.again.addEventListener('click', () => go()); btn.smooth.addEventListener('click', smooth);
  btn.close.addEventListener('click', () => { show(false); corner.focus({ preventScroll: true }); });
  // the corner can be clicked, or pulled across the page
  let pull = null;
  corner.addEventListener('pointerdown', e => { pull = { x: e.clientX, y: e.clientY, d: 0 }; corner.setPointerCapture(e.pointerId); });
  corner.addEventListener('pointermove', e => { if (!pull) return; pull.d = clamp(Math.hypot(Math.min(0, e.clientX - pull.x), Math.min(0, e.clientY - pull.y)), 0, 260); corner.style.setProperty('--pull', 1 + pull.d / 90); });
  const drop = () => { if (!pull) return; const d = pull.d; pull = null; corner.style.removeProperty('--pull'); if (d > 110) { dragged = true; setTimeout(() => { dragged = false; }, 50); go(); } };
  let dragged = false; corner.addEventListener('pointerup', drop); corner.addEventListener('pointercancel', drop);
  corner.addEventListener('click', () => { if (dragged || busy) return; if (now && !solved && bar.hidden) show(true); else go(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !bar.hidden && !now) show(false); });
  new ResizeObserver(fitAll).observe(A.stage); fitAll(); ui(); corner.hidden = false;
  A.fold = { go, smooth, state: () => ({ now: nameOf(now) || null, solved, busy, x: now?.x, at: now?.at, up: now?.up, left: now?.left?.size, p: now?.p?.map(q => ({ c: q.c, d: q.d, home: q.home })) }) };
}
