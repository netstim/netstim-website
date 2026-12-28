// What the picture of the brain shows, and from where. It is one picture and one take: its camera never cuts, and all that
// comes grows out of what is there already. The slice of a brain on which it opens lies there until the
// atlas grows out of the target, and the electrode stays where it goes in. Everything is larger than the window, so that there is brain from
// edge to edge.
//
// `q` is how far the story has got: 0 at the top of the page, 1 at the words on the electrode, 2 at the question, 3 at the atlas, 4 at
// the connectome, 4.5 at what of it passes the stimulated site, 5 at the circuits behind the symptoms. Between two whole numbers no
// words are in the way, and the one turns into the other. `p` is the same for the camera, which goes on, slower, while one reads.
// How much of the way it does while one scrolls so far, journey.js works out: as much of the picture passes at every place (`pass`).
// `time` (seconds) moves what lives. The field and the waves of light illustrate; they are not simulated.
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, from, to) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
const share = (x, from, to) => clamp((x - from) / (to - from));

// The camera's places: `p`; from where it looks (degrees round and up); how many mm fit across; how much closer a longer lens brings
// that; and what is in the middle. It comes down from above the whole brain to the electrode's end, goes back and round to the side until
// the whole atlas is there, and from there on only round, to where the circuits' pictures were taken from (scene.js: VIEW), where it rests.
const WAY = [
  [0, 174, 52, 120, 1, [-1, -13, -10]],
  [1, 161, 40, 64, 1.28, [-8, -13.5, -7]],
  [2, 148, 27, 37, 1.3, [-11.4, -12.8, -3.6]],
  [2.5, 164, 15, 96, 1.55, [-5, -13, 0]],
  [3, 176, 12, 122, 1.8, [0, -15, 2]],
  [3.45, 130, 13, 168, 1.98, [0, -14, 10]],
  [4, 70, 10.5, 184, 2.14, [0, -10, 16]],
  [4.8, 66, 10, 188, 2.22, [0, -10, 16]],
  [6, 66, 10, 188, 2.54, [0, -10, 16]],
].map(([p, azimuth, elevation, across, zoom, centre]) => [p, azimuth, elevation, Math.log(across), Math.log(zoom), ...centre]);
export const REST = 4.8, END = 6; // (`p`: from where on it only comes closer; and the last)

// A curve through all of the points ([x, ...values], x going up) that never goes beyond any, and has no corner: Fritsch and Carlson
export function curve(points) {
  const last = points.length - 1, rise = (i, k) => (points[i + 1][k] - points[i][k]) / (points[i + 1][0] - points[i][0]);
  const slopes = points.map((point, i) => point.map((_, k) => {
    if (!k) return 0;
    if (!i || i === last) return rise(Math.min(i, last - 1), k);
    const [h, g] = [point[0] - points[i - 1][0], points[i + 1][0] - point[0]], [a, b] = [rise(i - 1, k), rise(i, k)];
    return a * b > 0 ? 3 * (h + g) / ((2 * g + h) / a + (g + 2 * h) / b) : 0;
  }));
  return x => {
    const next = points.findIndex(point => x < point[0]), i = next < 0 ? last - 1 : Math.max(0, next - 1), [a, b] = [points[i], points[i + 1]];
    const h = b[0] - a[0], t = clamp((x - a[0]) / h), u = 1 - t;
    return a.slice(1).map((v, n) => u * u * ((1 + 2 * t) * v + t * h * slopes[i][n + 1]) + t * t * ((3 - 2 * t) * b[n + 1] - u * h * slopes[i + 1][n + 1]));
  };
}
const way = curve(WAY);
// How far what there is to see reaches from the picture's middle, from each of these places (mm to the left, to the right, up and down): the atlas, the
// connectome, the slice with the circuits. Beside the words all of it has room in the window (journey.js, `frame`).
export const reaches = curve([[2.6, 62, 62, 56, 58], [3, 64, 64, 57, 61], [3.45, 86, 85, 68, 78], [4, 97, 84, 67, 88], [4.8, 97, 83, 67, 87], [6, 97, 83, 67, 87]]);
export function camera(p, time, [x, y] = [0, 0], sways = 1) {
  const [azimuth, elevation, across, zoom, ...centre] = way(p);
  // (it is never quite still, until it has to be)
  const alive = 1 - ramp(p, 4.35, 4.8);
  return { time, azimuth: azimuth + alive * (4.2 * sways * Math.sin(time * 0.4) - 3.5 * x), elevation: elevation + alive * (0.9 * sways * Math.sin(time * 0.31 + 1) + 2 * y), across: Math.exp(across), zoom: Math.exp(zoom), centre };
}

