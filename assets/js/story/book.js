// The book opens as it comes by, to its Contents, and from there on its pages are the reader's to turn: with a click on a page, the buttons under it,
// or the arrow keys. In a wide window it lies open with its leaves at both sides. On a phone it is one page at a time, as wide as the column, its lines
// set again so that they can be read there, and a swipe turns them too.
import { byWidth, follow, play } from './follow.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));

export const startBook = media => byWidth(() => leaves(media), () => sheets(media));

// The bar under the book: back, how far one is, on. Returns what says where that is.
function bar(media, turn, signal) {
  const count = media.querySelector('[data-story-count]'), [back, on] = media.querySelectorAll('[data-story-bookbar] button');
  back.addEventListener('click', () => turn(-1), { signal });
  on.addEventListener('click', () => turn(1), { signal });
  media.addEventListener('keydown', event => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (by && turn(by)) event.preventDefault();
  }, { signal });
  return (at, last, turned) => {
    if (turned) count.setAttribute('aria-live', 'polite'); // (from the first turn on, and not as the page opens)
    count.textContent = `${at + 1} / ${last + 1}`;
    // (they stay buttons at both ends, or the keyboard would lose its place)
    back.setAttribute('aria-disabled', at <= 0);
    on.setAttribute('aria-disabled', at >= last);
  };
}

// A phone: a pile of sheets, the cover on top. Each turns about its left edge (--turn: 0 it lies, 1 it is gone) and shows the one under it.
function sheets(media) {
  const book = media.querySelector('[data-story-book]'), pile = document.createElement('div'), events = new AbortController(), { signal } = events;
  const lines = [...book.querySelectorAll('.story-page .story-toc')], cover = document.createElement('div');
  cover.className = 'story-pile__sheet';
  cover.append(book.querySelector('.story-leaf__face--cover').firstElementChild.cloneNode(true));
  pile.className = 'story-pile';
  let all = [], open = 0, at = 0, to = 0, from = 0, began = 0, long = 0, running = 0, stop, over = false;
  const draw = () => all.forEach((sheet, k) => {
    const turn = k ? (k < all.length - 1 ? clamp(at - k + 1) : 0) : open;
    sheet.style.setProperty('--turn', turn.toFixed(4));
    sheet.style.zIndex = all.length - k;
    // (what lies under another is not drawn)
    sheet.classList.toggle('is-under', turn >= 1 || k > Math.ceil(open < 1 ? 0 : at + 1) + 1);
  });
  const turning = now => {
    const t = clamp((now - began) / long);
    at = from + (to - from) * (1 - (1 - t) ** 3);
    running = t < 1 ? requestAnimationFrame(turning) : 0;
    draw();
  };
  const turn = by => {
    if (open < 1 || to + by < 0 || to + by > all.length - 2) return false;
    [to, from, began] = [to + by, at, performance.now()];
    long = 460 * Math.sqrt(Math.abs(to - from));
    running ||= requestAnimationFrame(turning);
    say(to, all.length - 2, true);
    return true;
  };
  const say = bar(media, turn, signal);
  // As many lines on a page as fit; what announces the next ones (a part, a chapter, its authors) goes to the next page with them
  const set = () => {
    const page = () => { const sheet = document.createElement('div'); sheet.className = 'story-pile__sheet story-page'; pile.append(sheet); return sheet; };
    let sheet = page();
    for (const line of lines) {
      const copy = sheet.appendChild(line.cloneNode(true)), room = sheet.clientHeight - parseFloat(getComputedStyle(sheet).paddingBottom);
      if (copy.offsetTop + copy.offsetHeight <= room) continue;
      const next = page(), goes = [copy];
      while (goes[0].previousElementSibling?.matches('.story-toc--part, .story-toc--chapter, .story-toc--authors')) goes.unshift(goes[0].previousElementSibling);
      next.append(...goes);
      sheet = next;
    }
    all = [...pile.children];
  };
  media.classList.add('is-leafing', 'is-single');
  pile.append(cover);
  book.append(pile);
  document.fonts.ready.then(() => {
    if (over) return;
    set();
    say(0, all.length - 2);
    // (the whole cover is in the window before it opens, and it is open before the book is under the header)
    const way = innerHeight + media.offsetHeight, begins = Math.min(pile.offsetHeight, 0.6 * innerHeight) + 0.02 * innerHeight;
    stop = follow(media, t => {
      open = t * t * (3 - 2 * t);
      if (open <= 0) at = to = 0; // (it opens at its beginning)
      media.classList.toggle('is-open', open >= 1);
      draw();
      if (!at) say(0, all.length - 2);
    }, begins / way, (begins + 0.2 * innerHeight) / way);
  });
  // (a tap at the left of the page turns back, and one anywhere else on; a swipe, the way it goes)
  let down = null;
  pile.addEventListener('pointerdown', event => { down = event.clientX; }, { signal });
  pile.addEventListener('pointerup', event => {
    if (down === null) return;
    const { left, width } = pile.getBoundingClientRect(), far = event.clientX - down;
    down = null;
    turn(Math.abs(far) > 24 ? (far < 0 ? 1 : -1) : event.clientX > left + 0.3 * width ? 1 : -1);
  }, { signal });
  pile.addEventListener('pointercancel', () => { down = null; }, { signal }); // (the finger moved the page)
  return () => {
    over = true;
    events.abort();
    cancelAnimationFrame(running);
    stop?.();
    pile.remove();
    media.classList.remove('is-leafing', 'is-single', 'is-open');
  };
}

