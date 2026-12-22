// The desk: the home page, drawn as a hand-painted illustration in Three.js.
// Every object stands for part of my work and opens it. Look: cel shading (toon materials),
// watercolour-wash textures painted on canvases at load, ink outlines (a slightly larger
// back-face "hull" behind each mesh) and a paper-grain overlay in CSS.
// Data: window.DESK from build.mjs. Without WebGL the page goes to the flat edition.
import * as THREE from 'three';

const D = window.DESK;
const stage = document.getElementById('stage');
const tip = document.getElementById('tip');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { location.replace('flat.html'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BG = { day: '#efe3c8', night: '#2c2622' };
scene.background = new THREE.Color(BG.day);
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
const TARGET = new THREE.Vector3(0, 0.8, -0.2);
let dirty = true;

/* ───────── paint: watercolour washes, wood grain, toon shading, ink ───────── */
const rnd = (a, b) => a + Math.random() * (b - a);
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const rgba = (c, a) => `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`;
const grain = (g, w, h, amt = 16) => {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let p = 0; p < d.length; p += 4) { const n = (Math.random() - 0.5) * amt; d[p] += n; d[p + 1] += n; d[p + 2] += n; }
  g.putImageData(id, 0, 0);
};
const washes = (g, w, h, base, n = 60, spread = 0.12) => {
  for (let i = 0; i < n; i++) {
    const k = base.clone().offsetHSL(rnd(-0.015, 0.015), rnd(-0.06, 0.06), rnd(-spread, spread));
    const x = rnd(0, w), y = rnd(0, h), r = rnd(w * 0.08, w * 0.3);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(k, 0.32)); gr.addColorStop(0.7, rgba(k, 0.12)); gr.addColorStop(1, rgba(k, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
};
const cache = new Map();
const paint = (hex, kind = 'wash') => {
  const key = hex + kind; if (cache.has(key)) return cache.get(key);
  const base = new THREE.Color(hex);
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, w, h);
    washes(g, w, h, base, kind === 'flat' ? 20 : 60, kind === 'flat' ? 0.05 : 0.1);
    if (kind === 'wood') for (let i = 0; i < 46; i++) {
      const y = rnd(0, h), k = base.clone().offsetHSL(0, 0.02, rnd(-0.16, -0.05));
      g.strokeStyle = rgba(k, rnd(0.15, 0.4)); g.lineWidth = rnd(0.8, 2.6); g.beginPath();
      for (let x = -10; x <= w + 10; x += 12) g.lineTo(x, y + Math.sin(x / rnd(30, 60) + i) * 3);
      g.stroke();
    }
    if (kind === 'wash') for (let i = 0; i < 26; i++) { // dry-brush strokes
      const k = base.clone().offsetHSL(0, 0, rnd(-0.08, 0.08)), x = rnd(0, w), y = rnd(0, h), l = rnd(20, 70), a = rnd(-0.5, 0.5);
      g.strokeStyle = rgba(k, 0.18); g.lineWidth = rnd(3, 9); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    grain(g, w, h, kind === 'flat' ? 8 : 16);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; cache.set(key, t); return t;
};
const toonRamp = (() => { const t = new THREE.DataTexture(new Uint8Array([120, 196, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const mat = (hex, o = {}) => new THREE.MeshToonMaterial({ color: '#ffffff', map: paint(hex, o.kind), gradientMap: toonRamp, ...o.extra });
const picMat = (map, o = {}) => new THREE.MeshToonMaterial({ map, gradientMap: toonRamp, ...o });
const INK = '#2b211b', HOT = '#d8492a';
const inkShared = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

// the ink line: a copy of the mesh, grown by t on every side and drawn back-faces only
const ink = (mesh, m = inkShared, t = 0.0055) => {
  const g = mesh.geometry; g.computeBoundingBox();
  const s = new THREE.Vector3(), c = new THREE.Vector3(); g.boundingBox.getSize(s); g.boundingBox.getCenter(c);
  if (Math.min(s.x, s.y, s.z) < 1e-4) return;
  const k = new THREE.Vector3((s.x + 2 * t) / s.x, (s.y + 2 * t) / s.y, (s.z + 2 * t) / s.z);
  const hull = new THREE.Mesh(g, m); hull.scale.copy(k);
  hull.position.set(c.x * (1 - k.x), c.y * (1 - k.y), c.z * (1 - k.z));
  hull.userData.hull = true; hull.castShadow = false; hull.raycast = () => {};
  mesh.add(hull);
};
const inkAll = (root, m = inkShared, t) => {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.hull && !o.userData.noInk) list.push(o); });
  list.forEach(o => ink(o, m, o.userData.inkT ?? t));
};

/* ───────── shapes ───────── */
const shadowy = o => { o.castShadow = o.receiveShadow = true; return o; };
const rbox = (w, h, d, m, r = Math.min(w, h, d) * 0.18) => {
  r = Math.max(0, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const sw = w - 2 * r, sh = h - 2 * r, rr = Math.min(sw, sh) * 0.15, s = new THREE.Shape();
  s.moveTo(-sw / 2 + rr, -sh / 2); s.lineTo(sw / 2 - rr, -sh / 2); s.quadraticCurveTo(sw / 2, -sh / 2, sw / 2, -sh / 2 + rr);
  s.lineTo(sw / 2, sh / 2 - rr); s.quadraticCurveTo(sw / 2, sh / 2, sw / 2 - rr, sh / 2); s.lineTo(-sw / 2 + rr, sh / 2);
  s.quadraticCurveTo(-sw / 2, sh / 2, -sw / 2, sh / 2 - rr); s.lineTo(-sw / 2, -sh / 2 + rr); s.quadraticCurveTo(-sw / 2, -sh / 2, -sw / 2 + rr, -sh / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, 1e-4), bevelEnabled: r > 0, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 4 });
  g.center();
  return shadowy(new THREE.Mesh(g, m));
};
const box = (w, h, d, m) => shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
const cyl = (rt, rb, h, m, seg = 24) => shadowy(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m));
const ball = (r, m, seg = 20) => shadowy(new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), m));
const lathe = (pts, m, seg = 32) => shadowy(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m));
const plane = (w, h, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.receiveShadow = true; p.userData.noInk = true; return p; };
const put = (o, x, y, z, ry = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const add = (parent, o, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { parent.add(put(o, x, y, z, ry, rx, rz)); return o; };
const loader = new THREE.TextureLoader();
const img = (src, fn) => { const t = loader.load(src, () => { fn?.(t); dirty = true; }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const label = (lines, { w = 256, h = 128, bg = '#f6efdf', fg = '#1e1a15', font = 'Georgia', size = 40, italic = false } = {}) => canvasTex(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); washes(g, w, h, new THREE.Color(bg), 14, 0.04);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([t, s = size, it = italic], i) => { g.font = `${it ? 'italic ' : ''}${s}px ${font}`; g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * s * 1.15); });
  grain(g, w, h, 10);
});

/* ───────── lights ───────── */
const hemi = new THREE.HemisphereLight('#fff4de', '#8a6d52', 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d2', 1.5);
sun.position.set(2.2, 4.2, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -1, near: 1, far: 12 }); sun.shadow.bias = -0.0005; sun.shadow.radius = 3;
scene.add(sun);

