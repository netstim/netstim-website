// What the phone's picture of the brain shows, and from where. It is one picture and one take: its camera never cuts, and all that
// comes grows out of what is there already, on one side of the brain, the left.
//
// `q` is how far the story has got: 0 at the top of the page, 1 at the words on the electrode, 2 at the question, 3 at the atlas, 4 at
// the connectome, 4.5 at what of it passes the stimulated site, 5 at the circuits behind the symptoms. Between two whole numbers no
// words are in the way, and the one turns into the other. `p` is the same for the camera, which goes on, slower, while one reads.
// `time` (seconds) moves what lives. The field and the waves of light illustrate; they are not simulated.
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, from, to) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
const share = (x, from, to) => clamp((x - from) / (to - from));

// The camera's places: `p`; from where it looks (degrees round and up); how many mm fit across; how much closer a longer lens brings
// that; and what is in the middle. It comes down from above the whole brain to the electrode's end, goes back until the atlas is
// there, and the brain, and rests where the circuits' pictures were taken from (scene.js: VIEW).
const WAY = [
  [0, 174, 52, 120, 1, [-1, -13, -10]],
  [1, 161, 37, 64, 1, [-8, -13.5, -7]],
  [2, 148, 21, 37, 1, [-11.4, -12.8, -3.6]],
  [2.4, 140, 17, 90, 1.02, [-12.4, -8.6, 4]],
  [3, 130, 14, 134, 1.06, [-12.5, -5, 11]],
  [3.5, 109, 12, 160, 1.12, [-6, -8, 14]],
  [4, 91, 11, 182, 1.22, [-1, -10, 16]],
  [4.8, 66, 10, 188, 1.3, [0, -10, 16]],
  [5.3, 66, 10, 188, 1.42, [0, -10, 16]],
].map(([p, azimuth, elevation, across, zoom, centre]) => ({ p, v: [azimuth, elevation, Math.log(across), Math.log(zoom), ...centre] }));
// (a curve through all of them that never goes beyond any: Fritsch and Carlson)
const slope = (k, i) => {
  if (!i || i === WAY.length - 1) return 0;
  const [h, g] = [WAY[i].p - WAY[i - 1].p, WAY[i + 1].p - WAY[i].p], [a, b] = [(WAY[i].v[k] - WAY[i - 1].v[k]) / h, (WAY[i + 1].v[k] - WAY[i].v[k]) / g];
  return a * b > 0 ? 3 * (h + g) / ((2 * g + h) / a + (g + 2 * h) / b) : 0;
};
const SLOPES = WAY.map((one, i) => one.v.map((_, k) => slope(k, i)));
export function camera(p, time) {
  const n = clamp(WAY.findIndex(one => p < one.p) - 1, 0, WAY.length - 2), i = p >= WAY.at(-1).p ? WAY.length - 2 : n, a = WAY[i], b = WAY[i + 1];
  const h = b.p - a.p, t = clamp((p - a.p) / h), u = 1 - t;
  const [azimuth, elevation, across, zoom, ...centre] = a.v.map((v, k) => u * u * ((1 + 2 * t) * v + t * h * SLOPES[i][k]) + t * t * ((3 - 2 * t) * b.v[k] - u * h * SLOPES[i + 1][k]));
  // (it is never quite still, until it has to be)
  const alive = 1 - ramp(p, 4.35, 4.8);
  return { time, azimuth: azimuth + 2.6 * alive * Math.sin(time * 0.4), elevation: elevation + 0.9 * alive * Math.sin(time * 0.31 + 1), across: Math.exp(across), zoom: Math.exp(zoom), centre };
}

// What is stimulated tries one place after the other. Where along the electrode (mm from its second contact), how far along it and
// across, how far to one side:
const TRIES = [[0, 2.7, 2.5, 0], [-2, 1.9, 1.9, 0], [1, 3.6, 2.5, 0], [2, 2.2, 2.3, 0.9], [4, 2.4, 2.1, 0], [2.6, 3.4, 2.7, -0.4]];
const PAUSE = 1.9; // s at each
const EVERY = 5.2, FAST = 62; // s from one wave of light to the next; mm a second
const passing = time => ({ front: (time % EVERY) * FAST - 20, wave: 0.9 });
const FIRST = [0.3, 0, 0.12, 0.34], TRACED = 0.4; // when each circuit's trace sets out, and how long it takes (of the way from the one network to the four)

