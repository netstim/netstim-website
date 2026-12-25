// The phone's story of the brain: one picture, as large as the window, behind the words. The words are a page: they move with the
// finger, all of the way and nothing else, over the picture, which gets darker behind them. The picture stays and goes on with them,
// in one take whose camera follows how far down the page one is (shot.js); scene.js draws it live. It comes up with the page at
// first, from under the name, and leaves with it at the end. The question's second line is written by hand while it goes by.
import { createScene, preload } from './scene.js';
import { picture, settle } from './shot.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, from, to) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
const PARTS = [['lead'], ['near'], ['atlas'], ['wiring'], ['circuits']];
// The picture follows the finger like a camera on rails: it is so far behind it (s), which makes a page that comes in steps look
// smooth, sets out and stops softly (s), and is not faster than so much of the story a second, or a quick flick would be a jump.
// (More than BEHIND of a chapter late it hurries; to who is farther ahead than FARTHEST, as after a jump in the page, it fades.)
const LAG = 0.2, SOFT = 0.05, FASTEST = 0.9, BEHIND = 0.45, FARTHEST = 2.2;
// s that a whole set of strands takes at least to be traced, so that one always sees it; and that the light takes to follow the words
const TRACES = { tracts: 2.8, half: 3, site: 2.2 }, SPLITS = 1.7, DIMS = 0.045;
// Of the window's height, from its top: where a chapter's words come in when the picture is theirs, and where their end is when it
// goes on to the next; where the middle of the picture is then (it goes up a little with the page between two chapters)
const COMES = 0.8, GOES = 0.36, HIGH = [0.39, 0.48];
// How much of its light the picture loses while words lie on it; and for each chapter where the first of them comes onto it, where it
// is as dark as it gets, and where the last of them has to be until it gets lighter again and is as light as before
const MOST = 2.3e6; // device pixels that the picture has at most: more of them are not seen, but cost
const DARKER = 0.64, DARK = [[0.66, 0.44, 0.4, 0.22], [0.6, 0.45, 0.4, 0.22], [0.72, 0.56, 0.4, 0.22], [0.78, 0.62, 0.48, 0.28], [0.78, 0.62, 0.4, 0.22]];
// The pen: it sets down when its line has come that far up the window, is done when it is there (of the window's height, from the
// top), and is never faster than a whole line in so many seconds, so that one sees it write also after a quick flick
const PEN = { from: 0.9, to: 0.56, least: 1.15 };
// where the circuits' names point to, in the measure of data/story_circuits.json (from the middle of the view)
const MARKS = [[-0.27, -0.38], [-0.225, 0.56], [0.235, 0.56], [-0.165, -0.33]];
const UNIT = 92.35; // mm to 1 of it

// (the stills are not shown, and so not fetched, before it is known that they are needed)
const keepStills = frames => {
  frames.forEach(frame => frame.classList.add('is-still'));
  return () => frames.forEach(frame => frame.classList.remove('is-still'));
};

