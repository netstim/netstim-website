// Wide mouse-driven windows use two pinned scenes. The touch layout scrolls
// the text, illustrations and book together in normal document flow.
// What a step does depends on its kind:
//   picture   a picture beside its words (on a narrow window: above them)
//   film      black, the film over the whole window: the scroll moves through it while it lies there (it is
//             scrubbed, never played)
//   question  black; a second line is written by hand after the first, then the rest comes
//   live      the three pictures the browser draws itself (assets/js/story/gl.js) share one canvas; their
//             stills stand in until it can draw, and for good where it cannot
//   reach     Lead-DBS figures and one quotation at a time, with its attribution
//   covers    each journal cover flies in to its place in a wall
//   book      the closed book comes to the middle and opens, and the scroll goes on from there. Its leaves
//             are the reader's to turn: a click on a page, the buttons under the book or the arrow keys
//             (in a narrow window one page at a time: the view goes from the right page to the left).
//             The button with the cross goes on to the next step
//   news      the front page of a newspaper's site is printed on newsprint: masthead, lead, rail
//   podcast   the plug comes out of the logo's lamp and draws the cable behind it to its place; the lamp
//             goes on; then the guests. Choosing a guest plays the episode in a player that stays at the
//             bottom of the window (assets/js/story/player.js), live or not
//   latte     the journal club's logo comes together: the cup, the coffee, the brain in its foam, the
//             electrode that stirs it, the lettering
//   place     the campus is drawn, building by building, while the view comes round and closer
//             (assets/js/story/campus.js); where that cannot be, the drawing's own lines are drawn
import { createBrain } from './story/gl.js';
import { followFigure } from './story/illustrations.js';
import { createCampus } from './story/campus.js';
import { animateReader, exploreCircuits, quoteNavigation } from './story/reader.js';
import { createPlayer } from './story/player.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)');
const roomy = matchMedia('(min-height: 560px)');
const pointer = matchMedia('(hover: hover) and (pointer: fine)');
// A step that builds a picture (the covers, the book, the newspapers, the podcast, the journal club, the
// campus) begins as its layer comes out of the ground (EARLY window heights before its words lie still), so
// that it is never shown empty, and is done REST window heights before the next comes: each lies finished
// as long.
const EARLY = 0.3;
const REST = 0.1;
// Distances in viewport heights. Adjacent steps on the same stage overlap for the duration of a swap.
const GAP = 0.7;
const SWAP = 0.5;
// In the black scene the change is longer and the two overlap (the picture of the next comes while the one
// before is still going), so that it is never a cut through black: there it is NIGHT_SWAP window heights.
const NIGHT_SWAP = 0.8;
const sw = step => (step.kind === 'book' ? SWAP : NIGHT_SWAP);
// Smooth wheel increments on the desktop stage.
const GLIDE = 72;
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => x * x * (3 - 2 * x);
const easeOut = x => 1 - (1 - x) ** 3;
const ramp = (x, from, to) => ease(clamp((x - from) / (to - from)));
const rampOut = (x, from, to) => easeOut(clamp((x - from) / (to - from)));
// a custom property is written only when its value changes
const written = new WeakMap();
const set = (el, name, value) => {
  if (!el) return;
  const text = String(value);
  const props = written.get(el) ?? written.set(el, {}).get(el);
  if (props[name] === text) return;
  props[name] = text;
  el.style.setProperty(name, text);
};
// A thing that moves and changes its size on the way (a newspaper, a guest, the book) is drawn once and only
// moved while it moves (`is-moving`: will-change in story.css); otherwise the browser draws its type and
// pictures again at every size, which takes longer than a frame. Once still, it is drawn again, sharp.
const moving = (el, e) => el.classList.toggle('is-moving', e > 0 && e < 1);
// the same scatter on every visit: a number from 0 to 1 for the nth thing
const scatter = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