// What is there goes, along the way on which it came, as fast as what comes in its place is traced (`trace`, 0 to 1), and not before:
// the atlas's tracts under the connectome, the connectome before what passes the contact, and that for the four circuits.
export function settle(s) {
  s.tracts.gone = share(s.half.trace, 0.2, 0.92);
  s.half.gone = s.site.trace;
  if (s.side) s.side.light = s.side.full * share(s.half.trace, 0.7, 1); // (the scan behind it all, not before the connectome is there)
  s.site.gone = share(s.circuits.reduce((sum, one) => sum + Math.min(1, one.grown), 0) / s.circuits.length, 0.12, 0.8);
  // (and the atlas's nuclei are there as soon as its tracts have come to them: so far from the contact, in mm)
  const front = 190 * s.tracts.trace - 30;
  if (s.around && front < 156) {
    const come = { hides: 0.3, at: [-12.3, -12.9, -6.6], pool: [front - 14, front], dim: 0 };
    s.nuclei.pallidum = come;
    Object.assign(s.around, come);
  }
  return s;
}

export function picture(q, p, time) {
  const s = { ...camera(p, time), lamps: ramp(q, 2.05, 2.6), on: 0 };

  // The electrode goes down into the brain with the finger. It leaves for the atlas, and is back for what passes its contact.
  const down = ramp(q, 0.02, 0.92), away = ramp(q, 2.05, 2.4), back = ramp(q, 4.06, 4.24);
  if (away < 1) s.lead = { there: 1 - away, light: 1.4 * (1 - away), out: 46 * (1 - down) + 46 * away, on: 0, hot: 0, ends: [mix(34, 22, down), mix(66, 46, down)] };
  if (back > 0) s.lead = { there: back, light: 1.4, out: 20 * (1 - back), on: back, hot: 0, ends: [26, 48], ahead: 16 };

  // The scan of a brain, on which the light closes in; then only the target is left in the dark, and what lies next to it.
  // (whatever goes sinks into the dark first: nothing is seen half gone, nor black in front of something lit)
  const near = ramp(q, 0, 0.8), close = ramp(q, 0.6, 2), shut = ramp(q, 0.75, 1.8), dark = ramp(q, 1.12, 1.6);
  if (dark < 1) s.scan = { light: 0.98 * (1 - dark), pool: [mix(mix(64, 24, near), 10, close), mix(mix(130, 74, near), 46, close)], middle: [mix(2, -8, near), mix(-13, -20, near)] };
  if (q < 2.14) s.nuclei = { glass: 0.2, pool: [mix(90, 7.5, shut), mix(150, 18, shut)], dim: mix(1, 0.004, ramp(q, 1.2, 1.6)), beside: 1 - ramp(q, 1.78, 1.88) };

  // the question: what is stimulated tries one place after the other
  const asks = ramp(q, 1.5, 1.86) * (1 - ramp(q, 2.02, 2.16));
  if (asks > 0) {
    const at = Math.max(0, time) / PAUSE, i = Math.floor(at), k = ramp(at - i, 0.6, 1);
    const [height, along, wide, aside] = TRIES[i % TRIES.length].map((v, j) => mix(v, TRIES[(i + 1) % TRIES.length][j], k));
    const size = mix(0.3, 1, asks) * (1 + 0.02 * Math.sin(time * 2.2));
    s.body = { there: asks, at: height, along: along * size, wide: wide * size, aside: aside * asks };
    Object.assign(s.lead, { on: asks, hot: clamp(Math.round(height / 2) * 2, -2, 4) });
    s.on = asks;
  }

  // The FOCUS atlas: out of the target its tracts are traced, and behind them the nuclei that they come by are there
  const over = ramp(q, 4.04, 4.26);
  if (q >= 2.14 && over < 1) {
    const gone = { there: 1 - over, glass: 0.72 * ramp(q, 3.6, 3.95), all: true };
    s.nuclei = { side: 'left', ...gone, shine: -0.14 };
    s.around = { ...gone, shine: -0.24 };
  }
  s.tracts = { trace: share(q, 2.08, 2.96), head: 1 };

  // The connectome, traced in the same way around it and over it. Then the contact is on: what does not pass it goes, along the same
  // ways, and what does is traced, in amber, in front of the scan of a brain.
  const wave = share(q, 4.14, 4.46);
  s.half = { trace: share(q, 3.06, 3.96), head: 0.8 };
  if (back > 0) {
    s.side = { full: mix(0.72, 0.6, ramp(q, 4.6, 5)) * ramp(q, 4.12, 4.36), out: 999, dim: 0.42, pool: [40, 108], middle: [-14, 8] };
    s.body = { there: back, at: 0, along: 3, wide: 2.8, aside: 0 };
    s.on = ramp(q, 4.2, 4.34);
  }

  // The circuits behind the symptoms: from the contact each is traced, and as they come the one network goes.
  const split = share(q, 4.56, 4.98);
  s.site = { trace: wave, head: 1, ...passing(time) };
  s.circuits = FIRST.map((from, k) => ({ grown: share(split, from, from + TRACED) * 1.15, light: [1.35, 1, 1, 1.3][k], front: passing(time + k * EVERY / 4).front / 130 }));
  Object.assign(s, { pulse: 0.8, head: 1 });
  return settle(s);
}
