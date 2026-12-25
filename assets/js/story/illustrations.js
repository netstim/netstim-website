import { startJourney } from './journey.js';
import { startWorld } from './world.js';

// A view timeline for drawings that need actual geometry (the moving plug
// and campus) and the CSS fallback. Only observe scroll near the drawing.
export function followFigure(figure, draw, start = 0, end = 1) {
  // The scroll says how far the drawing should be and a clock takes it there, as in journey.js: a coarse scroll
  // event is never seen. It rests as soon as it has arrived.
  let last, tick = 0, then = 0;
  const step = now => {
    tick = 0;
    const {top, height} = figure.getBoundingClientRect();
    const progress = (innerHeight - top) / (innerHeight + height);
    const want = Math.max(0, Math.min(1, (progress - start) / (end - start)));
    const passed = then ? Math.min(.1, (now - then) / 1000) : 0;
    then = now;
    let t = last === undefined ? want : last + (want - last) * (1 - Math.exp(-passed / .09));
    if (Math.abs(want - t) < .002) t = want;
    if (t !== last) draw(last = t);
    if (t !== want) tick = requestAnimationFrame(step);
    else then = 0;
  };
  const paint = () => { tick ||= requestAnimationFrame(step); };
  const stop = () => {
    cancelAnimationFrame(tick);
    tick = then = 0;
    removeEventListener('scroll', paint);
    removeEventListener('resize', paint);
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return stop();
    paint();
    addEventListener('scroll', paint, {passive: true});
    addEventListener('resize', paint);
  }, {rootMargin: '120px 0px'});
  observer.observe(figure);
  return () => {
    observer.disconnect();
    stop();
  };
}

// Use the same keyframes and scroll ranges on older WebKit. CSS gives
// each animation a delay and duration on a paused 1000ms timeline.
function illustrate(figure, timeline) {
  figure.classList.add('is-animated');
  const reset = () => figure.classList.remove('is-animated');
  if (timeline) return reset;
  const animations = figure.getAnimations({subtree: true})
    .filter(animation => animation.animationName?.startsWith('story-'));
  const stop = followFigure(figure, t => {
    for (const animation of animations) animation.currentTime = t * 1000;
  });
  return () => {
    stop();
    reset();
  };
}

// Safari asks for a lazy picture only once it is in the window, sideways too: a cover that drifts in from the side would be
// blank at first. So all covers of the two rows are asked for well ahead, as the map's data is (world.js).
function fetchCovers(covers) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    for (const image of covers.querySelectorAll('img')) if (image.offsetWidth) image.removeAttribute('loading');
  }, {rootMargin: '150% 0px'});
  near.observe(covers);
  return () => near.disconnect();
}

// `write`: draws the question's handwriting, 0 to 1
export function animateIllustrations(story, write) {
  const cleanups = [];
  const phone = matchMedia('(max-width: 899px)');
  const timeline = CSS.supports('animation-timeline: view()') && CSS.supports('animation-range: cover 30% cover 60%');
  function watch(selector) {
    const figure = story.querySelector(selector);
    if (figure) cleanups.push(illustrate(figure, timeline));
  }

  function update() {
    cleanups.splice(0).forEach(stop => stop());
    if (!phone.matches) return;
    cleanups.push(startJourney(story, write));
    const world = story.querySelector('[data-story-world]');
    if (world) cleanups.push(startWorld(world));
    const covers = story.querySelector('[data-story-covers]');
    if (covers) cleanups.push(fetchCovers(covers));
    watch('[data-story-covers]');
    watch('.story-step--people .story-frame');
    watch('[data-story-latte]');
    const link = story.querySelector('.story-book-link');
    const book = story.querySelector('[data-story-book]');
    if (link && book) {
      // Reuse the actual first spread. The entire preview stays a link to
      // the readable contents, even while the cover is edge-on.
      const spread = document.createElement('div');
      spread.className = 'story-spread';
      spread.setAttribute('aria-hidden', 'true');
      const cover = document.createElement('div');
      cover.className = 'story-spread__cover';
      const [title, contents] = [...book.querySelectorAll('.story-page')].slice(0, 2).map(page => {
        const copy = page.cloneNode(true);
        copy.removeAttribute('style');
        copy.classList.remove('story-leaf__face', 'story-leaf__face--back');
        return copy;
      });
      cover.append(link.querySelector('img').cloneNode(), title);
      spread.append(contents, cover);
      link.append(spread);
      watch('.story-book-link');
      cleanups.push(() => spread.remove());
    }
  }
  update();
  phone.addEventListener('change', update);
  return () => {
    phone.removeEventListener('change', update);
    cleanups.forEach(stop => stop());
  };
}
