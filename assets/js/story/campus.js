// The campus of the Home story's last step, drawn from a moving view (assets/js/home-story.js calls it;
// the buildings come from assets/media/story-campus.json, which scripts/story/draw_campus.py writes from
// OpenStreetMap's outlines and heights). The page's own drawing of the campus (an SVG, from the same script)
// has one fixed view. Here the view begins higher, farther away and turned aside, and comes round to that
// view while the campus is drawn: first the streets and the grounds, then each building's outline on the
// ground, from which its walls rise, the far buildings first. At the end it is the SVG's picture.
//
// The projection is the SVG's: a plan turned by `turn`, in which depth is shortened to `depth` and heights
// stand upright. From higher up, depth is shortened less and heights more. A building is a box on its
// outline; what stands in front covers what stands behind, so the buildings are drawn from the far ones to
// the near ones in every frame (walls first, then the roof).
const SWING = -0.72; // radians: how far aside the view begins
const HIGH = 0.86; // the depth's share at the beginning (1 would be straight from above)
const FAR = 0.62; // the size at the beginning
const ARRIVE = 0.86; // the share of the step at which the view has arrived
const HEAD = 46; // px above the drawing for the labels
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => x * x * (3 - 2 * x);

// `canvas` covers the layer; `box` is the element whose place the drawing takes; `look()` gives the colours
// and the type (they are the SVG's own, read from it, so both follow the theme)
export function createCampus(canvas, box, data, look) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const end = { turn: data.turn * Math.PI / 180, depth: data.depth };
  const count = data.boxes.length;
  const boxes = data.boxes.map((item, k) => ({ ...item, from: 0.16 + 0.62 * k / Math.max(1, count - 1) }));
  const ground = [...data.streets.map(line => ({ line, closed: false })), { line: data.edge, closed: true }];
  const marks = [...new Set(boxes.map(item => item.mark).filter(Boolean))];
  let fit = null; // the drawing's scale and middle in the canvas, in px
  let ratio = 1;

  const viewAt = far => {
    const e = ease(clamp(far / ARRIVE));
    const depth = end.depth + (1 - e) * (HIGH - end.depth);
    return { cos: Math.cos(end.turn + (1 - e) * SWING), sin: Math.sin(end.turn + (1 - e) * SWING), depth, rise: Math.sqrt((1 - depth * depth) / (1 - end.depth * end.depth)), zoom: FAR + (1 - FAR) * e };
  };
  // a point of the ground (metres east and north) at a height, as the view sees it: across, and up the picture
  const flat = (view, p, z = 0) => {
    const x = p[0] * view.cos - p[1] * view.sin;
    const y = p[0] * view.sin + p[1] * view.cos;
    return [x, y * view.depth + z * view.rise, y];
  };
  const resize = () => {
    const outer = canvas.getBoundingClientRect();
    const inner = box.getBoundingClientRect();
    if (!outer.width || !inner.width) { fit = null; return; }
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(outer.width * ratio);
    canvas.height = Math.round(outer.height * ratio);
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
    };
  };
  // a line of points, drawn as far as `share` of its length
  const trace = (points, share, closed) => {
    const all = closed ? [...points, points[0]] : points;
    let whole = 0;
    for (let n = 1; n < all.length; n++) whole += Math.hypot(all[n][0] - all[n - 1][0], all[n][1] - all[n - 1][1]);
    let left = whole * share;
    ctx.beginPath();
    ctx.moveTo(all[0][0], all[0][1]);
    for (let n = 1; n < all.length && left > 0; n++) {
      const piece = Math.hypot(all[n][0] - all[n - 1][0], all[n][1] - all[n - 1][1]);
      const t = Math.min(1, left / (piece || 1));
      ctx.lineTo(all[n - 1][0] + (all[n][0] - all[n - 1][0]) * t, all[n - 1][1] + (all[n][1] - all[n - 1][1]) * t);
      left -= piece;
    }
    ctx.stroke();
  };
  const shape = (points, fill) => {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let n = 1; n < points.length; n++) ctx.lineTo(points[n][0], points[n][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };

  // `far`: how far the step has come, 0 to 1
  const draw = far => {
    if (!fit) resize();
    if (!fit) return false;
    const style = look();
    const view = viewAt(far);
    const size = fit.scale * view.zoom;
    // (the view grows about the middle of the box)
    const ox = fit.middle[0] + (fit.x - fit.middle[0]) * view.zoom;
    const oy = fit.middle[1] + (fit.y - fit.middle[1]) * view.zoom;
    const at = (p, z) => { const [x, y] = flat(view, p, z); return [ox + size * x, oy - size * y]; };
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
    ctx.lineWidth = 1;
    ctx.lineJoin = ctx.lineCap = 'round';
    // the streets and the grounds
    ctx.strokeStyle = style.ground;
    ground.forEach(({ line, closed }, n) => {
      const share = clamp((far - 0.12 * n / ground.length) * 9);
      if (share > 0) trace(line.map(p => at(p, 0)), share, closed);
    });
    // the buildings, the far ones first
    const seen = boxes.map(item => ({ item, grown: clamp((far - item.from) * 6), depth: Math.min(...item.ring.map(p => p[0] * view.sin + p[1] * view.cos)) }))
      .filter(one => one.grown > 0).sort((a, b) => b.depth - a.depth);
    const tops = new Map(); // a label's building: the highest point of its roofs in the picture
    for (const { item, grown } of seen) {
      const line = item.mark ? style.namedLine : style.ink;
      ctx.strokeStyle = line;
      const up = ease(clamp(grown * 2 - 1));
      if (up <= 0) { trace(item.ring.map(p => at(p, 0)), clamp(grown * 2), true); continue; }
      const tall = item.tall * up;
      const fill = item.mark ? style.named : style.face;
      // the walls that face the view (the outline runs counter-clockwise), the far ones first
      const ring = item.ring;
      const walls = [];
      for (let n = 0; n < ring.length; n++) {
        const a = ring[n], b = ring[(n + 1) % ring.length];
        const ax = a[0] * view.cos - a[1] * view.sin, bx = b[0] * view.cos - b[1] * view.sin;
        if (bx - ax > 0.01) walls.push({ a, b, depth: (a[0] + b[0]) * view.sin + (a[1] + b[1]) * view.cos });
      }
      walls.sort((one, other) => other.depth - one.depth);
      for (const { a, b } of walls) shape([at(a, 0), at(b, 0), at(b, tall), at(a, tall)], fill);
      const roof = ring.map(p => at(p, tall));
      shape(roof, fill);
      if (item.mark) {
        const top = roof.reduce((best, p) => (p[1] < best[1] ? p : best));
        if (!tops.has(item.mark) || top[1] < tops.get(item.mark)[1]) tops.set(item.mark, top);
      }
    }
    // the labels: in a row above the drawing, in the order of their buildings, each with a line to its roof
    const shown = clamp((far - 0.84) * 9);
    if (shown > 0 && tops.size === marks.length) {
      ctx.font = style.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const row = [...tops].sort((a, b) => a[1][0] - b[1][0]).map(([label, top]) => ({ label, top, wide: ctx.measureText(label).width }));
      const keep = one => clamp(one.x, fit.left + one.wide / 2 + 4, fit.right - one.wide / 2 - 4);
      for (const one of row) one.x = keep({ ...one, x: one.top[0] });
      for (let pass = 0; pass < 30; pass++) {
        for (let n = 0; n < row.length - 1; n++) {
          const over = (row[n].wide + row[n + 1].wide) / 2 + 20 - (row[n + 1].x - row[n].x);
          if (over > 0) { row[n].x -= over / 2; row[n + 1].x += over / 2; }
        }
        for (const one of row) one.x = keep(one);
      }
      ctx.globalAlpha = shown;
      ctx.strokeStyle = ctx.fillStyle = style.ink;
      const y = fit.top + 16;
      for (const one of row) {
        ctx.beginPath();
        ctx.moveTo(one.top[0] + 2, one.top[1] + 2);
        ctx.lineTo(one.x, y + 6);
        ctx.stroke();
        ctx.fillText(one.label, one.x, y);
      }
      // north, which turns with the view
      const nx = fit.right - 34, ny = fit.bottom - 14;
      const tip = [nx - view.sin * 20, ny - view.cos * 20 * view.depth];
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(tip[0], tip[1]);
      ctx.stroke();
      ctx.fillText('N', tip[0] - view.sin * 12, tip[1] - view.cos * 12 * view.depth + 5);
      ctx.globalAlpha = 1;
    }
    return true;
  };
  return { draw, resize };
}
