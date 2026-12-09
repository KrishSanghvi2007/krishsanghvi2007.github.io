// The folded figure on the flat edition: four parts from four drawings, in any of their renderings.
// Tap a part to swap it for the same part of another drawing. Data: window.FOLD [{id, aspect, cuts, r}].
{
  const F = window.FOLD || [], el = document.getElementById('fold'), SUF = ['', '-b', '-c'];
  if (F.length && el) {
    const rnd = n => Math.floor(Math.random() * n);
    const pick = () => { const k = rnd(F.length); return [k, rnd(F[k].r)]; };
    let at = [0, 1, 2, 3].map(pick);
    const draw = () => {
      const w = el.clientWidth || 300;
      el.querySelectorAll('button').forEach(b => b.remove());
      at.forEach(([k, r], i) => {
        const d = F[k], H = w * d.aspect, b = document.createElement('button');
        b.type = 'button'; b.style.height = Math.round((d.cuts[i + 1] - d.cuts[i]) * H) + 'px';
        b.setAttribute('aria-label', `Swap the ${['head', 'body', 'legs', 'feet'][i]}`);
        b.innerHTML = `<img src="corpse/${d.id}${SUF[r]}.webp" alt="" style="top:${-Math.round(d.cuts[i] * H)}px">`;
        b.addEventListener('click', () => { at[i] = pick(); draw(); el.querySelectorAll('button')[i].focus(); });
        el.appendChild(b);
      });
    };
    document.getElementById('deal')?.addEventListener('click', () => { at = at.map(pick); draw(); });
    new ResizeObserver(draw).observe(el);
  }
}