for (const story of document.querySelectorAll('[data-story]')) {
  const header = document.querySelector('.site-header');
  const steps = [...story.querySelectorAll('[data-story-step]')].map(el => {
    const media = el.querySelector('[data-story-media]');
    return {
      el,
      kind: el.dataset.storyStep,
      track: el.querySelector('[data-story-track]'),
      words: el.querySelector('[data-story-words]'),
      media,
      tagline: el.querySelector('[data-story-tagline]'),
      night: el.classList.contains('story-step--night'),
      img: media?.querySelector('.story-frame img'),
      video: media?.querySelector('[data-story-video]'),
      caption: media?.querySelector('figcaption'),
      whole: !!media?.querySelector('.story-frame--whole'),
    };
  });
  const last = steps.length - 1;
  if (last < 1) continue;
  const lives = steps.filter(step => step.kind === 'live');
  // On phones the brain's pictures come before the text that explains them. Keep
  // screen-reader and tab order in sync and retain the full citations.
  function arrangeFigures() {
    for (const {el, media, caption} of lives) {
      if (wide.matches) {
        if (el.firstElementChild === media) el.append(media);
        const note = caption?.querySelector('details');
        if (note) caption.replaceChildren(...note.querySelector('.story-note').childNodes);
      } else {
        el.prepend(media);
        if (!caption) continue;
        const note = document.createElement('details');
        const label = document.createElement('summary');
        label.setAttribute('aria-label', 'Figure and source for ' + el.querySelector('h2').textContent);
        const line = document.createElement('p');
        line.className = 'story-note';
        line.append(...caption.childNodes);
        note.append(label, line);
        caption.append(note);
      }
    }
    // In the light half a chapter is its name, its words, what there is to see and then the way to more, for the
    // keyboard too. On a wide window the links stand with the words.
    for (const {el, words} of steps) {
      const links = el.closest('.story-act--last') && el.querySelector('.home-links');
      if (links) (wide.matches ? words : el).append(links);
    }
  }
  arrangeFigures();
  wide.addEventListener('change', arrangeFigures);
  // The opening and the film share an image on desktop. Every later step on the
  // same background overlaps its predecessor by the length of their transition.
  const opens = steps[1].kind === 'film';
  const scenes = [...story.querySelectorAll('.story-act')];
  scenes.forEach((box, n) => {
    const scene = steps.filter(step => step.el.parentElement === box);
    if (!scene.length) return;
    const first = steps.indexOf(scene[0]);
    const ground = box.querySelector('.story-ground');
    set(box, '--row', first + 1);
    set(box, '--gap', GAP);
    // (a window, the steps, a window: see story.css; the first scene reaches no further up than the story.
    // A later scene's window above its first track is what lets its ground cover the whole layer as soon as
    // the change into it begins: without it, the ground could not reach above that track's top and came up
    // from the bottom with a hard edge, and the scene began a window early, cutting the step before short)
    set(box, 'grid-template-rows', `${first ? 'var(--stage-h)' : '0px'} repeat(${scene.length}, auto) ${n < scenes.length - 1 ? 'var(--tail, var(--stage-h))' : '0px'}`);
    set(ground, 'grid-row', `1 / span ${scene.length + 2}`);
    scene.forEach((step, k) => {
      step.scene = first;
      step.after = first + scene.length;
      step.joins = k > 0;
      step.swap = step.joins && !(opens && first + k === 1);
      step.box = { ground, steps: scene.length };
      set(step.el, '--row', k + 2);
      set(step.el, '--gap', step.swap ? -sw(step) : GAP);
    });
  });
  const nights = steps.filter(step => step.night);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  // the header's black backdrop: its own layer behind the bar's contents so opacity animates on the
  // compositor in sync with the black act's ground instead of repainting background color-mix every frame
  let nightBg = null;
  if (nights.length && header) {
    nightBg = document.createElement('div');
    nightBg.className = 'site-header__night';
    nightBg.setAttribute('aria-hidden', 'true');
    header.prepend(nightBg);
  }
  const covers = [...story.querySelectorAll('[data-story-covers] > li')];
  const guests = [...story.querySelectorAll('[data-story-guests] > li')];
  const logo = story.querySelector('[data-story-logo]');
  // The logo's cable (one line of straight pieces, from the lamp to the plug) and its plug, which goes along
  // with the line's end. Only the part of the line behind the plug is drawn: the script writes that part
  // as the path. (Not as a dash of the whole line: Safari draws such a long line whole whatever its dash.)
  // `wire` is the whole line: its points and how far along it each lies; `lead` where the plug sits when
  // the cable is whole, and which way the cable runs into it.
  const glow = logo ? [...logo.querySelectorAll('.is-glow')] : [];
  const cable = logo?.querySelector('.is-cable');
  const plug = logo?.querySelector('.is-plug');
  const TANGENT = 18; // user units of the cable over which its direction is taken
  let wire = null;
  let lead = null;
  // the point at a distance along the wire, and the number of the last point before it
  const wireAt = far => {
    const { points, along } = wire;
    let low = 0, high = points.length - 1;
    while (high - low > 1) { const mid = (low + high) >> 1; if (along[mid] <= far) low = mid; else high = mid; }
    const t = clamp((far - along[low]) / (along[high] - along[low] || 1));
    return { x: points[low][0] + (points[high][0] - points[low][0]) * t, y: points[low][1] + (points[high][1] - points[low][1]) * t, last: low };
  };
  // Hugo minifies the inline SVG into relative and H/V commands, sometimes with exponents. Read its
  // geometry through SVG instead of treating its numbers as absolute x/y pairs. Two user units are less
  // than half a pixel at the logo's largest size; the completed cable keeps its exact path. Reading a long
  // line point by point takes a while, so it is read in parts while the browser is idle, from when the
  // podcast comes near (`all`: what is left at once, should the cable be needed before).
  let reading = null;
  const readWire = (deadline, all = false) => {
    if (wire || !cable) return;
    if (!reading) {
      const length = cable.getTotalLength();
      reading = { d: cable.getAttribute('d'), length, count: Math.ceil(length / 2), along: [], points: [] };
    }
    const r = reading;
    while (r.points.length <= r.count && (all || r.points.length % 64 || deadline.timeRemaining() > 2)) {
      const far = r.points.length * r.length / r.count;
      const p = cable.getPointAtLength(far);
      r.along.push(far);
      r.points.push([p.x, p.y]);
    }
    if (r.points.length <= r.count) { idle(readWire, { timeout: 1000 }); return; }
    wire = { d: r.d, points: r.points, along: r.along, length: r.length };
    reading = null;
    const tip = wireAt(wire.length);
    const before = wireAt(wire.length - TANGENT);
    lead = { x: tip.x, y: tip.y, angle: Math.atan2(tip.y - before.y, tip.x - before.x) };
  };
  const plugAt = run => {
    if (!cable || !plug) return;
    if (!wire) readWire(null, true);
    if (run >= 1) {
      plug.removeAttribute('transform');
      cable.setAttribute('d', wire.d);
      return;
    }
    const far = run * wire.length;
    const tip = wireAt(far);
    const here = wireAt(Math.max(far, TANGENT));
    const before = wireAt(Math.max(far, TANGENT) - TANGENT);
    const turn = (Math.atan2(here.y - before.y, here.x - before.x) - lead.angle) * 180 / Math.PI;
    plug.setAttribute('transform', `translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)}) rotate(${turn.toFixed(1)}) translate(${-lead.x.toFixed(1)} ${-lead.y.toFixed(1)})`);
    // (of the points read, every `wireEvery`th: about half a pixel apart where the logo is small, as on a phone,
    // so that a frame does not write and read again a line of thousands of points)
    let d = 'M';
    for (let k = 0; k <= tip.last; k += wireEvery) d += `${k ? 'L' : ''}${wire.points[k][0]} ${wire.points[k][1]}`;
    cable.setAttribute('d', `${d}L${tip.x.toFixed(1)} ${tip.y.toFixed(1)}`);
  };
  let ran = -1;
  // how many of the wire's points to step over as its part is drawn (`fit`: from the logo's size on screen)
  let wireEvery = 1;
  // a guest's link plays the episode here (a click that asks for a new tab or window gets the episode's page)
  const template = story.querySelector('template[data-story-player]');
  const player = template && createPlayer(template);
  story.querySelector('[data-story-guests]')?.addEventListener('click', event => {
    const link = event.target.closest('a[data-story-episode]');
    if (!link || !player || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    player.open(link);
  });
  // Handwriting: a tagline's lines in the order they are written, each with its length and where along
  // the whole it begins (the pen is lifted for LIFT between two lines). `write` draws them as far as the
  // pen has come, 0 to 1; a line not yet begun is hidden (a round cap would show as a dot).
  const LIFT = 70; // in the letters' units (1000 to the em)
  const write = (step, far) => {
    if (!step.strokes) {
      let from = 0;
      step.strokes = [...step.tagline.querySelectorAll('path')].map(el => {
        const stroke = { el, length: el.getTotalLength(), from, done: 1 };
        from += stroke.length + LIFT;
        return stroke;
      });
      step.inked = from - LIFT;
    }
    for (const stroke of step.strokes) {
      const done = far >= 1 ? 1 : clamp((far * step.inked - stroke.from) / stroke.length);
      if (done === stroke.done) continue;
      stroke.done = done;
      stroke.el.style.visibility = done > 0 ? '' : 'hidden';
      stroke.el.style.strokeDasharray = done < 1 ? `${stroke.length.toFixed(1)} ${(stroke.length + 100).toFixed(1)}` : '';
      stroke.el.style.strokeDashoffset = done < 1 ? (stroke.length * (1 - done)).toFixed(1) : '';
    }
    return step.strokes.length > 0;
  };
  // the parts of the journal club's logo
  const latte = story.querySelector('[data-story-latte]');
  const brew = latte && {
    cup: latte.querySelector('.story-latte__cup svg'),
    art: latte.querySelector('.is-art'),
    lead: latte.querySelector('.is-lead'),
    line: latte.querySelector('.is-line'),
    letters: [...latte.querySelectorAll('.is-name path')],
    claim: latte.querySelector('.is-claim'),
  };
  const drawing = story.querySelector('[data-story-drawing]');
  const legend = story.querySelector('[data-story-legend]');
  // each entry's colour is its tract's own
  for (const item of legend?.children ?? []) set(item, '--dot', `rgb(${item.dataset.color})`);
  const book = story.querySelector('[data-story-book]');
  const leaves = book ? [...book.querySelectorAll('[data-story-leaf]')] : [];
  const pages = book ? [...book.querySelectorAll('.story-page')] : [];
  const papers = [...story.querySelectorAll('[data-story-papers] > li')];
  const sheet = story.querySelector('[data-story-sheet]');
  // The campus from a moving view: a canvas over the layer, drawn from the buildings as numbers once they
  // are here. Its colours and type are the drawing's own (the SVG's).
  let campus = null;
  let seenAs = null; // how far the campus was last drawn
  const loadCampus = async () => {
    const url = drawing?.dataset.storyCampus;
    if (!url || campus !== null) return;
    campus = false;
    try {
      const data = await (await fetch(url)).json();
      const canvas = document.createElement('canvas');
      canvas.className = 'story-campus';
      canvas.setAttribute('aria-hidden', 'true');
      drawing.before(canvas);
      const of = (selector, property) => getComputedStyle(drawing.querySelector(selector))[property];
      let style = null;
      const look = () => {
        style ||= { ink: of('.is-face', 'stroke'), face: of('.is-face', 'fill'), named: of('.is-named', 'fill'), namedLine: of('.is-named', 'stroke'), ground: of('.is-ground', 'stroke'), font: `500 ${wide.matches ? 14 : 12}px ${getComputedStyle(drawing).fontFamily}` };
        return style;
      };
      campus = createCampus(canvas, drawing, data, look) || false;
      // another theme, another width: read the look again and draw again
      const again = () => { style = null; seenAs = null; queue(); };
      wide.addEventListener('change', again);
      again();
    } catch { campus = false; }
  };
  // Lead-DBS in one picture: a few numbers, which count up to the values the page was built with, a note,
  // and what others say about it.
  const reach = steps.find(step => step.kind === 'reach');
  const figures = reach ? [...reach.media.querySelectorAll('[data-story-figure]')].map(el => ({ el, text: el.textContent, end: Number(el.textContent.replace(/\D/g, '')) })) : [];
  const voices = reach ? [...reach.media.querySelectorAll('[data-story-quote]')] : [];
  const reachLine = reach?.media.querySelector('[data-story-figures]');
  const reachNote = reach?.media.querySelector('[data-story-reachnote]');
  const thousands = new Intl.NumberFormat('en');
  // the drawing's lines, in the order they are drawn
  const strokes = drawing ? [...drawing.querySelectorAll('path, line, polyline')] : [];
  strokes.forEach((el, k) => {
    el.setAttribute('pathLength', '1');
    set(el, '--at', (0.86 * k / Math.max(1, strokes.length - 1)).toFixed(4));
  });
  // each cover flies in from the depth of the page, rising slightly from below with the scroll, the newest first
  const coverSpec = covers.map((_, k) => ({
    dx: (scatter(k) - 0.5) * 0.32,
    dy: 0.08 + scatter(k + 40) * 0.16,
    dz: -Math.round(240 + scatter(k + 80) * 420),
    ry: Math.round((scatter(k + 120) - 0.5) * 32),
    rz: Math.round((scatter(k + 160) - 0.5) * 12),
    x: 0, y: 0, dxPx: 0, dyPx: 0,
  }));
  covers.forEach((el, k) => {
    set(el, '--dz', `${coverSpec[k].dz}px`);
    set(el, '--ry', `${coverSpec[k].ry}deg`);
    set(el, '--rz', `${coverSpec[k].rz}deg`);
  });

  let live = false;
  let tops = [];
  let heights = [];
  let filmBox = { mediaW: 0, excess: 0 };
  // how long step i lies still under the header, in window heights
  const span = i => Math.max(0, heights[i] - room) / room;
  // from when to when step i has the scene to itself, in window heights past the header: a step that
  // shares its scene with the one before or after is still changing with it for SWAP
  const alone = i => [steps[i].swap ? sw(steps[i]) : 0, span(i) - (steps[i + 1]?.swap ? sw(steps[i + 1]) : 0)];
  // how far step i has built its picture (`held`: see above): from `early` window heights before it lies
  // still (in a shared scene: from `late` of the change into it) until REST before the next one begins
  const buildStart = (step, early = EARLY, late = 0.5) => step.swap ? sw(step) * late : -early;
  const built = (i, held, early, late) => {
    const from = buildStart(steps[i], early, late);
    return clamp((held - from) / Math.max(0.1, alone(i)[1] - REST - from));
  };
  let room = 0; // the window under the header, at its smallest (a phone's browser bars shown), so that
  // nothing jumps when the bars come and go
  let stage = 0; // the room the words have
  let head = 0; // the header's height
  let queued = 0;

  const measureFilm = () => {
    const film = steps.find(step => step.kind === 'film');
    const frame = film?.media?.firstElementChild;
    if (!frame) return;
    const fw = frame.clientWidth || story.clientWidth * 0.74;
    const fh = frame.clientHeight || stage;
    const mediaW = Math.max(fw, Math.ceil(fh * 16 / 9));
    const excess = Math.max(0, mediaW - fw);
    filmBox = { mediaW, excess };
    set(frame, '--fw', excess > 0 ? `${mediaW}px` : '');
  };

  const measure = () => {
    head = header ? header.offsetHeight : 0;
    stage = steps[0].words.parentElement.clientHeight || innerHeight - head;
    room = stage;
    // (a step that shares its scene overlaps the one before by a window and SWAP: it is that much higher,
    // so that it lasts as long as it would otherwise; the first step of a multi-step light scene also
    // compensates for the overlap taken by the step after it so its own stay is not cut short)
    steps.forEach((step, i) => {
      const nextOverlap = !step.swap && !step.joins && steps[i + 1]?.swap ? 100 * sw(steps[i + 1]) : 0;
      set(step.track, '--len', Math.round(Number(step.el.dataset.len || 150)) + (step.swap ? 100 * (GAP + sw(step)) : nextOverlap));
    });
    fitWords();
    fitReach();
    fitNews();
    fitPodcast();
    tops = steps.map(step => step.track.getBoundingClientRect().top + scrollY);
    heights = steps.map(step => step.track.offsetHeight);
    measureFilm();
    wall();
    shelf();
    if (brain.canvas) { brain.cw = brain.canvas.clientWidth; brain.ch = brain.canvas.clientHeight; }
    if (campus) { campus.resize(); seenAs = null; }
  };

  const fitWords = () => {
    for (const step of steps) {
      if (!step.tagline) continue;
      const next = step.tagline.nextElementSibling;
      const height = step.words.offsetHeight;
      step.drop = [((next ? next.offsetTop : height) - step.tagline.offsetTop) / 2, next ? (height - next.offsetTop) / 2 : 0];
    }
  };
  const fitReach = () => {
    if (!reach?.near) return;
    const box = reach.media.firstElementChild;
    box.classList.remove('is-tight');
    if (box.scrollHeight > box.clientHeight + 1) box.classList.add('is-tight');
  };
  const fitNews = () => {
    // The newspaper: what the room over the link does not hold is trimmed progressively so the sheet never
    // touches the link — batched height reads avoid 6+ forced synchronous layouts when the step comes near.
    const news = steps.find(step => step.kind === 'news');
    if (!news?.near || !sheet) return;
    papers.forEach(el => el.classList.remove('is-out'));
    sheet.classList.remove('is-tight');
    const free = stage - news.words.offsetHeight - 52;
    if (sheet.offsetHeight <= free) return;
    sheet.classList.add('is-tight');
    if (sheet.offsetHeight > free) for (let k = 3; k < papers.length; k++) papers[k].classList.add('is-out');
  };
  const fitPodcast = () => {
    const podcast = steps.find(step => step.kind === 'podcast');
    if (!podcast?.near || !guests.length) return;
    const drawnAt = logo?.clientWidth / (logo?.querySelector('svg')?.viewBox.baseVal.width || 0);
    wireEvery = drawnAt > 0 ? clamp(Math.floor(0.5 / (2 * drawnAt)), 1, 4) : 1;
    guests.forEach(el => el.classList.remove('is-out'));
    const list = guests[0].parentElement;
    const gap = parseFloat(getComputedStyle(list.parentElement).rowGap) || 0;
    // while the logo is alone it stands in the middle of the room the guests will share with it (--lift)
    const podcastLift = Math.round((list.offsetHeight + gap) / 2);
    set(logo, '--lift', `${podcastLift}px`);
  };

  // The wall of covers: as many columns as make the covers largest in the room under the step's words.
  const wall = () => {
    if (!covers.length) return;
    const step = steps.find(s => s.kind === 'covers');
    const across = story.clientWidth;
    const gap = 18;
    const side = Math.max(24, (across - Math.min(across - 48, 1280)) / 2);
    const top = step.words.offsetHeight + 72;
    const width = across - 2 * side;
    const height = stage - top - 28;
    const shape = 0.76; // a cover's width for its height
    let best = { size: 0 };
    for (let columns = 3; columns <= covers.length; columns++) {
      const rows = Math.ceil(covers.length / columns);
      const size = Math.min((width - (columns - 1) * gap) / columns, shape * (height - (rows - 1) * gap) / rows);
      if (size > best.size) best = { size, columns, rows };
    }
    const { size, columns, rows } = best;
    const tall = size / shape;
    const y0 = top + Math.max(0, (height - rows * tall - (rows - 1) * gap) / 2);
    covers.forEach((el, k) => {
      const row = Math.floor(k / columns);
      const inRow = row === rows - 1 ? covers.length - row * columns : columns;
      const x0 = side + (width - inRow * size - (inRow - 1) * gap) / 2;
      const spec = coverSpec[k];
      spec.x = Math.round(x0 + (k % columns) * (size + gap));
      spec.y = Math.round(y0 + row * (tall + gap));
      spec.dxPx = Math.round(spec.dx * across);
      spec.dyPx = Math.round(spec.dy * stage);
      set(el, '--x', `${spec.x}px`);
      set(el, '--y', `${spec.y}px`);
      set(el, '--dx', `${spec.dxPx}px`);
      set(el, '--dy', `${spec.dyPx}px`);
      set(el, '--cw', `${Math.floor(size)}px`);
    });
  };

  // Scrolling brings the book to the middle (MOVE) and opens the cover (COVER).
  // After that the visitor turns the pages, from flip.pos to flip.to.
  const MOVE = [0.2, 0.62];
  const COVER = [0.32, 0.78];
  const bar = story.querySelector('[data-story-bookbar]');
  const count = bar?.querySelector('[data-story-count]');
  const flip = { pos: 0, from: 0, to: 0, start: 0, time: 0, running: 0 };
  let shelved = null;
  const shelf = () => {
    const step = steps.find(s => s.kind === 'book');
    if (!step || leaves.length < 2) return;
    const across = story.clientWidth;
    const height = 0.82 * stage - 40;
    const lw = Math.min((across - 56) / 2, height * 0.84);
    const lh = Math.min(height, lw * 1.4);
    const middle = (stage - 56) / 2;
    set(book, '--lw', `${Math.round(lw)}px`);
    set(book, '--lh', `${Math.round(lh)}px`);
    set(bar, '--bar', `${Math.round(middle + lh / 2 + 10)}px`);
    const small = Math.min(0.8, 0.4 * across / lw);
    const closed = { x: 0.735 * across - small * lw / 2, y: stage / 2, s: small };
    shelved = { closed, across, middle, last: leaves.length - 2 };
    flip.pos = flip.to = Math.min(Math.round(flip.to), shelved.last);
    if (step.near) setType();
  };
  // The size of type at which the lines of every page of the Contents fit it: one size, as in a printed book.
  // It is searched for once for a leaf size, while the browser is idle (the book is far down the page
  // then): every try sets all pages to one size and lays them out once, and each idle moment takes as
  // many tries as it has room for, and none while the page is being scrolled.
  const printed = pages.filter(page => !page.classList.contains('story-page--title'));
  const TRIES = 8; // from 5 to 20px: to a tenth of a pixel
  let typed = ''; // the leaf size the type was found for
  let search = null;
  // (where there is no idle callback, as in Safari, one try at a time)
  const idle = globalThis.requestIdleCallback ?? (fn => setTimeout(() => fn({ timeRemaining: () => 0 }), 16));
  let scrolled = 0; // when the page was last scrolled
  const typeStep = deadline => {
    if (!live || !search) return;
    // A try lays out every page of the book, which on a phone takes longer than a frame: while the page is
    // being scrolled the search waits for a pause, unless the book is about to show (`soon`).
    if (!search.soon && performance.now() - scrolled < 150) { setTimeout(() => idle(typeStep, { timeout: 400 }), 100); return; }
    const size = `${book.style.getPropertyValue('--lw')}x${book.style.getPropertyValue('--lh')}`;
    if (search.size !== size) Object.assign(search, { size, low: 5, high: 20, n: 0 });
    do {
      const mid = (search.low + search.high) / 2;
      for (const page of printed) page.style.setProperty('--type', `${mid}px`);
      if (printed.some(page => page.scrollHeight > page.clientHeight + 1)) search.high = mid; else search.low = mid;
    } while (++search.n < TRIES && deadline.timeRemaining() > 6);
    if (search.n < TRIES) { idle(typeStep, { timeout: 400 }); return; }
    for (const page of printed) page.style.setProperty('--type', `${search.low.toFixed(2)}px`);
    typed = search.size;
    search = null;
  };
  const setType = () => {
    if (search || !printed.length || typed === `${book.style.getPropertyValue('--lw')}x${book.style.getPropertyValue('--lh')}`) return;
    search = { size: '' };
    idle(typeStep, { timeout: 400 });
  };
  const bookAt = (i, held) => built(i, held, 0, 1); // (its words are read first: it starts once it lies still)
  const leafing = now => {
    flip.running = 0;
    const t = clamp((now - flip.start) / flip.time);
    // (fast at first: the leaf answers the tap at once, and a second tap before it lies keeps it going)
    flip.pos = flip.from + (flip.to - flip.from) * (1 - (1 - t) ** 3);
    if (t < 1) flip.running = requestAnimationFrame(leafing);
    render(now);
  };
  // leaf to a page (a spread in a wide window); false if the book has no such page
  const leafTo = to => {
    if (!shelved || to < 0 || to > shelved.last || to === flip.to) return false;
    Object.assign(flip, { from: flip.pos, to, start: performance.now(), time: 520 * Math.sqrt(Math.abs(to - flip.pos)) });
    flip.running ||= requestAnimationFrame(leafing);
    return true;
  };
  const bookMedia = book?.closest('[data-story-media]');
  const bookOpacity = (i, held) => 1 - ramp(bookAt(i, held), 0.16, 0.3);
  const bookOpen = () => !!bookMedia?.classList.contains('is-open');
  // a click on the book before it lies open brings it there; a click on a page then turns it (the left
  // page, or the left half of a narrow window: back); so do the buttons and, while the book or a button
  // has the keyboard, the arrow keys. (On the plain page the book is a row that the same keys scroll.)
  book?.addEventListener('click', event => {
    if (!live || !shelved || !event.target.closest('.story-leaf__face') || event.target.closest('a')) return;
    const i = steps.findIndex(s => s.kind === 'book');
    // (to where it lies open)
    if (!bookOpen()) scrollTo({ top: tops[i] + (alone(i)[1] - REST / 2) * room - head, behavior: 'smooth' });
    else leafTo(flip.to + (event.clientX > story.clientWidth / 2 ? 1 : -1));
  });
  bar?.addEventListener('click', event => {
    if (!live || !bookOpen()) return;
    const by = event.target.closest('[data-story-leafs]')?.dataset.storyLeafs;
    if (by) leafTo(flip.to + Number(by));
    // close: on to the next step
    const i = steps.findIndex(s => s.kind === 'book');
    if (event.target.closest('[data-story-skip]') && steps[i + 1]) scrollTo({ top: tops[i + 1] - head, behavior: 'smooth' });
  });
  bookMedia?.addEventListener('keydown', event => {
    if (!live || !bookOpen() || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    if (leafTo(flip.to + (event.key === 'ArrowRight' ? 1 : -1))) event.preventDefault();
  });

  // the film follows the scroll: the latest wish wins, one seek at a time
  const seek = step => {
    const video = step.video;
    if (!live || !step.loading || video.readyState < 2 || video.seeking || !(video.duration > 0)) return;
    const time = clamp(step.wish ?? 0) * (video.duration - 0.1);
    if (Math.abs(video.currentTime - time) > 0.03) video.currentTime = time;
    else video.classList.add('is-ready');
  };
  const load = step => {
    if (step.loading || navigator.connection?.saveData) return;
    step.loading = true;
    const video = step.video;
    // a larger file for a larger window
    const src = video.dataset.storyWide || video.getAttribute('src');
    video.hidden = false;
    video.muted = true;
    video.addEventListener('loadeddata', () => seek(step));
    video.addEventListener('seeked', () => seek(step));
    // Fetch the whole file first, so that a seek is answered from the browser's cache. (Not as a blob: the site's
    // content security policy allows films from its own address only.)
    const show = () => { video.src = src; video.load(); };
    fetch(src).then(answer => answer.blob()).then(show, show);
  };

  // The live pictures: one canvas over their stills, with a caption of its own that says what the step's
  // still says. It is made when the reader reaches the step before the question, and shown once it can draw.
  const brain = { state: 'idle', at: null, mix: 0, shown: 0, fade: 1, px: 0, py: 0, wantX: 0, wantY: 0, running: 0, then: 0 };
  const prepare = () => {
    if (brain.state !== 'idle' || !lives.length || navigator.connection?.saveData) return;
    // the stills under it keep their alternative texts and captions for screen readers
    const layer = document.createElement('figure');
    layer.className = 'story-media story-media--canvas is-near';
    layer.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    canvas.className = 'story-canvas';
    const caption = document.createElement('figcaption');
    layer.append(canvas, caption);
    // in their box, across their rows: it stays under the header while they pass, over their stills and
    // under their words (story.css)
    const act = lives[0].box;
    if (!act) { brain.state = 'failed'; return; }
    act.ground.after(layer);
    set(layer, 'grid-row', `1 / span ${act.steps + 2}`);
    const data = story.dataset;
    let made = null;
    try {
      made = createBrain(canvas, { focus: data.liveFocus, circuits: data.liveCircuits, connectome: [data.liveConnectome, data.liveMore] }, { dense: true, circuits: JSON.parse(data.liveView) });
    } catch { made = null; }
    if (!made) { brain.state = 'failed'; layer.remove(); return; }
    Object.assign(brain, { state: 'loading', layer, canvas, caption, made, cw: canvas.clientWidth, ch: canvas.clientHeight });
    made.load().then(() => {
      brain.state = 'ready';
      brain.since = performance.now();
      queue();
    }).catch(() => { brain.state = 'failed'; layer.remove(); });
  };
  // Ask for everything at once, in the order of the story: the film, the data of the live pictures, then
  // every picture (a picture marked lazy would wait until its layer is drawn).
  let fetched = false;
  const fetchAll = () => {
    if (fetched || navigator.connection?.saveData) return;
    fetched = true;
    for (const step of steps) if (step.video) load(step);
    prepare();
    for (const img of story.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager';
    loadCampus();
  };
  // where the reader is in the live steps: 0 at the first one's beginning, 1 at the second's, and so on;
  // below 0 in the step before them
  const liveAt = y => {
    const first = steps.indexOf(lives[0]);
    if (y < tops[first]) return (y - tops[first]) / (tops[first] - tops[first - 1]);
    // (a live step lasts until the next one's words begin; the last, as long as it is high)
    for (let k = 0; k < lives.length; k++) {
      const i = first + k;
      const end = k < lives.length - 1 ? tops[i + 1] : tops[i] + heights[i];
      if (y < end || k === lives.length - 1) return k + (y - tops[i]) / (end - tops[i]);
    }
    return lives.length;
  };
  const paint = now => {
    brain.running = 0;
    if (!live || brain.state !== 'ready') return;
    const want = liveAt(liveY());
    const k = brain.then ? 1 - Math.exp(-(now - brain.then) / GLIDE) : 1;
    brain.then = now;
    brain.at = brain.at === null ? want : brain.at + (want - brain.at) * k;
    brain.px += (brain.wantX - brain.px) * k;
    brain.py += (brain.wantY - brain.py) * k;
    const mixed = brain.mix >= 1;
    brain.mix = clamp((now - brain.since) / 700);
    if (brain.mix >= 1 && !mixed) queue(); // the stills can go
    const show = brain.shown * ease(brain.mix) * brain.fade;
    set(brain.layer, '--o', show.toFixed(3));
    // (it settles from a little further away as it comes, like the pictures before it: story.css)
    set(brain.layer, '--cs', (0.95 + 0.05 * ease(brain.fade)).toFixed(4));
    brain.layer.classList.toggle('is-off', show <= 0);
    // (it is drawn only while any of it shows; cached cw/ch avoids a forced sync layout after writing styles above)
    if (show > 0) {
      brain.made.draw({ u: brain.at, wide: true, px: brain.px, py: brain.py, cw: brain.cw, ch: brain.ch });
    }
    if (legend) brain.made.grown(brain.at).forEach((lit, n) => set(legend.children[n], '--lit', lit.toFixed(2)));
    const moving = Math.abs(want - brain.at) > 0.0004 || Math.abs(brain.wantX - brain.px) + Math.abs(brain.wantY - brain.py) > 0.002 || brain.mix < 1;
    if (moving && brain.shown > 0) brain.running = requestAnimationFrame(paint);
    else brain.then = 0;
  };
  const questionState = (step, i, held) => {
    const [from, to] = alone(i);
    const q = clamp((held - from) / Math.max(0.1, to - from));
    const first = rampOut(q, 0.04, 0.16);
    const rest = rampOut(q, 0.72, 0.9);
    const drop = step.drop ? (1 - first) * step.drop[0] + (1 - rest) * step.drop[1] : 0;
    return { q, rest, drop };
  };
  const filmState = (step, i, held) => {
    const before = step.joins ? (tops[i] - head) / room : EARLY;
    const wish = (held + before) / (alone(i)[1] + before);
    const fx = 0.30 + 0.20 * ramp(wish, 0.1, 0.42);
    const tx = -filmBox.excess * fx;
    const fs = step.joins ? 1 + 0.42 * (1 - rampOut(wish, 0.02, 0.32)) : 1;
    return { wish, tx, fs };
  };
  const voiceState = (far, k) => {
    // A single window onto consecutive quotes. Travel in shares of the quote's actual height
    // so a stopped gesture can never show two speakers' words on top of each other.
    const interval = 0.74 / Math.max(1, voices.length);
    let offset = k;
    for (let j = 1; j < voices.length; j++) {
      const turn = 0.18 + interval * j;
      offset -= ramp(far, turn, turn + interval * 0.68);
    }
    return { o: 1 - ramp(Math.abs(offset), .22, .9), y: 100 * offset };
  };
  const coverE = (far, k) => easeOut(clamp(far * 1.9 - 0.9 * k / Math.max(1, covers.length - 1)));
  const guestE = (far, k) => easeOut(clamp((far - 0.4) * 4.4 - 1.2 * k / Math.max(1, guests.length - 1)));
  const latteLetterE = (far, k) => easeOut(clamp((far - 0.3) * 5 - 0.9 * k / Math.max(1, (brew?.letters.length || 1) - 1)));

  const groundTransform = progress => `translate3d(${((progress - 1) * 100).toFixed(3)}%, 0, 0)`;
  const headerShade = (step, progress) => step.night ? progress : ramp(progress, 0.37, 0.63);
  const looks = under => {
    const heldAt = i => (under - tops[i]) / room;
    const come = steps.map((step, i) => {
      if (!i) return 1;
      return step.swap ? clamp(heldAt(i) / sw(step)) : clamp(heldAt(i) / GAP + 1);
    });
    const ground = steps.map((step, i) => {
      if (i !== step.scene) return 0;
      return ramp(come[i], 0.14, 0.88);
    });
    const each = steps.map((step, i) => {
      const held = heldAt(i);
      const next = steps[i + 1];
      const gone = next ? come[i + 1] : 0;
      const bookWords = step.kind === 'book' && shelved ? bookOpacity(i, held) : 1;

      const [from, to] = alone(i);
      const stay = clamp((held - from) / Math.max(0.1, to - from));
      const enters = i > 0;
      const firstLight = !step.night && !step.swap;
      // Full-width art needs to clear the incoming headline first.
      const bookCover = step.kind === 'book';
      const paper = step.kind === 'news';
      const fromPaper = steps[i - 1]?.kind === 'news';
      const arriving = step.night ? [0.18, 0.56] : firstLight ? [0.71, 0.93]
        : bookCover ? [0.33, 0.62] : paper ? [0, 0.12] : fromPaper ? [0.31, 0.56] : [0.58, 0.88];
      const leaving = step.night ? [0.34, 0.72] : paper ? [0.16, 0.46]
        : next?.kind === 'book' ? [0.14, 0.53] : next?.kind === 'news' ? [0.09, 0.86] : [0.36, 0.66];
      const arrival = step.swap || firstLight ? ramp(come[i], ...arriving) : 1;
      const leave = next?.swap ? ramp(gone, ...leaving) : 0;
      const content = arrival * (1 - leave);
      // Two printed pages: move the actual sheet over the receding book so type never dissolves
      // through other type. At the two ends of the move the sheet is at rest.
      const rise = paper ? room * (1 - ease(come[i])) : (1 - arrival) * Math.min(42, room * 0.055);
      const lift = step.night ? 0 : rise - leave * (bookCover ? 0.16 * room : Math.min(42, room * 0.055));

      // The title and first film description already travel with the browser as their sticky
      // tracks meet. Adding a second translation there pulls the title across the film.
      const film = step.kind === 'film';
      const textIn = film ? [0.3, 0.83] : step.night ? [0.35, 0.76] :
        paper ? [0.76, 1] : bookCover || fromPaper ? [0.49, 0.76] : firstLight ? [0.5, 0.74] : [0.24, 0.52];
      const textOut = !i ? [0, 0.23] : step.night ? [0.05, 0.36] : [0, 0.23];
      const enter = enters ? ramp(come[i], ...textIn) : 1;
      const exit = next ? ramp(gone, ...textOut) : 0;
      const words = enter * (1 - exit) * bookWords;
      const travel = Math.min(room * 0.09, 64);
      const drift = Math.min(room * 0.055, 36);
      const wy = travel * ((film ? 0 : 1 - enter) - (i ? exit : 0)) + drift * ((enters ? 0.5 : 0) - stay);
      return { held, content, lift, words, wy, arrival };
    });
    return { come, ground, each };
  };

  // the place in the page by which the live pictures go: a live step begins half-way through the change into it
  const liveY = () => scrollY + head - NIGHT_SWAP / 2 * room;
  let at = null; // where the page is scrolled to, as the script follows it (GLIDE)
  let then = 0;
  const render = now => {
    queued = 0;
    if (!live) return;
    // (the first frame after a rest counts as one frame)
    const k = at === null ? 1 : 1 - Math.exp(-(then && now > then ? Math.min(100, now - then) : 16) / GLIDE);
    at = at === null ? scrollY : at + (scrollY - at) * k;
    if (Math.abs(scrollY - at) < 0.5) { at = scrollY; then = 0; } else { then = now || 0; queue(); }
    const under = at + head; // the line under the header
    const drawn = brain.state === 'ready' ? ease(brain.mix) : 0;
    const { come, ground, each } = looks(under);
    const hidden = step => ground[step.scene] <= 0 || (step.after <= last && ground[step.after] >= 1);
    steps.forEach((step, i) => {
      const { held, content, lift, words, wy } = each[i];
      if (i === step.scene) {
        if (step.night) set(step.box.ground, '--o', ground[i].toFixed(3));
        else set(step.box.ground, 'transform', groundTransform(ground[i]));
        step.box.ground.classList.toggle('is-off', hidden(step));
      }
      if (step === lives[0]) brain.fade = each[i].arrival;
      if (step.media) {
        // (a light picture in a scene is blended and moved whole, one layer: what is on it has opacities and
        // transforms of its own; otherwise each thing on the ground is told by itself, so that nothing inside
        // it is styled again)
        if (!step.night) set(step.media, '--c', content.toFixed(3));
        else for (const part of step.media.children) {
          set(part, '--c', content.toFixed(3));
        }
        if (!step.night) set(step.media, '--my', `${lift.toFixed(1)}px`);
        step.media.classList.toggle('is-off', hidden(step) || (content <= 0));
        step.media.classList.toggle('is-fading', content > 0 && content < 1);
      }
      const seen = held > -innerHeight / room && held < heights[i] / room; // any of it in the window
      // (the book is laid out from the beginning, out of sight: the search for its type needs its pages, and
      // has the time while the opening is read)
      if (!step.near && (held > -3 || step.kind === 'book')) {
        step.near = true;
        step.media?.classList.add('is-near');
        if (step.kind === 'reach') fitReach();
        if (step.kind === 'news') fitNews();
        if (step.kind === 'podcast') { fitPodcast(); idle(readWire, { timeout: 1000 }); }
        if (step.kind === 'book') setType();
        if (step.kind === 'place') { loadCampus(); if (campus) { campus.resize(); seenAs = null; } }
        if (step.video) setTimeout(() => { if (live) load(step); }, 300);
      }
      // its pictures are asked for as it comes near,
      // and read before they are shown, not in the frame that shows them. Skip the unused fallback poster
      // on a film step that already shows its own first frame.
      if (!step.asked && step.near) {
        step.asked = true;
        const skipPoster = step.kind === 'film' && !!step.media?.querySelector('.story-frame__first');
        for (const img of step.media?.querySelectorAll('img') ?? []) {
          if (skipPoster && !img.closest('.story-frame__first')) continue;
          img.loading = 'eager';
        }
      }
      if (step.asked && step.near && !step.read) {
        step.read = true;
        const skipPoster = step.kind === 'film' && !!step.media?.querySelector('.story-frame__first');
        for (const img of step.media?.querySelectorAll('img') ?? []) {
          if (skipPoster && !img.closest('.story-frame__first')) continue;
          img.decode?.().catch(() => {});
        }
      }
      if (step.kind === 'book' && search && come[i] > 0) search.soon = true;
      // a book out of sight is at its first page again
      if (step.kind === 'book' && !seen && !flip.running) {
        flip.pos = flip.to = 0;
      }
      set(step.words, '--w', words.toFixed(3));
      set(step.words, '--wy', `${wy.toFixed(1)}px`);
      step.words.classList.toggle('is-gone', words <= 0);
      // Transparent layers remain composited a little longer for a fast reversal. They must never
      // catch a tap meant for the link underneath, or receive focus while off screen.
      const muteWords = words < 0.35;
      if (step.words.inert !== muteWords) step.words.inert = muteWords;
      if (step.media && step.media.inert !== (content < 0.35)) step.media.inert = content < 0.35;
      if (step.tagline) {
        // while it lies still: the first line makes room, the second is written (in type: it comes in), then
        // the rest comes
        const { q, rest, drop } = questionState(step, i, held);
        const scripted = write(step, clamp((q - 0.1) / 0.58));
        if (!scripted) set(step.tagline, '--t', rampOut(q, 0.1, 0.24).toFixed(3));
        set(step.words, '--t2', rest.toFixed(3));
        set(step.words, '--drop', `${drop.toFixed(1)}px`);
      }
      if (!seen) return;
      // a picture that nothing else happens in comes slowly closer while it lies there (one fitted in
      // whole: up to its full size), so that the scroll always moves something
      if (step.kind === 'picture' && i && step.img) {
        const far = clamp((held + GAP) / (span(i) + 2 * GAP));
        set(step.img, 'transform', `scale(${(step.whole ? 0.955 + 0.045 * far : 1 + 0.05 * far).toFixed(4)})`);
      }
      if (step.kind === 'film') {
        // from when it comes out of the ground until it goes on; the film the story opens on, from the very
        // top of the page, where its first frame stands still.
        const { wish, tx, fs } = filmState(step, i, held);
        step.wish = wish;
        for (const el of step.media.querySelectorAll('.story-frame img, .story-frame video')) {
          set(el, '--fs', fs.toFixed(4));
          set(el, '--ftx', `${tx.toFixed(1)}px`);
        }
        seek(step);
      }
      if (step.kind === 'reach') {
        // The logo is there. The line of figures comes, the first of them counting up; then one voice at a time.
        const far = built(i, held);
        const counted = easeOut(clamp((far - 0.04) / 0.26));
        figures.forEach((figure, k) => {
          const text = k || counted >= 1 || !figure.end ? figure.text : thousands.format(Math.round(figure.end * counted));
          if (figure.el.textContent !== text) figure.el.textContent = text;
        });
        set(reachLine, '--e', rampOut(far, 0.04, 0.2).toFixed(3));
        set(reachNote, '--e', rampOut(far, 0.2, 0.36).toFixed(3));
        voices.forEach((el, k) => {
          const v = voiceState(far, k);
          set(el, '--e', v.o.toFixed(3));
          set(el, '--y', v.y.toFixed(2) + '%');
        });
      }
      if (step.kind === 'covers') {
        // (they fly as their ground is there: a cover in flight is not to be seen through)
        const far = built(i, held, 0.22);
        covers.forEach((el, k) => set(el, '--e', coverE(far, k).toFixed(3)));
        step.media.classList.toggle('is-set', far >= 1);
      }
      if (step.kind === 'book' && shelved) {
        const q = bookAt(i, held);
        const { closed, across, middle, last: end } = shelved;
        const move = ramp(q, ...MOVE);
        const cover = ramp(q, ...COVER);
        const pos = flip.pos;
        const spine = across / 2;
        set(book, '--bx', `${(closed.x + (spine - closed.x) * move).toFixed(1)}px`);
        set(book, '--by', `${(closed.y + (middle - closed.y) * move).toFixed(1)}px`);
        set(book, '--bs', (closed.s + (1 - closed.s) * move).toFixed(4));
        set(bar, '--e', ramp(q, COVER[1] - 0.08, COVER[1]).toFixed(3));
        book.classList.toggle('is-moving', (move > 0 && move < 1) || (cover > 0 && cover < 1) || !!flip.running);
        leaves.forEach((leaf, k) => {
          const turn = k === 0 ? cover : k < leaves.length - 1 ? Math.min(cover, clamp(pos - (k - 1))) : 0;
          set(leaf, '--turn', turn.toFixed(4));
          // a leaf lying at the right is over the ones after it; turned, over the ones before it
          set(leaf, '--z', turn > 0.5 ? k + 1 : 2 * leaves.length - k);
          set(leaf, '--shade', (0.3 * Math.sin(Math.PI * turn)).toFixed(3));
          leaf.classList.toggle('is-over', turn > 0.5);
          leaf.turn = turn;
        });
        const left = leaves.reduce((top, leaf, k) => (leaf.turn >= 1 ? k : top), -1);
        const right = leaves.findIndex(leaf => leaf.turn <= 0);
        leaves.forEach((leaf, k) => leaf.classList.toggle('is-under', !(k === 0 || k === leaves.length - 1 || k === left || k === right || (leaf.turn > 0 && leaf.turn < 1))));
        step.media.classList.toggle('is-set', q > 0.95);
        step.media.classList.toggle('is-open', cover >= 1);
        const text = `${flip.to + 1} / ${end + 1}`;
        if (count && count.textContent !== text) {
          count.textContent = text;
          for (const button of bar.querySelectorAll('[data-story-leafs]')) button.disabled = button.dataset.storyLeafs < 0 ? flip.to <= 0 : flip.to >= end;
        }
      }
      if (step.kind === 'news' && sheet) {
        const far = clamp((held + GAP) / (span(i) + 2 * GAP));
        set(sheet, '--ns', (0.955 + 0.045 * ease(far)).toFixed(4));
        step.media.classList.add('is-set');
      }
      if (step.kind === 'podcast') {
        const far = built(i, held);
        set(logo, '--e', 1);
        const run = clamp((far - 0.1) / 0.28);
        if (run !== ran) plugAt(ran = run);
        const lit = ramp(far, 0.34, 0.42).toFixed(3);
        for (const el of glow) set(el, '--lit', lit);
        set(logo, '--down', (1 - easeOut(ramp(far, 0.36, 0.6))).toFixed(4));
        guests.forEach((el, k) => {
          const e = guestE(far, k);
          set(el, '--e', e.toFixed(3));
          moving(el, e);
        });
        step.media.classList.toggle('is-set', far >= 0.9);
      }
      if (step.kind === 'latte' && brew) {
        set(brew.cup, '--e', 1); // (the cup is there as the step comes up)
        const far = built(i, held);
        set(brew.art, '--art', rampOut(far, 0.3, 0.52).toFixed(3));
        // the electrode slows down as it dips in; as it arrives, the brain answers
        const lowered = easeOut(clamp((far - 0.44) / 0.32));
        set(brew.lead, '--lead', lowered.toFixed(4));
        set(brew.art, '--zap', Math.sin(Math.PI * clamp((far - 0.7) / 0.12)).toFixed(3));
        set(brew.line, '--e', rampOut(far, 0.2, 0.32).toFixed(3));
        brew.letters.forEach((el, k) => set(el, '--e', latteLetterE(far, k).toFixed(3)));
        set(brew.claim, '--e', rampOut(far, 0.62, 0.8).toFixed(3));
      }
      if (step.kind === 'place') {
        const far = built(i, held);
        const as = far.toFixed(4);
        // the script's own drawing; failing that, the lines of the page's drawing
        if (campus && as !== seenAs && campus.draw(far)) seenAs = as;
        const done = !!campus && seenAs !== null;
        drawing.classList.toggle('is-drawn', done);
        // (every line of the drawing reads --draw: written only while they are the ones shown)
        if (!done) set(drawing, '--draw', far.toFixed(4));
      }
    });

    // black: the header goes black with the ground of a black step, and light again with the next light one
    if (nights.length && header) {
      let night = 0;
      steps.forEach((step, i) => { night += ((step.night ? 1 : 0) - night) * headerShade(step, ground[i]); });
      shade(night);
    }
    // the canvas: over the stills of the live steps, once it can draw
    if (lives.length) {
      const first = steps.indexOf(lives[0]);
      const end = first + lives.length - 1;
      if (first < 2 || under > tops[first - 2]) prepare();
      story.classList.toggle('is-drawn', drawn >= 1);
      if (brain.state === 'ready') {
        const visible = under + innerHeight > tops[first] && under < tops[end] + heights[end];
        if (!visible && !brain.shown) return;
        brain.shown = visible ? 1 : 0;
        // the caption is the one of the step on show; it changes where the steps meet, while it is out of sight
        const u = liveAt(liveY());
        const said = lives[clamp(Math.floor(u), 0, lives.length - 1)].caption;
        const text = (said?.querySelector('.story-wide') ?? said)?.textContent ?? '';
        if (brain.caption.textContent !== text) brain.caption.textContent = text;
        set(brain.caption, 'opacity', clamp(Math.abs(u - Math.round(u)) * 14 - 0.4).toFixed(2));
        if (!brain.running) brain.running = requestAnimationFrame(paint);
      }
    }
  };
  const queue = () => { queued ||= requestAnimationFrame(render); };
  const layout = () => {
    if (!live) return;
    measure();
    queue();
  };
  // Only the header changes as the reader crosses the edge of the dark section.
  // Browser chrome can resize a phone viewport mid-gesture without changing modes.
  header?.classList.add('is-story');
  const shade = night => {
    set(nightBg, '--night', night.toFixed(3));
    const isNight = night > 0.5;
    document.documentElement.classList.toggle('is-story-night', isNight);
    const color = isNight ? '#000000' : '#ffffff';
    if (themeColor && themeColor.content !== color) themeColor.content = color;
  };
  // (it is dark until the light page has come up to it)
  const light = story.querySelector('.story-act--last');
  const readerShade = () => shade(light.getBoundingClientRect().top > (header?.offsetHeight || 0) + 1 ? 1 : 0);
  const onScroll = () => { scrolled = performance.now(); queue(); };
  // Below the last line the browser shows the page's own ground (behind its bar, or pulled past the end): there it
  // is the footer's.
  const footer = document.querySelector('.site-footer');
  if (footer) new IntersectionObserver(([entry]) => {
    const ground = entry.isIntersecting ? getComputedStyle(footer).backgroundColor : '';
    document.documentElement.style.backgroundColor = ground;
    document.body.style.backgroundColor = wide.matches ? '' : ground; // (Safari's bar goes by the body's)
  }).observe(footer);
  const modern = !!globalThis.CSS?.supports?.('height', '100lvh') && CSS.supports('width', '1cqw');
  const question = steps.find(step => step.tagline);
  let mode;
  let stopReader;
  let restoreLegend;
  let removeQuoteNavigation;
  // On touch, use the same camera and geometry as desktop, timed locally
  // inside the moving figure. The SVG stays available if the data is late.
  const readerCampus = () => {
    if (!drawing || !drawing.dataset.storyCampus || wide.matches) return;
    let cancelled = false;
    let stop;
    let pose = [.12, 0];
    const resize = new ResizeObserver(() => {
      campus.resize();
      campus.draw(...pose);
    });
    const prepare = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      prepare.disconnect();
      await loadCampus();
      if (cancelled || !campus) return;
      campus.resize();
      stop = followFigure(drawing, t => {
        // built by the middle of the window; from there on the view keeps coming round with the scroll
        const built = Math.min(1, t / .42);
        pose = [.12 + .88 * built, .4 * Math.max(0, t - .34)];
        if (campus.draw(...pose)) drawing.classList.add('is-building');
      }, .06, .98);
      resize.observe(drawing);
    }, {rootMargin:'320px 0px'});
    prepare.observe(drawing);
    return () => {
      cancelled = true;
      prepare.disconnect();
      resize.disconnect();
      stop?.();
      drawing.classList.remove('is-building');
    };
  };
  const startReader = () => {
    const stopMap = readerCampus();
    wireEvery = 6;
    // Defer even sampling the SVG path until the reader approaches the logo.
    const nearby = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      nearby.disconnect();
      idle(readWire, {timeout: 1000});
    }, {rootMargin: '100% 0px'});
    if (cable && !wire) nearby.observe(logo);
    const stop = animateReader(story, question, write, t => plugAt(ran = t));
    return () => {
      nearby.disconnect();
      stopMap?.();
      stop();
    };
  };
  const sync = () => {
    const now = modern && wide.matches && pointer.matches && roomy.matches && !still.matches;
    const nextMode = now ? 'desktop' : still.matches ? 'still' : 'reader';
    if (mode === nextMode) return layout();
    const changeLayout = !mode || live !== now;
    mode = nextMode;
    stopReader?.();
    stopReader = null;
    if (!changeLayout) {
      // Keep the quote position and selected pathway through a preference change.
      if (!still.matches) stopReader = startReader();
      return;
    }
    live = now;
    removeEventListener('scroll', readerShade);
    story.classList.toggle('is-reader', !live);
    story.classList.toggle('is-live', live);
    if (live) restoreLegend?.();
    restoreLegend = live ? null : exploreCircuits(story, legend);
    if (live) removeQuoteNavigation?.();
    removeQuoteNavigation = live ? null : quoteNavigation(voices);
    if (brain.layer) brain.layer.hidden = !live;
    if (live) {
      at = null;
      steps[0].near = true;
      steps[0].media?.classList.add('is-near');
      if (opens) { steps[1].near = true; steps[1].media?.classList.add('is-near'); }
      if (logo) set(logo, '--e', 1);
      if (brew?.cup) set(brew.cup, '--e', 1);
      measure();
      render();
      fetchAll();
      addEventListener('scroll', onScroll, { passive: true });
    } else {
      removeEventListener('scroll', onScroll);
      if (light) {
        readerShade();
        addEventListener('scroll', readerShade, { passive: true });
      }
      if (wire) plugAt(ran = 1);
      for (const figure of figures) figure.el.textContent = figure.text;
      for (const step of steps) {
        step.words.inert = false;
        if (step.media) step.media.inert = false;
        if (step.strokes) write(step, 1);
        if (step.kind === 'picture') set(step.img, 'transform', '');
      }
      search = null;
      typed = '';
      for (const page of printed) page.style.removeProperty('--type');
      set(book, '--lw', '');
      if (!still.matches) stopReader = startReader();
    }
  };
  addEventListener('resize', layout);
  addEventListener('load', layout);
  addEventListener('pointermove', event => {
    if (!live || brain.state !== 'ready' || !(brain.shown > 0)) return;
    brain.wantX = clamp(event.clientX / innerWidth, 0, 1) * 2 - 1;
    brain.wantY = clamp(event.clientY / innerHeight, 0, 1) * 2 - 1;
    if (!brain.running) brain.running = requestAnimationFrame(paint);
  }, { passive: true });
  document.fonts?.ready.then(layout);
  for (const query of [still, roomy, wide, pointer]) query.addEventListener('change', sync);
  new ResizeObserver(layout).observe(story);
  sync();
}
