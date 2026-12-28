// The words of the brain's story go one after the other, as one reads, where they come to an edge: in a wide window line by line, and in a line
// from the left to the right; on a phone a heading or a paragraph nearly as one. So there is no moment at which a text is switched off, and none at
// which it lies over what the picture is about.
const TEXT = 'h1, h2, .home-intro__place, .story-step__text', WHOLE = '.story-script svg, .story-script:not(:has(svg)), .home-links > li, .story-media--live';
// Of the window's height: how soft the edge is (SOFT), and how much later the end of a line goes than its beginning (SLANT).
// On a phone what belongs together goes as one, softly (FADE: of the window's height, from where its top gets to the picture's lower end), as on
// lead-dbs.org: lines that went one by one looked as if they were wiped away. The question and what is written under it are one sentence, and go at their middle
// (SENTENCE), so that its beginning is there until its end has been read, and gone (within TOGETHER) before it lies on the nuclei.
const FADE = 0.13, SENTENCE = 0.52, TOGETHER = 0.11;
const SOFT = 0.085, SLANT = 0.045;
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
  const words = [...spans, ...step.querySelectorAll(WHOLE)].map(node => ({ node, y: 0, x: 0, there: 1 }));
  const ends = step.querySelector('.story-step__tagline'), begins = ends && step.querySelector('h2');
  const rest = [...step.querySelectorAll('h2, .story-step__text, .home-links, .story-media--live')].filter(node => !(ends && node === begins));
  const groups = [ends && [begins, ends], rest].filter(Boolean).map(nodes => ({ nodes, top: 0, there: 1, sentence: nodes.includes(ends) }));
  let sentence = 0;
  const part = t => { const there = Math.min(1, Math.max(0, t)); return there * there * (3 - 2 * there); };
  // how much of the sentence is still there, and of what comes last
  const still = (y, height) => part(((sentence - y) / height - SENTENCE) / TOGETHER + 0.5);
  const seen = (one, y, height, edge) => one.sentence ? still(y, height) : part(((one.top - y) / height - edge) / FADE + 1);
  const show = (one, nodes, there, name) => {
    if (there === one.there) return;
    one.there = there;
    for (const node of nodes) { node.style.setProperty(name, there); node.style.pointerEvents = there > 0.3 ? '' : 'none'; }
  };
  return {
    still: (y, height) => ends ? still(y, height) : 0,
    seen: (y, height, edge) => seen(groups.at(-1), y, height, edge),
    measure(beside) {
      // When the text sits below the picture, it fades by group. Measuring every
      // word during font loading can force a separate layout for each one in WebKit.
      if (!beside) {
        if (ends) sentence = (begins.getBoundingClientRect().top + ends.getBoundingClientRect().bottom) / 2 + scrollY;
        for (const one of groups) one.top = Math.min(...one.nodes.filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect().top)) + scrollY;
        return;
      }
      for (const word of words) {
        // (what stands beside a link, the "i", goes with it: where one sees it, not where its box begins)
        const button = word.node.querySelector('summary'), box = (button?.getClientRects().length ? button : word.node).getBoundingClientRect();
        [word.x, word.y] = [Math.min(1, Math.max(0, box.left / innerWidth)), box.top + box.height / 2 + scrollY];
      }
    },
    // (`y`: how far the page is; `edge`: where the words go, from the window's top; `kind`: of window)
    draw(y, height, edge, kind) {
      const fine = there => Math.round(there * 50) / 50, together = kind === 'phone';
      for (const one of groups) show(one, one.nodes, together ? fine(seen(one, y, height, edge)) : 1, '--seen');
      const goes = kind === 'first' && fine(part((FIRST[1] - y / height) / (FIRST[1] - FIRST[0])));
      for (const word of words) show(word, [word.node], together ? 1 : kind === 'first' ? goes : fine(part(((word.y - y) / height - edge - SLANT * (0.5 - word.x)) / SOFT + 0.5)), 'opacity');
    },
    stop() {
      for (const node of [...words.map(({ node }) => node), ...groups.flatMap(({ nodes }) => nodes)]) node.style.opacity = node.style.pointerEvents = '';
      for (const { nodes } of groups) for (const node of nodes) node.style.removeProperty('--seen');
      for (const span of spans) span.replaceWith(span.textContent);
      for (const part of parts) part.normalize();
    },
  };
}
