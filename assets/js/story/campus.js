// The campus of the Home story's last chapter, drawn from a moving view (the buildings come from
// assets/media/story-campus.json, which scripts/story/draw_campus.py writes from OpenStreetMap's outlines and heights).
// The page's own drawing of the campus (an SVG, from the same script) has one fixed view, and stays if the data do not
// come. Here the view begins higher, farther away and turned aside, and comes round to that view with the scroll while
// the campus is drawn: first the streets and the grounds, then each building's outline on the ground, from which its
// walls rise, the far buildings first. In the middle of the window it is the SVG's picture; from there the view goes on
// turning.
//
// The projection is the SVG's: a plan turned by `turn`, in which depth is shortened to `depth` and heights
// stand upright. From higher up, depth is shortened less and heights more. A building is a box on its
// outline; what stands in front covers what stands behind, so the buildings are drawn from the far ones to
// the near ones in every frame (walls first, then the roof).
import { byWidth, follow, play, watched } from './follow.js';

const SWING = -0.72; // radians: how far aside the view begins
const HIGH = 0.86; // the depth's share at the beginning (1 would be straight from above)
const FAR = 0.62; // the size at the beginning
const ARRIVE = 0.86; // the share of the step at which the view has arrived
const WRITES = 0.12; // the share that a label takes, once its building stands
const NORTH = 0.78; // the share from which the arrow to the north is drawn
const HEAD = 46; // px above the drawing for the labels
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => x * x * (3 - 2 * x);

