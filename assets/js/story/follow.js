// How far a drawing has come through the window is 0 as its top comes in and 1 as its end has gone.
//
// Nothing that is drawn may be missed. So it begins when most of the drawing is there (or, if it is about as high as the window, as much as fills a
// good part of that), and clear of the window's foot, where Safari's bar floats over the page; and it is done when it stands in the middle (of what the header leaves free).
export function watched({ height }) {
  const all = innerHeight + height;
  return [(Math.min(0.7 * height, 0.42 * innerHeight) + 0.08 * innerHeight) / all, Math.min(0.46, 0.9 * innerHeight / all)];
}

// From `start` to `end` of its way through the window (or while it is watched) a figure is drawn, 0 to 1. The scroll says how far it should be and a clock takes it there, as in journey.js: a coarse scroll event is never seen. It rests as
// soon as it has arrived, and while it is out of sight.
export function follow(figure, draw, ...range) {
  let last, tick = 0, then = 0;
  const step = now => {
    tick = 0;
    const box = figure.getBoundingClientRect(), { top, height } = box, [start, end] = range.length ? range : watched(box);
    const progress = (innerHeight - top) / (innerHeight + height);
    const want = Math.max(0, Math.min(1, (progress - start) / (end - start)));
    const passed = then ? Math.min(0.1, (now - then) / 1000) : 0;
    then = now;
    let t = last === undefined ? want : last + (want - last) * (1 - Math.exp(-passed / 0.09));
    if (Math.abs(want - t) < 0.002) t = want;
    if (t !== last) draw(last = t);
    if (t !== want) tick = requestAnimationFrame(step);
    else then = 0;
  };
  const paint = () => { tick ||= requestAnimationFrame(step); };
  const rest = () => {
    cancelAnimationFrame(tick);
    tick = then = 0;
    removeEventListener('scroll', paint);
    removeEventListener('resize', paint);
  };
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return rest();
    paint();
    addEventListener('scroll', paint, { passive: true });
    addEventListener('resize', paint);
  }, { rootMargin: '120px 0px' });
  near.observe(figure);
  return () => {
    near.disconnect();
    rest();
  };
}

// In a wide window a drawing does not go along with the scroll: a mouse's wheel moves the page in steps, and it would jerk with every one of them. There
// the scroll only sets it off, and it plays by itself.
const wide = matchMedia('(min-width: 900px) and (min-height: 541px)');

// (what is done in a wide window, and what in any other; each returns what stops it)
export function byWidth(inWide, otherwise) {
  let stop;
  const start = () => { stop?.(); stop = (wide.matches ? inWide : otherwise)(); };
  start();
  wide.addEventListener('change', start);
  return () => { wide.removeEventListener('change', start); stop?.(); };
}

// Says when so much of a figure is in the window that one sees it (`share` of its height, or a good part of the window), and when it has gone out again
// at the window's foot, where nobody sees that it is made ready for the next time
export function seen(figure, start, reset, share = 0.6) {
  let on = false;
  const watch = new IntersectionObserver(entries => {
    const { boundingClientRect: box, intersectionRect, isIntersecting, rootBounds } = entries.at(-1), high = rootBounds?.height ?? innerHeight;
    if (!on && isIntersecting && intersectionRect.height >= Math.min(share * box.height, 0.62 * high)) { on = true; start(); }
    if (on && !isIntersecting && box.top >= high - 1) { on = false; reset(); }
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  watch.observe(figure);
  return () => watch.disconnect();
}

// Draws a figure from 0 to 1 in so many seconds as soon as it is seen
export function play(figure, draw, seconds, share) {
  let t = 0, then = 0, tick = 0;
  const step = now => {
    t = Math.min(1, t + (then ? Math.min(0.05, (now - then) / 1000) : 0) / seconds);
    then = now;
    draw(t);
    tick = t < 1 ? requestAnimationFrame(step) : 0;
  };
  const rest = () => { cancelAnimationFrame(tick); tick = then = 0; };
  const stop = seen(figure, () => { tick ||= requestAnimationFrame(step); }, () => { rest(); draw(t = 0); }, share);
  draw(0);
  return () => { stop(); rest(); };
}

// With the scroll, or in a wide window by itself
export const drawn = (figure, draw, seconds, share) => byWidth(() => play(figure, draw, seconds, share), () => follow(figure, draw));
