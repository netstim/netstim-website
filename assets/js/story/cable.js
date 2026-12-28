// The podcast's logo: a plug comes out of the lamp and draws the cable behind it to its place; there the lamp goes on (--lamp). Only the part
// of the line behind the plug is drawn: the script writes that part as the path. (Not as a dash of the whole line: Safari draws such a long
// line whole whatever its dash.) Whoever starts it is told when the plug is in its place, and can `pull` it out a little and dim the lamp (guests.js).
import { drawn } from './follow.js';

const EVERY = 2; // from one point read to the next, in the logo's units: less than half a pixel at its largest size
const DRAWN = 6; // every so many of them are drawn while it moves, so that a frame does not write and read again a line of thousands of points
const TANGENT = 18; // over how much of the line its direction is taken
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
// (where there is no idle callback, as in Safari, a little at a time)
const idle = globalThis.requestIdleCallback ?? (fn => setTimeout(() => fn({ timeRemaining: () => 0 }), 16));

const OUT = [-104, 14], GIVES = 230; // how far it comes out, and how much of the cable gives way then

export function startCable(logo, tell = () => {}) {
  const cable = logo.querySelector('.is-cable'), plug = logo.querySelector('.is-plug');
  if (!cable || !plug) return { stop() {}, pull() {}, light() {} };
  const whole = cable.getAttribute('d'), points = [];
  let length = 0, count = 0, stopped = false, there = false;
  // Hugo minifies the inline SVG into relative and H/V commands, sometimes with exponents, so its geometry is read through the browser and
  // not from its numbers. That takes a while: it is done in parts, while nothing else happens (`all`: what is left at once, if it is needed).
  const read = (deadline, all = false) => {
    if (stopped) return;
    if (!length) count = Math.ceil((length = cable.getTotalLength()) / EVERY);
    while (points.length <= count && (all || points.length % 64 || deadline.timeRemaining() > 2)) {
      const { x, y } = cable.getPointAtLength(points.length * length / count);
      points.push([x, y]);
    }
    if (points.length <= count) idle(read, { timeout: 1000 });
  };
  const at = far => {
    const k = clamp(far / length) * count, i = Math.min(count - 1, Math.floor(k)), t = k - i;
    return [0, 1].map(n => points[i][n] + (points[i + 1][n] - points[i][n]) * t);
  };
  const way = far => {
    const [here, before] = [at(Math.max(far, TANGENT)), at(Math.max(far, TANGENT) - TANGENT)];
    return Math.atan2(here[1] - before[1], here[0] - before[0]) * 180 / Math.PI;
  };
  const draw = far => {
    if (there !== far >= 1) tell(there = far >= 1);
    if (far >= 1) {
      plug.removeAttribute('transform');
      cable.setAttribute('d', whole);
      return;
    }
    // (the line that is there may be a part of it already)
    if (!length || points.length <= count) {
      cable.setAttribute('d', whole);
      read(null, true);
    }
    const [x, y] = at(far * length), [endX, endY] = points[count], turn = way(far * length) - way(length);
    plug.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)}) translate(${(-endX).toFixed(1)} ${(-endY).toFixed(1)})`);
    let d = 'M';
    for (let k = 0; k <= far * count; k += DRAWN) d += `${k ? 'L' : ''}${points[k][0]} ${points[k][1]}`;
    cable.setAttribute('d', `${d}L${x.toFixed(1)} ${y.toFixed(1)}`);
  };

  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    idle(read, { timeout: 1000 });
  }, { rootMargin: '100% 0px' });
  near.observe(logo);
  const stop = drawn(logo, t => {
    const run = Math.min(1, t / 0.87);
    draw(run * run * (3 - 2 * run));
    logo.style.setProperty('--lamp', clamp((t - 0.8) * 5, 0.08));
  }, 2.4);
  // (`far`: 0 in its place, 1 out)
  const pull = far => {
    if (stopped || !there) return;
    const [x, y] = OUT.map(v => v * far), first = points.length > count ? Math.max(0, count - Math.round(GIVES / length * count)) : 0;
    if (!far || !first) { plug.removeAttribute('transform'); cable.setAttribute('d', whole); return; }
    plug.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    let d = '';
    for (let k = 0; k < count; k += DRAWN) {
      const t = Math.max(0, (k - first) / (count - first)), gives = t * t * (3 - 2 * t);
      d += `${k ? 'L' : 'M'}${(points[k][0] + x * gives).toFixed(1)} ${(points[k][1] + y * gives).toFixed(1)}`;
    }
    cable.setAttribute('d', `${d}L${(points[count][0] + x).toFixed(1)} ${(points[count][1] + y).toFixed(1)}`);
  };
  return { pull, light: on => { if (there && !stopped) logo.style.setProperty('--lamp', on.toFixed(3)); }, stop() {
    stopped = true;
    near.disconnect();
    stop();
    draw(1);
    logo.style.removeProperty('--lamp');
  } };
}
