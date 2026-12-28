// People (layouts/_partials/people-page.html): a portrait frame with more photos of one person
// (`photos` in data/people.yaml) shows them in turn. The first photo stays underneath; every HOLD ms the
// next one fades in over it (opacity only, assets/css/people.css), and back to the first the last one fades
// out. A photo that waits is `hidden` and so not loaded until the one before it is on show. Nothing changes
// under reduced motion, while the frame is out of view or the tab is in the background.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const HOLD = 3500;
const FADE = 900;
for (const frame of document.querySelectorAll('[data-portrait-cycle]')) {
  const more = [...frame.querySelectorAll('.portrait-frame__more')];
  if (!more.length) continue;
  let at = 0; // 0: the first photo; k: more[k - 1]
  let timer = 0;
  let inView = false;
  const running = () => inView && !still.matches && !document.hidden;
  const slide = k => more[k - 1];
  const step = () => {
    timer = 0;
    if (!running()) return;
    const next = (at + 1) % (more.length + 1);
    const incoming = next ? slide(next) : null;
    const image = incoming?.querySelector('img');
    if (image && !image.complete) { timer = setTimeout(step, 400); return; }
    if (image && !image.naturalWidth) { incoming.remove(); more.splice(next - 1, 1); sync(); return; }
    const outgoing = at ? slide(at) : null;
    if (incoming) {
      incoming.classList.add('is-in');
      incoming.getBoundingClientRect();
      incoming.classList.add('is-on');
    } else outgoing.classList.remove('is-on');
    at = next;
    setTimeout(() => {
      if (outgoing && incoming) { outgoing.classList.remove('is-on'); outgoing.hidden = true; }
      if (outgoing && !incoming) outgoing.hidden = true;
      incoming?.classList.remove('is-in');
      sync();
    }, FADE + 100);
  };
  const sync = () => {
    if (!running()) { clearTimeout(timer); timer = 0; return; }
    if (timer) return;
    const upcoming = slide((at + 1) % (more.length + 1));
    if (upcoming) { upcoming.querySelector('img').loading = 'eager'; upcoming.hidden = false; }
    timer = setTimeout(step, HOLD);
  };
  new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].isIntersecting;
    sync();
  }).observe(frame);
  document.addEventListener('visibilitychange', sync);
  still.addEventListener('change', sync);
}