// `write`: draws the question's second line, 0 to 1 (assets/js/home-story.js)
export function startJourney(story, write) {
  const act = story.querySelector('.story-act--first');
  const question = story.querySelector('.story-step--question');
  const legend = story.querySelector('[data-story-legend]');
  const cue = story.querySelector('.story-descend');
  const frames = [...story.querySelectorAll('[data-story-shot]')], first = frames[0];
  if (!window.WebGL2RenderingContext || navigator.connection?.saveData || !act || !question || !legend || !first) return keepStills(frames);

  const header = document.querySelector('.site-header'), low = matchMedia('(orientation: landscape) and (max-height: 540px)');
  const steps = [...act.querySelectorAll('.story-step')].slice(1), last = steps.at(-1);
  const line = question.querySelector('.story-step__tagline'), rest = [...question.querySelectorAll('.story-step__text, .home-links')];
  const buttons = [...legend.querySelectorAll('button')], labels = [...legend.children];
  story.classList.add('has-shot');

  // The question's last word asks for what the picture does; it takes the colour of the field.
  const asks = question.querySelector('h2');
  const asked = asks.textContent, from = asked.lastIndexOf(' ') + 1;
  const spot = document.createElement('span');
  spot.className = 'story-spot';
  spot.textContent = asked.slice(from);
  asks.replaceChildren(asked.slice(0, from), spot);
  const names = story.querySelector('.story-names');

  // The picture's place; over it, in the last chapter, the names of the circuits. And a picture's source comes after the words.
  const stage = document.createElement('div');
  stage.className = 'story-stage';
  act.prepend(stage);
  const home = legend.parentElement;
  legend.classList.add('is-on-stage');
  last.prepend(legend);
  const media = steps.map(step => step.querySelector('.story-media--live')).filter(Boolean);
  for (const one of media) {
    one.parentElement.append(one);
    one.setAttribute('aria-label', (one.querySelector('.story-narrow') ?? one.querySelector('img')).alt); // (what the still would say)
  }

  const urls = JSON.parse(story.dataset.liveScene), circuits = JSON.parse(story.dataset.liveView);
  let canvas, scene, tries = 0;
  let stopped = false, running = 0, seen = true, reads = false;
  let then = 0, clock = 0, moved = 0, at, light = 1, width = 0, height = 0, bar = 0, rise = 0, aside = 0;
  let now = null, speed = [0, 0, 0]; // how far the story is, how far the camera, and where the middle of the picture is (measure: marks); and how fast each goes on
  let blocks = [], marks = [], row = 0, pen = 0, drawn = -1;
  let ratio = 3, detail = 1, slow = 0;
  const traced = {}, grown = labels.map(() => 0), bright = labels.map(() => 1), written = new Map();
  const set = (node, name, value) => {
    const key = written.get(node) ?? written.set(node, {}).get(node);
    if (key[name] !== value) node.style.setProperty(name, key[name] = value);
  };

  function measure() {
    width = stage.clientWidth;
    height = stage.offsetHeight;
    bar = header.offsetHeight;
    rise = act.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(stage).marginTop); // px: how far the picture comes up with the page
    row = line.getBoundingClientRect().top + scrollY;
    // (in a low window the picture stands beside the words, where the first one's still is)
    const box = first.getBoundingClientRect();
    aside = low.matches ? box.left + box.width / 2 - width / 2 : 0;
    // where each chapter's words are on the page
    blocks = steps.map(step => {
      const parts = [...step.querySelectorAll('h2, .story-step__tagline, .story-step__text, .home-links')].map(el => el.getBoundingClientRect());
      return [Math.min(...parts.map(r => r.top)) + scrollY, Math.max(...parts.map(r => r.bottom)) + scrollY];
    });
    // where on the page the story is how far: [px, q, p, where the middle of the picture is]
    const middle = 0.5 + bar / height / 2, [high, down] = low.matches ? [middle, middle] : HIGH;
    marks = [[0, 0, 0, low.matches ? middle : 0.43]];
    blocks.forEach(([top, bottom], i) => {
      const k = i + 1, comes = top - COMES * height, goes = bottom - GOES * height;
      if (k === 1) marks.push([top - 0.46 * height, 0.86, 0.84, low.matches ? middle : 0.43], [goes, 1.1, 1.14, low.matches ? middle : 0.44]);
      else if (k === 4) marks.push([comes, 4, 3.92, high], [bottom - 0.58 * height, 4.08, 4.12, down], [bottom - 0.14 * height, 4.52, 4.44, mix(down, high, 0.5)]);
      else if (k === 5) marks.push([comes, 5, 4.86, high], [Math.max(comes + 1, blocks.at(-1)[1] - 0.5 * height), 5.2, 5.3, high]);
      else marks.push([comes, k, k - 0.08, high], [goes, k + 0.05, k + 0.16, down]);
    });
    // (the names stand where the circuits end, when the camera has come to rest)
    const { zoom, across } = picture(5, 5, 0), mm = wide(zoom) / across;
    labels.forEach((label, k) => {
      set(label, '--mx', `${(width / 2 + aside + MARKS[k][0] * UNIT * mm).toFixed(1)}px`);
      set(label, '--my', `${(high * height - MARKS[k][1] * UNIT * mm).toFixed(1)}px`);
    });
    wake();
  }
  // how wide the picture is (px): as the window, and larger as through a longer lens, but not too high for it
  const wide = zoom => (low.matches ? Math.min(1.2 * zoom, 1.4) * height : Math.min(width * zoom, 0.75 * height));
  const place = y => {
    const i = marks.findIndex(([mark]) => y < mark), n = i < 0 ? marks.length - 2 : Math.max(0, i - 1);
    const [a, ...now] = marks[n], [b, ...next] = marks[n + 1], t = clamp((y - a) / Math.max(1, b - a));
    return now.map((v, k) => mix(v, next[k], t));
  };
  const covered = y => Math.max(...blocks.map(([top, bottom], i) => {
    const [comes, dark, gets, light] = DARK[i];
    return (1 - ramp((top - y) / height, dark, comes)) * ramp((bottom - y) / height, light, gets);
  }));

  // the question's second line as far as that, and what comes after it
  function draw(far) {
    pen = far;
    if (Math.abs(pen - drawn) > (pen % 1 ? 1e-4 : 0)) write(drawn = pen);
    for (const node of rest) set(node, '--t2', ramp(pen, 0.45, 0.9).toFixed(2));
  }
  const towards = (from, to, most) => from + clamp(to - from, -most, most);

  function paint(time) {
    running = 0;
    if (!seen || stopped || document.hidden) { then = 0; return; }
    // (at rest every other frame will do: what lives in the picture is slow, and the phone stays cool)
    if (then && time - moved > 2500 && time - then < 25) { running = requestAnimationFrame(paint); return; }
    const passed = then ? Math.min(0.1, (time - then) / 1000) : 0, y = Math.max(-60, scrollY);
    then = time;
    clock += passed;
    at = at === undefined || Math.abs(y - at) < 0.3 || Math.abs(y - at) > 1.6 * height ? y : at + (y - at) * (1 - Math.exp(-passed / 0.08));
    set(cue, '--w', (1 - clamp(at / 60)).toFixed(2));
    // A phone that cannot keep up gets a softer picture, not a slower one. (Low Power Mode draws every other frame whatever the page
    // does: that is not a reason.)
    if (passed && scene) slow = passed > 0.045 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 14 && detail > 0.5) { ratio = Math.max(1.5, ratio - 0.5); detail -= 0.2; slow = 0; }
    if (reads) draw(towards(pen, clamp((PEN.from - (row - at) / height) / (PEN.from - PEN.to)), passed / PEN.least));
    if (scene?.lost) lose();
    if (scene) {
      const want = place(y), late = now ? Math.abs(want[0] - now[0]) : 0, begins = !now || late > FARTHEST, most = FASTEST * (1 + 3 * Math.max(0, late - BEHIND));
      if (now && begins) light = 0;
      speed = want.map((to, k) => (begins ? 0 : mix(clamp((to - now[k]) / LAG, -most, most), speed[k], Math.exp(-passed / SOFT))));
      now = begins ? want : now.map((v, k) => v + speed[k] * passed);
      const [q, p, high] = now, state = picture(q, p, clock);
      // (each is traced when the one before it is there, and the faster the more of those after it are due already)
      let before = 1, due = Object.keys(TRACES).reduce((sum, name) => sum + state[name].trace, state.circuits.reduce((sum, { grown }) => sum + Math.min(1, grown), 0) / 4);
      const trace = (from, to, least) => (begins ? to : towards(from, before > 0.9 ? to : Math.min(from, to), passed * (to < from ? 1.25 : (1 + 2.2 * due) / least)));
      for (const [name, least] of Object.entries(TRACES)) {
        due -= state[name].trace;
        state[name].trace = before = traced[name] = trace(traced[name], state[name].trace, least);
      }
      due = 0;
      const chosen = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
      state.circuits.forEach((circuit, k) => {
        circuit.grown = grown[k] = trace(grown[k], circuit.grown, SPLITS);
        bright[k] += ((chosen < 0 || chosen === k ? 1 : 0.16) - bright[k]) * (1 - Math.exp(-passed / 0.12));
        circuit.light *= bright[k];
        const there = grown[k] > 0.8 && y < blocks.at(-1)[0] - 0.62 * height;
        if (labels[k].hidden === there) labels[k].hidden = !there;
      });
      if (q > 4.5) set(legend, 'translate', `0 ${low.matches ? 0 : ((high - HIGH[0]) * height).toFixed(1)}px`); // (the names go with the picture)
      settle(state);
      light += (1 - (low.matches ? 0 : DARKER * covered(y)) - light) * (passed ? 1 - Math.exp(-passed / DIMS) : 1);
      set(canvas, '--lit', light.toFixed(3));
      scene.draw({ ...state, width, height, detail, ratio: Math.min(ratio, devicePixelRatio || 1, Math.sqrt(MOST / width / height)), wide: wide(state.zoom), shift: [aside, (high - 0.5) * height], top: bar + 40, floor: Math.max(0, rise - y) + height - innerHeight, foot: 0.13 * height });
      set(spot, '--on', (q < 3 ? state.on : 0).toFixed(2));
      if (names) set(names, '--on', (q > 3 ? state.on : 0).toFixed(2));
    }
    running = requestAnimationFrame(paint);
  }
  function wake() { if (!running && !stopped && seen) running = requestAnimationFrame(paint); }

  function lose() {
    scene = null; // once more
    canvas.remove();
    stage.classList.remove('is-drawn');
    setTimeout(make);
  }
  async function make() {
    if (stopped) return;
    canvas = document.createElement('canvas');
    canvas.className = 'story-stage__canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', first.querySelector('img').alt);
    try {
      const made = ++tries < 4 && createScene(canvas, { circuits });
      if (!made) throw new Error('No WebGL 2, or not for long');
      for (const [n, [part, ...more]] of PARTS.entries()) {
        await made.add(part, urls, ...more);
        if (stopped || made.lost) return void made.close();
        if (n !== 1) continue;
        // (the first picture can be drawn: it takes over from its still; the rest comes while one reads)
        clock = 0;
        scene = made;
        stage.append(canvas);
        wake();
        requestAnimationFrame(() => requestAnimationFrame(() => { stage.classList.add('is-drawn'); first.classList.add('is-drawn'); }));
        preload(urls);
      }
    } catch (error) {
      if (!scene) keepStills(frames);
    }
  }

  const here = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) scene?.rest();
    then = 0;
    wake();
  }, { rootMargin: '30px 0px' });
  // (once the question has gone by, its line is there, also for who comes back to it)
  const reading = new IntersectionObserver(([entry]) => {
    if (!reads || !entry.isIntersecting) draw(entry.boundingClientRect.top < 0 ? 1 : 0);
    reads = entry.isIntersecting;
    wake();
  });
  here.observe(act);
  reading.observe(question);
  const layout = new ResizeObserver(measure);
  layout.observe(stage);
  for (const step of act.querySelectorAll('.story-step')) layout.observe(step);
  const woken = () => { then = 0; wake(); };
  const scrolled = () => { moved = performance.now(); wake(); };
  const descend = () => scrollTo({ top: blocks[0][0] - 0.66 * height, behavior: 'smooth' });
  document.addEventListener('visibilitychange', woken);
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', measure);
  cue.addEventListener('click', descend);
  measure();
  labels.forEach(label => { label.hidden = true; });
  // The first picture's still is what the first screen waits for; the rest comes after it.
  const cover = first.querySelector('img');
  (cover.complete ? Promise.resolve() : new Promise(done => {
    cover.addEventListener('load', done, { once: true });
    cover.addEventListener('error', done, { once: true });
  })).then(make);

  return () => {
    stopped = true;
    cancelAnimationFrame(running);
    for (const observer of [here, reading, layout]) observer.disconnect();
    document.removeEventListener('visibilitychange', woken);
    removeEventListener('scroll', scrolled);
    removeEventListener('resize', measure);
    cue.removeEventListener('click', descend);
    asks.textContent = asked;
    write(1);
    scene?.close();
    stage.remove();
    legend.classList.remove('is-on-stage');
    home.append(legend);
    for (const one of media) { one.removeAttribute('aria-label'); one.parentElement.prepend(one); }
    labels.forEach(label => { label.hidden = false; });
    first.classList.remove('is-drawn');
    for (const [node, props] of written) for (const name of Object.keys(props)) node.style.removeProperty(name);
    story.classList.remove('has-shot');
  };
}
