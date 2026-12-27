// The podcast's guests are plugged into its logo, one at a time: its cable (cable.js) ends at a portrait, which gets its colour, and the lamp goes on.
// After a while the plug comes out, the lamp goes off, and the next guest's turn has come; or at once, when one switches the lamp (it is a button), or
// with the arrow keys. The pointer on the portrait or the keyboard in it holds the one that is there. A guest is a link that plays the episode.
// Without this script, and with less motion, the newest one stands there (story.css).
import { startCable } from './cable.js';

const STAYS = 5200; // ms
const wait = ms => new Promise(done => setTimeout(done, ms));
// from 0 to 1 in so many ms
const tween = (ms, draw) => new Promise(done => {
  const from = performance.now();
  const step = now => { const t = Math.min(1, Math.max(0, now - from) / ms); draw(t); t < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
});
const soft = t => t * t * (3 - 2 * t), springs = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export function startGuests(figure) {
  const list = figure.querySelector('[data-story-guests]'), logo = figure.querySelector('[data-story-logo]'), guests = [...list.children];
  const held = new Set(['away', 'unplugged']), off = new AbortController(), { signal } = off;
  let now = 0, timer = 0, busy = false;
  const show = i => {
    const had = guests[now].contains(document.activeElement);
    now = (i + guests.length) % guests.length;
    guests.forEach((guest, k) => guest.classList.toggle('is-now', k === now));
    // (the next one's portrait is there before it comes)
    for (const guest of [guests[now], guests[(now + 1) % guests.length]]) guest.querySelector('img')?.removeAttribute('loading');
    if (had) guests[now].querySelector('a')?.focus();
  };
  const plan = () => { clearTimeout(timer); if (!held.size && !busy && guests.length > 1) timer = setTimeout(() => change(1), STAYS); };
  const hold = (why, on) => { held[on ? 'add' : 'delete'](why); plan(); };
  const cable = startCable(logo, plugged => { list.classList.toggle('is-lit', plugged); hold('unplugged', !plugged); });
  async function change(way) {
    if (busy || held.has('unplugged')) return;
    busy = true;
    list.classList.remove('is-lit');
    await tween(230, t => { cable.pull(soft(t)); cable.light(1 - 0.9 * t); });
    show(now + way);
    await wait(250);
    await tween(300, t => cable.pull(1 - springs(t)));
    busy = false;
    if (signal.aborted || held.has('unplugged')) return;
    list.classList.add('is-lit');
    plan();
    // (it flickers before it is on)
    await tween(380, t => { if (!busy) cable.light(t < 0.2 ? 1 : t < 0.42 ? 0.25 : 1); });
  }

  list.classList.add('is-turning');
  show(0);
  const lamp = document.createElement('button');
  lamp.type = 'button';
  lamp.className = 'story-podcast__lamp';
  lamp.setAttribute('aria-label', 'Next guest');
  lamp.addEventListener('click', () => change(1), { signal });
  logo.append(lamp);

  const seen = new IntersectionObserver(([entry]) => hold('away', !entry.isIntersecting));
  seen.observe(list);
  list.addEventListener('pointerenter', event => event.pointerType === 'mouse' && hold('over', true), { signal });
  list.addEventListener('pointerleave', () => hold('over', false), { signal });
  list.addEventListener('focusin', () => hold('focus', true), { signal });
  list.addEventListener('focusout', () => hold('focus', false), { signal });
  list.addEventListener('keydown', event => {
    const way = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    change(way);
  }, { signal });
  return () => {
    held.add('unplugged');
    off.abort();
    seen.disconnect();
    clearTimeout(timer);
    cable.stop();
    lamp.remove();
    list.classList.remove('is-turning', 'is-lit');
    for (const guest of guests) guest.classList.remove('is-now');
  };
}