/* ───────── room: wall, floor, desk, window, shelf ───────── */
{
  const wallTex = paint('#e7dcc2'); wallTex.repeat.set(4, 2);
  const wall = plane(16, 8, new THREE.MeshToonMaterial({ map: wallTex, gradientMap: toonRamp })); put(wall, 0, 2.2, -0.84); scene.add(wall);
  scene.add(put(box(16, 0.1, 0.03, mat('#cdbf9f')), 0, -0.72, -0.82));
  const floorTex = paint('#a77b52', 'wood'); floorTex.repeat.set(5, 3);
  const floor = plane(16, 8, new THREE.MeshToonMaterial({ map: floorTex, gradientMap: toonRamp })); put(floor, 0, -0.78, 1.5, 0, -Math.PI / 2); scene.add(floor);
}
const woodTop = mat('#b9824f', { kind: 'wood' }), woodDark = mat('#8e5b33', { kind: 'wood' });
{
  const g = new THREE.Group();
  add(g, rbox(3.55, 0.08, 1.64, woodTop, 0.025), 0, -0.04, 0);
  add(g, rbox(3.4, 0.2, 0.06, woodDark, 0.02), 0, -0.19, 0.78);
  for (const x of [-1.1, 0, 1.1]) add(g, rbox(0.22, 0.035, 0.035, mat('#d0a54c', { extra: { emissive: '#3a2a08' } }), 0.012), x, -0.19, 0.825);
  for (const x of [-1.66, 1.66]) add(g, rbox(0.1, 0.76, 0.1, woodDark, 0.02), x, -0.42, 0.7);
  inkAll(g); scene.add(g);
}
// the window, with Oxford on the other side of it
const sky = { day: null, night: null };
let clouds, skyPane, winFrame;
{
  const W = 1.3, H = 1.0, X = 0.92, Y = 1.25, Z = -0.83;
  const skyline = (g, w, h, night) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (night) { gr.addColorStop(0, '#1d2340'); gr.addColorStop(1, '#4a3f5c'); } else { gr.addColorStop(0, '#9cc3d8'); gr.addColorStop(0.7, '#e9dcc0'); gr.addColorStop(1, '#f2c99a'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    washes(g, w, h, new THREE.Color(night ? '#2d3150' : '#b5d0dc'), 40, 0.08);
    if (night) for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,248,220,${rnd(0.3, 0.9)})`; g.fillRect(rnd(0, w), rnd(0, h * 0.6), 2, 2); }
    if (night) { g.fillStyle = '#f7efd2'; g.beginPath(); g.arc(w * 0.78, h * 0.2, 22, 0, 7); g.fill(); }
    const rows = night ? [['#3a3450', 0.7], ['#25213a', 0.78]] : [['#a7a6a6', 0.66], ['#8b7f74', 0.76]];
    rows.forEach(([col, base], r) => {
      g.fillStyle = col; const yb = h * base;
      g.fillRect(0, yb, w, h);
      for (let x = r * 20; x < w; x += rnd(40, 90)) {
        const bw = rnd(28, 60), bh = rnd(30, 80); g.fillRect(x, yb - bh, bw, bh + 2);
        const kind = Math.random();
        if (kind < 0.35) { g.beginPath(); g.moveTo(x + bw * 0.2, yb - bh); g.lineTo(x + bw / 2, yb - bh - rnd(60, 130)); g.lineTo(x + bw * 0.8, yb - bh); g.fill(); }
        else if (kind < 0.55) { g.beginPath(); g.arc(x + bw / 2, yb - bh, bw * 0.45, Math.PI, 0); g.fill(); g.fillRect(x + bw / 2 - 2, yb - bh - bw * 0.45 - 16, 4, 16); }
        else for (let k = 0; k < 4; k++) g.fillRect(x + k * bw / 3.2, yb - bh - 10, bw / 8, 10);
      }
    });
    // the Radcliffe Camera, front and centre
    g.fillStyle = night ? '#1c1930' : '#7a6c60'; const cx = w * 0.45, cb = h * 0.8;
    g.fillRect(cx - 70, cb - 70, 140, 80); g.beginPath(); g.arc(cx, cb - 70, 62, Math.PI, 0); g.fill(); g.fillRect(cx - 9, cb - 160, 18, 30);
    if (night) for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,214,130,.85)'; g.fillRect(rnd(0, w), rnd(h * 0.72, h * 0.95), 3, 4); }
    grain(g, w, h, 12);
  };
  sky.day = canvasTex(512, 400, (g, w, h) => skyline(g, w, h, false));
  sky.night = canvasTex(512, 400, (g, w, h) => skyline(g, w, h, true));
  skyPane = plane(W, H, new THREE.MeshBasicMaterial({ map: sky.day })); put(skyPane, X, Y, Z + 0.005); scene.add(skyPane);
  const ct = canvasTex(512, 200, (g, w) => {
    for (let i = 0; i < 7; i++) { const x = rnd(0, w), y = rnd(20, 90); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(255,253,245,.55)'; g.beginPath(); g.ellipse(x + k * 16 - 40, y + rnd(-6, 6), rnd(18, 34), rnd(10, 16), 0, 0, 7); g.fill(); } }
  });
  ct.wrapS = THREE.RepeatWrapping;
  clouds = plane(W, H * 0.4, new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false })); put(clouds, X, Y + 0.25, Z + 0.008); scene.add(clouds);
  const frame = new THREE.Group(), fm = mat('#f3ecdc', { kind: 'flat' }), T = 0.05;
  add(frame, rbox(W + 2 * T, T, 0.06, fm, 0.012), 0, H / 2 + T / 2, 0); add(frame, rbox(W + 2 * T, T, 0.06, fm, 0.012), 0, -H / 2 - T / 2, 0);
  add(frame, rbox(T, H, 0.06, fm, 0.012), -W / 2 - T / 2, 0, 0); add(frame, rbox(T, H, 0.06, fm, 0.012), W / 2 + T / 2, 0, 0);
  add(frame, rbox(0.025, H, 0.04, fm, 0.006), 0, 0, 0); add(frame, rbox(W, 0.025, 0.04, fm, 0.006), 0, 0.08, 0);
  add(frame, rbox(W + 0.24, 0.04, 0.16, fm, 0.01), 0, -H / 2 - T - 0.02, 0.06); // sill
  const glassHit = plane(W, H, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); glassHit.receiveShadow = false; add(frame, glassHit, 0, 0, -0.02);
  winFrame = put(frame, X, Y, Z + 0.03); // made pointable once thing() exists, below
  // a plant on the sill
  const p = new THREE.Group();
  add(p, lathe([[0, 0], [0.06, 0], [0.075, 0.1], [0.082, 0.11], [0, 0.11]], mat('#c66a43')));
  const leaf = mat('#5d8a4e');
  for (let i = 0; i < 11; i++) { const l = ball(0.05, leaf, 10); l.scale.set(0.42, 1.35, 0.2); const a = i * 2.4; add(p, l, Math.cos(a) * 0.035, 0.17 + (i % 3) * 0.03, Math.sin(a) * 0.035, a, Math.sin(a) * 0.55, Math.cos(a) * 0.55); }
  inkAll(p, inkShared, 0.004); put(p, X + 0.5, Y - H / 2 - 0.05, Z + 0.09); scene.add(p);
}
// the wall shelf
{
  const g = new THREE.Group();
  add(g, rbox(1.62, 0.045, 0.27, woodTop, 0.012), 0, 0, 0);
  for (const x of [-0.65, 0.65]) add(g, rbox(0.03, 0.12, 0.2, woodDark, 0.008), x, -0.08, -0.02);
  inkAll(g); put(g, -0.92, 1.28, -0.7); scene.add(g);
}
const SHELF = 1.3025;

/* ───────── things you can open ───────── */
const things = [], decor = {};
const thing = (g, info) => {
  const m = inkShared.clone(); g.userData.ink = m; g.userData.info = info; g.userData.baseY = g.position.y;
  inkAll(g, m, info.t);
  g.traverse(o => { if (o.isMesh) o.userData.owner = g; });
  things.push(g); scene.add(g); return g;
};
thing(winFrame, { obj: 'Oxford city', named: true, still: true, line: '', facts: ['Oxford is the oldest university in the English-speaking world: teaching here goes back to at least 1096.', 'It has 39 colleges and halls. The oldest, University, Balliol and Merton, were founded in the 1200s.', 'The city has buildings from every period of English architecture since the Saxons.'], opens: 'Oxford Aetherology', href: 'view-aetherology.html' });

// microscope → research: black enamel and brass, a curved arm, the tube tilted towards you
{
  const g = new THREE.Group(), enamel = mat('#2e3833'), brass = mat('#d1a24a', { extra: { emissive: '#2e2108' } }), steel = mat('#b9b8b0');
  add(g, rbox(0.24, 0.035, 0.28, enamel, 0.014), 0, 0.0175, 0);
  add(g, rbox(0.06, 0.1, 0.07, enamel, 0.015), 0, 0.08, -0.08);
  const arm = add(g, shadowy(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.026, 10, 24, Math.PI * 0.8), enamel)), 0, 0.24, -0.02, Math.PI / 2, 0, -0.35);
  add(g, rbox(0.17, 0.018, 0.15, enamel, 0.006), 0, 0.15, 0.06);
  add(g, rbox(0.07, 0.004, 0.025, mat('#e8f1f2', { kind: 'flat' }), 0.001), 0, 0.161, 0.06);
  add(g, cyl(0.018, 0.018, 0.02, steel, 8), 0.05, 0.165, 0.03); add(g, cyl(0.018, 0.018, 0.02, steel, 8), -0.05, 0.165, 0.03);
  const tube = new THREE.Group();
  add(tube, cyl(0.03, 0.03, 0.22, brass), 0, 0.11, 0);
  add(tube, cyl(0.02, 0.024, 0.06, enamel), 0, 0.25, 0);
  add(tube, cyl(0.04, 0.04, 0.025, enamel), 0, -0.005, 0);
  add(tube, cyl(0.009, 0.012, 0.045, steel, 10), 0.018, -0.035, 0, 0, 0, 0.2); add(tube, cyl(0.009, 0.012, 0.045, steel, 10), -0.018, -0.035, 0, 0, 0, -0.2);
  put(tube, 0, 0.215, 0.07, 0, -0.38); g.add(tube);
  for (const sx of [-1, 1]) add(g, cyl(0.035, 0.035, 0.02, brass), sx * 0.045, 0.2, -0.08, 0, 0, Math.PI / 2);
  thing(put(g, -1.08, 0, -0.42, 0.3), { obj: 'A microscope', line: 'Light, confocal and electron-microscope pictures I’ve taken: fly sperm, pollen, moth scales and fly legs.', opens: D.micro ? 'Microscopy' : 'Research', href: D.micro ? 'microscopy.html' : 'research.html' });
}
// fly vials → the fly multiomics work in progress
{
  const g = new THREE.Group(), rack = mat('#d9b98a'), food = mat('#e0a24c'), plug = mat('#f7f0e0', { kind: 'flat' });
  const glass = new THREE.MeshToonMaterial({ color: '#e8f3f4', gradientMap: toonRamp, transparent: true, opacity: 0.45 });
  add(g, rbox(0.52, 0.025, 0.2, rack, 0.008), 0, 0.012, 0); add(g, rbox(0.52, 0.02, 0.2, rack, 0.008), 0, 0.12, 0);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
    const x = -0.21 + c * 0.084, z = -0.045 + r * 0.09;
    const v = add(g, cyl(0.025, 0.025, 0.2, glass, 16), x, 0.11, z); v.userData.noInk = true; v.castShadow = false;
    add(g, cyl(0.023, 0.023, 0.05, food, 14), x, 0.035, z);
    add(g, cyl(0.026, 0.026, 0.035, plug, 14), x, 0.22, z);
  }
  thing(put(g, -0.66, 0, -0.5), { obj: 'A rack of vials', line: 'Some ongoing proteomics and transcriptomics projects on flies and junglefowl, to understand how seminal fluid ages.', opens: 'Research › work in progress', href: 'research.html#wip', t: 0.004 });
}
// a fruit fly, out of its vial
let fly; const wings = [];
{
  const g = new THREE.Group(), tan = mat('#c79a5e'), dark = mat('#3a2a20'), eye = mat('#c0392b');
  const body = add(g, ball(0.012, tan, 12), 0, 0, 0); body.scale.set(1, 0.85, 1.6);
  const ab = add(g, ball(0.011, dark, 12), 0, 0, -0.016); ab.scale.set(1, 0.9, 1.3);
  add(g, ball(0.0075, eye, 10), 0.008, 0.004, 0.015); add(g, ball(0.0075, eye, 10), -0.008, 0.004, 0.015);
  const wm = new THREE.MeshBasicMaterial({ color: '#eef6f8', transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), wm); w.scale.set(0.55, 1, 1); w.userData.noInk = true; w.position.set(s * 0.012, 0.008, -0.008); w.rotation.set(-Math.PI / 2, 0, s * 0.5); g.add(w); wings.push([w, s]); }
  const target = add(g, ball(0.03, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 8)); target.userData.noInk = true; target.castShadow = false;
  g.scale.setScalar(2.4);
  fly = thing(put(g, 0.9, 1.45, -0.55), { obj: 'A fruit fly', named: true, line: 'Drosophila melanogaster. Most of my work is focused on this.', facts: ['Fruit flies have some of the longest sperm in the animal kingdom: up to 6 cm in one species, about 20 times the fly\u2019s body length.', 'Its whole genome was sequenced in 2000, and in 2024 it became the first adult animal with a complete map of every neuron and connection in its brain.', 'Males do no meiotic recombination: their chromosomes pass to sperm without swapping pieces.', 'Fruit flies were the first animals sent into space, on a rocket launched in 1947.'], t: 0.003 });
}
// the hourglass on the shelf → the paper on measuring ageing
{
  const g = new THREE.Group(), wood = woodDark;
  const glass = new THREE.MeshToonMaterial({ color: '#eef6f6', gradientMap: toonRamp, transparent: true, opacity: 0.35 });
  add(g, cyl(0.075, 0.075, 0.02, wood), 0, 0.01, 0); add(g, cyl(0.075, 0.075, 0.02, wood), 0, 0.27, 0);
  for (const a of [0, 2.1, 4.2]) add(g, cyl(0.008, 0.008, 0.25, wood, 8), Math.cos(a) * 0.06, 0.14, Math.sin(a) * 0.06);
  const gl = add(g, lathe([[0.001, 0.02], [0.05, 0.05], [0.055, 0.09], [0.011, 0.14], [0.055, 0.19], [0.05, 0.23], [0.001, 0.26]], glass)); gl.userData.noInk = true;
  // half the sand still in the top bulb, half already run into the bottom, with a thin stream between
  const sand = mat('#e2bb6e');
  add(g, lathe([[0.001, 0.02], [0.047, 0.05], [0.05, 0.075], [0.03, 0.09], [0.001, 0.097]], sand));
  add(g, lathe([[0.001, 0.142], [0.02, 0.15], [0.046, 0.18], [0.049, 0.2], [0.001, 0.2]], sand));
  add(g, cyl(0.0025, 0.0025, 0.05, sand, 6), 0, 0.12, 0);
  g.scale.setScalar(1.25);
  thing(put(g, -0.53, SHELF, -0.68), { obj: 'An hourglass', line: 'Why and how do organisms age? What are the reproductive and, eventually, societal consequences of this? Most of my research has focused on these questions.', opens: 'Research', href: 'research.html' });
}
// a framed drawing on the shelf → the drawings
{
  const g = new THREE.Group(), id = D.calm[(Math.random() * D.calm.length) | 0];
  add(g, rbox(0.3, 0.4, 0.03, mat('#3a2f27'), 0.01), 0, 0.2, 0);
  add(g, plane(0.25, 0.35, picMat(img(`corpse/${id}-b.webp`))), 0, 0.2, 0.0165);
  g.rotation.x = -0.1;
  thing(put(g, -0.86, SHELF, -0.74, 0.08), { obj: 'A framed drawing', line: 'A parlour game inspired by the surrealists that my wife and I play sometimes: our drawings, and some projects (animations and a game) based on them.', opens: 'Art and writing', href: 'art.html' });
}
// a few books lying on the shelf (decor)
{
  const g = new THREE.Group(), cols = ['#6b3f35', '#38506b', '#7a6a3c', '#3f5b4a'];
  cols.forEach((c, k) => add(g, rbox(0.3 - k * 0.025, 0.035, 0.2 - k * 0.01, mat(c), 0.006), (k % 2) * 0.012, 0.018 + k * 0.036, 0, 0, (k - 1.5) * 0.12));
  inkAll(g); put(g, -0.22, SHELF, -0.72, 0.35); scene.add(g); decor.books = g;
}
// the pinboard under the shelf: explainer posters
{
  const g = new THREE.Group();
  const cork = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#c59a68'; x.fillRect(0, 0, w, h); washes(x, w, h, new THREE.Color('#c59a68'), 30); for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '100,62,30' : '240,210,160'},.35)`; x.fillRect(rnd(0, w), rnd(0, h), 1.6, 1.6); } });
  add(g, rbox(1.32, 0.6, 0.03, woodDark, 0.01), 0, 0, -0.01);
  add(g, plane(1.24, 0.52, picMat(cork)), 0, 0, 0.0065);
  thing(put(g, -0.92, 0.66, -0.81), { obj: 'A pinboard', line: 'Science communication explainers I have been working on using AI, to make scientific concepts easy to understand.', opens: 'Science explainers', href: 'ai-papers.html#explainers' });
  D.pins.forEach((p, i) => {
    const pg = new THREE.Group(), col = i % 3, row = (i / 3) | 0;
    add(pg, plane(0.33, 0.2, picMat(img(p.img))), 0, 0, 0.003);
    add(pg, rbox(0.355, 0.225, 0.004, mat('#fbf6ea', { kind: 'flat' }), 0.001), 0, 0, 0);
    add(pg, ball(0.013, mat(['#d8492a', '#2a44b8', '#d4961c'][i % 3])), 0, 0.09, 0.012);
    put(pg, -0.92 - 0.4 + col * 0.4, 0.66 + 0.13 - row * 0.26, -0.785, 0, 0, ((i * 7) % 5 - 2) * 0.025);
    inkAll(pg, undefined, 0.004); scene.add(pg);
  });
}
// a pile of journals: one issue per paper, newest on top; the whole pile is one object
{
  const covers = { 'Evolution': '#1f5f8b', 'Am. Nat.': '#8c2f2f', 'American Naturalist': '#8c2f2f', 'Nature Communications': '#f1efe8', 'Proc. R. Soc. B': '#2f5d50', 'J. Evol. Biol.': '#e0b84a', 'Evolution Letters': '#5b3c88', 'Ecol. Evol.': '#2f8f6d', 'Scientific Reports': '#e8e6df', 'Front. Ecol. Evol.': '#c94f2a', 'Evol. Ecol.': '#3d4f9c', 'In press': '#f5ebd2' };
  const palette = ['#1f5f8b', '#8c2f2f', '#2f5d50', '#5b3c88', '#c94f2a', '#3d4f9c', '#2f8f6d', '#e0b84a'];
  const pile = new THREE.Group();
  D.papers.forEach((p, i) => {
    const g = new THREE.Group(), bg = covers[p.j] || palette[i % palette.length];
    const light = new THREE.Color(bg).getHSL({}).l > 0.6;
    const cover = canvasTex(256, 340, (x, w, h) => {
      x.fillStyle = bg; x.fillRect(0, 0, w, h); washes(x, w, h, new THREE.Color(bg), 30, 0.06);
      const fg = light ? '#1e1a15' : '#fbf5e6';
      x.fillStyle = fg; x.textAlign = 'left'; x.font = 'bold 30px Georgia';
      let line = '', y = 48;
      for (const wd of p.j.split(' ')) { if (line && x.measureText(line + wd).width > 220) { x.fillText(line, 18, y); y += 32; line = ''; } line += wd + ' '; }
      x.fillText(line, 18, y);
      x.fillRect(18, y + 14, 220, 3);
      x.font = '18px Georgia'; x.fillText(String(p.y), 18, y + 40);
      x.font = 'italic 17px Georgia'; let l2 = '', y2 = h - 110;
      for (const wd of p.t.split(' ')) { if (l2 && x.measureText(l2 + wd).width > 215) { x.fillText(l2, 18, y2); y2 += 21; l2 = ''; if (y2 > h - 14) break; } l2 += wd + ' '; }
      if (y2 <= h - 14) x.fillText(l2, 18, y2);
      grain(x, w, h, 10);
    });
    add(g, rbox(0.19, 0.007, 0.25, mat('#f6f0e2', { kind: 'flat' }), 0.002), 0, 0.0035, 0);
    add(g, plane(0.186, 0.246, picMat(cover)), 0, 0.0075, 0, 0, -Math.PI / 2);
    const j = Math.sin(i * 12.9898) * 43758.5453 % 1; // steady jitter, so the pile looks hand-stacked but the same every visit
    put(g, j * 0.018, i * 0.0072, Math.cos(i * 7.1) * 0.014, j * 0.35); pile.add(g);
  });
  thing(put(pile, -1.0, 0.004, 0.2, 0.25), { obj: 'Journals', line: 'Check out my publications!', opens: 'Research', href: 'research.html', t: 0.003 });
}
// the computer: papers written with AI. Its screen types the titles.
let screenCtx, screenTex;
const typed = { i: 0, c: 0, lines: D.ai && D.ai.length ? D.ai : ['papers written with AI'] };
{
  const g = new THREE.Group(), shell = mat('#e9dfc7'), dark = mat('#4a463f');
  add(g, rbox(0.46, 0.38, 0.4, shell, 0.04), 0, 0.27, -0.02);
  add(g, rbox(0.38, 0.3, 0.06, dark, 0.02), 0, 0.28, 0.17);
  add(g, rbox(0.3, 0.05, 0.26, shell, 0.015), 0, 0.045, -0.02);
  add(g, rbox(0.14, 0.04, 0.03, shell, 0.01), 0.13, 0.11, 0.18);
  add(g, ball(0.008, mat('#7ccf6b', { extra: { emissive: '#3c8f2d' } })), 0.16, 0.115, 0.197);
  const c = document.createElement('canvas'); c.width = 384; c.height = 288; screenCtx = c.getContext('2d');
  screenTex = new THREE.CanvasTexture(c); screenTex.colorSpace = THREE.SRGBColorSpace;
  add(g, plane(0.33, 0.25, new THREE.MeshBasicMaterial({ map: screenTex })), 0, 0.28, 0.201);
  // keyboard and mouse
  add(g, rbox(0.46, 0.028, 0.16, shell, 0.01), 0, 0.014, 0.36, 0.06);
  const keys = canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#e9dfc7'; x.fillRect(0, 0, w, h); x.fillStyle = '#cdbf9c'; for (let r = 0; r < 4; r++) for (let k = 0; k < 13; k++) x.fillRect(8 + k * 18.6 + (r % 2) * 5, 6 + r * 20, 15, 16); x.fillRect(60, 86, 130, 8); });
  add(g, plane(0.43, 0.14, picMat(keys)), 0, 0.0285, 0.36, 0.06, -Math.PI / 2);
  const mouse = add(g, ball(0.03, shell, 14), 0.3, 0.012, 0.37); mouse.scale.set(0.8, 0.45, 1.2);
  thing(put(g, 0.02, 0, -0.42), { obj: 'A computer', line: 'What happens when you let AI loose to explore theoretical problems? Papers produced (almost) entirely by AI. Maybe they’re important? Maybe they’re not?', opens: 'From AI, with love', href: 'ai-papers.html' });
}
let lampOn = true;
const wrap = (x, text, maxW) => { const out = []; let line = ''; for (const w of text.split(' ')) { if (line && x.measureText(line + w).width > maxW) { out.push(line.trim()); line = ''; } line += w + ' '; } out.push(line.trim()); return out; };
const drawScreen = () => {
  const x = screenCtx, w = 384, h = 288;
  x.fillStyle = '#12291f'; x.fillRect(0, 0, w, h);
  const glow = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.7); glow.addColorStop(0, 'rgba(90,180,120,.18)'); glow.addColorStop(1, 'rgba(0,0,0,.35)');
  x.fillStyle = glow; x.fillRect(0, 0, w, h);
  x.fillStyle = '#7fcf95'; x.font = 'bold 24px Courier New'; x.fillText('> written with AI', 18, 40);
  x.font = 'bold 27px Courier New'; x.fillStyle = '#d2f7da';
  const t = typed.lines[typed.i], lines = wrap(x, t, w - 36).slice(0, 6);
  let left = typed.c, lastX = 18, lastY = 84;
  lines.forEach((l, k) => { if (left <= 0) return; const s = l.slice(0, left); left -= l.length + 1; x.fillText(s, 18, 84 + k * 32); lastX = 18 + x.measureText(s).width; lastY = 84 + k * 32; });
  if (((performance.now() / 400) | 0) % 2) x.fillRect(lastX + 3, lastY - 22, 13, 26);
  for (let y = 0; y < h; y += 3) { x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(0, y, w, 1); }
  screenTex.needsUpdate = true;
};
// a puzzle box: four turning tiers, each showing one part (head, body, legs, feet) of a different drawing on each side → the swap game
const tiers = [];
{
  const g = new THREE.Group(), pick = () => D.four[(Math.random() * D.four.length) | 0];
  const W = 0.15, TH = 0.065, wood = mat('#b98a55'), side = i => { const d = pick(), c0 = d.cuts[i], c1 = d.cuts[i + 1], t = img(`corpse/${d.id}${['', '-b', '-c'][(Math.random() * (d.r || 1)) | 0]}.webp`);
    t.repeat.set(1, c1 - c0); t.offset.set(0, 1 - c1); return picMat(t); };
  add(g, rbox(W + 0.03, 0.014, W + 0.03, woodDark, 0.004), 0, 0.007, 0);
  for (let i = 0; i < 4; i++) {
    const k = 3 - i, mats = [side(k), side(k), wood, wood, side(k), side(k)];
    const tier = new THREE.Mesh(new THREE.BoxGeometry(W, TH, W), mats); tier.castShadow = tier.receiveShadow = true;
    tier.position.y = 0.014 + TH / 2 + i * (TH + 0.004); tier.rotation.y = (i % 2 ? 0.12 : -0.08); tier.userData.to = tier.rotation.y;
    g.add(tier); tiers.push(tier);
  }
  add(g, rbox(W + 0.012, 0.012, W + 0.012, woodDark, 0.004), 0, 0.014 + 4 * (TH + 0.004) + 0.004, 0);
  thing(put(g, -0.33, 0, 0.3, 0.25), { obj: 'A puzzle box', line: 'Explore exquisite corpse as a game, using drawings made by me and my wife.', opens: 'Exquisite Corpse', href: 'corpse.html' });
  tiers.box = g;
}
// the gold folding screen → Foundera
{
  const g = new THREE.Group(), gold = mat('#c9993b', { extra: { emissive: '#3a2808' } }), t = img('img/foundera/screen-small.webp');
  const W = 0.15, H = 0.42;
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Group(), pane = plane(W, H, picMat(t)), uv = pane.geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 4);
    add(p, pane, 0, H / 2 + 0.012, 0.0045);
    add(p, rbox(W + 0.012, H + 0.024, 0.008, gold, 0.003), 0, H / 2 + 0.012, 0);
    p.rotation.y = i % 2 ? -0.45 : 0.45; p.position.set(-0.22 + i * W * 0.92, 0, (i % 2) * 0.05); g.add(p);
  }
  thing(put(g, 0.66, 0, -0.5, -0.2), { obj: 'Architecture', line: 'I dropped out of architecture but I still enjoy thinking architecturally. A work-in-progress book that combines architecture, evolutionary biology and post-modernism (inspired by Italo Calvino). Check out its first chapter!', opens: 'Invisible Bodies', href: 'cities.html' });
}
// a handheld console → the games (Wyrmfell, Oxford Aetherology)
{
  const g = new THREE.Group(), shell = mat('#d9cfe8'), dark = mat('#3d3a44'), red = mat('#d8492a');
  add(g, rbox(0.16, 0.026, 0.24, shell, 0.012), 0, 0.013, 0);
  add(g, rbox(0.13, 0.006, 0.1, dark, 0.002), 0, 0.027, -0.05);
  const st = img('prints/aetherology.webp'); st.repeat.set(0.685, 0.825); st.offset.set(0.025, 0.08);
  add(g, plane(0.115, 0.085, new THREE.MeshBasicMaterial({ map: st })), 0, 0.0305, -0.05, 0, -Math.PI / 2);
  add(g, rbox(0.04, 0.008, 0.013, dark, 0.003), -0.035, 0.03, 0.06); add(g, rbox(0.013, 0.008, 0.04, dark, 0.003), -0.035, 0.03, 0.06);
  add(g, cyl(0.011, 0.011, 0.008, red, 14), 0.035, 0.029, 0.05); add(g, cyl(0.011, 0.011, 0.008, red, 14), 0.055, 0.029, 0.072);
  thing(put(g, 0.98, 0, 0.5, 0.35), { obj: 'A games console', line: 'Wyrmfell, an unfinished open-world game I’ve designed with AI, and a monster-catching game set in Oxford.', opens: 'Other projects', href: 'ai-papers.html#projects', t: 0.004 });
}
// a card model of houses → AIrchitect
{
  const g = new THREE.Group(), card = mat('#f8f3e8', { kind: 'flat' }), roof = mat('#c96a4a');
  add(g, rbox(0.44, 0.018, 0.28, mat('#8fae78'), 0.006), 0, 0.009, 0);
  const gable = new THREE.Shape([new THREE.Vector2(-0.062, 0), new THREE.Vector2(0.062, 0), new THREE.Vector2(0, 0.06)]);
  [-0.14, 0, 0.14].forEach((x, i) => {
    const hh = 0.08 + (i % 2) * 0.025; add(g, rbox(0.11, hh, 0.13, card, 0.004), x, 0.018 + hh / 2, (i - 1) * 0.025);
    add(g, shadowy(new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.14, bevelEnabled: false }), roof)), x, 0.018 + hh, (i - 1) * 0.025 - 0.07);
  });
  add(g, ball(0.03, mat('#6d9a5a'), 12), 0.19, 0.05, 0.08);
  // the drafting board the model stands on: a tilted board with a sheet of plans and a T-square
  const board = new THREE.Group();
  add(board, rbox(0.56, 0.02, 0.4, mat('#c9a878'), 0.006), 0, 0, 0);
  add(board, plane(0.48, 0.32, picMat(canvasTex(256, 172, (x, w, h) => { x.fillStyle = '#f2ecdd'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(40,60,110,.55)'; x.lineWidth = 1.2; for (let k = 0; k < 7; k++) x.strokeRect(14 + k * 33, 20 + (k % 3) * 18, 28, 46 + (k % 2) * 20); x.beginPath(); x.moveTo(10, 140); x.lineTo(w - 10, 140); x.stroke(); }))), 0, 0.0105, 0, 0, -Math.PI / 2);
  add(board, rbox(0.04, 0.014, 0.42, mat('#3d3a44'), 0.004), -0.27, 0.016, 0); add(board, rbox(0.5, 0.008, 0.025, mat('#3d3a44'), 0.002), 0, 0.016, 0.06);
  put(board, 0, 0.1, -0.3, 0, 0.35); g.add(board);
  add(g, rbox(0.03, 0.08, 0.03, woodDark, 0.006), -0.24, 0.04, -0.36); add(g, rbox(0.03, 0.08, 0.03, woodDark, 0.006), 0.24, 0.04, -0.36);
  thing(put(g, 0.66, 0, 0.12, -0.2), { obj: 'A drafting board', line: 'AIrchitect, an interface I designed with AI to convert architects’ drawings into fully explorable 3D worlds, with several mechanics that architects will find useful.', opens: 'AIrchitect, under Other projects', href: 'ai-papers.html#airchitect' });
}
// letters, sealed → about and contact
{
  const g = new THREE.Group(), paper = ['#f6eedb', '#efe2c6', '#f9f3e5'];
  for (let i = 0; i < 3; i++) add(g, rbox(0.24, 0.008, 0.15, mat(paper[i], { kind: 'flat' }), 0.002), (i - 1) * 0.014, 0.004 + i * 0.009, (i - 1) * 0.012, (i - 1) * 0.14);
  add(g, cyl(0.022, 0.025, 0.008, mat('#a8261e')), 0.06, 0.031, 0.03);
  add(g, plane(0.13, 0.05, picMat(label([['Krish Sanghvi', 30, true], ['Oxford', 24, true]], { w: 256, h: 100, bg: '#f9f3e5' }))), -0.03, 0.0295, -0.02, 0.14, -Math.PI / 2);
  thing(put(g, 1.42, 0, 0.36, -0.2), { obj: 'Letters', line: 'About me.', opens: 'About', href: 'about.html' });
}
// a mug of tea, steaming (decor)
const steam = [];
{
  const g = new THREE.Group(), blue = mat('#3f6fa8');
  add(g, lathe([[0, 0], [0.045, 0], [0.048, 0.005], [0.05, 0.1], [0.045, 0.1], [0.043, 0.01], [0, 0.01]], blue));
  const tea = add(g, cyl(0.044, 0.044, 0.004, mat('#8a5a2e'), 20), 0, 0.085, 0); tea.userData.noInk = true;
  add(g, shadowy(new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 8, 16, Math.PI), blue)), 0.05, 0.05, 0, 0, 0, -Math.PI / 2);
  inkAll(g, inkShared, 0.004); put(g, 1.55, 0, -0.08); scene.add(g); decor.mug = g;
  const puff = canvasTex(64, 64, (x) => { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); });
  for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false })); s.userData.phase = i / 5; s.visible = !reduce; scene.add(s); steam.push(s); }
}
// a pencil pot (decor)
{
  const g = new THREE.Group();
  add(g, cyl(0.04, 0.036, 0.1, mat('#d4961c')), 0, 0.05, 0);
  ['#2a44b8', '#d8492a', '#17705a', '#f1e3b5'].forEach((c, i) => add(g, cyl(0.006, 0.006, 0.18, mat(c), 6), Math.cos(i * 1.7) * 0.018, 0.13, Math.sin(i * 1.7) * 0.018, 0, Math.cos(i * 1.7) * 0.18, Math.sin(i * 1.7) * 0.18));
  inkAll(g, inkShared, 0.003); put(g, -0.33, 0, -0.12); scene.add(g); decor.pot = g;
}
// the lamp: click to switch it
let lampLight, bulb;
{
  const g = new THREE.Group(), green = mat('#4a7a5f'), brass = mat('#d1a24a', { extra: { emissive: '#2e2108' } });
  add(g, cyl(0.1, 0.11, 0.03, green), 0, 0.015, 0);
  const e = [-Math.sin(0.2) * 0.42, 0.03 + Math.cos(0.2) * 0.42];           // the elbow
  const tip2 = [e[0] + Math.sin(1.1) * 0.32, e[1] + Math.cos(1.1) * 0.32];   // the end of the upper arm
  add(g, cyl(0.012, 0.012, 0.42, brass, 10), e[0] / 2, 0.03 + (e[1] - 0.03) / 2, 0, 0, 0, 0.2);
  add(g, ball(0.02, brass, 10), e[0], e[1], 0);
  add(g, cyl(0.012, 0.012, 0.32, brass, 10), (e[0] + tip2[0]) / 2, (e[1] + tip2[1]) / 2, 0, 0, 0, -1.1);
  const dir = new THREE.Vector2(0.45, -0.89), ang = Math.atan2(-dir.x, dir.y);
  add(g, lathe([[0.018, 0], [0.035, 0.02], [0.11, 0.12], [0.106, 0.126], [0.03, 0.022]], new THREE.MeshToonMaterial({ color: '#ffffff', map: paint('#4a7a5f'), gradientMap: toonRamp, side: THREE.DoubleSide })), tip2[0], tip2[1], 0, 0, 0, ang);
  const bp = [tip2[0] + dir.x * 0.07, tip2[1] + dir.y * 0.07];
  bulb = add(g, ball(0.028, new THREE.MeshBasicMaterial({ color: '#fff1b8' })), bp[0], bp[1], 0); bulb.userData.noInk = true;
  lampLight = new THREE.SpotLight('#ffd58a', 4, 3.2, 0.85, 0.7, 1.3); lampLight.position.set(bp[0], bp[1], 0); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024);
  g.add(lampLight); g.add(lampLight.target); lampLight.target.position.set(bp[0] + 0.5, -0.1, 0.4);
  thing(put(g, -1.6, 0, -0.5, 0.2), { obj: 'A desk lamp', line: 'Switch it off to see Oxford at night.', act: () => lamp(!lampOn) });
}
const lamp = on => {
  lampOn = on; lampLight.intensity = on ? 4 : 0; bulb.material.color.set(on ? '#fff1b8' : '#8c8470');
  hemi.intensity = on ? 1.15 : 0.32; sun.intensity = on ? 1.5 : 0.12;
  scene.background.set(on ? BG.day : BG.night); skyPane.material.map = on ? sky.day : sky.night; skyPane.material.needsUpdate = true;
  clouds.visible = on; document.body.classList.toggle('night', !on); dirty = true; api.onLamp?.(on);
};

