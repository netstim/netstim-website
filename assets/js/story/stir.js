// The journal club's cup can be stirred: with the pointer over it, or a tap, its electrode goes round in the coffee twice, and the brain in the foam goes
// round with it and comes to rest as it was. Both lie in the coffee's surface, which one sees at a slant.
const SLANT = 0.5;

export function startStir(figure) {
  const lead = figure.querySelector('.is-dip'), brain = figure.querySelector('.is-art');
  if (!lead?.animate || !brain) return;
  const off = new AbortController(), { signal } = off;
  let runs = [];
  const stir = () => {
    if (runs.some(run => run.playState === 'running')) return;
    // (from where it stands, right of the middle, and back there)
    const round = Array.from({ length: 33 }, (_, i) => {
      const angle = i / 32 * 4 * Math.PI, wide = 58 * Math.sin(Math.PI * Math.min(1, Math.min(i, 32 - i) / 5) / 2);
      return { transform: `translate(${(wide * Math.sin(angle)).toFixed(1)}px, ${(wide * SLANT * (1 - Math.cos(angle)) * 0.9).toFixed(1)}px)` };
    });
    const turns = [0, 0.18, 0.36, 0.54, 0.72, 0.86, 1].map(t => ({ offset: t, transform: `scaleY(${SLANT}) rotate(${(-360 * (t * t * (3 - 2 * t))).toFixed(1)}deg) scaleY(${1 / SLANT})` }));
    runs = [lead.animate(round, { duration: 1500, easing: 'cubic-bezier(.4, 0, .3, 1)' }), brain.animate(turns, { duration: 1900, easing: 'linear' })];
  };
  figure.addEventListener('pointerenter', event => event.pointerType === 'mouse' && stir(), { signal });
  figure.addEventListener('click', stir, { signal });
  return () => { off.abort(); for (const run of runs) run.cancel(); };
}
