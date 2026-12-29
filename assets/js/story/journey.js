// The story of the brain: one picture, larger than the window, behind the words. The words are a page: they move with the finger or the
// wheel, all of the way and nothing else, over the picture, and take a shadow with them that keeps them legible (story.css). The picture
// stays and goes on with them, in one take whose camera follows how far down the page one is (shot.js); scene.js draws it live. On a
// phone it comes up with the page at first, from under the name; in a wide window it stands at the right of the words from the start. At
// the end it leaves with the page. The question's second line is written by hand while it goes by.
import { createScene, preload } from './scene.js';
import { pen as hand } from './script.js';
import { camera, curve, END, pass, picture, reaches, REST, settle } from './shot.js';
import { follow } from './weight.js';
import { createWords } from './words.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, from, to) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
// straight from each of the points to the next ([x, ...values], x going up)
const straight = points => x => {
  const next = points.findIndex(point => x < point[0]), i = next < 0 ? points.length - 2 : Math.max(0, next - 1), [a, b] = [points[i], points[i + 1]], t = clamp((x - a[0]) / Math.max(1, b[0] - a[0]));
  return a.slice(1).map((v, k) => mix(v, b[k + 1], t));
};
const PARTS = [['lead'], ['near'], ['atlas'], ['wiring'], ['circuits']];
// The picture follows the finger as if it had weight (weight.js): so fast (RATE), and never more of the story than so much a second (FASTEST), or a quick
// flick would be a jump. (To who is farther ahead than FARTHEST, as after a jump in the page, it fades.)
const RATE = 9, FASTEST = 3.2, FARTHEST = 2.2, BACK = 0.12, TRACES = { tracts: 0.6, half: 0.5, site: 0.4 }, SPLITS = { phone: 0.38, wide: 0.34 }; // (BACK: s until the light is there again)
// The words and what they are about come together: a picture grows while its words come in (their first line, of the window's height, from its
// top), so that one reads as it is drawn, and waits neither for the one nor for the other. Those of the picture before go meanwhile.
const STARTS = { phone: 0.98, wide: 0.96 }, WHOLE = { phone: [0.64, 0.7, 0.64], wide: [0.5, 0.62] }; // (the atlas, the connectome; on a phone the circuits)
// (the connectome's words end with "which networks a stimulation site connects to": from where to where they go while that grows)
const SITE = { phone: [0.64, 0.49], wide: [0.54, 0.3] };
// On a phone the words and the picture make room for each other. The words come up from below and push the picture up before them (PUSHES: their
// first line), until it stands over them; at its lower end (EDGE) they go, softly (words.js), and with the last line the picture comes
// back down (LEAVES to RETURNS). (EDGE in a wide window: just under the header.) From the atlas on the picture has an end, and the words go there, so far
// (CLEAR, of the window's height) under it: they never lie on it. (FIRST: those on the electrode, under the nuclei.)
const EDGE = { phone: 0.5, wide: 0.2 }, FIRST = 0.545, CLEAR = 0.015, PUSHES = 0.86, LEAVES = 0.55, RETURNS = 0.28;
// where the middle of the picture is and how large it is: with a window of its own, and over the words of each chapter. (After the first screen it keeps
// its place, over the words, and only settles a little: a picture that went up and down again with every chapter moved against the finger.)
const FREE = [[0.43, 1], [0.32, 0.97], [0.29, 0.88], [0.327, 1], [0.327, 1], [0.327, 1]], OVER = [[0.335, 1], [0.245, 0.87], [0.327, 1], [0.327, 1], [0.327, 1]];
// From the atlas on one sees the whole of it there too: it has the room between the header and the words, but for so much (px)
// at its sides and over it, and down to there (of the window's height: the words' first lines pass over its foot)
const MARGIN = { side: 8, top: 12, foot: 0.58 };
// On a phone the picture has a shade under the words: so many px it begins before them and ends after, and so deep it is. It is drawn in the picture
// itself: as a layer of the page over it an iPhone's screen showed where the layers end, as fine edges across the window.
const SHADE = 70, DEEP = 0.7;
const BEGINS = 0.02; // (the first screen has only its own words until one scrolls)
// In a wide window the four circuits come one after the other: from where to where the last words go meanwhile (their top), and where that
// ends (from there on all four have their light again, and stay a while before the light page comes)
const FOUR = [0.97, 0.62, 0.55]; // (all of them before the heading goes: EDGE)
// On a phone the picture nearly rests while one reads, and goes on to the next place between two texts: [which words, where their first line is then (of the
// window's height), where the camera is]. So each text has a picture of its own, and one reads it without anything pulling at the eye. (That is what makes
// the story of lead-dbs.org easy to read. The page itself is not held.)
const STOPS = [[1, 0.62, 0.98], [2, 1, 1.1], [2, 0.66, 1.94], [3, 1.02, 2.02], [3, 0.68, 2.92], [3, 0.5, 3.02], [4, 0.7, 3.94], [4, 0.6, 4], [4, 0.53, 4.3]];
// In a wide window the camera goes on evenly, or the page would feel as if it caught and let go. Only these places hold it (and the atlas, which one sees from
// the front, both its sides, until the next words come): it is closest to
// the target (2) when so much of the way from the question to the atlas is done; it has the whole atlas in view when that is there; it is
// where the circuits' pictures were taken from (REST) when those begin, and from there on only comes closer, until the page takes the picture
// along (END).
const CLOSEST = { phone: 0.35, wide: 0.2 }, VIEWS = { phone: 2.8, wide: 2.68 }, BACK_AT = 0.7; // (beside the words it is back before all of the atlas is there: its first line)
const MOST = [2.3e6, 5e6]; // device pixels that the picture has at most, on a phone and in a wide window: more of them are not seen, but cost
// How much of its height the picture takes to end at the window's foot. It has to end softly there: Safari's bar floats over the page,
// which goes on under it, but whatever stays in the window it cuts off above it, and shows the page's black in its place.
const FOOT = 0.09;
// The pen: it sets down when the first row of its line is well in the window (its top, of the window's height), so that no stroke of it is
// missed, is done while the question over it is still whole, and is never faster than a whole line in so many seconds, so that one sees it write also after a quick flick
const PEN = { phone: [0.77, 0.66], wide: [0.72, 0.5], least: 0.5 };
// where the circuits' names point to, in the measure of data/story_circuits.json (from the middle of the view); and how near to each
// the next words may come until it makes room for them (px)
const MARKS = [[-0.2, -0.355], [-0.17, 0.3], [0.165, 0.3], [-0.155, -0.29]], ROOM = 42;
const UNIT = 92.35; // mm to 1 of it