// A leaf is a sheet with a front and a back that turns about the book's spine (--turn: 0 it lies at the right, 1 at the left). The first is the
// cover, which opens as soon as the book is seen; the last one stays.
function leaves(media) {
  const book = media.querySelector('[data-story-book]');
  const all = [...book.querySelectorAll('[data-story-leaf]')], last = all.length - 2;
  const events = new AbortController(), { signal } = events;
  let open = 0, at = 0, to = 0, from = 0, began = 0, long = 0, running = 0;
  const draw = () => {
    const turns = all.map((_, k) => (!k ? open : k <= last ? Math.min(open, clamp(at - k + 1)) : 0));
    const left = turns.findLastIndex(turn => turn >= 1), right = turns.findIndex(turn => turn <= 0);
    book.style.setProperty('--open', open.toFixed(4));
    all.forEach((leaf, k) => {
      const turn = turns[k];
      leaf.style.setProperty('--turn', turn.toFixed(4));
      leaf.style.setProperty('--shade', (0.14 * Math.sin(Math.PI * turn)).toFixed(3));
      // (one that lies at the right is over those after it, and one that is turned over those before it)
      leaf.style.zIndex = turn > 0.5 ? k + 1 : 2 * all.length - k;
      leaf.classList.toggle('is-over', turn > 0.5);
      // (what lies under another is not drawn)
      leaf.classList.toggle('is-under', ![0, left, right, all.length - 1].includes(k) && (turn <= 0 || turn >= 1));
    });
    media.classList.toggle('is-open', open >= 1);
  };
  const turning = now => {
    const t = clamp((now - began) / long);
    // (fast at first: the leaf answers at once, and a second click before it lies keeps it going)
    at = from + (to - from) * (1 - (1 - t) ** 3);
    running = t < 1 ? requestAnimationFrame(turning) : 0;
    draw();
  };
  const turn = by => {
    if (open < 1 || to + by < 0 || to + by > last) return false;
    [to, from, began] = [to + by, at, performance.now()];
    long = 560 * Math.sqrt(Math.abs(to - from));
    running ||= requestAnimationFrame(turning);
    say(to, last, true);
    return true;
  };
  const say = bar(media, turn, signal);
  book.addEventListener('click', event => {
    if (event.target.closest('.story-leaf__face') && !event.target.closest('a')) turn(event.clientX > book.getBoundingClientRect().left ? 1 : -1);
  }, { signal });
  media.classList.add('is-leafing');
  // (its cover is to be seen for a moment before it opens)
  const stop = play(media, t => { const k = clamp((t - 0.22) / 0.78); open = k * k * (3 - 2 * k); draw(); }, 2, 0.85);
  draw();
  say(0, last);
  return () => {
    events.abort();
    cancelAnimationFrame(running);
    stop();
    media.classList.remove('is-leafing', 'is-open');
  };
}
