// Drawings that go along with the scroll as they come through the window. Their movement is CSS: keyframes on a view timeline (story.css,
// `is-animated`). A browser that has none gets the same keyframes on a paused clock of 1000 ms, which the scroll sets.
import { byWidth, follow, seen } from './follow.js';

const timeline = CSS.supports('animation-timeline: view()') && CSS.supports('animation-range: cover 30% cover 60%');

export function illustrate(figure) {
  figure.classList.add('is-animated');
  // (asked for each time: a window that gets wide has others)
  const stop = !timeline && follow(figure, t => {
    for (const animation of figure.getAnimations({ subtree: true })) if (animation.animationName?.startsWith('story-')) animation.currentTime = t * 1000;
  }, 0, 1);
  return () => {
    if (stop) stop();
    figure.classList.remove('is-animated');
  };
}

// Drawings that play by themselves as soon as they are seen (`is-played`, `is-on`)
function byItself(figure, share) {
  const ready = () => figure.classList.add('is-animated', 'is-played'), clear = () => figure.classList.remove('is-animated', 'is-played', 'is-on');
  ready();
  // (made ready again they are new animations: one that is only set back to its beginning runs on in Safari)
  const stop = seen(figure, () => figure.classList.add('is-on'), () => { clear(); figure.getAnimations({ subtree: true }); ready(); }, share);
  return () => { stop(); clear(); };
}
// (they do in a wide window)
export const perform = (figure, share) => byWidth(() => byItself(figure, share), () => illustrate(figure));
// The photos of the lab: in a wide window they come one after the other; a phone has the first of them
export const gather = photos => byWidth(() => byItself(photos, 0.4), () => illustrate(photos.querySelector('.story-frame')));