// `canvas` covers the figure; `box` is the element whose place the drawing takes; `look()` gives the colours and the type
function createCampus(canvas, box, data, look) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const end = { turn: data.turn * Math.PI / 180, depth: data.depth };
  const count = data.boxes.length;
  const boxes = data.boxes.map((item, k) => ({ ...item, from: 0.16 + 0.62 * k / Math.max(1, count - 1) }));
  const ground = [...data.streets.map(line => ({ line, closed: false })), { line: data.edge, closed: true }];
  // the buildings that have a name: when they have risen, and the corner of theirs that is lowest in the picture in the end
  const marks = [...new Set(boxes.map(item => item.mark).filter(Boolean))].map(label => {
    const parts = boxes.filter(item => item.mark === label), near = p => p[0] * Math.sin(end.turn) + p[1] * Math.cos(end.turn);
    return { label, parts, stands: Math.max(...parts.map(item => item.from)) + 1 / 6, low: parts.flatMap(item => item.ring).reduce((a, b) => (near(b) < near(a) ? b : a)) };
  });
  let fit = null; // the drawing's scale and middle in the canvas, in px
  let ratio = 1;
  let labelFont = '';
  const labelWidths = new Map();

  const viewAt = (far, drift = 0) => {
    const e = ease(clamp(far / ARRIVE));
    const depth = end.depth + (1 - e) * (HIGH - end.depth);
    const turn = end.turn + (1 - e) * SWING + drift;
    return { cos: Math.cos(turn), sin: Math.sin(turn), depth, rise: Math.sqrt((1 - depth * depth) / (1 - end.depth * end.depth)), zoom: FAR + (1 - FAR) * e };
  };
  // a point of the ground (metres east and north) at a height, as the view sees it: across, and up the picture
  const flat = (view, p, z = 0) => {
    const x = p[0] * view.cos - p[1] * view.sin;
    const y = p[0] * view.sin + p[1] * view.cos;
    return [x, y * view.depth + z * view.rise, y];
  };
  const resize = () => {
    const outer = (canvas.parentElement || canvas).getBoundingClientRect();
    const inner = box.getBoundingClientRect();
    if (!outer.width || !inner.width) { fit = null; return; }
    const wide = outer.width >= 900;
    ratio = Math.min(devicePixelRatio || 1, wide ? 2 : 2.5);
    // (as high as the drawing and not as the figure with its caption)
    const cssH = Math.min(outer.height, Math.ceil(inner.bottom - outer.top + 28));
    canvas.style.height = cssH < outer.height - 2 ? `${cssH}px` : '';
    canvas.width = Math.round(outer.width * ratio);
    canvas.height = Math.round(cssH * ratio);
    // the drawing as its own view shows it fills the box, under the room for the labels
    const view = viewAt(1);
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
    const take = (p, z) => {
      const [x, y] = flat(view, p, z);
      left = Math.min(left, x); right = Math.max(right, x); low = Math.min(low, y); high = Math.max(high, y);
    };
    for (const { line } of ground) for (const p of line) take(p, 0);
    for (const item of boxes) for (const p of item.ring) take(p, item.tall);
    const scale = Math.min(inner.width / (right - left), (inner.height - HEAD) / (high - low));
    fit = {
      scale,
      x: inner.left - outer.left + inner.width / 2 - scale * (left + right) / 2,
      y: inner.top - outer.top + HEAD + (inner.height - HEAD) / 2 + scale * (low + high) / 2,
      top: inner.top - outer.top,
      left: inner.left - outer.left,
      right: inner.right - outer.left,
      bottom: inner.bottom - outer.top,
      middle: [inner.left - outer.left + inner.width / 2, inner.top - outer.top + HEAD + (inner.height - HEAD) / 2],
      w: outer.width,
      h: cssH,
    };
    // In a wide window the drawing is almost as high as the window: a name in the row above it would be gone as soon as it is written, if it is that of a
    // building in the drawing's lower half. It stands under that.
    for (const one of marks) one.under = wide && fit.y - scale * flat(view, one.low)[1] > fit.middle[1];
  };
  // a line of projected points, drawn as far as `share` of its length (no per-call array spread)
  const trace = (xs, ys, count, share, closed) => {
    const totalSegs = closed ? count : count - 1;
    let whole = 0;
    for (let n = 0; n < totalSegs; n++) {
      const m = (n + 1) % count;
      whole += Math.hypot(xs[m] - xs[n], ys[m] - ys[n]);
    }
    let left = whole * share;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let n = 0; n < totalSegs && left > 0; n++) {
      const m = (n + 1) % count;
      const dx = xs[m] - xs[n], dy = ys[m] - ys[n];
      const piece = Math.hypot(dx, dy);
      const t = Math.min(1, left / (piece || 1));
      ctx.lineTo(xs[n] + dx * t, ys[n] + dy * t);
      left -= piece;
    }
    ctx.stroke();
  };
  const shapeQuad = (x0, y0, x1, y1, x2, y2, x3, y3, fill) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const pxBuf = new Float64Array(256);
  const pyBuf = new Float64Array(256);

  // `far`: how far the step has come, 0 to 1; `drift`: radians by which the view has gone on turning since
  const draw = (far, drift = 0) => {
    if (!fit) resize();
    if (!fit) return false;
    const style = look();
    const view = viewAt(far, drift);
    const { cos, sin, depth: vDepth, rise: vRise, zoom } = view;
    const size = fit.scale * zoom;
    // (the view grows about the middle of the box)
    const ox = fit.middle[0] + (fit.x - fit.middle[0]) * zoom;
    const oy = fit.middle[1] + (fit.y - fit.middle[1]) * zoom;
    const projX = p => ox + size * (p[0] * cos - p[1] * sin);
    const projY = (p, z) => oy - size * ((p[0] * sin + p[1] * cos) * vDepth + z * vRise);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, fit.w, fit.h);
    ctx.lineWidth = 1;
    ctx.lineJoin = ctx.lineCap = 'round';
    // the streets and the grounds
    ctx.strokeStyle = style.ground;
    for (let n = 0; n < ground.length; n++) {
      const share = clamp((far - 0.12 * n / ground.length) * 9);
      if (share <= 0) continue;
      const { line, closed } = ground[n];
      const len = line.length;
      const xs = len <= pxBuf.length ? pxBuf : new Float64Array(len);
      const ys = len <= pyBuf.length ? pyBuf : new Float64Array(len);
      for (let i = 0; i < len; i++) { xs[i] = projX(line[i]); ys[i] = projY(line[i], 0); }
      trace(xs, ys, len, share, closed);
    }
    // the buildings, the far ones first
    const seen = [];
    for (let i = 0; i < boxes.length; i++) {
      const item = boxes[i];
      const grown = clamp((far - item.from) * 6);
      if (grown <= 0) continue;
      const ring = item.ring;
      let dMin = Infinity;
      for (let j = 0; j < ring.length; j++) {
        const d = ring[j][0] * sin + ring[j][1] * cos;
        if (d < dMin) dMin = d;
      }
      seen.push({ item, grown, depth: dMin });
    }
    seen.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < seen.length; i++) {
      const { item, grown } = seen[i];
      ctx.strokeStyle = item.mark ? style.namedLine : style.ink;
      const up = ease(clamp(grown * 2 - 1));
      const ring = item.ring;
      const len = ring.length;
      if (up <= 0) {
        const xs = len <= pxBuf.length ? pxBuf : new Float64Array(len);
        const ys = len <= pyBuf.length ? pyBuf : new Float64Array(len);
        for (let n = 0; n < len; n++) { xs[n] = projX(ring[n]); ys[n] = projY(ring[n], 0); }
        trace(xs, ys, len, clamp(grown * 2), true);
        continue;
      }
      const tall = item.tall * up;
      const fill = item.mark ? style.named : style.face;
      // the walls that face the view (the outline runs counter-clockwise), the far ones first
      const walls = [];
      for (let n = 0; n < len; n++) {
        const a = ring[n], b = ring[(n + 1) % len];
        const ax = a[0] * cos - a[1] * sin, bx = b[0] * cos - b[1] * sin;
        if (bx - ax > 0.01) walls.push({ a, b, depth: (a[0] + b[0]) * sin + (a[1] + b[1]) * cos });
      }
      walls.sort((one, other) => other.depth - one.depth);
      for (let n = 0; n < walls.length; n++) {
        const { a, b } = walls[n];
        const ax = projX(a), bx = projX(b);
        shapeQuad(ax, projY(a, 0), bx, projY(b, 0), bx, projY(b, tall), ax, projY(a, tall), fill);
      }
      ctx.beginPath();
      for (let n = 0; n < len; n++) ctx[n ? 'lineTo' : 'moveTo'](projX(ring[n]), projY(ring[n], tall));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    }
    // The names. Each is drawn as the rest is, when its building stands: a line goes from it, and where it ends the name is written.
    const line = (x0, y0, x1, y1, share) => {
      if (share <= 0) return;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (x1 - x0) * share, y0 + (y1 - y0) * share);
      ctx.stroke();
    };
    const written = (text, x, y, wide, share) => {
      if (share <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - wide / 2 - 4, y - 1.5 * style.em, (wide + 8) * share, 2.1 * style.em);
      ctx.clip();
      // (on ground of its own, between the streets)
      ctx.lineWidth = 7;
      ctx.strokeStyle = style.face;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
      ctx.restore();
    };
    const { em } = style, font = `500 ${em}px ${style.family}`;
    ctx.font = font;
    if (labelFont !== font) { labelFont = font; labelWidths.clear(); }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = ctx.fillStyle = style.ink;
    const names = marks.map(({ label, parts, stands, low, under }) => {
      let wide = labelWidths.get(label);
      if (wide === undefined) { wide = ctx.measureText(label).width; labelWidths.set(label, wide); }
      const from = under ? [projX(low), projY(low, 0)] : parts.flatMap(({ ring, tall }) => ring.map(p => [projX(p), projY(p, tall)])).reduce((a, b) => (b[1] < a[1] ? b : a));
      return { label, wide, under, from, x: from[0], share: clamp((far - stands) / WRITES) };
    });
    // (those above it in a row, in the order of their buildings, none on another)
    const row = names.filter(one => !one.under).sort((a, b) => a.x - b.x);
    const keep = one => clamp(one.x, fit.left + one.wide / 2 + 4, fit.right - one.wide / 2 - 4);
    for (const one of names) one.x = keep(one);
    for (let pass = 0; pass < 30; pass++) {
      for (let n = 0; n < row.length - 1; n++) {
        const over = (row[n].wide + row[n + 1].wide) / 2 + 20 - (row[n + 1].x - row[n].x);
        if (over > 0) { row[n].x -= over / 2; row[n + 1].x += over / 2; }
      }
      for (const one of row) one.x = keep(one);
    }
    for (const { label, wide, under, from: [x, y], x: at, share } of names) {
      const to = under ? y + 0.08 * (fit.bottom - fit.top) : fit.top + em + 7;
      line(under ? x : x + 2, under ? y + 5 : y + 2, at, to, ease(clamp(share / 0.55)));
      written(label, at, under ? to + em + 6 : to - 7, wide, ease(clamp((share - 0.5) / 0.5)));
    }
    // north, which turns with the view
    const shown = clamp((far - NORTH) / (1 - NORTH)), nx = fit.right - (fit.w < 640 ? 52 : Math.max(24, (fit.w - 1280) / 2) + 34), ny = fit.bottom - 14, tipX = nx - sin * 20, tipY = ny - cos * 20 * vDepth;
    line(nx, ny, tipX, tipY, ease(clamp(shown / 0.6)));
    written('N', tipX - sin * (em - 2), tipY - cos * (em - 2) * vDepth + em / 3, em, ease(clamp((shown - 0.5) / 0.5)));
    return true;
  };
  return { draw, resize };
}

