// Home as a scrollable story (layouts/_partials/home-story.html, assets/css/story.css). Without this script
// the story is a plain page: each text beside its picture. Where there is room and the visitor has not asked
// for reduced motion, the script sets `is-live` on the section: the stylesheet then makes every picture a
// layer that fills the window and stays, and the script shows the layers by the scroll alone. Nothing plays
// by itself; scrolling back runs everything backwards.
//
// A step lasts as long as its track is high. The line of sight is the middle of the window: a step begins
// when the top of its track crosses it, and its layer fades in around that moment (FADE); `through` is how
// far the line of sight has come through a step, 0 to 1. What a step does with it depends on its kind:
//   picture   a half picture drifts slowly against the scroll
//   film      opens from a half picture to the whole window, then the scroll moves through it (it is
//             scrubbed, never played)
//   question  black; a second line is written by hand after the first, then the rest comes
//   live      the three pictures the browser draws itself (assets/js/story/gl.js) share one canvas; their
//             stills stand in until it can draw, and for good where it cannot
//   covers    each journal cover flies in to its place in a wall
//   book      the closed book comes to the middle and opens, and the scroll goes on from there. Its leaves
//             are the reader's to turn: a click on a page, the buttons under the book or the arrow keys
//             (in a narrow window one page at a time: the view goes from the right page to the left).
//             The button with the cross goes on to the next step
//   news      the newspapers land on the desk, the newest last
//   podcast   the plug comes out of the logo's lamp and draws the cable behind it to its place; the lamp
//             goes on; then the guests. Choosing a guest plays the episode in a player that stays at the
//             bottom of the window (assets/js/story/player.js), live or not
//   latte     the journal club's logo comes together: the cup, the coffee, the brain in its foam, the
//             electrode that stirs it, the lettering
//   place     the campus is drawn, building by building, while the view comes round and closer
//             (assets/js/story/campus.js); where that cannot be, the drawing's own lines are drawn
// Everything the story needs is asked for when the page opens, in the order of the story (`fetchAll`), so it
// is there when the reader arrives; with the browser's data saver on, each thing waits until it is near.
import { createBrain } from './story/gl.js';
import { createCampus } from './story/campus.js';
import { createPlayer } from './story/player.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)');
// room for a layer that stays and a text that passes: a desktop window at least 560px high, or an upright
// phone or tablet at least 600px high (the same widths as in story.css)
const roomy = matchMedia('(min-width: 900px) and (min-height: 560px), (max-width: 899px) and (min-height: 600px) and (orientation: portrait)');
const pointer = matchMedia('(hover: hover) and (pointer: fine)');
const FADE = 0.25; // half of a crossfade between two layers, in window heights
const DRIFT = 2; // percent of a half picture's height, each way
const FOLLOW = 130; // ms: how closely the live pictures follow the scroll (they glide, they do not jump)
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => x * x * (3 - 2 * x);
const ramp = (x, from, to) => ease(clamp((x - from) / (to - from)));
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
// the same scatter on every visit: a number from 0 to 1 for the nth thing
const scatter = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

