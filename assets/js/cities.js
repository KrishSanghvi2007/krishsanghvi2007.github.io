// Foundera: the folding screen and the text point at each other.
{
  const screen = document.querySelector('.screen');
  const spots = [...document.querySelectorAll('.spot')];
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const light = id => {
    document.querySelectorAll('.story .lit, .spot.lit').forEach(e => e.classList.remove('lit'));
    if (!id) return;
    document.getElementById(id)?.classList.add('lit');
    document.querySelector(`.spot[data-for="${id}"]`)?.classList.add('lit');
  };
  const toSpot = (id) => {
    const s = document.querySelector(`.spot[data-for="${id}"]`); if (!s) return;
    const left = s.offsetLeft + s.offsetWidth / 2 - screen.clientWidth / 2;
    screen.scrollTo({ left, behavior: smooth });
  };

  // a vignette → its sentence
  spots.forEach(s => {
    s.addEventListener('click', () => {
      const id = s.dataset.for; light(id);
      document.getElementById(id)?.scrollIntoView({ behavior: smooth, block: 'center' });
    });
    s.addEventListener('pointerenter', () => light(s.dataset.for));
  });

  // a sentence → its vignette
  document.querySelectorAll('.story span[id]').forEach(sp => {
    sp.tabIndex = 0;
    sp.setAttribute('role', 'button');
    sp.title = 'Show this on the screen';
    const go = () => { light(sp.id); toSpot(sp.id); screen.scrollIntoView({ behavior: smooth, block: 'nearest' }); };
    sp.addEventListener('click', go);
    sp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    sp.addEventListener('pointerenter', () => { light(sp.id); toSpot(sp.id); });
  });

  // pan buttons, arrow keys and vertical wheel → sideways
  const pan = d => screen.scrollBy({ left: d * screen.clientWidth * .6, behavior: smooth });
  document.querySelectorAll('[data-pan]').forEach(b => b.addEventListener('click', () => pan(+b.dataset.pan)));
  screen.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); pan(e.key === 'ArrowRight' ? 1 : -1); } });
  screen.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = screen.scrollWidth - screen.clientWidth;
    if ((e.deltaY > 0 && screen.scrollLeft < max - 1) || (e.deltaY < 0 && screen.scrollLeft > 0)) { e.preventDefault(); screen.scrollLeft += e.deltaY; }
  }, { passive: false });
}