export function startCampus(drawing) {
  if (!drawing.dataset.storyCampus) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'story-campus';
  canvas.setAttribute('aria-hidden', 'true');
  // (they are the SVG's own)
  const of = (selector, property) => getComputedStyle(drawing.querySelector(selector))[property];
  const read = () => ({ ink: of('.is-face', 'stroke'), face: of('.is-face', 'fill'), named: of('.is-named', 'fill'), namedLine: of('.is-named', 'stroke'), ground: of('.is-ground', 'stroke'), em: innerWidth >= 900 ? Math.round(Math.min(44, Math.max(21, innerWidth * 0.0158))) : 14, family: getComputedStyle(drawing).fontFamily });
  let campus, look, stop, stopped = false, pose = [0.12, 0];
  const size = new ResizeObserver(() => {
    look = read();
    campus.resize();
    campus.draw(...pose);
  });
  const near = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    const data = await fetch(drawing.dataset.storyCampus).then(answer => answer.json()).catch(() => null);
    if (stopped || !data) return;
    look = read();
    drawing.before(canvas);
    campus = createCampus(canvas, drawing, data, () => look);
    if (!campus) return canvas.remove();
    campus.resize();
    const show = (...now) => { pose = now; if (campus.draw(...pose)) drawing.classList.add('is-building'); };
    stop = byWidth(() => play(drawing, t => show(0.12 + 0.88 * t, 0), 3.6), () => follow(drawing, t => {
      // (a little sooner than others: its names, which come last, are there to be read)
      const [start, end] = watched(drawing.getBoundingClientRect()).map(at => at - 0.03);
      show(0.12 + 0.88 * clamp((t - start) / (end - start)), 0.37 * Math.max(0, t - end + 0.05));
    }, 0, 1));
    size.observe(drawing);
  }, { rootMargin: '320px 0px' });
  near.observe(drawing);
  return () => {
    stopped = true;
    near.disconnect();
    size.disconnect();
    stop?.();
    canvas.remove();
    drawing.classList.remove('is-building');
  };
}