/* ───────── camera: framing, parallax and drag ───────── */
let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0, dist = 3.6, px = 0, py = 0, basePitch = 0.22;
// On a phone held upright the whole desk would be tiny, so the camera comes in close and shows one
// part of the desk at a time; you swipe (or use the arrows) to move between the parts.
const STOPS = [{ x: -0.85, y: 1.08, p: 0.06, name: 'The shelf and the pinboard' }, { x: -1.05, y: 0.4, p: 0.3, name: 'Lamp, microscope and journals' },
  { x: 0.05, y: 0.4, p: 0.3, name: 'The computer and the drawings' }, { x: 1.05, y: 0.4, p: 0.3, name: 'Games, houses and letters' }];
// on a phone: zoom runs from close up (0) to the whole desk (1); pinch, or the − and + buttons
let zoom = 0.4, tZoom = 0.4, dNear = 3.4, dFar = 8;
let portrait = false, stop = 2, camX = 0, tCamX = 0, camY = 0.4, tCamY = 0.4, camP = 0.3, tCamP = 0.3;
const pager = document.getElementById('desk-pager');
const setStop = i => {
  stop = Math.max(0, Math.min(STOPS.length - 1, i)); tCamX = STOPS[stop].x; tCamY = STOPS[stop].y; tCamP = STOPS[stop].p; dirty = true;
  if (!pager) return;
  pager.querySelector('[data-step="-1"]').disabled = stop === 0;
  pager.querySelector('[data-step="1"]').disabled = stop === STOPS.length - 1;
  pager.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === stop));
};
const fit = () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tall = camera.aspect < 0.85;
  portrait = tall;
  if (tall) { dNear = Math.min(Math.max(3.4, 0.8 / (halfV * camera.aspect)), 6.4); dFar = Math.min(Math.max(dNear + 1, 1.75 / (halfV * camera.aspect)), 12); dist = dNear + (dFar - dNear) * zoom; }
  else { dist = Math.min(Math.max(3.6, 1.6 / (halfV * camera.aspect)), 6.6); TARGET.y = 0.8; basePitch = 0.22; }
  tCamX = tall ? STOPS[stop].x : 0; if (!tall) { camX = 0; }
  if (pager) pager.hidden = !tall;
  if (tall) setStop(stop);
  camera.updateProjectionMatrix(); dirty = true;
};
const place = () => {
  TARGET.x = camX; if (portrait) { TARGET.y = camY; basePitch = camP; }
  const y = yaw + px * 0.05, p = basePitch + pitch + py * 0.025;
  camera.position.set(TARGET.x + Math.sin(y) * Math.cos(p) * dist, TARGET.y + Math.sin(p) * dist, TARGET.z + Math.cos(y) * Math.cos(p) * dist);
  camera.lookAt(TARGET);
};
const el = renderer.domElement; el.style.touchAction = 'none'; el.style.cursor = 'grab';
let drag = null, moved = 0;
const fingers = new Map(); let pinch = null;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
// height on the wall ↔ how steeply the camera looks down: level at the shelf, tilted at the desk
const pitchAt = y => THREE.MathUtils.lerp(0.3, 0.06, THREE.MathUtils.clamp((y - 0.4) / 0.68, 0, 1));
el.addEventListener('pointerdown', e => {
  document.body.classList.add('touched'); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (portrait && fingers.size === 2) { pinch = { d: spread(), z: tZoom }; drag = null; moved = 99; return; }
  drag = { x: e.clientX, y: e.clientY, yaw: tYaw, pitch: tPitch, camX: tCamX, camY: tCamY }; moved = 0; el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', e => {
  const r = el.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width) * 2 - 1; py = ((e.clientY - r.top) / r.height) * 2 - 1;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && fingers.size === 2) { tZoom = THREE.MathUtils.clamp(pinch.z + (pinch.d - spread()) / r.width * 1.6, 0, 1); px = py = 0; dirty = true; return; }
  if (drag && portrait) { // slide the view across the desk and up and down the wall
    const dx = (e.clientX - drag.x) * api.flip, dy = e.clientY - drag.y; moved = Math.max(moved, Math.hypot(dx, dy));
    const perPx = (1.5 + 2.2 * zoom) / r.width, reach = 1 - zoom * 0.6;
    tCamX = THREE.MathUtils.clamp(drag.camX - dx * perPx, -1.3 * reach, (STOPS[STOPS.length - 1].x + 0.25) * reach);
    tCamY = THREE.MathUtils.clamp(drag.camY + dy * perPx, 0.3, 1.15); tCamP = pitchAt(tCamY);
    px = py = 0;
  } else if (drag) {
    const dx = (e.clientX - drag.x) * api.flip, dy = e.clientY - drag.y; moved = Math.max(moved, Math.hypot(dx, dy));
    const lim = camera.aspect < 1 ? 0.6 : 0.42;
    tYaw = THREE.MathUtils.clamp(drag.yaw - dx * 0.004, -lim, lim); tPitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.003, -0.16, 0.3);
  }
  dirty = true; hover(e);
});
el.addEventListener('pointerup', e => {
  fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null;
  const was = drag; drag = null;
  if (portrait && moved >= 6) { // stay where it was left; the dots follow the nearest part of the desk
    let k = 0; STOPS.forEach((s, j) => { if (Math.abs(s.x - tCamX) < Math.abs(STOPS[k].x - tCamX)) k = j; });
    stop = k; pager?.querySelectorAll('.dots i').forEach((d, j) => d.classList.toggle('on', j === k));
    pager.querySelector('[data-step="-1"]').disabled = k === 0; pager.querySelector('[data-step="1"]').disabled = k === STOPS.length - 1;
    return;
  }
  if (swallow) { swallow = false; return; }
  if (was && moved < 6) pick(e);
});
el.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); pinch = null; drag = null; });
el.addEventListener('wheel', e => { if (!portrait) return; e.preventDefault(); tZoom = THREE.MathUtils.clamp(tZoom + e.deltaY * 0.001, 0, 1); dirty = true; }, { passive: false });
pager?.addEventListener('click', e => { const z = e.target.closest('[data-zoom]'); if (z) { tZoom = THREE.MathUtils.clamp(tZoom + +z.dataset.zoom * 0.25, 0, 1); dirty = true; return; } const b = e.target.closest('[data-step]'); if (b) { setHot(null); setStop(stop + +b.dataset.step); } });
el.addEventListener('pointerleave', () => { if (!touchy) setHot(null); });

