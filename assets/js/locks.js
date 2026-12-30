// Small challenges in front of the zips on "From AI, with love". Each is about the thing being
// downloaded, takes well under a minute, and can be skipped. Without JavaScript the buttons are plain links.
{
  const CHESS = [["6rk/6pp/8/4N3/8/8/6PP/6K1",{"e5f7":"#","e5d7":"","e5g6":"hxg6","e5c6":"","e5g4":"","e5c4":"","e5f3":"","e5d3":"","g1f2":"","g1h1":"","g1f1":"","h2h3":"","g2g3":"","h2h4":"","g2g4":""}],["7k/R7/5N2/8/8/2b5/6PP/6K1",{"a7a8":"Kg7","a7h7":"#","a7g7":"","a7f7":"","a7e7":"","a7d7":"","a7c7":"","a7b7":"","a7a6":"","a7a5":"","a7a4":"","a7a3":"","a7a2":"","a7a1":"","f6g8":"","f6e8":"","f6h7":"","f6d7":"","f6h5":"","f6d5":"","f6g4":"","f6e4":"","g1f2":"","g1h1":"","g1f1":"","h2h3":"","g2g3":"","h2h4":"","g2g4":""}],["5rk1/5p1p/5BpQ/8/8/1q6/6PP/6K1",{"h6f8":"Kxf8","h6h7":"Kxh7","h6g7":"#","h6g6":"fxg6","h6h5":"","h6g5":"","h6h4":"","h6f4":"","h6h3":"","h6e3":"","h6d2":"","h6c1":"","f6h8":"","f6d8":"","f6g7":"","f6e7":"","f6g5":"","f6e5":"","f6h4":"","f6d4":"","f6c3":"","f6b2":"","f6a1":"","g1f2":"","g1h1":"","g1f1":"","h2h3":"","g2g3":"","h2h4":"","g2g4":""}],["3rkr2/8/8/3Q4/8/8/5PPP/6K1",{"d5g8":"","d5d8":"Kxd8","d5a8":"","d5f7":"Kxf7","d5d7":"Kxd7","d5b7":"","d5e6":"#","d5d6":"","d5c6":"Ke7","d5h5":"Kd7","d5g5":"","d5f5":"","d5e5":"Kd7","d5c5":"","d5b5":"Ke7","d5a5":"","d5e4":"Kd7","d5d4":"","d5c4":"","d5f3":"","d5d3":"","d5b3":"","d5d2":"","d5a2":"","d5d1":"","g1h1":"","g1f1":"","h2h3":"","g2g3":"","f2f3":"","h2h4":"","g2g4":"","f2f4":""}],["r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",{"h5h7":"","h5f7":"#","h5h6":"","h5g6":"","h5g5":"","h5f5":"","h5e5":"Nxe5","h5h4":"","h5g4":"","h5h3":"","h5f3":"","h5e2":"","h5d1":"","c4f7":"Ke7","c4e6":"","c4a6":"","c4d5":"","c4b5":"","c4d3":"","c4b3":"","c4e2":"","c4f1":"","g1h3":"","g1f3":"","g1e2":"","e1e2":"","e1f1":"","e1d1":"","b1c3":"","b1a3":"","h2h3":"","g2g3":"","f2f3":"","d2d3":"","c2c3":"","b2b3":"","a2a3":"","h2h4":"","g2g4":"","f2f4":"","d2d4":"","b2b4":"","a2a4":""}]];

  const box = document.getElementById('lockbox');
  const el = (tag, at = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(at)) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : k === 'html' ? n.innerHTML = v : n.setAttribute(k, v); n.append(...kids); return n; };
  const pick = a => a[Math.random() * a.length | 0], rnd = (a, b) => a + Math.random() * (b - a);
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, still ? Math.min(ms, 250) : ms));
  const slider = (label, min, max, step, value, on) => { const i = el('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: () => on(+i.value) }); return el('label', { class: 'lk-slide' }, i); };
  const svg = (w, h, html, cls = '') => el('div', { class: 'lk-pic ' + cls, html: `<svg viewBox="0 0 ${w} ${h}" role="img">${html}</svg>` });
  const arrow = (x, y, u, v, col, w = 4) => { const a = Math.atan2(v, u), h = 11; return `<path d="M${x} ${y}L${x + u} ${y + v}M${x + u - h * Math.cos(a - 0.45)} ${y + v - h * Math.sin(a - 0.45)}L${x + u} ${y + v}L${x + u - h * Math.cos(a + 0.45)} ${y + v - h * Math.sin(a + 0.45)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; };

  // ask is only read out by screen readers: visitors work the game out for themselves. show is the few words a game makes no sense without.
  // Each game gets (stage, win, say). It draws into stage, talks through say(), and calls win(line) when it is solved.
  const GAMES = {
    /* one move to mate; every legal move and the king's reply were worked out beforehand */
    chess: { ask: 'White to play, and mate in one.', play(stage, win, say) {
      const [fen, moves] = pick(CHESS), P = {
        p: '<circle cx="22" cy="14" r="6.500"/><path d="M17 20h10l-2 3q1 7 6 11H13q5-4 6-11z"/>', r: '<path d="M12 9h5v4h3V9h5v4h3V9h5v9l-4 3 1 12H15l1-12-4-3z"/>',
        n: '<path d="M14 34q0-9 9-14l-8 3-4-3 7-9 3-5 3 4q9 2 9 24z"/>', b: '<circle cx="22" cy="7" r="2.800"/><path d="M22 10q9 8 6 16l-2 3 3 5H15l3-5-2-3q-3-8 6-16z"/>',
        q: '<path d="M9 12l6 8 1-12 6 11 6-11 1 12 6-8-4 18 1 4H12l1-4z"/>', k: '<path d="M20.500 4h3v4h4v3h-4v4q11-2 9 8-1 5-3 7l1 4H13.500l1-4q-2-2-3-7-2-10 9-8v-4h-4V8h4z"/>' };
      const at = {}; fen.split('/').forEach((row, r) => { let f = 0; for (const c of row) +c ? f += +c : at['abcdefgh'[f++] + (8 - r)] = c; });
      const NAME = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }; let from = null, over = false;
      const board = el('div', { class: 'lk-chess' }); stage.append(board);
      const draw = () => { board.replaceChildren(...[...Array(64).keys()].map(i => {
        const s = 'abcdefgh'[i % 8] + (8 - (i >> 3)), c = at[s], white = c && c < 'a', b = el('button', { type: 'button', 'data-s': s, 'aria-label': s + (c ? `, ${white ? 'white' : 'black'} ${NAME[c.toLowerCase()]}` : ''), class: [((i >> 3) + i) % 2 ? 'dk' : '', s === from ? 'from' : '', from && moves[from + s] != null ? 'can' : ''].join(' '), onclick: () => tap(s) });
        if (c) b.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true"><g fill="${white ? '#fffdf6' : '#2a2622'}" stroke="${white ? '#2a2622' : '#efe6d2'}" stroke-width="1.6" stroke-linejoin="round">${P[c.toLowerCase()]}<path d="M11 34h22v4H11z"/></g></svg>`; return b; })); };
      const tap = async s => {
        if (over) return; const c = at[s]; if (c && c < 'a') { from = s; draw(); board.querySelector(`[data-s=${s}]`).focus(); return; } if (!from) return;
        const r = moves[from + s]; if (r == null) { say('That piece can’t go there.'); return; }
        const was = [from, at[from], at[s]], to = s; at[to] = at[from]; delete at[from]; from = null; draw();
        if (r === '#') { over = true; win('Checkmate.'); return; }
        over = true; say(r ? `Check, but not mate: Black plays ${r}.` : 'Black isn’t worried.'); await wait(1300);
        [at[was[0]], at[to]] = [was[1], was[2]]; if (!was[2]) delete at[to]; over = false; draw();
      }; draw(); } },

    /* a cut-down fight: read what the other one is about to do, wear it down, then the seal */
    aetherology: { ask: 'A stray Foliowl looks up. Wear it down, then offer it an ink seal.', play(stage, win, say) {
      let me = 60, foe = 100, turn = 0, busy = false; const PLAN = [['Page flick', 9], ['Plot twist', 27], ['Page flick', 9], ['Plot twist', 27]];
      const scene = el('div', { class: 'lk-fight' }), acts = el('div', { class: 'lk-acts' }); stage.append(scene, acts);
      const bar = (n, v, m) => `<b>${n}</b><i><s style="width:${v / m * 100}%" class="${v / m <= 0.22 ? 'low' : ''}"></s></i>`;
      const draw = (hit = '') => { const [n, d] = PLAN[turn % 4]; scene.innerHTML = `<div class="hp a">${bar('Foliowl', foe, 100)}<em class="${d > 20 ? 'big' : ''}">Next: ${n}</em></div><img class="a ${hit === 'foe' ? 'hit' : ''}" src="img/locks/foliowl.webp" alt="Foliowl, an owl butterfly"><img class="b ${hit === 'me' ? 'hit' : ''}" src="img/locks/cytiny.webp" alt="Cytiny, a cell dividing in two"><div class="hp b">${bar('Cytiny', me, 60)}<em>${me} / 60</em></div>`; };
      const start = t => { me = 60; foe = 100; turn = 0; draw(); say(t || ''); };
      const act = async k => {
        if (busy) return; busy = true; const [n, d] = PLAN[turn % 4]; let t;
        if (k === 'seal') { if (foe <= 22) { win('Foliowl accepts the letter, and joins you.'); return; } t = 'It reads the letter and hands it back. It isn’t tired enough.'; }
        if (k === 'hit') { foe -= 33; t = 'Cell division lands.'; } if (k === 'tap') { foe = Math.max(1, foe - 14); t = 'A gentle tap with the quill.'; } if (k === 'brace') { if (d > 20) foe -= 18; t = d > 20 ? 'Braced. Cytiny pushes back.' : 'Braced, though it wasn’t much of a hit.'; }
        draw(k === 'seal' || k === 'brace' && d < 20 ? '' : 'foe'); say(t); await wait(750);
        if (foe <= 0) { busy = false; start('Too hard: it has flown off. Another one lands.'); return; }
        me -= k === 'brace' ? 4 : d; turn++; draw('me'); say(`Foliowl uses ${n}.`); await wait(650);
        if (me <= 0) { busy = false; start('Cytiny is worn out. Have some tea and try again.'); return; }
        say(foe <= 22 ? 'It’s tired.' : 'Your move.'); busy = false;
      };
      for (const [k, n, s, c] of [['hit', 'Cell division', 'Strong', '#3f7a45'], ['tap', 'Quill tap', 'Gentle', '#56627a'], ['brace', 'Brace', 'Take less, push back', '#33619d'], ['seal', 'Ink seal', 'Works when it’s tired', '#9b6420']]) acts.append(el('button', { type: 'button', style: `--c:${c}`, 'data-k': k, onclick: () => act(k), 'aria-label': `${n}: ${s.toLowerCase()}`, html: n }));
      start(); } },

    /* put the lifted-apart house back together, from the ground up */
    airchitect: { ask: 'The house has been lifted apart. Tap the pieces in the order you would build them.', play(stage, win, say) {
      const iso = (x, y, z) => [150 + (x - y) * 0.87, 172 + (x + y) * 0.42 - z], poly = (pts, f) => `<path d="M${pts.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}z" fill="${f}" stroke="#2a2622" stroke-width="1.4" stroke-linejoin="round"/>`;
      const slab = (z, h, s, [top, l, r]) => poly([iso(-s, s, z), iso(s, s, z), iso(s, s, z + h), iso(-s, s, z + h)], l) + poly([iso(s, -s, z), iso(s, s, z), iso(s, s, z + h), iso(s, -s, z + h)], r) + poly([iso(-s, -s, z + h), iso(s, -s, z + h), iso(s, s, z + h), iso(-s, s, z + h)], top);
      const hole = (side, a, b, z, h, c = '#6f8fa3') => poly(side ? [iso(52, a, z), iso(52, b, z), iso(52, b, z + h), iso(52, a, z + h)] : [iso(a, 52, z), iso(b, 52, z), iso(b, 52, z + h), iso(a, 52, z + h)], c);
      const brick = ['#e9dfca', '#b9694a', '#9c5439'], wall = ['#e9dfca', '#efe5d0', '#d5c6a8'];
      const PIECES = [['Foundations', z => slab(z, 9, 62, ['#c9c4b8', '#a8a296', '#8f897d'])], ['Ground floor', z => slab(z, 40, 52, brick) + hole(0, -38, -14, z + 14, 17) + hole(0, 8, 24, z, 30, '#39584a') + hole(1, -32, 28, z + 12, 20)], ['First floor', z => slab(z, 36, 52, wall) + hole(0, -38, -14, z + 11, 16) + hole(0, 8, 32, z + 11, 16) + hole(1, -30, -8, z + 11, 16) + hole(1, 8, 30, z + 11, 16)],
        ['Roof', z => poly([iso(58, -58, z), iso(58, 58, z), iso(58, 0, z + 44)], '#efe5d0') + poly([iso(-58, 58, z), iso(58, 58, z), iso(58, 0, z + 44), iso(-58, 0, z + 44)], '#6d5648')]], Z = [0, 9, 49, 85];
      const pic = svg(300, 250, ''), row = el('div', { class: 'lk-row' }); let n = 0; stage.append(pic, row);
      const draw = lift => { pic.firstChild.innerHTML = `<ellipse cx="150" cy="176" rx="122" ry="56" fill="#b9c4a0"/>` + PIECES.slice(0, n).map(([, f], i) => `<g class="${i === n - 1 && lift ? 'lk-drop' : ''}">${f(Z[i])}</g>`).join(''); };
      const WHY = ['There is nothing to stand it on yet.', 'It needs walls under it first.', 'It needs walls under it first.'];
      row.append(...mix([0, 1, 2, 3]).map(i => el('button', { type: 'button', class: 'lk-piece', 'data-k': i, onclick: e => { if (i !== n) { say(n ? WHY[Math.min(n, 2)] : WHY[0]); return; } e.currentTarget.disabled = true; n++; draw(true); n === 4 ? win('It stands up.') : say(['', 'Good, solid ground.', 'Walls up.', 'Nearly a house.'][n]); }, html: `<svg viewBox="80 110 140 130" aria-hidden="true">${PIECES[i][1](i === 3 ? -10 : -20)}</svg>${PIECES[i][0]}` }))); draw(); } },

    /* a carved door with three rings */
    wyrmfell: { show: '“The moon over the mountain, the mountain over the sea.”', ask: 'A barrow door with three rings. A verse is cut above it: “The moon over the mountain, the mountain over the sea.”', play(stage, win, say) {
      const G = { Moon: 'M3-10A10 10 0 1 0 10 3 8 8 0 0 1 3-10z', Mountain: 'M-10 8L-3-7 1 0 4-5 10 8z', Sea: 'M-10-4q3-5 7 0t7 0 6-2M-10 5q3-5 7 0t7 0 6-2', Sun: 'M0-10V-7M0 10V7M-10 0H-7M10 0H7M-7-7l2 2M7 7l-2-2M7-7l-2 2M-7 7l2-2M4.500 0A4.500 4.500 0 1 1-4.500 0 4.500 4.500 0 1 1 4.500 0z' }, N = Object.keys(G);
      const rings = [[104, 'Outer'], [72, 'Middle'], [40, 'Inner']], want = ['Moon', 'Mountain', 'Sea'], lay = rings.map(() => mix(N)), at = lay.map((l, i) => { let k; do k = Math.random() * 4 | 0; while (l[k] === want[i]); return k; }), spin = at.map(k => -k * 90);
      const pic = svg(260, 250, `<circle cx="130" cy="130" r="122" fill="#6f6a62"/>${rings.map(([r], i) => `<g class="lk-ring" data-r="${i}"><circle cx="130" cy="130" r="${r + 14}" fill="${['#8b857a', '#9a9387', '#a9a295'][i]}" stroke="#2a2622" stroke-width="1.6"/>${lay[i].map((g, k) => `<g transform="rotate(${k * 90} 130 130) translate(130 ${130 - r})"><path d="${G[g]}" fill="${g === 'Moon' || g === 'Mountain' ? '#2a2622' : 'none'}" stroke="#2a2622" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('')}</g>`).join('')}<circle cx="130" cy="130" r="22" fill="#5d5850" stroke="#2a2622" stroke-width="1.6"/><path d="M119 2h22l-11 13z" fill="#cf4a2c" stroke="#2a2622" stroke-width="1.4"/>`), row = el('div', { class: 'lk-row' });
      const name = i => lay[i][((at[i] % 4) + 4) % 4], turn = () => { rings.forEach((_, i) => { pic.querySelector(`[data-r="${i}"]`).style.transform = `rotate(${spin[i]}deg)`; }); [...row.children].forEach((b, i) => { b.setAttribute('aria-label', `Turn the ${rings[i][1].toLowerCase()} ring. Now: ${name(i)}`); }); };
      const go = i => { at[i]++; spin[i] -= 90; turn(); if (want.every((w, k) => name(k) === w)) win('Stone grinds on stone, and the door swings in.'); else say(`${rings[i][1]} ring: ${name(i).toLowerCase()}.`); };
      row.append(...rings.map(([, n], i) => el('button', { type: 'button', class: 'btn', onclick: () => go(i) }, `Turn ${n.toLowerCase()}`))); stage.append(pic, row); pic.addEventListener('click', e => { const g = e.target.closest('[data-r]'); if (g) go(+g.dataset.r); }); turn(); } },

    /* natural selection, with the visitor as the bird */
    'endless-forms': { ask: 'You are a hungry bird. Eat four moths, three times over.', play(stage, win, say) {
      const sooty = Math.random() < 0.5, pic = el('div', { class: 'lk-bark ' + (sooty ? 'sooty' : 'clean') }); let pop = [24, 32, 40, 48, 58, 68, 78, 88].map(v => v + rnd(-4, 4)), gen = 1, ate = 0; stage.append(pic); const first = pop.reduce((a, b) => a + b) / 8;
      const lay = () => { const spots = mix([...Array(8).keys()]); pic.replaceChildren(...pop.map((v, i) => { const s = spots[i]; return el('button', { type: 'button', 'aria-label': v > 64 ? 'A pale moth' : v > 44 ? 'A middling moth' : 'A dark moth', style: `left:${3 + s % 4 * 24 + rnd(0, 4)}%;top:${10 + (s >> 2) * 44 + rnd(0, 12)}%;transform:rotate(${rnd(-50, 80)}deg)`, html: `<img src="img/locks/moth.webp" alt="" style="filter:brightness(${(v / 90).toFixed(2)})">`, onclick: e => eat(e.currentTarget, i) }); })); };
      const eat = async (b, i) => { if (ate >= 4 || b.disabled) return; b.disabled = true; b.classList.add('gone'); pop[i] = null; if (++ate < 4) { say(`Generation ${gen}`); return; }
        const left = pop.filter(v => v != null); say('The four you missed each leave two young.'); await wait(1300); pop = left.flatMap(v => [v, v]).map(v => Math.max(20, Math.min(92, v + rnd(-6, 6)))); ate = 0;
        if (++gen > 3) { lay(); pic.classList.add('done'); const d = pop.reduce((a, b) => a + b) / 8 - first; win((sooty ? d < -5 : d > 5) ? `The moths have grown ${sooty ? 'darker' : 'paler'}, like the bark. No moth changed: the ones you missed had the young.` : 'The moths look like the ones you missed, because only those had young. That is natural selection.'); return; }
        lay(); say(`Generation ${gen}`); };
      lay(); say('Generation 1'); } },

    /* the journey of a fly sperm, in order */
    transit: { ask: 'Take a sperm from where it’s made to where she stores it.', play(stage, win, say) {
      // his organs on the left, hers on the right, on the plate from the piece itself. at: where a tap counts; way: how the sperm swims there
      const O = [
        { n: 'testis', d: 'It’s made in the testis', at: [[45, 76, 26], [71, 184, 26]], way: [[40, 78], [50, 73]] },
        { n: 'seminal vesicle', d: 'He keeps it in the seminal vesicle', at: [[85, 92, 9], [84, 150, 9]], way: [[63, 73], [80, 87], [92, 102]] },
        { n: 'ejaculatory duct', d: 'Out along the ejaculatory duct', at: [[122, 120, 20], [152, 122, 12], [188, 86, 14], [167, 105, 9]], way: [[99, 114], [120, 118], [145, 130], [156, 122], [161, 100], [175, 87], [188, 86]] },
        { n: 'uterus', d: 'Into her uterus', at: [[250, 92, 24], [285, 90, 20], [228, 92, 12]], way: [[210, 85], [225, 92], [270, 90]] },
        { n: 'seminal receptacle', d: '', at: [[317, 62, 20]], way: [[308, 90], [326, 74], [318, 60]] },
        { n: 'spermatheca', d: '', at: [[341, 150, 14], [361, 132, 14], [328, 116, 9]], way: [[310, 90], [330, 108], [341, 145]] },
        { n: 'accessory gland', at: [[108, 45, 26], [122, 200, 26]], no: 'That gland makes seminal fluid, not sperm.' }, { n: 'ovary', at: [[430, 34, 26], [424, 135, 26], [385, 85, 14]], no: 'That leads to the ovary. The eggs come down to meet the sperm.' }];
      const path = p => 'M' + p.map(q => q.join(' ')).join('L'), swim = '<path d="M0 0q-5-5-10 0t-10 0-9 0" fill="none" stroke="#1f7a55" stroke-width="2" stroke-linecap="round"/><ellipse rx="4.6" ry="2.6" fill="#1f7a55"/>';
      const pic = el('div', { class: 'lk-plate' }, el('img', { src: 'img/locks/tracts.webp', alt: '', draggable: 'false' }), el('div', { class: 'lk-over', html: '<svg viewBox="0 0 465 262" aria-hidden="true"></svg>' })), g = pic.querySelector('svg'); let n = 0, been = [], over = false; stage.append(pic);
      const tap = o => { if (over) return; if (o.no) { say(o.no); return; } const i = Math.min(O.indexOf(o), 4); if (i < n) return; if (i > n) { say(n ? `That’s the ${o.n}. Something comes before it.` : `That’s the ${o.n}. It has to be made first.`); return; }
        const from = been.length ? [been[been.length - 1]] : [], leg = [...from, ...o.way], old = been; been = been.concat(o.way); n++;
        g.innerHTML = (old.length > 1 ? `<path d="${path(old)}" fill="none" stroke="#1f7a55" stroke-width="2.200" stroke-dasharray="1 5.500" stroke-linecap="round"/>` : '') + `<g>${swim}${still ? '' : `<animateMotion dur="1s" fill="freeze" rotate="auto" path="${path(leg)}"/>`}</g>`; if (still) g.lastChild.setAttribute('transform', `translate(${leg[leg.length - 1]})`); g.querySelector('animateMotion')?.beginElement?.();
        if (n === 5) { over = true; win(`She stores it in the ${o.n}, where it waits for an egg. Most sperm never get this far.`); } else say(o.d + '.'); };
      pic.addEventListener('click', e => { if (e.target.closest('button')) return; const r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 465, y = (e.clientY - r.top) / r.height * 262; let best = null, bd = 12; for (const o of O) for (const [a, b, c] of o.at) { const d = Math.hypot(a - x, b - y) - c; if (d < bd) { bd = d; best = o; } } if (best) tap(best); });
      pic.append(...O.map(o => el('button', { type: 'button', 'data-k': o.n, 'aria-label': o.n, style: `left:${(o.at[0][0] - o.at[0][2]) / 4.65}%;top:${(o.at[0][1] - o.at[0][2]) / 2.62}%;width:${o.at[0][2] * 2 / 4.65}%;height:${o.at[0][2] * 2 / 2.62}%`, onclick: () => tap(o) }))); } },

    /* Galileo */
    gedanken: { show: 'Which lands first?', ask: 'A cannonball and a musket ball leave the tower at the same moment. Forget about the air. Which lands first?', play(stage, win, say) {
      const pic = svg(300, 210, `<path d="M0 196H300" stroke="#2a2622" stroke-width="2"/><g fill="#efe5d0" stroke="#2a2622" stroke-width="1.500"><path d="M92 196l8-160h46l8 160z"/><path d="M94 36h58v-9H94z"/></g><g fill="none" stroke="#2a2622" stroke-width="1.300">${[62, 92, 122, 152].map(y => `<path d="M${98 - (y - 36) * 0.03} ${y}H${149 + (y - 36) * 0.04}M108 ${y}v-14a6 6 0 0 1 12 0v14M127 ${y}v-14a6 6 0 0 1 12 0v14"/>`).join('')}</g><circle class="lk-ball" cx="182" cy="30" r="13" fill="#3a3632"/><circle class="lk-ball" cx="216" cy="38" r="5" fill="#6d665c"/>`), row = el('div', { class: 'lk-row' }); let busy = false; stage.append(pic, row);
      const go = async k => { if (busy) return; busy = true; const c = pic.querySelectorAll('circle'), t0 = performance.now(), T = still ? 1 : 900; await new Promise(r => { const f = t => { const u = Math.min(1, Math.max(0, (t - t0) / T)), d = 153 * u * u; c[0].setAttribute('cy', 30 + d); c[1].setAttribute('cy', 38 + d); u < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
        if (k === 'same') { win('Together. A heavier ball is pulled harder, but it is harder to move by just as much.'); return; } say('Watch again.'); await wait(1500); c[0].setAttribute('cy', 30); c[1].setAttribute('cy', 38); busy = false; };
      row.append(...[['big', 'The cannonball'], ['small', 'The musket ball'], ['same', 'Both together']].map(([k, t]) => el('button', { type: 'button', class: 'btn', 'data-k': k, onclick: () => go(k) }, t))); } },

    /* one swing past a planet */
    periapsis: { ask: 'The station is hidden behind the planet. Aim the probe so that gravity bends it round.', play(stage, win, say) {
      const S = [30, 150], P = [190, 110], T = [330, 170], MU = 9000, V = 11, R = 26; let a = 12, trail = '', busy = false;
      const pic = svg(370, 230, '', 'lk-space'), g = pic.firstChild; g.setAttribute('viewBox', '0 -20 370 230'); stage.append(pic);
      const stars = [...Array(46)].map(() => `<circle cx="${rnd(0, 370).toFixed()}" cy="${rnd(-20, 210).toFixed()}" r="${rnd(0.4, 1.2).toFixed(1)}" fill="#e9e2cf" opacity="${rnd(0.3, 0.9).toFixed(1)}"/>`).join('');
      const draw = (x = S[0], y = S[1]) => { const r = a * Math.PI / 180; g.innerHTML = `${stars}<circle cx="${P[0]}" cy="${P[1]}" r="${R}" fill="#c08a52"/><path d="M165 104q25 9 50 0M166 117q24 8 48 0" stroke="#9a6638" stroke-width="3" fill="none"/><circle cx="${T[0]}" cy="${T[1]}" r="16" fill="none" stroke="#8fd0b5" stroke-width="2" stroke-dasharray="4 4"/><path d="M${T[0] - 7} ${T[1]}h14M${T[0]} ${T[1] - 5}v10" stroke="#8fd0b5" stroke-width="3"/><path d="${trail}" fill="none" stroke="#f1dfb2" stroke-width="1.600" opacity=".8"/>${busy ? '' : arrow(S[0], S[1], 46 * Math.cos(r), -46 * Math.sin(r), '#e98a5c', 2.5)}<circle cx="${x}" cy="${y}" r="4.500" fill="#fff8e6"/>`; };
      const go = async () => { if (busy) return; busy = true; let x = S[0], y = S[1], vx = V * Math.cos(a * Math.PI / 180), vy = -V * Math.sin(a * Math.PI / 180), end = ''; const dt = 0.02, acc = () => { const dx = P[0] - x, dy = P[1] - y, r = Math.hypot(dx, dy); return [MU * dx / r ** 3, MU * dy / r ** 3, r]; }; let [ax, ay] = acc(), n = 0; const pts = [[x, y]];
        while (!end && n++ < 6000) { x += vx * dt + ax * dt * dt / 2; y += vy * dt + ay * dt * dt / 2; const [bx, by, r] = acc(); vx += (ax + bx) * dt / 2; vy += (ay + by) * dt / 2; ax = bx; ay = by; if (n % 10 === 0) pts.push([x, y]); if (r < R) end = 'crash'; else if (Math.hypot(x - T[0], y - T[1]) < 16) end = 'hit'; else if (x < -60 || x > 420 || y < -100 || y > 300) end = 'lost'; }
        pts.push([x, y]); trail = 'M' + pts[0]; const jump = still ? pts.length : 2; for (let i = 1; i < pts.length; i += jump) { trail += pts.slice(i, i + jump).map(p => 'L' + p.map(v => v.toFixed(1))).join(''); draw(...pts[Math.min(i + jump, pts.length) - 1]); await new Promise(requestAnimationFrame); }
        if (end === 'hit') { win('Docked, with one push at the start and gravity doing the rest.'); return; } busy = false; draw(); say(end === 'crash' ? 'Straight into the planet.' : 'Out into the dark.'); };
      stage.append(slider('Aim', -20, 70, 0.5, a, v => { if (!busy) { a = v; draw(); } }), el('button', { type: 'button', class: 'btn solid', onclick: go }, 'Launch')); draw(); } },

    /* find an eigenvector */
    matrices: { ask: 'The matrix turns the blue arrow into the red one. Turn the blue arrow until the two point along the same line.', play(stage, win, say) {
      const M = pick([[2, 1, 1, 2], [2, 0.5, 1, 1.5], [1.5, 1, 0.5, 2]]), pic = svg(300, 230, ''), O = [150, 115], u = 46; let done = false, a = pick([8, 80, 165]); stage.append(pic);
      const draw = () => { const r = a * Math.PI / 180, x = Math.cos(r), y = Math.sin(r), p = M[0] * x + M[1] * y, q = M[2] * x + M[3] * y, off = Math.abs(Math.asin(Math.max(-1, Math.min(1, (x * q - y * p) / Math.hypot(p, q))))) * 180 / Math.PI;
        pic.firstChild.innerHTML = `<g stroke="#d9cdb6">${[...Array(7)].map((_, i) => `<path d="M${12 + i * u} 0V230"/>`).join('')}${[...Array(5)].map((_, i) => `<path d="M0 ${23 + i * u}H300"/>`).join('')}</g>${arrow(O[0], O[1], p * u * 0.8, -q * u * 0.8, '#c0492f')}${arrow(O[0], O[1], x * u, -y * u, '#2f5c9a')}<text x="8" y="222" font-size="14" fill="#5f574b">matrix rows: ${M[0]}, ${M[1]} and ${M[2]}, ${M[3]}</text>`; return [off, Math.hypot(p, q)]; };
      const input = slider('Turn the arrow', 0, 179, 1, a, v => { if (done) return; a = v; const [off] = draw(); say(off < 1.6 ? 'There.' : off < 9 ? 'Close.' : ''); });
      const check = () => { const [off, s] = draw(); if (off < 1.6 && !done) { done = true; win(Math.abs(s - 1) < 0.05 ? 'An eigenvector. In this direction the matrix changes nothing at all, so its eigenvalue is 1.' : `An eigenvector. In this direction the matrix only stretches, by ${Math.round(s * 10) / 10} times: that number is the eigenvalue.`); } }; input.lastChild.addEventListener('change', check); stage.append(input); draw(); } },

    /* find the first principal component */
    pca: { ask: 'Turn the line until the points are as spread out along it as they can be.', play(stage, win, say) {
      const t = rnd(20, 70) * pick([1, -1]) * Math.PI / 180, g = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return s - 3; };
      let pts = [...Array(46)].map(() => { const l = g() * 72, s = g() * 17; return [l * Math.cos(t) - s * Math.sin(t), l * Math.sin(t) + s * Math.cos(t)]; }); const m = [0, 1].map(k => pts.reduce((a, p) => a + p[k], 0) / 46); pts = pts.map(p => [p[0] - m[0], p[1] - m[1]]);
      const v = r => pts.reduce((a, p) => a + (p[0] * Math.cos(r) + p[1] * Math.sin(r)) ** 2, 0), sum = (a, b) => pts.reduce((s, p) => s + p[a] * p[b], 0), best = 0.5 * Math.atan2(2 * sum(0, 1), sum(0, 0) - sum(1, 1)), top = v(best); let a = Math.round((best * 180 / Math.PI + 100 + 180) % 180), done = false;
      const pic = svg(300, 230, ''); stage.append(pic);
      const draw = () => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), k = v(r) / top; pic.firstChild.innerHTML = `<g transform="translate(150 108)"><path d="M${-170 * c} ${170 * s}L${170 * c} ${-170 * s}" stroke="#545668" stroke-width="2"/>${pts.map(([x, y]) => { const d = x * c + y * s; return `<path d="M${x} ${-y}L${d * c} ${-d * s}" stroke="#c9b98f"/><circle cx="${d * c}" cy="${-d * s}" r="2.200" fill="#c0492f"/><circle cx="${x}" cy="${-y}" r="3.500" fill="#2f5c9a"/>`; }).join('')}</g><rect x="50" y="216" width="200" height="8" rx="4" fill="#e4d9c2"/><rect x="50" y="216" width="${200 * k}" height="8" rx="4" fill="#c0492f"/>`; return k; };
      const input = slider('Turn the line', 0, 179, 1, a, x => { if (done) return; a = x; const k = draw(); say(k > 0.995 ? 'There.' : k > 0.93 ? 'Close.' : ''); });
      input.lastChild.addEventListener('change', () => { if (!done && draw() > 0.995) { done = true; win('That line is the first principal component: the single direction that keeps the most of the variation.'); } }); stage.append(input); draw(); } },

    /* which groups are a sample of many? */
    'fixed-random': { show: 'Which two would you fit as random effects?', ask: 'You are measuring how many eggs flies lay. Which two would you fit as random effects?', play(stage, win, say) {
      const C = mix([['Temperature', '18, 25 or 29 °C', 0, 'You chose those temperatures, and their effect is what you want to know. Fixed.'], ['Family', '60 families, 5 sisters from each', 1], ['Mated or virgin', 'two treatments', 0, 'You want to know the difference between exactly those two. Fixed.'], ['Vial', '80 vials, several flies in each', 1], ['Block', 'only 3 of them', 0, 'Three blocks are too few to estimate how much blocks vary, so fixed is usually safer.']]), on = new Set();
      const row = el('div', { class: 'lk-cards' }); stage.append(row); row.append(...C.map(([t, d], i) => el('button', { type: 'button', 'aria-pressed': 'false', html: `${t}<small>${d}</small>`, onclick: e => { on.has(i) ? on.delete(i) : on.add(i); e.currentTarget.setAttribute('aria-pressed', on.has(i)); if (on.size < 2) return; const bad = [...on].find(k => !C[k][2]); if (bad == null) { win('Family and vial: a sample of many you could have had. You care how much they vary, not about family 37 itself.'); return; } if (on.size >= 2) { say(`${C[bad][0]}: ${C[bad][3]}`); on.delete(bad); row.children[bad].setAttribute('aria-pressed', 'false'); } } }))); } },

    /* find the enrichment score */
    'gsea-ora': { ask: 'Walk down the ranked list of genes. The line climbs at every gene from your pathway and drops at the rest. Stop at its highest point.', play(stage, win, say) {
      const N = 40; let hit, run, best; do { hit = [...Array(N).keys()].filter(i => Math.random() < 0.55 * Math.exp(-i / 11) + 0.05); run = [0]; for (let i = 0; i < N; i++) run.push(run[i] + (hit.includes(i) ? 1 / hit.length : -1 / (N - hit.length))); best = run.indexOf(Math.max(...run)); } while (hit.length < 7 || hit.length > 14 || best < 8 || best > 24 || run.filter(v => v > run[best] - 1e-9).length > 1);
      const pic = svg(320, 200, ''), X = i => 14 + i * 7.3, Y = v => 128 - v * 105; let at = 0, done = false; stage.append(pic);
      const draw = () => { pic.firstChild.innerHTML = `<path d="M14 128H306" stroke="#c9b98f"/><path d="M${run.slice(0, at + 1).map((v, i) => `${X(i)} ${Y(v)}`).join('L')}" fill="none" stroke="#c0492f" stroke-width="2.500" stroke-linejoin="round"/><circle cx="${X(at)}" cy="${Y(run[at])}" r="4.500" fill="#c0492f"/>${[...Array(N).keys()].map(i => `<rect x="${X(i) + 1.2}" y="160" width="5" height="22" fill="${hit.includes(i) ? '#2f5c9a' : '#ddd1b8'}" opacity="${i < at ? 1 : 0.55}"/>`).join('')}<text x="14" y="197" font-size="12" fill="#5f574b">most changed</text><text x="306" y="197" font-size="12" text-anchor="end" fill="#5f574b">least changed</text>`; };
      const input = slider('Walk down the list', 0, N, 1, 0, v => { if (done) return; at = v; draw(); say(''); });
      stage.append(input, el('button', { type: 'button', class: 'btn solid', onclick: () => { if (done) return; if (at === best) { done = true; win('That height is the enrichment score. GSEA reads the whole list; ORA only looks above a cut-off.'); } else say(at < best ? 'It climbs higher than that.' : 'You have gone past the top.'); } }, 'Stop here')); draw(); } },

    /* a picture remembered and redrawn: the small detail goes first, the big shape last */
    'memory-lab': { show: 'Each was drawn from memory of the one before. Which came first?', ask: 'Five drawings of the same owl, each made from memory of the one before. Tap them in the order they were drawn.', play(stage, win, say) {
      const owl = [[0, -70], [16, -60], [34, -76], [44, -46], [38, -24], [58, 4], [60, 34], [44, 60], [24, 68], [22, 82], [12, 70], [0, 76], [-12, 70], [-22, 82], [-24, 68], [-44, 60], [-60, 34], [-58, 4], [-38, -24], [-44, -46], [-34, -76], [-16, -60]], N = owl.length, ph = rnd(0, 6);
      // the outline as a sum of waves; with each telling the short waves fade and the whole leans towards an egg
      const wave = k => owl.reduce(([a, b], [x, y], i) => { const t = -2 * Math.PI * k * i / N, c = Math.cos(t), s = Math.sin(t); return [a + (x * c - y * s) / N, b + (x * s + y * c) / N]; }, [0, 0]), W = [...Array(N).keys()].map(i => { const k = i > N / 2 ? i - N : i; return [k, wave(k)]; });
      const line = g => { const p = []; for (let i = 0; i < 88; i++) { let x = 0, y = 0; for (const [k, [a, b]] of W) { const keep = Math.exp(-Math.abs(k) * Math.abs(k) * g * 0.016), t = 2 * Math.PI * k * i / 88; x += keep * (a * Math.cos(t) - b * Math.sin(t)); y += keep * (a * Math.sin(t) + b * Math.cos(t)); } p.push(`${(x + Math.sin(i * 0.4 + ph + g) * g * 0.35).toFixed(1)} ${y.toFixed(1)}`); } return `M${p.join('L')}z`; };
      const eye = g => { const r = 11 - g * 1.3; return g > 3 ? '<circle cx="-13" cy="-38" r="2.600" fill="#2a2622"/><circle cx="13" cy="-38" r="2.600" fill="#2a2622"/>' : `<g fill="none" stroke="#2a2622" stroke-width="2.200"><circle cx="-16" cy="-40" r="${r}"/><circle cx="16" cy="-40" r="${r}"/></g><circle cx="-16" cy="-40" r="3" fill="#2a2622"/><circle cx="16" cy="-40" r="3" fill="#2a2622"/>` + (g < 3 ? `<path d="M-4-28h8l-4 ${10 - g * 2}z" fill="#2a2622"/>` : ''); };
      const down = g => [18, 9, 3, 0, 0][g] ? [...Array([18, 9, 3][g]).keys()].map(i => `<path d="M${(i % 5 - 2) * 15 + (i / 5 | 0) % 2 * 7 - 5} ${(i / 5 | 0) * 14 - 2}q5 7 10 0" fill="none" stroke="#2a2622" stroke-width="1.800"/>`).join('') : '';
      const row = el('div', { class: 'lk-row' }); let n = 0; const lay = mix([0, 1, 2, 3, 4]); stage.append(row);
      row.append(...lay.map((g, i) => el('button', { type: 'button', class: 'lk-piece', 'data-k': g, 'aria-label': ['Feathers, ears and a beak', 'Some feathers, ears and a beak', 'A few feathers, soft ears', 'Round eyes, no beak', 'An egg with two dots'][g], html: `<svg viewBox="-80 -92 160 184" style="width:100%;height:104px" aria-hidden="true"><path d="${line(g)}" fill="#fffaf0" stroke="#2a2622" stroke-width="2.600" stroke-linejoin="round"/>${down(g)}${eye(g)}</svg>`, onclick: e => {
        if (g !== n) { say(n ? 'Something was still there to be forgotten.' : 'Someone had already forgotten part of that one.'); return; }
        e.currentTarget.disabled = true; n++; n === 5 ? win('The small things go first, and what’s left is a shape everybody knows.') : say(''); } }))); } },

    /* cells that narrow at the outside bend the sheet inwards, but only side by side */
    morphogen: { show: 'Fold the ring in until it touches the dot.', ask: 'A ring of cells. A cell you tap pinches at its outer edge. You can pinch five at once. Fold the ring in until it touches the dot.', play(stage, win, say) {
      const N = 24, on = new Set(), goal = Math.random() * N | 0, A = i => (i + 0.5) / N * Math.PI * 2, pic = svg(300, 300, ''); let done = false, d = Array(N).fill(0), id = 0; stage.append(pic);
      const gap = (a, b) => { const x = Math.abs(a - b) % N; return Math.min(x, N - x); }, aim = () => [...Array(N).keys()].map(j => { let s = 0; for (const c of on) s += [1, 0.86, 0.55, 0.2, 0][Math.min(4, gap(c, j))]; return 74 * Math.pow(s / 3.82, 1.7); });
      const at = (j, o) => { const q = ((j % N) + N) % N, i = Math.floor(q), f = q - i, v = d[i] * (1 - f) + d[(i + 1) % N] * f, r = (o ? 128 : 100) - v, t = A(j); return [150 + r * Math.cos(t), 150 + r * Math.sin(t)]; };
      const draw = () => { const dot = [150 + 40 * Math.cos(A(goal)), 150 + 40 * Math.sin(A(goal))], cells = [...Array(N).keys()].map(i => { const k = on.has(i) ? 0.26 : 0.5, a = at(i - k, 1), m = at(i, 1), b = at(i + k, 1), c = at(i + 0.5), e = at(i - 0.5); return `<path data-i="${i}" d="M${a}Q${m} ${b}L${c}L${e}z" fill="${on.has(i) ? '#d9694b' : '#efe3c8'}" stroke="#2a2622" stroke-width="1.500" stroke-linejoin="round"/>`; }).join('');
        pic.firstChild.innerHTML = `${cells}<circle cx="${dot[0]}" cy="${dot[1]}" r="7" fill="${done ? '#3f7a45' : '#2f5c9a'}"/>`; };
      const move = () => { const to = aim(), from = d.slice(), t0 = performance.now(), mine = ++id; const f = t => { if (mine !== id) return; const u = still ? 1 : Math.min(1, Math.max(0, (t - t0) / 380)); d = from.map((v, i) => v + (to[i] - v) * u); if (u === 1 && !done && d[goal] > 53) { done = true; draw(); win('Cells side by side, narrowing at one edge, make a sheet fold inwards. That’s how the first gut begins.'); return; } draw(); if (u < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
      const tap = i => { if (done) return; if (on.has(i)) on.delete(i); else if (on.size === 5) { say('Only five at a time. Let one go.'); return; } else on.add(i); say(''); if (on.size === 5) say('Not quite.'); move(); keys(); };
      const row = el('div', { class: 'sr' }), keys = () => [...row.children].forEach((b, i) => { b.setAttribute('aria-pressed', on.has(i)); });
      row.append(...[...Array(N).keys()].map(i => el('button', { type: 'button', 'aria-label': `Cell ${i + 1}${i === goal ? ', level with the dot' : ''}`, onclick: () => tap(i) }))); stage.append(row);
      pic.addEventListener('click', e => { const r = pic.firstChild.getBoundingClientRect(), s = 300 / Math.min(r.width, r.height), x = (e.clientX - r.left - r.width / 2) * s, y = (e.clientY - r.top - r.height / 2) * s; if (Math.hypot(x, y) < 26) return; tap(Math.floor(((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * N) % N); }); keys(); draw(); } },

    /* sand on a singing plate gathers where the plate stands still */
    'nodal-lab': { show: 'Find the note that draws this.', ask: 'Sand on a metal plate. Slide to change the note. Find the note that makes the small pattern.', play(stage, win, say) {
      const M = [[1, 2, 1], [1, 3, -1], [2, 3, 1], [1, 4, 1], [3, 4, -1], [2, 5, 1]], F = [14, 31, 46, 61, 77, 92], K = 1500, P = Math.PI, h = ([a, b, s], x, y) => Math.cos(a * P * x) * Math.cos(b * P * y) + s * Math.cos(b * P * x) * Math.cos(a * P * y);
      const goal = 1 + (Math.random() * 5 | 0), home = [...Array(K)].map(() => [Math.random(), Math.random()]);
      // roll every grain downhill to the nearest line that stays still
      const rest = M.map(m => home.map(([x, y]) => { for (let i = 0; i < 26; i++) { const v = h(m, x, y), e = 0.002, gx = (h(m, x + e, y) - v) / e, gy = (h(m, x, y + e) - v) / e, g = gx * gx + gy * gy + 0.4; x = Math.min(1, Math.max(0, x - v * gx / g * 0.5)); y = Math.min(1, Math.max(0, y - v * gy / g * 0.5)); } return [x, y]; }));
      const plate = (w, cls) => el('canvas', { width: w * 2, height: w * 2, class: cls, style: `width:min(100%,${w}px,${w > 150 ? 40 : 14}dvh);aspect-ratio:1;border-radius:6px;border:1.5px solid #2a2622` }), small = plate(104), big = plate(300); small.setAttribute('aria-hidden', 'true'); stage.append(small, big);
      const pull = f => { let k = 0; F.forEach((q, i) => { if (Math.abs(f - q) < Math.abs(f - F[k])) k = i; }); return [k, Math.exp(-(((f - F[k]) / 3.2) ** 2))]; };
      const sand = (c, k, g, n) => { const x = c.getContext('2d'), w = c.width, z = w > 300 ? 3 : 2; x.fillStyle = '#23262e'; x.fillRect(0, 0, w, w); x.fillStyle = '#ecd9a6'; for (let i = 0; i < n; i++) { const [a, b] = home[i], [p, q] = rest[k][i]; x.fillRect((a + (p - a) * g) * (w - z), (b + (q - b) * g) * (w - z), z, z); } };
      let done = false; const input = slider('Note, from low to high', 4, 100, 1, 5, v => { if (done) return; const [k, g] = pull(v); sand(big, k, g, K); say(''); });
      input.firstChild.addEventListener('change', e => { if (done) return; const [k, g] = pull(+e.target.value); if (g < 0.6) return; if (k === goal) { done = true; sand(big, k, 1, K); win('The sand collects wherever the plate stands still. Count the patches between the lines and you’re doing what the model does.'); } else say('A true note, but not this one.'); });
      stage.append(input); sand(small, goal, 1, 700); sand(big, ...pull(5), K); } },
  };

  /* ───────── the dialog ───────── */
  const open = new Set((() => { try { return JSON.parse(localStorage.getItem('unlocked-2') || '[]'); } catch { return []; } })());
  if (window.LOCK_PAPERS) Object.assign(GAMES, window.LOCK_PAPERS({ el, slider, rnd, mix, pick, wait, still, arrow }));
  if (box) {
    const $ = s => box.querySelector(s), stage = $('.lk-stage'), note = $('.lk-say'), take = $('.lk-take'), skip = $('.lk-skip'), again = $('.lk-again'); let id = null, shut = 0;
    const word = take.firstElementChild; let o = null;
    const start = () => { stage.className = 'lk-stage'; stage.replaceChildren(); box.classList.remove('won'); note.textContent = ''; take.hidden = again.hidden = true; skip.hidden = false; const g = GAMES[id], ask = $('.lk-ask'), papery = !o.title && g.show;
      $('h2').textContent = papery ? g.show : o.title; $('h2').classList.toggle('lk-q', !!papery); ask.textContent = papery ? g.how : g.show || g.ask || g.how; ask.classList.toggle('sr', !!papery || !g.show); let live = true; const mine = id;
      box.stop = () => { live = false; };
      g.play(stage, t => { if (!live || mine !== id) return; live = false; note.textContent = t; box.classList.add('won'); stage.classList.add('won'); take.hidden = again.hidden = false; skip.hidden = true; open.add(mine); try { localStorage.setItem('unlocked-2', JSON.stringify([...open])); } catch {} take.focus({ preventScroll: true }); take.scrollIntoView({ block: 'nearest' }); }, t => { if (live && mine === id) note.textContent = t; }, o); };
    // o: id, title (none for papers, whose question is the heading), get (what is being downloaded), size, href or run, img or imgs
    const show = opts => { o = opts; id = o.id; if (!GAMES[id]) return false; word.textContent = o.get === 'game' ? 'Put it on your phone' : `Download the ${o.get}`; skip.textContent = o.get === 'game' ? 'Skip this' : 'Skip this and download'; take.lastElementChild.textContent = o.size || '';
      for (const b of [take, skip]) { b.href = o.href || '#'; o.file ? b.setAttribute('download', '') : b.removeAttribute('download'); o.file ? b.removeAttribute('target') : b.setAttribute('target', '_blank'); }
      clearTimeout(shut); box.showModal(); start(); box.scrollTop = 0; return true; };
    // solved once is enough: after that the button simply downloads. Returns false when there is nothing to solve
    window.askFirst = opts => !open.has(opts.id) && show(opts);
    document.addEventListener('click', e => {
      const a = e.target.closest('a[data-lock]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; const small = a.querySelector('small'), pic = a.closest('dialog')?.querySelector('img');
      if (window.askFirst({ id: a.dataset.lock, title: a.dataset.title, get: a.dataset.get || 'zip', size: small ? small.textContent : '', href: a.href, file: a.hasAttribute('download'), img: pic?.src })) e.preventDefault();
    });
    for (const b of [take, skip]) b.addEventListener('click', e => { if (o?.run) { e.preventDefault(); o.run(); } });
    again.addEventListener('click', start); $('[data-close]').addEventListener('click', () => box.close()); box.addEventListener('click', e => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { box.stop?.(); stage.replaceChildren(); id = null; });
    for (const b of [take, skip]) b.addEventListener('click', () => { shut = setTimeout(() => box.close(), 400); });
  }
}