// Keep the static layout when the live scene is unavailable.
const keepStills = frames => {
  frames.forEach(frame => frame.classList.add('is-still'));
  return () => frames.forEach(frame => frame.classList.remove('is-still'));
};

export function startJourney(story) {
  const act = story.querySelector('.story-act--first');
  const question = story.querySelector('.story-step--question');
  const legend = story.querySelector('[data-story-legend]');
  const cue = story.querySelector('.story-descend');
  const frames = [...story.querySelectorAll('[data-story-shot]')], first = frames[0];
  if (!window.WebGL2RenderingContext || !CSS.supports('(height: 1lvh) and selector(&)') || navigator.connection?.saveData || !act || !question || !legend || !first) return keepStills(frames);

  // In a low window and in a wide one the picture stands beside the words, and not under them.
  const header = document.querySelector('.site-header'), low = matchMedia('(orientation: landscape) and (max-height: 540px)'), wide = matchMedia('(min-width: 900px) and (min-height: 541px)');
  const beside = () => low.matches || wide.matches, mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const steps = [...act.querySelectorAll('.story-step')].slice(1), last = steps.at(-1), opening = act.querySelector('.story-step--opening');
  const line = question.querySelector('.story-step__tagline'), write = hand(line), rest = [...question.querySelectorAll('.story-step__text, .home-links')];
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

  const words = [opening, ...steps].map(createWords);

  // The picture's place; over it, in the last chapter, the names of the circuits. And a picture's source comes after the words.
  const stage = document.createElement('div');
  stage.className = 'story-stage';
  const poster = first.querySelector('picture').cloneNode(true);
  poster.className = 'story-poster';
  poster.setAttribute('aria-hidden', 'true');
  const loading = document.createElement('span');
  loading.className = 'story-loading';
  loading.setAttribute('role', 'status');
  stage.append(poster, loading);
  act.prepend(stage);
  const home = legend.parentElement;
  last.prepend(legend);
  const media = steps.map(step => step.querySelector('.story-media--live')).filter(Boolean);
  for (const one of media) one.setAttribute('aria-label', one.querySelector('img').alt); // (what the still would say)
  // (in a wide window at the end of the line of links)
  const ends = media.map(() => document.createElement('li'));
  const cite = () => media.forEach((one, i) => {
    const step = one.closest('.story-step'), end = ends[i];
    if (wide.matches) { end.append(one); step.querySelector('.home-links').append(end); } else { step.append(one); end.remove(); }
  });
  cite();

  const urls = JSON.parse(story.dataset.storyScene), circuits = JSON.parse(story.dataset.storyView);
  let canvas, scene, drop, holdAt, timeout, tries = 0;
  let stopped = false, running = 0, seen = true, writes = false;
  let then = 0, clock = 0, moved = 0, at, light = 1, width = 0, height = 0, bar = 0, rise = 0, aside = 0, page = 0, foot = 0, start;
  let now = null, weights = Array.from({ length: 4 }, () => follow(RATE)); // how far the story is, how far the camera, where the middle of the picture is and how large it is (measure)
  let blocks = [], edges = [], place, row = 0, pen = 0, drawn = -1, points = [0, 0], lean = [0, 0]; // (`lean`: the camera's, to where the mouse is)
  let ratio = 3, detail = 1, slow = 0, best = 1, shines = 1; // (`best`: s that a picture takes when nothing holds it up)
  const traced = {}, grown = labels.map(() => 0);
  const bright = labels.map(() => 1), named = labels.map(() => 0), written = new Map();
  const set = (node, name, value) => {
    const key = written.get(node) ?? written.set(node, {}).get(node);
    if (key[name] !== value) node.style.setProperty(name, key[name] = value);
  };

  function measure() {
    holdAt = undefined;
    width = stage.clientWidth;
    height = stage.offsetHeight;
    bar = header.offsetHeight;
    rise = act.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(stage).marginTop); // px: how far the picture comes up with the page
    foot = act.getBoundingClientRect().bottom + scrollY;
    row = line.getBoundingClientRect().top + scrollY;
    // (beside the words it is where the first one's still is)
    const box = first.getBoundingClientRect(), side = beside();
    // (that has the same proportions as render_stills.mjs gives it: 810 of its 1710 px are 120 mm)
    const still = first.querySelector('img').getBoundingClientRect();
    start = [still.width * 810 / 1710 / 120, still.left + still.width / 2 - width / 2, still.top + still.height / 2 - box.top - (height + bar) / 2];
    page = opening.offsetWidth;
    aside = wide.matches ? 0.225 * width : low.matches ? box.left + box.width / 2 - width / 2 : 0;
    // where each chapter's words are on the page
    blocks = steps.map(step => {
      const parts = [...step.querySelectorAll('h2, .story-step__tagline, .story-step__text, .home-links')].filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect());
      return [Math.min(...parts.map(r => r.top)) + scrollY, Math.max(...parts.map(r => r.bottom)) + scrollY];
    });
    for (const one of words) one.measure(side);
    // where the words of each go: on a phone under the picture's lower end, their own or that of the next one, which comes meanwhile
    const ends = [3, 4, REST].map(p => { const [left, right, up, down] = reaches(p); return OVER[3][0] * height + (up + down) / 2 * Math.min((width - 2 * MARGIN.side) / (left + right), (MARGIN.foot * height - bar - MARGIN.top) / (up + down)); });
    edges = steps.map((_, i) => side || i === 1 ? EDGE[side ? 'wide' : 'phone'] : !i ? FIRST : Math.max(ends[i - 2], ends[Math.min(2, i - 1)]) / height + CLEAR);
    // where on the page the story is how far: [px, q]
    const middle = 0.5 + bar / height / 2, marks = [[0, 0]], lays = [[0, ...(side ? [middle, 1] : FREE[0])]];
    const kind = wide.matches ? 'wide' : 'phone', when = (k, first) => blocks[k - 1][0] - first * height; // (where on the page the k-th words' first line is there)
    marks.push([steps[0].querySelector('h2').getBoundingClientRect().top + scrollY - 0.48 * height, 0.86], [when(2, STARTS[kind]), 1.12], [when(2, 0.64), 2]);
    for (const k of [3, 4]) marks.push([when(k, STARTS[kind]), k - 0.95], [when(k, WHOLE[kind][k - 3]), k]);
    marks.push([when(4, SITE[kind][0]), 4.08], [when(4, SITE[kind][1]), 4.52]);
    if (wide.matches) marks.push([when(5, FOUR[0]), 5], [when(5, FOUR[1]), 5.17], [when(5, FOUR[2]), 5.2]);
    else marks.push([when(5, STARTS.phone), 4.55], [when(5, WHOLE.phone[2]), 5], [blocks[4][1] - LEAVES * height, 5.2]);
    // (between words that follow each other closely the picture has no time of its own: it goes from its place over the ones straight to that over the next)
    if (!side) blocks.forEach(([top, bottom], i) => {
      const alone = k => blocks[k][0] - PUSHES * height > blocks[k - 1][1] - RETURNS * height;
      if (!i || alone(i)) lays.push([top - PUSHES * height, ...FREE[i]]);
      lays.push([top - (EDGE.phone + 0.05) * height, ...OVER[i]], [bottom - LEAVES * height, ...OVER[i]]);
      if (i === blocks.length - 1 || alone(i + 1)) lays.push([bottom - RETURNS * height, ...FREE[i + 1]]);
    });
    if (side) lays.push([1, middle, 1]);
    for (const list of [marks, lays]) list.forEach((mark, i) => { if (i) mark[0] = Math.max(mark[0], list[i - 1][0] + 1); });
    // and where the camera is then: at each place it has shown so much of all that passes on its way
    const shows = pass(broad), upTo = p => shows.find(one => one[1] >= p - 1e-6)[0];
    const close = mix(when(2, 0.64), when(3, STARTS[kind]), CLOSEST[kind]), whole = when(3, wide.matches ? BACK_AT : 0.68), rests = when(5, STARTS[kind]);
    const stops = side ? [[close, upTo(2)], [whole, upTo(VIEWS[kind])], ...(wide.matches ? [[when(4, 1.02), upTo(2.95)]] : [])] : STOPS.map(([k, first, p]) => [k === 1 ? marks[1][0] + (0.48 - first) * height : when(k, first), upTo(p)]);
    const story = straight(marks), lay = curve(lays), shown = curve([[0, 0], ...stops, [rests, upTo(REST)], [act.getBoundingClientRect().bottom + scrollY - height, upTo(END)]]);
    place = y => {
      const [q] = story(y), [sum] = shown(y), next = shows.findIndex(one => one[0] >= sum), n = next < 0 ? shows.length - 1 : Math.max(1, next), [a, b] = [shows[n - 1], shows[n]]; // (at its end the sum may be a hair more than all)
      return [q, mix(a[1], b[1], clamp((sum - a[0]) / (b[0] - a[0]))), ...lay(clamp(y, 0, lays.at(-1)[0]))];
    };
    wake();
  }
  // how wide the picture is (px): the first one as the window, if that is not too high for it, and from then on so that it fills the
  // window's height, of whatever shape that is (0.517: a phone's)
  const broad = (zoom, p) => {
    if (low.matches) return Math.min(1.2 * zoom, 1.4) * height;
    if (wide.matches) { const now = camera(p, 0); return frame(p)[0] * now.across * zoom / now.zoom; }
    const near = zoom * mix(Math.min(width, 0.75 * height), mix(0.517, 0.455, ramp(p, 2.3, 3.6)) * height, ramp(p, 0, 1)), [whole, then] = fit(p);
    return then ? Math.exp(mix(Math.log(near), Math.log(whole * camera(p, 0).across), then)) : near;
  };
  // On a phone: how large it is when all of it is to be seen (px to the mm), how far that is so already, and how far the middle of what there is to see is
  // from the picture's own
  const fit = p => {
    const [left, right, up, down] = reaches(Math.max(2.6, p)), then = low.matches ? 0 : ramp(p, 1.95, 2.55);
    const whole = Math.min((width - 2 * MARGIN.side) / (left + right), (MARGIN.foot * height - bar - MARGIN.top) / (up + down));
    return [whole, then, (left - right) / 2 * whole * then, (up - down) / 2 * whole * then];
  };
  const beyond = p => wide.matches ? frame(p).slice(1) : low.matches ? [aside, 0] : fit(p).slice(2);
  // In a wide window: how large it is (px to the mm), and how far beside the middle of the window and under that of what the header leaves free. The
  // first one is where its still is. Then the camera goes close to the target, and the picture fills the window. And from the atlas on all that there
  // is to see has room between the words and the page's margin, and as much at its top as at its foot.
  const frame = p => {
    // (the atlas's finest fibers go on farther than that: more room, so that they do not run through the words)
    const { across, zoom } = camera(p, 0), high = Math.min(height, 0.82 * width), near = 0.54 * high * zoom * (1 + 0.14 * ramp(p, 1.1, 1.85)) / across;
    const [left, right, up, down] = reaches(Math.max(2.6, p)).map(mm => mm * (1 + 0.12 * (1 - ramp(p, 3, 3.45)))), edge = (width - page) / 2, from = edge + 0.375 * page, to = width - 0.6 * edge, free = height - bar;
    const whole = Math.min((to - from) / (left + right), 0.88 * free / (up + down)) * (1 + 0.04 * ramp(p, REST, END)), first = 1 - ramp(p, 0, 1), then = ramp(p, 1.9, 2.3);
    const at = [(from + to - width) / 2 + (left - right) / 2 * whole, (up - down) / 2 * whole];
    return [Math.exp(mix(mix(Math.log(near), Math.log(start[0]), first), Math.log(whole), then)), ...[0, 1].map(k => mix(mix(k ? 0 : aside, start[k + 1], first), at[k], then))];
  };
  // the names stand where the circuits end, and go with them
  const point = (p, high, size) => {
    const { zoom, across } = picture(5, p, 0), mm = size * broad(zoom, p) / across, [x, y] = beyond(p);
    labels.forEach((label, k) => {
      set(label, '--mx', `${(width / 2 + x + MARKS[k][0] * UNIT * mm).toFixed(1)}px`);
      named[k] = high * height + y - MARKS[k][1] * UNIT * mm;
      set(label, '--my', `${named[k].toFixed(1)}px`);
    });
  };

  // the question's second line as far as that, and what comes after it
  function draw(far) {
    pen = far;
    if (Math.abs(pen - drawn) > (pen % 1 ? 1e-4 : 0)) write(drawn = pen);
    for (const node of rest) set(node, '--t2', ramp(pen, 0.45, 0.9).toFixed(2));
  }
  // the words; and on a phone the shade in the picture under them, which is as high as what is still there of them. `room`: how far
  // down the picture has the window for itself, of its height
  let room = 1, shades = [];
  function read(y) {
    const side = beside();
    words.forEach((one, i) => one.draw(y, height, i ? edges[i - 1] : (bar - 6) / height, side ? 'wide' : i ? 'phone' : 'first'));
    steps[0].classList.toggle('is-early', y < BEGINS * height);
    room = 1;
    shades = [];
    const roof = Math.min(Math.max(0, rise - y), foot - y - height); // (where the picture begins in the window)
    blocks.forEach(([top, bottom], i) => {
      const [from, to] = [(top - y) / height, (bottom - y) / height], edge = edges[i], there = side ? clamp((to - edge) / 0.12) : words[i + 1].seen(y, height, edge);
      steps[i].classList.toggle('is-away', side ? to < edge : !there);
      steps[i].classList.toggle('is-gone', side ? to < edge - 0.12 : !there);
      // (the last words push the names away before they lie on them, and none comes back after them)
      room = Math.min(room, from > edge ? from : i === blocks.length - 1 ? edge - 0.06 : side ? Math.max(edge, edge + (edge - to) * 2.2) : there ? edge : 1);
      if (side || i > 1 || from > 1.2 || !there) return; // (there is nothing of the picture under the others)
      const still = words[i + 1].still(y, height), first = from < edge ? mix(edge, from, still) : from; // (the question's sentence stays longer)
      shades.push([first * height - SHADE - roof, to * height + SHADE - roof, DEEP * there, 1 / DEEP - 1]);
    });
  }
  const towards = (from, to, most) => from + clamp(to - from, -most, most);

  // Only the picture waits. Keep the last complete view until the next layer is on the GPU.
  // A stalled request gets the same static page as a failed one, after eight seconds without a new layer.
  function buffer(waiting) {
    if (waiting === Boolean(timeout)) return;
    clearTimeout(timeout);
    timeout = waiting ? setTimeout(fallback, 8000) : undefined;
    loading.textContent = waiting ? 'Loading brain view…' : '';
    stage.classList.toggle('is-buffering', waiting);
  }

  function paint(time) {
    running = 0;
    if (!seen || stopped || document.hidden) { then = 0; return; }
    // (at rest every other frame will do, and after a while one in four: what lives in the picture is slow, and the machine stays cool)
    const rests = time - moved;
    if (then && rests > 2500 && time - then < (rests > 12000 ? 58 : 25)) { running = requestAnimationFrame(paint); return; }
    const passed = then ? clamp((time - then) / 1000, 0, 0.1) : 0, y = Math.max(-60, scrollY);
    then = time;
    clock += passed;
    at = at === undefined || Math.abs(y - at) < 0.3 || Math.abs(y - at) > 1.6 * height ? y : at + (y - at) * (1 - Math.exp(-passed / 0.08));
    read(y);
    set(cue, '--w', (1 - clamp(at / 60)).toFixed(2));
    // Whoever cannot keep up gets a softer picture, not a slower one: who takes much longer for a picture than it did at best. (In Low Power Mode every
    // picture takes twice as long, whatever the page does: that is not a reason. Nor is a rest.)
    if (passed && scene && rests < 2000) { best = Math.max(0.0165, Math.min(best * 1.002, passed)); slow = passed > 1.55 * best ? slow + 1 : Math.max(0, slow - 0.3); }
    if (slow > 12 && detail > 0.4) { ratio = wide.matches ? Math.max(1, Math.min(2, ratio) - 0.5) : Math.max(1.5, ratio - 0.5); detail -= 0.2; slow = 0; }
    const [sets, done] = PEN[beside() ? 'wide' : 'phone'];
    if (writes) draw(towards(pen, clamp((sets - (row - at) / height) / (sets - done)), passed / PEN.least));
    if (scene?.lost) lose();
    if (!scene) buffer(y > height * 0.2);
    else {
      // When only a strip of the last picture remains above the map, let it
      // settle, then keep the frame so the map gets the time to draw.
      if (foot - y <= bar + height * 0.2 && scene.has('circuits') && canvas.width > 1) {
        holdAt ??= clock + 1;
        if (clock >= holdAt) { then = 0; return; }
      } else holdAt = undefined;
      const want = place(y);
      const limit = !scene.has('atlas') ? [2, 2] : !scene.has('half') ? [3, 3] : !scene.has('circuits') ? [4.52, REST] : null;
      buffer(Boolean(limit && want[0] > limit[0]));
      if (limit) {
        want[0] = Math.min(want[0], limit[0]);
        want[1] = Math.min(want[1], limit[1]);
      }
      const begins = !now || Math.abs(want[0] - now[0]) > FARTHEST;
      if (now && begins) light = 0;
      now = want.map((to, k) => (begins ? weights[k].jump(to) : weights[k].to(to, passed, k < 2 ? FASTEST : Infinity)));
      lean = lean.map((v, k) => v + (points[k] - v) * (1 - Math.exp(-passed / 0.35)));
      const roof = clamp(bar - Math.max(0, rise - y), 0, bar); // (as much of it as the header covers)
      const [q, p, high, size] = now;
      if (q > 4.5) point(p, high, size);
      const [across, below] = beyond(p);
      const state = picture(q, p, clock, { beside: wide.matches, lean });
      const under = mouse.matches ? buttons.findIndex(button => button.matches(':hover')) : -1, chosen = under < 0 ? buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true') : under;
      let before = 1, due = Object.keys(TRACES).reduce((sum, name) => sum + state[name].trace, state.circuits.reduce((sum, { grown }) => sum + Math.min(1, grown), 0) / 4);
      const trace = (from, to, least) => (begins ? to : towards(from, before > 0.9 ? to : Math.min(from, to), passed * (to < from ? 1.25 : (1 + 2.2 * due) / least)));
      for (const [name, least] of Object.entries(TRACES)) {
        due -= state[name].trace;
        state[name].trace = before = traced[name] = trace(traced[name], state[name].trace, least);
      }
      due = 0;
      state.circuits.forEach((circuit, k) => {
        circuit.grown = grown[k] = trace(grown[k], circuit.grown, SPLITS[wide.matches ? 'wide' : 'phone']);
        bright[k] += ((chosen < 0 || chosen === k ? 1 : 0.16) - bright[k]) * (1 - Math.exp(-passed / 0.12));
        circuit.light *= bright[k];
        // (each name comes with its circuit, as soon as the trace has got to where it points)
        const there = circuit.grown > (wide.matches ? 0.3 : 0.5) && (beside() || named[k] + ROOM / 2 < room * height);
        if (labels[k].hidden === there) labels[k].hidden = !there;
      });
      settle(state);
      // (whoever cannot keep up does without what shines first)
      shines += ((detail > 0.9 ? 1 : 0) - shines) * (1 - Math.exp(-passed / 0.4));
      state.glow *= shines;
      light += (1 - light) * (passed ? 1 - Math.exp(-passed / BACK) : 1);
      set(canvas, '--lit', light.toFixed(3));
      scene.draw({ ...state, shades, width, height, detail, lights: Math.max(1.2, 2 * Math.min(1, detail + 0.05)), ratio: Math.min(ratio, Math.max(wide.matches ? 2 : 1, devicePixelRatio || 1), Math.sqrt(MOST[+wide.matches] / width / height)), wide: size * broad(state.zoom, p), shift: [across, (high - 0.5) * height + below], roof, top: Math.max(bar + (wide.matches ? 40 : mix(40, 14, fit(p)[1])), roof + 64), floor: Math.max(0, rise - y) + height - innerHeight, foot: wide.matches ? 0 : FOOT * height });
      set(spot, '--on', (q < 3 ? state.on : 0).toFixed(2));
      if (names) set(names, '--on', (q > 3 ? state.on : 0).toFixed(2));
    }
    running = requestAnimationFrame(paint);
  }
  function wake() { if (place && !running && !stopped && seen) running = requestAnimationFrame(paint); }

  function lose() {
    scene = null; // once more
    now = null;
    canvas.remove();
    stage.classList.remove('is-drawn');
    first.classList.remove('is-drawn');
    setTimeout(make);
  }
  function fallback() {
    if (stopped) return;
    // The static figures have their own height. Keep the reader's paragraph in place.
    const anchor = [...document.querySelectorAll('main h2, main .story-step__text, main .home-links, footer')].find(el => {
      const box = el.getBoundingClientRect();
      return box.bottom > header.offsetHeight && box.top < innerHeight && Number(getComputedStyle(el).opacity) > 0.1 &&
        (!beside() || Number(getComputedStyle(el.querySelector('.story-word:last-child') ?? el).opacity) > 0.1);
    });
    const top = anchor?.getBoundingClientRect().top;
    stop();
    drop = keepStills(frames);
    if (anchor) {
      const change = anchor.getBoundingClientRect().top - top;
      scrollTo({ top: scrollY + change, behavior: 'instant' });
    }
  }
  async function make() {
    if (stopped) return;
    const attempt = document.createElement('canvas');
    canvas = attempt;
    canvas.className = 'story-stage__canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', first.querySelector('img').alt);
    try {
      const made = ++tries < 4 && createScene(canvas, { circuits });
      if (!made) throw new Error('No WebGL 2, or not for long');
      for (const [n, [part, ...more]] of PARTS.entries()) {
        await made.add(part, urls, ...more);
        if (stopped || made.lost) {
          made.close();
          if (!stopped && n <= 1) fallback();
          return;
        }
        if (timeout) {
          clearTimeout(timeout);
          timeout = setTimeout(fallback, 8000);
        }
        if (n !== 1) continue;
        // (the first picture can be drawn: it takes over from its still; the rest comes while one reads)
        clock = 0;
        scene = made;
        stage.append(canvas);
        startLayout();
        preload(urls);
        wake();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (stopped || scene !== made) return;
          stage.classList.add('is-drawn');
          first.classList.add('is-drawn');
        }));
      }
    } catch (error) {
      if (canvas !== attempt) return;
      fallback();
    }
  }

  const here = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) { buffer(false); scene?.rest(); }
    then = 0;
    wake();
  }, { rootMargin: '30px 0px' });
  // (once the question has gone by, its line is there, also for who comes back to it)
  const reading = new IntersectionObserver(([entry]) => {
    if (!writes || !entry.isIntersecting) draw(entry.boundingClientRect.top < 0 ? 1 : 0);
    writes = entry.isIntersecting;
    wake();
  });
  here.observe(act);
  reading.observe(question);
  // WebKit can lay out the entire page for each word while the fonts are loading.
  // Wait for the fonts unless the first live frame or an interaction needs the layout sooner.
  const layout = new ResizeObserver(measure);
  function startLayout() {
    if (place || stopped) return;
    measure();
    addEventListener('resize', measure);
    layout.observe(stage);
    for (const step of act.querySelectorAll('.story-step')) layout.observe(step);
  }
  const woken = () => { if (document.hidden) buffer(false); then = 0; wake(); };
  const scrolled = () => { moved = performance.now(); startLayout(); wake(); };
  // (a mouse turns the picture a little, as if one leaned to that side to look)
  const pointed = event => {
    if (event.pointerType !== 'mouse') return;
    points = [event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1];
    scrolled();
  };
  const descend = () => {
    startLayout();
    scrollTo({ top: blocks[0][0] - (wide.matches ? 0.44 : 0.6) * height, behavior: 'smooth' });
  };
  document.addEventListener('visibilitychange', woken);
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('pointermove', pointed, { passive: true });
  wide.addEventListener('change', cite);
  cue.addEventListener('click', descend);
  document.fonts.ready.then(startLayout);
  labels.forEach(label => { label.hidden = true; });
  // The first picture's still is what the first screen waits for; the rest comes after it.
  const cover = first.querySelector('img');
  (cover.complete ? Promise.resolve() : new Promise(done => {
    cover.addEventListener('load', done, { once: true });
    cover.addEventListener('error', done, { once: true });
  })).then(make);

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    cancelAnimationFrame(running);
    for (const observer of [here, reading, layout]) observer.disconnect();
    document.removeEventListener('visibilitychange', woken);
    removeEventListener('scroll', scrolled);
    removeEventListener('pointermove', pointed);
    removeEventListener('resize', measure);
    wide.removeEventListener('change', cite);
    cue.removeEventListener('click', descend);
    asks.textContent = asked;
    write(1);
    scene?.close();
    stage.remove();
    home.append(legend);
    for (const one of media) { one.removeAttribute('aria-label'); one.closest('.story-step').prepend(one); }
    for (const end of ends) end.remove();
    labels.forEach(label => { label.hidden = false; });
    first.classList.remove('is-drawn');
    for (const step of steps) step.classList.remove('is-away', 'is-gone', 'is-early');
    for (const one of words) one.stop();
    for (const [node, props] of written) for (const name of Object.keys(props)) node.style.removeProperty(name);
    story.classList.remove('has-shot');
  }
  return () => { stop(); drop?.(); };
}