// How far what is in the picture goes in it between one place of the camera's and another (px, on average, for points all around the middle of
// the brain's left side; `broad`: how wide the picture is there): what an even scroll has to pass evenly
const AROUND = [-45, -20, 5].flatMap(x => [-55, -10, 35].flatMap(y => [-20, 10, 40].map(z => [x, y, z])));
const seen = (p, broad) => {
  const { azimuth, elevation, across, zoom, centre } = camera(p, 0), [a, e] = [azimuth, elevation].map(v => v * Math.PI / 180), size = broad(zoom, p) / across;
  return AROUND.map(point => {
    const [x, y, z] = point.map((v, i) => v - centre[i]);
    return [(x * Math.cos(a) + y * Math.sin(a)) * size, (z * Math.cos(e) + (y * Math.cos(a) - x * Math.sin(a)) * Math.sin(e)) * size];
  });
};
export function pass(broad, steps = 120) {
  let before = seen(0, broad), sum = 0;
  return Array.from({ length: steps + 1 }, (_, n) => {
    const p = END * n / steps, now = seen(p, broad), width = broad(1, p);
    // (what is far outside of the picture is not seen to move)
    const far = now.map(([x, y], i) => Math.hypot(x - before[i][0], y - before[i][1]) / (1 + (Math.hypot(x, y) / width) ** 2));
    sum += far.reduce((all, one) => all + one, 0) / far.length;
    before = now;
    return [sum, p];
  });
}

// What is stimulated tries one place after the other, as when a stimulator is set: at one contact the field grows, stays and goes, and then it grows
// at another. It does not slide from one to the next. Which contact (mm from the second), how far it reaches along the electrode and across, how far to one side:
const TRIES = [[0, 2.9, 2.6, 0], [-2, 2.1, 2.1, 0], [2, 2.6, 2.4, 0.8], [0, 3.6, 3.1, 0], [4, 2.4, 2.2, 0], [2, 3.3, 2.7, -0.4]];
const PAUSE = 2.9; // s at each
const EVERY = 5.2, FAST = 62; // s from one wave of light to the next; mm a second
const passing = time => ({ front: (time % EVERY) * FAST - 20, wave: 0.3 });
// (it goes through the atlas and the connectome too as soon as they are whole, or nothing would happen while one reads: slower there, and the
// rest is a little darker, so that one sees it)
const spreading = (time, wave) => ({ front: (time % 4.4) * 46 - 20, wave: 1.7 * wave, light: 1 - 0.14 * wave });
// When each circuit's trace sets out, and how long it takes (of the way from the one network to the four): on a phone nearly together, before
// their words come and pass over them; beside the words one after the other while one reads, and each has the light to itself until the next
const FIRST = [0.3, 0, 0.12, 0.34], TRACED = 0.4, TURN = 0.25, WAITS = 0.66;

// What is there goes, along the way on which it came, as fast as what comes in its place is traced (`trace`, 0 to 1), and not before:
// the atlas's tracts under the connectome, the connectome before what passes the contact, and that for the four circuits.
export function settle(s) {
  s.tracts.gone = share(s.half.trace, 0.2, 0.92);
  s.half.gone = s.site.trace;
  // (the scan behind the connectome is seen only where that is gone, from the contact on: around it, it would stick out)
  if (s.side) s.side.to = 210 * s.half.gone ** 1.4 - 18;
  s.site.gone = share(s.circuits.reduce((sum, one) => sum + Math.min(1, one.grown), 0) / s.circuits.length, 0.12, 0.8);
  // (the atlas's nuclei are there as soon as its tracts have come to them: so far from the contact, in mm; and they give way to the
  // connectome from the contact on)
  const front = 190 * s.tracts.trace - 30, gone = s.half.trace > 0 ? 200 * share(s.half.trace, 0.06, 0.72) ** 1.2 - 44 : -99;
  if (s.around && front < 156) Object.assign(s.around, { hides: 0.3, pool: [front - 14, front], dim: 0 });
  for (const one of [s.nuclei, s.around]) if (one) one.from = gone;
  // (the slice goes with the atlas's tracts, which run down through it: from the contact on it opens before them. What is lower is there only as
  // it does, or it would be seen under the slice's edge)
  if (s.scan) {
    s.scan.from = s.tracts.trace > 0 ? 200 * share(s.tracts.trace, 0.04, 0.7) ** 1.2 - 44 : -99;
    s.tracts.lowest = -15.5 - 90 * share(s.tracts.trace, 0.08, 0.5);
  }
  // (and the electrode comes out between the strands as they go)
  s.lead.ahead = 16 * share(s.site.trace, 0.1, 0.4);
  return s;
}

