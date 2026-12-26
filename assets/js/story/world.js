// Where Lead-DBS has been downloaded, from 2015 to today (scripts/story/draw_world.py): the scroll is the time (in a wide
// window it only sets it off). A
// country lights up with its first downloads and gets brighter with every tenfold. How many of its dots are lit says
// how far it is on its way to what it has today, not where in the country anybody is.
import { byWidth, drawn } from './follow.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));

export function startWorld(figure) {
  const still = figure.querySelector('img');
  const year = figure.querySelector('[data-story-year]');
  const canvas = document.createElement('canvas');
  canvas.className = 'story-world__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const pen = canvas.getContext('2d');
  let stop, closed = false, count;

  // In a wide window its two numbers count up with it, and a line under it says how far it is
  const counting = world => byWidth(() => {
    const numbers = ['downloads', 'countries'].map(key => figure.closest('.story-step').querySelector(`[data-story-figure="${key}"]`)), line = document.createElement('i');
    line.setAttribute('aria-hidden', 'true');
    figure.append(line);
    figure.dataset.since = world.years[0];
    for (const number of numbers) number.dataset.final = number.textContent;
    count = (t, now) => {
      line.style.setProperty('--far', t.toFixed(4));
      const at = t < 1 ? [Math.round(now.reduce((sum, n) => sum + n, 0)), now.filter(n => n >= 0.5).length].map(n => n.toLocaleString('en-US')) : numbers.map(number => number.dataset.final);
      numbers.forEach((number, i) => { if (number.textContent !== at[i]) number.textContent = at[i]; });
    };
    return () => {
      count = undefined;
      line.remove();
      delete figure.dataset.since;
      for (const number of numbers) { number.textContent = number.dataset.final; delete number.dataset.final; }
    };
  }, () => undefined);

  const start = world => {
    if (closed) return;
    const { dots, countries, years } = world;
    const most = Math.log1p(Math.max(...countries.map(n => n.at(-1))));
    const last = countries.map(n => Math.log1p(n.at(-1)));
    const order = dots.map((_, i) => (i * 0.618034) % 1); // evenly spread over a country, whatever its size
    figure.append(canvas);
    figure.classList.add('is-drawn');
    const still = counting(world), run = drawn(figure, t => {
      const width = figure.clientWidth, ratio = Math.min(3, devicePixelRatio || 1);
      const w = Math.round(width * ratio), h = Math.round(w * world.height / world.width);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else pen.clearRect(0, 0, w, h);
      const at = t * years.length, k = Math.min(years.length - 1, Math.floor(at)), part = clamp(at - k);
      const many = countries.map(n => { const before = k ? n[k - 1] : 0; return before + (n[k] - before) * part; }), now = many.map(Math.log1p);
      count?.(t, many);
      const scale = w / world.width, size = world.step * 0.6 * scale;
      for (let i = 0; i < dots.length; i += 3) {
        const c = dots[i + 2];
        const share = c < 0 || !now[c] ? 0 : clamp((now[c] / last[c] - order[i / 3] * 0.85) / 0.15);
        const light = share && (0.4 + 0.6 * (now[c] / most) ** 1.7);
        pen.globalAlpha = 0.15 + (light - 0.15) * share;
        pen.fillStyle = share > 0 ? '#00566e' : '#2f3437';
        pen.beginPath();
        pen.arc(dots[i] * scale, dots[i + 1] * scale, size * (0.5 + 0.1 * share * light), 0, 7);
        pen.fill();
      }
      if (year) year.textContent = years[k];
    }, 3.4);
    stop = () => { run(); still(); };
  };
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    // (without the data the picture stays, which shows the end)
    fetch(figure.dataset.storyWorld).then(answer => (answer.ok ? answer.json() : Promise.reject())).then(start).catch(() => {});
  }, { rootMargin: '150% 0px' });
  near.observe(figure);
  still.removeAttribute('loading');
  return () => {
    closed = true;
    near.disconnect();
    stop?.();
    canvas.remove();
    figure.classList.remove('is-drawn');
  };
}
