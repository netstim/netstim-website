// The book opens as it comes by. On a phone that is its first spread, small, and a link to the book's page. In a wide window it is the whole of
// its Contents, and from there on its leaves are the reader's to turn: with a click on a page, the buttons under it, or the arrow keys.
import { byWidth, play } from './follow.js';
import { illustrate } from './illustrate.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));

export const startBook = media => byWidth(() => leaves(media), () => spread(media));

// (copies of the first two pages; the whole of it stays a link, also while the cover is seen from its edge)
function spread(media) {
  const link = media.querySelector('.story-book-link'), both = document.createElement('div'), cover = document.createElement('div');
  both.className = 'story-spread';
  both.setAttribute('aria-hidden', 'true');
  cover.className = 'story-spread__cover';
  const [title, contents] = [...media.querySelectorAll('.story-page')].slice(0, 2).map(page => {
    const copy = page.cloneNode(true);
    copy.classList.remove('story-leaf__face', 'story-leaf__face--back');
    return copy;
  });
  cover.append(link.querySelector('img').cloneNode(), title);
  both.append(contents, cover);
  link.append(both);
  const stop = illustrate(link);
  return () => { stop(); both.remove(); };
}

// A leaf is a sheet with a front and a back that turns about the book's spine (--turn: 0 it lies at the right, 1 at the left). The first is the
// cover, which opens as soon as the book is seen; the last one stays.
function leaves(media) {
  const book = media.querySelector('[data-story-book]'), bar = media.querySelector('[data-story-bookbar]'), count = bar.querySelector('[data-story-count]');
  const all = [...book.querySelectorAll('[data-story-leaf]')], last = all.length - 2, [back, on] = bar.querySelectorAll('button');
  const events = new AbortController(), heard = { signal: events.signal };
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
  const say = () => {
    count.textContent = `${to + 1} / ${last + 1}`;
    // (they stay buttons at both ends, or the keyboard would lose its place)
    back.setAttribute('aria-disabled', to <= 0);
    on.setAttribute('aria-disabled', to >= last);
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
    count.setAttribute('aria-live', 'polite'); // (from the first turn on, and not as the page opens)
    say();
    return true;
  };
  book.addEventListener('click', event => {
    if (event.target.closest('.story-leaf__face') && !event.target.closest('a')) turn(event.clientX > book.getBoundingClientRect().left ? 1 : -1);
  }, heard);
  back.addEventListener('click', () => turn(-1), heard);
  on.addEventListener('click', () => turn(1), heard);
  media.addEventListener('keydown', event => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (by && turn(by)) event.preventDefault();
  }, heard);
  media.classList.add('is-leafing');
  // (its cover is to be seen for a moment before it opens)
  const stop = play(media, t => { const k = clamp((t - 0.22) / 0.78); open = k * k * (3 - 2 * k); draw(); }, 2, 0.85);
  draw();
  say();
  return () => {
    events.abort();
    cancelAnimationFrame(running);
    stop();
    media.classList.remove('is-leafing', 'is-open');
  };
}