// `beside`: the words stand beside the picture, in the dark into which its first light falls off there; `lean`: how far the reader's mouse
// is from the middle (-1 to 1, to the right and down)
export function picture(q, p, time, { beside = false, lean } = {}) {
  // (on a phone the camera hardly sways: the picture fills the window there, and moves with the finger)
  const s = { ...camera(p, time, lean, beside ? 1 : 0.25), lamps: ramp(q, 2.05, 2.6), on: 0 };

  // The electrode goes down into the brain with the finger, and stays. (Among what passes its contact it is drawn nearer than it is, so
  // that those strands do not hide it: `ahead`.)
  const down = ramp(q, 0.02, 0.92), back = ramp(q, 4.06, 4.24);
  // (between the tracts it is darker, or it looks like a glare on them)
  s.lead = { there: 1, light: mix(1.4, 0.62, ramp(q, 3.1, 4.2)), out: 46 * (1 - down), on: back, hot: 0, ends: [mix(34, 26, down), mix(66, 48, down)] };

  // The scan of a brain is the ground, until the atlas comes. For the question it is night, and for the scan it stays night: only the target is
  // lit, and a little of what lies next to it. (The nuclei of the right side are gone when it is over, as the atlas has only the left one: they
  // go in the dark, at the picture's edge.)
  const dark = ramp(q, 1.14, 1.62), night = dark * (1 - ramp(q, 2.1, 2.72)), open = ramp(q, 0, 0.7);
  if (q < 4.02) {
    // (the light closes in on the target as the camera does, so that the slice ends in the dark: beside the words and not at the window's edge, and on a
    // phone before the words, which then stand on black and not on a gray that a shade would have to cover: there its middle lies a little over the target, as under it the slice
    // has a dark cleft that looks like a line across the page)
    const [from, to, x] = beside ? [44, 96, -10] : [64, 130, 2];
    s.scan = { light: mix(0.98, 0.56, dark), pool: [mix(mix(from, beside ? 14 : 12, open), 5, dark), mix(mix(to, beside ? 56 : 46, open), beside ? 44 : 40, dark)], middle: [mix(x, -11, open), mix(-13, beside ? -14 : -21, open)], dim: (beside ? 0.16 : 0.04) * dark };
    s.nuclei = { glass: 0.2 * (1 - ramp(q, 2.1, 2.3)), pool: [mix(90, 7.5, night), mix(150, 20, night)], dim: mix(1, 0.24, night), shine: -0.14 * ramp(q, 2.1, 2.6), right: 1 }; // (beside the words before these come to where they are)
  }

  // the question: what is stimulated tries one place after the other
  const asks = ramp(q, 1.5, 1.86) * (1 - ramp(q, 2.02, 2.16));
  if (asks > 0) {
    const at = Math.max(0, time) / PAUSE, i = Math.floor(at), [height, along, wide, aside] = TRIES[i % TRIES.length];
    const on = (1 - (1 - share(at - i, 0, 0.32)) ** 3) * (1 - ramp(at - i, 0.84, 1)), size = mix(0.25, 1, asks * on);
    s.body = { there: asks * Math.min(1, 2 * on), at: height, along: along * size, wide: wide * size, aside: aside * size };
    Object.assign(s.lead, { on: asks * on, hot: height });
    s.on = asks;
    // (the target is clearer meanwhile, so that one sees how much of it the field reaches)
    s.target = { glass: mix(s.nuclei?.glass ?? 0, 0.5, asks), hides: 0.2, light: 1 + 0.2 * asks };
  }

  // The FOCUS atlas: out of the target its tracts are traced, slowly at first, and behind them the nuclei that they come by are there
  if (q >= 2.08 && q < 4.02) s.around = { shine: -0.24, both: true };
  s.tracts = { both: true, open: ramp(p, 2.1, 2.6), trace: share(q, 2.08, 2.96) ** 1.8, head: 1, ...spreading(time, ramp(q, 2.8, 2.98)) };

  // The connectome, traced in the same way around it and over it. Then the contact is on: what does not pass it goes, along the same
  // ways, and what does is traced, in amber, in front of the scan of a brain.
  const wave = share(q, 4.14, 4.46);
  s.half = { trace: share(q, 3.06, 3.96), head: 0.8, ...spreading(time, ramp(q, 3.7, 4)) };
  if (wave > 0) s.side = { light: 0.84, dim: 0.5, pool: [56, 124], middle: [-14, 8] };
  if (back > 0) {
    s.body = { there: back, at: 0, along: 3, wide: 2.8, aside: 0 };
    s.on = ramp(q, 4.2, 4.34);
  }

  // The circuits behind the symptoms: from the contact each is traced, and as they come the one network goes.
  const split = beside ? share(q, 5, 5.17) : share(q, 4.56, 4.98), all = beside ? share(q, 5.17, 5.2) : 1;
  s.site = { trace: wave, head: 0.35, light: beside ? mix(1, 0.6, share(split, 0, 0.1)) : 1, ...passing(time) };
  s.circuits = FIRST.map((first, k) => {
    const from = beside ? k * TURN : first, waits = (1 - all) * share(split, from + TURN, from + TURN + 0.08);
    return { grown: share(split, from, from + (beside ? TURN : TRACED)) * 1.15, light: [1.15, 1, 1, 0.9][k] * mix(1, WAITS, waits), front: passing(time + k * EVERY / 4).front / 130 };
  });
  // (what has a colour shines into the dark: the field, the atlas's fibers, and less the connectome's, which are bright and lie close)
  Object.assign(s, { pulse: 0.22, head: 1, glow: 0.5 * asks + mix(0.95, 0.42, ramp(q, 3.1, 3.8)) * ramp(q, 2.08, 2.5) });
  return settle(s);
}
