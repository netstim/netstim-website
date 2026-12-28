// Handwriting: a line of single strokes (data/story_script.json), in the order in which a hand writes them. Returns what draws it as far as the
// pen has come, 0 to 1. A stroke that is not yet begun is hidden (its round end would show as a dot).
const LIFT = 70; // what it takes to lift the pen between two strokes, in the letters' units (1000 to the em)

export function pen(line) {
  let inked = 0;
  const strokes = [...line.querySelectorAll('path')].map(el => {
    const stroke = { el, length: el.getTotalLength(), from: inked, done: 1 };
    inked += stroke.length + LIFT;
    return stroke;
  });
  inked -= LIFT;
  return far => {
    for (const stroke of strokes) {
      const done = far >= 1 ? 1 : Math.min(1, Math.max(0, (far * inked - stroke.from) / stroke.length));
      if (done === stroke.done) continue;
      stroke.done = done;
      const { style } = stroke.el;
      style.visibility = done > 0 ? '' : 'hidden';
      style.strokeDasharray = done < 1 ? `${stroke.length.toFixed(1)} ${(stroke.length + 100).toFixed(1)}` : '';
      style.strokeDashoffset = done < 1 ? (stroke.length * (1 - done)).toFixed(1) : '';
    }
  };
}