for (const story of document.querySelectorAll('[data-story]')) {
  const header = document.querySelector('.site-header');
  const steps = [...story.querySelectorAll('[data-story-step]')].map(el => {
    const media = el.querySelector('[data-story-media]');
    return {
      el,
      kind: el.dataset.storyStep,
      // a picture beside the words (wide) or in a band above them (narrow)
      half: !!media?.classList.contains('story-media--half'),
      track: el.querySelector('[data-story-track]'),
      words: el.querySelector('[data-story-words]'),
      media,
      // a layer that hides everything under it (the others let the page show)
      solid: ['film', 'question', 'live', 'news', 'latte'].includes(el.dataset.storyStep),
      tagline: el.querySelector('[data-story-tagline]'),
      night: el.classList.contains('story-step--night'),
      img: media?.querySelector('.story-frame img'),
      video: media?.querySelector('[data-story-video]'),
      caption: media?.querySelector('figcaption'),
    };
  });
  const last = steps.length - 1;
  if (last < 1) continue;
  steps.forEach((step, i) => set(step.track, '--row', i + 1));
  set(story, '--end', last + 2);
  const lives = steps.filter(step => step.kind === 'live');
  const nights = steps.filter(step => step.night);
  const covers = [...story.querySelectorAll('[data-story-covers] > li')];
  const guests = [...story.querySelectorAll('[data-story-guests] > li')];
  const logo = story.querySelector('[data-story-logo]');
  // The logo's cable (one line of straight pieces, from the lamp to the plug) and its plug, which goes along
  // with the line's end. Only the part of the line behind the plug is drawn: the script writes that part
  // as the path. (Not as a dash of the whole line: Safari draws such a long line whole whatever its dash.)
  // `wire` is the whole line: its points and how far along it each lies; `lead` where the plug sits when
  // the cable is whole, and which way the cable runs into it.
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
  const plugAt = run => {
    if (!cable || !plug) return;
    if (!wire) {
      const d = cable.getAttribute('d');
      // Hugo minifies the inline SVG into relative and H/V commands, sometimes with exponents. Read
      // its geometry through SVG instead of treating its numbers as absolute x/y pairs. Two user units
      // are less than half a pixel at the logo's largest size; the completed cable keeps its exact path.
      const length = cable.getTotalLength();
      const count = Math.ceil(length / 2);
      const along = Array.from({ length: count + 1 }, (_, n) => n * length / count);
      const points = along.map(far => { const p = cable.getPointAtLength(far); return [p.x, p.y]; });
      wire = { d, points, along, length };
      const tip = wireAt(wire.length);
      const before = wireAt(wire.length - TANGENT);
      lead = { x: tip.x, y: tip.y, angle: Math.atan2(tip.y - before.y, tip.x - before.x) };
    }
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
    cable.setAttribute('d', `M${wire.points.slice(0, tip.last + 1).map(point => point.join(' ')).join('L')}L${tip.x.toFixed(1)} ${tip.y.toFixed(1)}`);
  };
  let ran = -1;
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
    coffee: latte.querySelector('.is-coffee'),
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
  // The campus from a moving view: a canvas over the layer, drawn from the buildings as numbers once they
  // are here. Its colours and type are the drawing's own (the SVG's), read again when the theme changes.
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
      new MutationObserver(again).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', again);
      wide.addEventListener('change', again);
      again();
    } catch { campus = false; }
  };
  // the drawing's lines, in the order they are drawn
  const strokes = drawing ? [...drawing.querySelectorAll('path, line, polyline')] : [];
  strokes.forEach((el, k) => {
    el.setAttribute('pathLength', '1');
    set(el, '--at', (0.86 * k / Math.max(1, strokes.length - 1)).toFixed(4));
  });
  covers.forEach((el, k) => {
    set(el, '--dx', `${Math.round((scatter(k) - 0.5) * 140)}vw`);
    set(el, '--dy', `${Math.round((scatter(k + 40) - 0.35) * 90)}svh`);
    set(el, '--dz', `${-Math.round(900 + scatter(k + 80) * 2200)}px`);
    set(el, '--ry', `${Math.round((scatter(k + 120) - 0.5) * 170)}deg`);
    set(el, '--rz', `${Math.round((scatter(k + 160) - 0.5) * 50)}deg`);
  });

  let live = false;
  let tops = [];
  let heights = [];
  let room = 0; // the window under the header
  let stage = 0; // the room the words have: unlike `room` it stays when a phone's browser bars come and go
  let sight = 0; // the line of sight, from the top of the window
  let queued = 0;

  const measure = () => {
    const head = header ? header.offsetHeight : 0;
    room = innerHeight - head;
    sight = head + room / 2;
    stage = steps[0].words.parentElement.clientHeight || room;
    // how long each step lasts
    for (const step of steps) set(step.track, '--len', step.el.dataset.len || 150);
    fit();
    tops = steps.map(step => step.track.getBoundingClientRect().top + scrollY);
    heights = steps.map(step => step.track.offsetHeight);
    wall();
    shelf();
    if (campus) { campus.resize(); seenAs = null; }
  };

  // On a narrow window the words stand at the bottom and their picture above them, so the picture gets the
  // room the words leave: a half picture's band is that high (--band), the guests are as many rows of four
  // as fit, and the live pictures are told where the words begin (`liveWords`, from the top of the layer).
  let liveWords = [];
  const fit = () => {
    const narrow = !wide.matches;
    let band = 0;
    for (const step of steps) {
      if (step.half) band = clamp(stage - step.words.offsetHeight - (step.caption ? 98 : 68) - 24, 0.24 * stage, 0.42 * stage);
      // the film opens from the band of the picture before it
      set(step.el, '--band', narrow && band && (step.half || step.kind === 'film') ? `${Math.round(band)}px` : '');
    }
    liveWords = lives.map(step => stage - 28 - step.words.offsetHeight);
    for (const step of steps) {
      // a question's second line: how far the first line stands lower while that line, and then the rest,
      // are still to come
      const next = step.tagline?.nextElementSibling;
      if (step.tagline) step.drop = [((next ? next.offsetTop : step.words.offsetHeight) - step.tagline.offsetTop) / 2, next ? (step.words.offsetHeight - next.offsetTop) / 2 : 0];
      // the newspapers get the room above the words
      if (step.kind === 'news') set(step.media, '--pw', narrow ? `${Math.round(clamp((stage - step.words.offsetHeight - 110) / 1.38, 120, 0.62 * story.clientWidth))}px` : '');
    }
    // the journal club's logo gets the room above its words, too
    const club = steps.find(step => step.kind === 'latte');
    if (club) set(club.media, '--free', narrow ? `${Math.round(stage - club.words.offsetHeight - 60)}px` : '');
    const podcast = steps.find(step => step.kind === 'podcast');
    if (!podcast || !guests.length) return;
    // the room above the podcast's words (--free): 12px over the logo, 16px and the stage's 28px under the guests
    const free = stage - podcast.words.offsetHeight - 56;
    set(podcast.media, '--free', narrow ? `${Math.round(free)}px` : '');
    if (!podcast.near) return; // nothing can be measured in a layer not yet drawn
    guests.forEach(el => el.classList.remove('is-out'));
    if (!narrow) return;
    // (positions as laid out, from the logo's top: a guest on the way in is moved and scaled)
    const from = logo ? logo.offsetTop : 0;
    let fits = 4; // the first row stays
    for (let row = 1; row * 4 < guests.length; row++) {
      const low = Math.max(...guests.slice(row * 4, row * 4 + 4).map(el => el.offsetTop + el.offsetHeight));
      if (low - from > free) break;
      fits = row * 4 + 4;
    }
    guests.forEach((el, k) => el.classList.toggle('is-out', k >= fits));
  };

  // The wall of covers: as many columns as make the covers largest in the room under the step's words.
  const wall = () => {
    if (!covers.length) return;
    const step = steps.find(s => s.kind === 'covers');
    const across = story.clientWidth;
    const gap = wide.matches ? 18 : 10;
    const side = wide.matches ? Math.max(24, (across - Math.min(across - 48, 1280)) / 2) : 16;
    const top = step.words.offsetHeight + (wide.matches ? 64 : 44);
    const width = across - 2 * side;
    const height = stage - top - (wide.matches ? 28 : 16);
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
      set(el, '--x', `${Math.round(x0 + (k % columns) * (size + gap))}px`);
      set(el, '--y', `${Math.round(y0 + row * (tall + gap))}px`);
      set(el, '--cw', `${Math.floor(size)}px`);
    });
  };

  // The book. A leaf is --lw by --lh; closed, the book lies beside the words (above them in a narrow window),
  // smaller; open, its spine is in the middle of the window, or, in a narrow window, at the left edge
  // (the right page in view) or the right edge (the left page). Open, it leaves the window's edges free,
  // and room under it for its buttons (--bar: their top). The scroll brings the book to the middle (MOVE)
  // and opens its cover (COVER), both in shares of the step. The leaves after the cover are turned by the
  // reader: `flip.pos` is how many are turned (in a narrow window twice that: a leaf turns as the view
  // goes to the left page, then the view comes back to the right page), and it glides to `flip.to`.
  const MOVE = [0.42, 0.72];
  const COVER = [0.5, 0.8];
  const bar = story.querySelector('[data-story-bookbar]');
  const count = bar?.querySelector('[data-story-count]');
  const flip = { pos: 0, from: 0, to: 0, start: 0, time: 0, running: 0 };
  let shelved = null;
  const shelf = () => {
    const step = steps.find(s => s.kind === 'book');
    if (!step || leaves.length < 2) return;
    const narrow = !wide.matches;
    const across = story.clientWidth;
    let lw = across - 24;
    let lh = Math.min(0.88 * stage - 64, lw * 1.56);
    if (!narrow) {
      lh = 0.82 * stage - 40;
      lw = Math.min((across - 56) / 2, lh * 0.84);
      lh = Math.min(lh, lw * 1.4);
    }
    const middle = (stage - 56) / 2;
    set(book, '--lw', `${Math.round(lw)}px`);
    set(book, '--lh', `${Math.round(lh)}px`);
    set(bar, '--bar', `${Math.round(middle + lh / 2 + 10)}px`);
    const band = stage - step.words.offsetHeight - 52; // narrow: the room above the words
    const small = narrow ? Math.min(0.9, (band - 16) / lh, (across - 48) / lw) : Math.min(0.8, 0.4 * across / lw);
    const closed = { x: (narrow ? across / 2 : 0.735 * across) - small * lw / 2, y: narrow ? 12 + band / 2 : stage / 2, s: small };
    const turns = leaves.length - 1; // the last leaf stays
    shelved = { closed, narrow, across, middle, last: (narrow ? 2 : 1) * (turns - 1) };
    flip.pos = flip.to = Math.min(Math.round(flip.to), shelved.last);
    if (step.near) setType();
  };
  // the size of type at which the lines of every page of the Contents fit it: one size, as in a printed book
  const setType = () => {
    const printed = pages.filter(page => !page.classList.contains('story-page--title'));
    let fits = 20;
    for (const page of printed) {
      let low = 5;
      let high = fits;
      for (let n = 0; n < 7; n++) {
        const size = (low + high) / 2;
        page.style.setProperty('--type', `${size}px`);
        if (page.scrollHeight > page.clientHeight + 1) high = size; else low = size;
      }
      fits = low;
    }
    for (const page of printed) page.style.setProperty('--type', `${fits.toFixed(2)}px`);
  };
  const bookAt = (i, y) => clamp((y - tops[i] + 0.1 * room) / (heights[i] - 0.9 * room));
  const leafing = now => {
    flip.running = 0;
    const t = clamp((now - flip.start) / flip.time);
    flip.pos = flip.from + (flip.to - flip.from) * ease(t);
    if (t < 1) flip.running = requestAnimationFrame(leafing);
    render();
  };
  // leaf to a page (a spread in a wide window); false if the book has no such page
  const leafTo = to => {
    if (!shelved || to < 0 || to > shelved.last || to === flip.to) return false;
    Object.assign(flip, { from: flip.pos, to, start: performance.now(), time: (shelved.narrow ? 420 : 640) * Math.sqrt(Math.abs(to - flip.pos)) });
    flip.running ||= requestAnimationFrame(leafing);
    return true;
  };
  const bookMedia = book?.closest('[data-story-media]');
  const bookOpen = () => !!bookMedia?.classList.contains('is-open');
  // a click on the book before it lies open brings it there; a click on a page then turns it (the left
  // page, or the left half of a narrow window: back); so do the buttons and, while the book or a button
  // has the keyboard, the arrow keys. (On the plain page the book is a row that the same keys scroll.)
  book?.addEventListener('click', event => {
    if (!live || !shelved || !event.target.closest('.story-leaf__face') || event.target.closest('a')) return;
    const i = steps.findIndex(s => s.kind === 'book');
    if (!bookOpen()) scrollTo({ top: tops[i] - 0.1 * room + (COVER[1] + 0.02) * (heights[i] - 0.9 * room) - sight, behavior: 'smooth' });
    else leafTo(flip.to + (event.clientX > story.clientWidth / 2 ? 1 : -1));
  });
  bar?.addEventListener('click', event => {
    if (!live || !bookOpen()) return;
    const by = event.target.closest('[data-story-leafs]')?.dataset.storyLeafs;
    if (by) leafTo(flip.to + Number(by));
    // close: on to the next step
    const i = steps.findIndex(s => s.kind === 'book');
    if (event.target.closest('[data-story-skip]') && steps[i + 1]) scrollTo({ top: tops[i + 1] + FADE * room - sight, behavior: 'smooth' });
  });
  bookMedia?.addEventListener('keydown', event => {
    if (!live || !bookOpen() || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    if (leafTo(flip.to + (event.key === 'ArrowRight' ? 1 : -1))) event.preventDefault();
  });

  // the film follows the scroll: the latest wish wins, one seek at a time
  const seek = step => {
    const video = step.video;
    if (!step.loading || video.readyState < 2 || video.seeking || !(video.duration > 0)) return;
    const time = clamp(step.wish ?? 0) * (video.duration - 0.1);
    if (Math.abs(video.currentTime - time) > 0.03) video.currentTime = time;
    else video.classList.add('is-ready');
  };
  const load = step => {
    if (step.loading || navigator.connection?.saveData) return;
    step.loading = true;
    const video = step.video;
    // a larger file for a larger window
    if (wide.matches && video.dataset.storyWide) video.src = video.dataset.storyWide;
    video.hidden = false;
    video.muted = true;
    video.preload = 'auto';
    video.addEventListener('loadeddata', () => seek(step));
    video.addEventListener('seeked', () => seek(step));
    video.load();
  };

  // The live pictures: one canvas over their stills, with a caption of its own that says what the step's
  // still says. It is made when the reader reaches the step before the question, and shown once it can draw.
  const brain = { state: 'idle', at: null, mix: 0, shown: 0, px: 0, py: 0, wantX: 0, wantY: 0, running: 0, then: 0 };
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
    lives[lives.length - 1].media.after(layer);
    const data = story.dataset;
    let made = null;
    try {
      made = createBrain(canvas, { focus: data.liveFocus, circuits: data.liveCircuits, connectome: [data.liveConnectome, data.liveMore] }, { dense: wide.matches, circuits: JSON.parse(data.liveView) });
    } catch { made = null; }
    if (!made) { brain.state = 'failed'; layer.remove(); return; }
    Object.assign(brain, { state: 'loading', layer, canvas, caption, made });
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
    if (y < tops[first]) return (y - tops[first]) / heights[first - 1];
    for (let k = 0; k < lives.length; k++) {
      const i = first + k;
      if (y < tops[i] + heights[i] || k === lives.length - 1) return k + (y - tops[i]) / heights[i];
    }
    return lives.length;
  };
  const paint = now => {
    brain.running = 0;
    if (!live || brain.state !== 'ready') return;
    const want = liveAt(scrollY + sight);
    const k = brain.then ? 1 - Math.exp(-(now - brain.then) / FOLLOW) : 1;
    brain.then = now;
    brain.at = brain.at === null ? want : brain.at + (want - brain.at) * k;
    brain.px += (brain.wantX - brain.px) * k;
    brain.py += (brain.wantY - brain.py) * k;
    const mixed = brain.mix >= 1;
    brain.mix = clamp((now - brain.since) / 700);
    if (brain.mix >= 1 && !mixed) queue(); // the stills can go
    set(brain.layer, '--o', (brain.shown * ease(brain.mix)).toFixed(3));
    if (brain.shown > 0) {
      // on a narrow window: where the words of the step on show begin (1 at the canvas's top, -1 at its bottom)
      const at = clamp(brain.at - 0.5, 0, lives.length - 1);
      const n = Math.min(Math.floor(at), Math.max(0, lives.length - 2));
      const top = liveWords[n] + ((liveWords[n + 1] ?? liveWords[n]) - liveWords[n]) * (at - n);
      const words = 1 - 2 * top / (brain.canvas.clientHeight || stage);
      brain.made.draw({ u: brain.at, wide: wide.matches, px: brain.px, py: brain.py, words });
    }
    if (legend) brain.made.grown(brain.at).forEach((lit, n) => set(legend.children[n], '--lit', lit.toFixed(2)));
    const moving = Math.abs(want - brain.at) > 0.0004 || Math.abs(brain.wantX - brain.px) + Math.abs(brain.wantY - brain.py) > 0.002 || brain.mix < 1;
    if (moving && brain.shown > 0) brain.running = requestAnimationFrame(paint);
    else brain.then = 0;
  };

  const render = () => {
    queued = 0;
    if (!live) return;
    const y = scrollY + sight;
    const fade = FADE * room;
    // how far each step's layer has come in
    const inn = steps.map((_, i) => (i ? ramp(y, tops[i] - fade, tops[i] + fade) : 1));
    const drawn = brain.state === 'ready' ? ease(brain.mix) : 0;
    steps.forEach((step, i) => {
      const next = steps[i + 1];
      const coming = next ? inn[i + 1] : 0;
      const through = (y - tops[i]) / heights[i];
      // a layer is on show from where it comes in until the next one covers it (a solid one) or takes
      // its place (the others)
      let shown = inn[i] * (next?.solid ? (coming >= 1 ? 0 : 1) : 1 - coming);
      if (!step.near && y > tops[i] - 1.6 * room) {
        step.near = true;
        step.media?.classList.add('is-near');
        if (step.kind === 'podcast') fit();
        if (step.kind === 'book') setType();
        if (step.kind === 'place') { loadCampus(); if (campus) { campus.resize(); seenAs = null; } }
        if (step.img) step.img.loading = 'eager';
        if (step.video) setTimeout(() => { if (live) load(step); }, 300);
      }
      if (step.kind === 'live' && drawn >= 1) shown = 0;
      set(step.media, '--o', shown.toFixed(3));
      // a book out of sight is at its first page again
      if (step.kind === 'book' && shown <= 0 && !flip.running) flip.pos = flip.to = 0;
      // a layer that is not on show takes no click and no keyboard (it still lies under the ones after it)
      step.media?.classList.toggle('is-off', shown <= 0);
      if (shown < 1) step.media?.classList.remove('is-set');
      let words = ramp(inn[i], 0.5, 1) * (1 - ramp(coming, 0, 0.5));
      // On a narrow window the words stand under their picture. At the end of a step they are let go and
      // would ride up over it before the next layer comes: there they go as they begin to move.
      if (next && !wide.matches) words *= 1 - ramp(y - room / 2 + stage - tops[i] - heights[i], 0.02 * stage, 0.12 * stage);
      // the book's words make way as it opens
      if (step.kind === 'book') words *= 1 - ramp(bookAt(i, y), 0.38, 0.5);
      set(step.words, '--w', words.toFixed(3));
      step.words.classList.toggle('is-gone', words <= 0);
      if (step.tagline) {
        // the first line makes room, the second is written (in type: it comes in), then the rest comes
        const first = ramp(through, 0.2, 0.3);
        const rest = ramp(through, 0.58, 0.7);
        if (!write(step, clamp((through - 0.27) / 0.27))) set(step.tagline, '--t', ramp(through, 0.26, 0.38).toFixed(3));
        set(step.words, '--t2', rest.toFixed(3));
        set(step.words, '--drop', `${((1 - first) * step.drop[0] + (1 - rest) * step.drop[1]).toFixed(1)}px`);
      }
      if (!shown && step.kind !== 'live') return;
      if (step.kind === 'picture') set(step.media, '--y', ((clamp(through) * 2 - 1) * DRIFT).toFixed(2));
      if (step.kind === 'film') {
        set(step.media, '--open', ramp(y, tops[i] + fade, tops[i] + fade + 0.5 * room).toFixed(3));
        step.wish = (y - tops[i] - fade) / (heights[i] + 0.2 * room);
        seek(step);
      }
      if (step.kind === 'covers') {
        const far = clamp((y - tops[i]) / (heights[i] - 0.9 * room));
        covers.forEach((el, k) => set(el, '--e', ease(clamp(far * 1.9 - 0.9 * k / (covers.length - 1))).toFixed(3)));
        step.media.classList.toggle('is-set', far >= 1 && shown >= 1);
      }
      if (step.kind === 'book' && shelved) {
        const q = bookAt(i, y);
        const { closed, narrow, across, middle, last: end } = shelved;
        const move = ramp(q, ...MOVE);
        const cover = ramp(q, ...COVER);
        // (the leaves the reader has turned close with the cover, and the view comes back with it)
        const pos = flip.pos;
        const pan = narrow ? (1 - Math.abs(pos % 2 - 1)) * cover : 0;
        const spine = narrow ? 12 + pan * (across - 24) : across / 2;
        set(book, '--bx', `${(closed.x + (spine - closed.x) * move).toFixed(1)}px`);
        set(book, '--by', `${(closed.y + (middle - closed.y) * move).toFixed(1)}px`);
        set(book, '--bs', (closed.s + (1 - closed.s) * move).toFixed(4));
        leaves.forEach((leaf, k) => {
          const turn = k === 0 ? cover : k < leaves.length - 1 ? Math.min(cover, clamp(pos - (narrow ? 2 : 1) * (k - 1))) : 0;
          set(leaf, '--turn', turn.toFixed(4));
          // a leaf lying at the right is over the ones after it; turned, over the ones before it
          set(leaf, '--z', turn > 0.5 ? k + 1 : 2 * leaves.length - k);
          set(leaf, '--shade', (0.3 * Math.sin(Math.PI * turn)).toFixed(3));
          leaf.classList.toggle('is-over', turn > 0.5);
        });
        step.media.classList.toggle('is-set', shown >= 1);
        step.media.classList.toggle('is-open', shown >= 1 && cover >= 1);
        set(bar, '--e', ramp(q, COVER[1] - 0.08, COVER[1]).toFixed(3));
        const text = `${flip.to + 1} / ${end + 1}`;
        if (count && count.textContent !== text) {
          count.textContent = text;
          for (const button of bar.querySelectorAll('[data-story-leafs]')) button.disabled = button.dataset.storyLeafs < 0 ? flip.to <= 0 : flip.to >= end;
        }
      }
      if (step.kind === 'news') {
        const far = clamp((y - tops[i] + 0.15 * room) / (heights[i] - 0.95 * room));
        const count = papers.length;
        // the oldest first; the newest, the first in the list, last and on top
        papers.forEach((el, k) => set(el, '--e', ease(clamp(far * 2.5 - 0.72 * (count - 1 - k))).toFixed(3)));
        step.media.classList.toggle('is-set', far >= 1 && shown >= 1);
      }
      if (step.kind === 'podcast') {
        const far = clamp((y - tops[i] + 0.1 * room) / (heights[i] - 0.8 * room));
        set(logo, '--e', ramp(far, 0, 0.1).toFixed(3));
        // once the layer is there, the plug draws the cable out of the lamp; the lamp goes on; then the
        // guests come
        const run = clamp((far - 0.13) / 0.3);
        if (run !== ran) plugAt(ran = run);
        set(logo, '--lit', ramp(far, 0.44, 0.51).toFixed(3));
        guests.forEach((el, k) => set(el, '--e', ease(clamp((far - 0.47) * 4.4 - 1.2 * k / (guests.length - 1))).toFixed(3)));
        step.media.classList.toggle('is-set', far >= 0.9 && shown >= 1);
      }
      if (step.kind === 'latte' && brew) {
        const far = clamp((y - tops[i] + 0.1 * room) / (heights[i] - 0.8 * room));
        set(brew.cup, '--e', ramp(far, 0, 0.14).toFixed(3));
        set(brew.coffee, '--pour', ramp(far, 0.1, 0.34).toFixed(3));
        set(brew.art, '--art', ramp(far, 0.3, 0.52).toFixed(3));
        // the electrode slows down as it dips in; as it arrives, the brain answers
        set(brew.lead, '--lead', (1 - (1 - clamp((far - 0.48) / 0.26)) ** 3).toFixed(4));
        set(brew.art, '--zap', Math.sin(Math.PI * clamp((far - 0.7) / 0.12)).toFixed(3));
        set(brew.line, '--e', ramp(far, 0.2, 0.32).toFixed(3));
        brew.letters.forEach((el, k) => set(el, '--e', ease(clamp((far - 0.3) * 5 - 0.9 * k / Math.max(1, brew.letters.length - 1))).toFixed(3)));
        set(brew.claim, '--e', ramp(far, 0.62, 0.74).toFixed(3));
      }
      if (step.kind === 'place') {
        const far = clamp((y - tops[i] + 0.1 * room) / (heights[i] - 0.8 * room));
        const as = far.toFixed(4);
        // the script's own drawing; failing that, the lines of the page's drawing
        if (campus && as !== seenAs && campus.draw(far)) seenAs = as;
        drawing.classList.toggle('is-drawn', !!campus && seenAs !== null);
        set(drawing, '--draw', far.toFixed(4));
      }
    });

    // black: the header goes with it
    if (nights.length && header) {
      const first = steps.indexOf(nights[0]);
      const after = steps.indexOf(nights[nights.length - 1]) + 1;
      const night = inn[first] * (1 - (after <= last ? inn[after] : 0));
      header.classList.add('is-story');
      set(header, '--night', night.toFixed(3));
      document.documentElement.classList.toggle('is-story-night', night > 0.5);
    }
    // the canvas: over the stills of the live steps from the first one's coming in to the last one's going
    if (lives.length) {
      const first = steps.indexOf(lives[0]);
      const after = first + lives.length;
      if (y > tops[first - 2 < 0 ? 0 : first - 2]) prepare();
      if (brain.state === 'ready') {
        brain.shown = inn[first] * (1 - (after <= last ? inn[after] : 0));
        // the caption is the one of the step on show; it changes where the steps meet, while it is out of sight
        const u = liveAt(y);
        const text = lives[clamp(Math.floor(u), 0, lives.length - 1)].caption?.textContent ?? '';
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
  // On a narrow window the choice between the story and the plain page is made once for a width: a phone's
  // height changes while scrolling, as the browser's bars come and go, and the page must not change with it.
  let chosen = null;
  const fits = () => {
    if (wide.matches) { chosen = null; return roomy.matches; }
    if (chosen?.width !== innerWidth) chosen = { width: innerWidth, fits: roomy.matches };
    return chosen.fits;
  };
  // the layers are sized in svh and lvh, the newspapers' type in cqw
  const modern = !!globalThis.CSS?.supports?.('height', '100lvh') && CSS.supports('width', '1cqw');
  const sync = () => {
    const now = modern && fits() && !still.matches;
    if (now === live) return layout();
    live = now;
    story.classList.toggle('is-live', live);
    if (brain.layer) brain.layer.hidden = !live;
    if (live) {
      steps[0].near = true;
      steps[0].media?.classList.add('is-near');
      measure();
      render();
      fetchAll();
    } else {
      header?.classList.remove('is-story');
      document.documentElement.classList.remove('is-story-night');
      plugAt(ran = 1);
      for (const step of steps) {
        if (step.tagline) write(step, 1);
        if (step.video) { step.video.hidden = true; step.video.classList.remove('is-ready'); }
      }
    }
  };

  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', sync);
  addEventListener('load', layout);
  addEventListener('pointermove', event => {
    if (!pointer.matches || brain.state !== 'ready' || !(brain.shown > 0)) return;
    brain.wantX = clamp(event.clientX / innerWidth, 0, 1) * 2 - 1;
    brain.wantY = clamp(event.clientY / innerHeight, 0, 1) * 2 - 1;
    if (!brain.running) brain.running = requestAnimationFrame(paint);
  }, { passive: true });
  document.fonts?.ready.then(layout);
  for (const query of [still, roomy, wide]) query.addEventListener('change', sync);
  new ResizeObserver(layout).observe(story);
  sync();
}
