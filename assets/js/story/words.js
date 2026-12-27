// The words of the brain's story go one after the other, as one reads, where they come to an edge: in a wide window line by line, and in a line
// from the left to the right; on a phone a heading or a paragraph nearly as one. So there is no moment at which a text is switched off, and none at
// which it lies over what the picture is about.
const TEXT = 'h1, h2, .home-intro__place, .story-step__text', WHOLE = '.story-script svg, .story-script:not(:has(svg)), .home-links > li, .story-media--live';
// Of the window's height: how soft the edge is; and how much later the end of a line goes than its beginning. And how far a
// heading or a paragraph goes as one (0: line by line). On a phone lines are short and large: there they go slowly and nearly together, or it would
// look as if they were switched off in pieces.
// The question and what is written under it are one sentence: on a phone they go together, at their middle (SENTENCE: of the window's height), so
// that its beginning is there until its end has been read, and gone (within TOGETHER) before it lies on the nuclei.
const SENTENCE = 0.52, TOGETHER = 0.11;
// (Where the picture has an end over them, `under` it, they go line by line at that end, softly: so they are whole as far as there, and never on the picture.)
const SOFT = { phone: 0.17, under: 0.06, wide: 0.085 }, SLANT = { phone: 0, under: 0, wide: 0.045 }, AS_ONE = { phone: 0.65, under: 0, wide: 0 };
// On a phone the first screen's words, the institute's name and the two links, go as one and as soon as one scrolls (from where to where the page
// is then, of the window's height): the next words are coming up already.
const FIRST = [0.015, 0.145];

// Each word a span of its own (the spaces between stay as they are, so that lines break, and are read out, as before)
function split(node, words) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.ELEMENT_NODE) { if (!child.matches('.sr-only')) split(child, words); continue; }
    if (child.nodeType !== Node.TEXT_NODE || !child.data.trim()) continue;
    child.replaceWith(...child.data.split(/(\s+)/).filter(Boolean).map(part => {
      if (!part.trim()) return document.createTextNode(part);
      const word = document.createElement('span');
      word.className = 'story-word';
      word.textContent = part;
      words.push(word);
      return word;
    }));
  }
}

export function createWords(step) {
  const spans = [], parts = [...step.querySelectorAll(TEXT)];
  for (const part of parts) split(part, spans);
  const words = [...spans, ...step.querySelectorAll(WHOLE)].map(node => ({ node, y: 0, x: 0, middle: 0, there: 1 }));
  const ends = step.querySelector('.story-step__tagline'), begins = ends && step.querySelector('h2');
  for (const word of words) word.sentence = Boolean(ends) && (begins.contains(word.node) || ends.contains(word.node));
  let sentence = 0;
  const part = t => { const there = Math.min(1, Math.max(0, t)); return there * there * (3 - 2 * there); };
  // how much of the sentence is still there
  const still = (y, height) => part(((sentence - y) / height - SENTENCE) / TOGETHER + 0.5);
  return {
    still: (y, height) => ends ? still(y, height) : 0,
    measure() {
      if (ends) sentence = (begins.getBoundingClientRect().top + ends.getBoundingClientRect().bottom) / 2 + scrollY;
      for (const word of words) {
        // (what stands beside a link, the "i", goes with it: where one sees it, not where its box begins)
        const button = word.node.querySelector('summary'), box = (button?.getClientRects().length ? button : word.node).getBoundingClientRect();
        [word.x, word.y] = [Math.min(1, Math.max(0, box.left / innerWidth)), box.top + box.height / 2 + scrollY];
        const whole = word.node.closest(TEXT)?.getBoundingClientRect();
        word.middle = whole ? whole.top + whole.height / 2 + scrollY : word.y;
      }
    },
    // (`y`: how far the page is; `edge`: where the words go, from the window's top; `kind`: of window)
    draw(y, height, edge, kind) {
      for (const word of words) {
        const goes = kind === 'first' ? part((FIRST[1] - y / height) / (FIRST[1] - FIRST[0]))
          : kind === 'phone' && word.sentence ? still(y, height)
          : part(((word.y + (word.middle - word.y) * AS_ONE[kind] - y) / height - edge - SLANT[kind] * (0.5 - word.x)) / SOFT[kind] + 0.5), there = Math.round(goes * 50) / 50;
        if (there === word.there) continue;
        word.there = there;
        word.node.style.opacity = there === 1 ? '' : there;
        word.node.style.pointerEvents = there > 0.3 ? '' : 'none';
      }
    },
    stop() {
      for (const { node } of words) node.style.opacity = node.style.pointerEvents = '';
      for (const span of spans) span.replaceWith(span.textContent);
      for (const part of parts) part.normalize();
    },
  };
}