/* ───────── hover: the thing lifts, its ink turns red, and a label says what it is and what it opens ───────── */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let hot = null, pinned = null; // the fly moves, so its label is pinned by a click instead of following the pointer
const hit = e => {
  const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ndc.x *= api.flip; ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(things, true).find(x => x.object.userData.owner);
  return h ? h.object.userData.owner : null;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const setHot = g => {
  if (hot === g) return;
  if (hot) hot.userData.ink.color.set(INK);
  hot = g; el.style.cursor = g && (g.userData.info.href || g.userData.info.act || g === fly) ? 'pointer' : g ? 'default' : 'grab'; dirty = true;
  if (!g) { tip.hidden = true; return; }
  g.userData.ink.color.set(HOT);
  const i = g.userData.info; tip.hidden = false;
  tip.innerHTML = `${i.named ? `<b>${esc(i.obj)}</b>` : ''}${i.line ? `<span>${esc(i.line)}</span>` : ''}${i.facts ? `<ul>${i.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}${i.href ? `<a href="${i.href}">Opens: ${esc(i.opens)} →</a>` : i.act ? `<em>Click or tap to switch it ${lampOn ? 'off' : 'on'}</em>` : ''}`;
  if (pinned === g) tip.insertAdjacentHTML('beforeend', '<em>Click anywhere to close</em>');
  if (touchy) tip.insertAdjacentHTML('afterbegin', '<button type="button" class="desk-x" data-close-tip aria-label="Close">×</button>');
};
const placeTip = e => {
  const r = stage.getBoundingClientRect(), tw = tip.offsetWidth || 280, th = tip.offsetHeight || 140;
  let x = e.clientX - r.left + 18, y = e.clientY - r.top + 18;
  if (x + tw > r.width - 10) x = e.clientX - r.left - tw - 18;
  if (y + th > r.height - 10) y = e.clientY - r.top - th - 18;
  tip.style.left = Math.max(10, x) + 'px'; tip.style.top = Math.max(70, y) + 'px';
};
const hover = e => {
  if (drag && moved > 6) return;
  if (touchy && e.pointerType !== 'mouse') return;
  if (pinned) return;
  const g = hit(e); if (g) api.onPoint?.(g);
  if (g === fly) { setHot(null); el.style.cursor = 'pointer'; return; }
  setHot(g); if (g) placeTip(e);
};
const touchy = matchMedia('(hover: none)').matches;
const pick = e => {
  const g = hit(e); if (g) api.onPoint?.(g);
  if (pinned) { pinned = null; setHot(null); if (g === fly || !g) return; }
  if (g === fly) { pinned = fly; setHot(fly); placeTip(e); return; }
  if (!g) { setHot(null); return; }
  const i = g.userData.info;
  if (i.act) { i.act(); setHot(null); setHot(g); placeTip(e); return; }
  if ((touchy || e.pointerType === 'touch') && hot !== g) { setHot(g); placeTip(e); return; } // first tap shows the label, the second opens
  if (!i.href) { setHot(g); placeTip(e); return; }
  location.href = i.href;
};

/* ───────── the loop ───────── */
// what desk-fold.js needs to fold the page this desk is drawn on
const api = D.api = { renderer, scene, camera, stage, things, decor, lamp, reduce, toonRamp, fly, pinboard: things.find(g => g.userData.info.obj === 'A pinboard'),
  lampOn: () => lampOn, flip: 1, wake: () => { dirty = true; }, calm: () => { pinned = null; setHot(null); }, draw: () => { place(); renderer.render(scene, camera); }, portrait: () => portrait };

let last = performance.now(), tType = 0, raf = 0;
const tick = now => {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (portrait && Math.abs(tZoom - zoom) > 1e-4) { zoom += (tZoom - zoom) * 0.18; dist = dNear + (dFar - dNear) * zoom; dirty = true; }
  if (Math.abs(tCamX - camX) > 1e-4) { camX += (tCamX - camX) * (drag ? 0.35 : 0.14); dirty = true; }
  if (Math.abs(tCamY - camY) > 1e-4 || Math.abs(tCamP - camP) > 1e-4) { camY += (tCamY - camY) * 0.14; camP += (tCamP - camP) * 0.14; dirty = true; }
  if (Math.abs(tYaw - yaw) > 1e-4 || Math.abs(tPitch - pitch) > 1e-4) { yaw += (tYaw - yaw) * 0.12; pitch += (tPitch - pitch) * 0.12; dirty = true; }
  for (const g of things) {
    if (g === fly || g.userData.info.still) continue;
    const want = g.userData.baseY + (g === hot ? 0.022 : 0);
    if (Math.abs(g.position.y - want) > 1e-4) { g.position.y += (want - g.position.y) * 0.25; dirty = true; }
  }
  if (!reduce) {
    const t = now / 1000;
    const fx = 0.9 + Math.sin(t * 0.5) * 0.3, fz = -0.55 + Math.sin(t * 0.9) * 0.08, fy = 1.45 + Math.sin(t * 1.6) * 0.08; // up in front of the window, against the sky, so nothing else is under it
    fly.position.set(fx, fy + (fly === hot ? 0.02 : 0), fz);
    fly.lookAt(fx + Math.cos(t * 0.5) * 0.2, fy, fz + Math.cos(t * 0.9) * 0.1);
    wings.forEach(([w, s]) => { w.rotation.z = s * (0.4 + Math.sin(t * 60) * 0.5); });
    clouds.material.map.offset.x = (t * 0.006) % 1;
    steam.forEach(s => { const p = (t * 0.25 + s.userData.phase) % 1; s.position.set(decor.mug.position.x + Math.sin(p * 9 + s.userData.phase * 6) * 0.015, 0.12 + p * 0.22, decor.mug.position.z); s.scale.setScalar(0.04 + p * 0.07); s.material.opacity = 0.55 * Math.sin(p * Math.PI); });
    tType += dt;
    if (tType > 0.05) {
      tType = 0; typed.c++;
      if (typed.c > typed.lines[typed.i].length + 40) { typed.i = (typed.i + 1) % typed.lines.length; typed.c = 0; }
    }
    drawScreen();
    // the puzzle box turns one tier at a time, faster while you point at it
    if (t > (tiers.next || 0)) { const k = (Math.random() * 4) | 0; tiers[k].userData.to += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2; tiers.next = t + (hot === tiers.box ? 0.7 : 3.2); }
    tiers.forEach(tr => { tr.rotation.y += (tr.userData.to - tr.rotation.y) * 0.08; });
    dirty = true;
  }
  if (api.play) api.play(now); // the page itself is being folded or crumpled (desk-fold.js)
  else if (dirty) { place(); renderer.render(scene, camera); dirty = false; api.after?.(); }
  if (!document.hidden) raf = requestAnimationFrame(tick);
};
// a frame asked for just before the tab was hidden still runs when it comes back, so drop it first (else each return adds a loop)
document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } });
new ResizeObserver(fit).observe(stage);
if (reduce) typed.c = 999;
drawScreen(); fit(); place(); raf = requestAnimationFrame(tick);
document.body.classList.add('ready');

// the index panel lists everything on the desk, for keyboards and screen readers
document.getElementById('lamp-btn')?.addEventListener('click', () => lamp(!lampOn));
const ib = document.getElementById('desk-index-btn'), ix = document.getElementById('desk-index');
const showIndex = open => { ix.hidden = !open; ib.setAttribute('aria-expanded', open); ib.textContent = open ? 'Close' : 'Index'; if (open) { setHot(null); pinned = null; } };
ib?.addEventListener('click', e => { e.stopPropagation(); showIndex(ix.hidden); });
document.getElementById('desk-index-x')?.addEventListener('click', () => { showIndex(false); ib.focus(); });
// a tap or click anywhere outside the index closes it
// (that click only closes it: it doesn't also open whatever is underneath)
let swallow = false;
document.addEventListener('pointerdown', e => { if (ix && !ix.hidden && !ix.contains(e.target) && e.target !== ib) { showIndex(false); swallow = e.target === el; } }, true);
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (ix && !ix.hidden) { showIndex(false); ib.focus(); } else if (!tip.hidden) { pinned = null; setHot(null); } });

// on a phone the label card has its own × to close it
tip.addEventListener('click', e => { if (e.target.closest('[data-close-tip]')) { pinned = null; setHot(null); } });
