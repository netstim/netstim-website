// The funders' logos: where they have no room beside each other (style in home.css), all of them are one line that passes by, slowly and without an end. It is held
// by the finger that is on it, by the pointer over it and by the keyboard in it, and can be pulled along. Without this script, and with less
// motion, the row is one that scrolls sideways.
const PACE = 26; // px a second

export function startFunders(row) {
  const list = row.querySelector('.funders__line'), room = matchMedia('(min-width: 1100px)');
  let stop = null;

  const run = () => {
    const long = list.getBoundingClientRect().width;
    const track = document.createElement('div');
    track.className = 'funders__track';
    row.scrollLeft = 0;
    row.classList.add('is-running');
    row.append(track);
    track.append(list);
    // (as many more as fill the window while the first one goes out; they are only to be seen)
    for (let n = Math.ceil(innerWidth / long); n > 0; n--) {
      const more = list.cloneNode(true);
      more.setAttribute('aria-hidden', 'true');
      for (const link of more.querySelectorAll('a')) link.tabIndex = -1;
      for (const node of more.querySelectorAll('[id], [aria-labelledby]')) for (const name of ['id', 'aria-labelledby']) node.removeAttribute(name);
      track.append(more);
    }
    for (const image of track.querySelectorAll('img')) image.removeAttribute('loading');
    const time = long / PACE * 1000;
    const going = track.animate([{ transform: 'none' }, { transform: `translateX(${-long}px)` }], { duration: time, iterations: Infinity });
    going.pause();
    const to = px => { going.currentTime = ((px / PACE * 1000) % time + time) % time; }, at = () => going.currentTime % time / 1000 * PACE;

    const held = new Set(['away']), off = new AbortController(), { signal } = off;
    const hold = (why, on) => { held[on ? 'add' : 'delete'](why); held.size ? going.pause() : going.play(); };
    const seen = new IntersectionObserver(([entry]) => hold('away', !entry.isIntersecting));
    seen.observe(row);
    let from = null, moved = false;
    row.addEventListener('pointerenter', event => event.pointerType === 'mouse' && hold('over', true), { signal });
    row.addEventListener('pointerleave', () => hold('over', false), { signal });
    row.addEventListener('pointerdown', event => { from = { x: event.clientX, at: at() }; moved = false; hold('down', true); }, { signal });
    addEventListener('pointermove', event => {
      if (!from) return;
      moved ||= Math.abs(event.clientX - from.x) > 6;
      if (moved) to(from.at + from.x - event.clientX);
    }, { signal });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { from = null; hold('down', false); }, { signal });
    row.addEventListener('dragstart', event => event.preventDefault(), { signal }); // (the browser's own, of a link)
    row.addEventListener('click', event => { if (moved) event.preventDefault(); moved = false; }, { signal, capture: true });
    row.addEventListener('focusin', event => {
      if (!event.target.matches(':focus-visible')) return;
      hold('focus', true);
      row.scrollLeft = 0;
      const logo = event.target.closest('li'), left = node => node.getBoundingClientRect().left;
      // (Safari measures what is scaled by `zoom` in its own, unscaled pixels)
      to((left(logo) - left(list.querySelector('li'))) * ('currentCSSZoom' in logo ? 1 : getComputedStyle(logo).zoom));
    }, { signal });
    row.addEventListener('focusout', () => hold('focus', false), { signal });

    return () => {
      off.abort();
      seen.disconnect();
      going.cancel();
      track.replaceWith(list);
      row.classList.remove('is-running');
    };
  };

  const choose = () => { stop?.(); stop = room.matches ? null : run(); };
  choose();
  room.addEventListener('change', choose);
  return () => { room.removeEventListener('change', choose); stop?.(); };
}
