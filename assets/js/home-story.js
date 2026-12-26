// The Home story (layouts/_partials/home-story.html): a page that flows, on a phone as on a desk. The brain is told in the dark, in one live
// picture that goes on with the words (story/journey.js). On the light page after it every chapter has one thing to look at, which goes
// along with the scroll (in a wide window the scroll sets it off, and it plays by itself: story/follow.js):
//   the map       where Lead-DBS is used, year by year (story/world.js); in a wide window its two numbers count up with it
//   the covers    two rows that pass each other; in a wide window a wall that puts itself together
//   the book      opens (story/book.js)
//   the podcast   its logo's plug draws the cable out of the lamp, which goes on (story/cable.js). Who chooses a guest hears the episode in
//                 a player at the bottom of the window (story/player.js)
//   the club      an electrode comes into the coffee and stirs it; in a wide window the cup is filled first
//   the campus    is drawn, building by building, while the view comes round (story/campus.js)
//   the people    a photo of them; in a wide window more of them, which come one after the other
// Under it the funders' logos pass by, where there is no room for them side by side (story/funders.js).
// Without scripts and with less motion every chapter has its still.
import { startBook } from './story/book.js';
import { startCable } from './story/cable.js';
import { startCampus } from './story/campus.js';
import { exploreCircuits } from './story/circuits.js';
import { startFunders } from './story/funders.js';
import { gather, perform } from './story/illustrate.js';
import { startJourney } from './story/journey.js';
import { createPlayer } from './story/player.js';
import { startWorld } from './story/world.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px) and (min-height: 541px)');
const header = document.querySelector('.site-header'), footer = document.querySelector('.site-footer');
const story = document.querySelector('[data-story]');

// In the dark half the picture comes before its words, for the keyboard and screen readers too, and says behind an "i" where it is from
function credit(figure) {
  const step = figure.closest('.story-step'), caption = figure.querySelector('figcaption');
  step.prepend(figure);
  const note = document.createElement('details'), label = document.createElement('summary'), line = document.createElement('p');
  label.setAttribute('aria-label', 'Figure and source for ' + step.querySelector('h2').textContent);
  line.className = 'story-note';
  line.append(...caption.childNodes);
  note.append(label, line);
  caption.append(note);
}

// What the figures of Lead-DBS count, behind an "i" at the end of their line
function explain(note) {
  const info = document.createElement('button');
  info.className = 'story-figures-info';
  info.type = 'button';
  info.textContent = 'i';
  info.setAttribute('aria-label', 'About the Lead-DBS figures');
  info.setAttribute('aria-controls', note.id);
  info.setAttribute('aria-expanded', 'false');
  note.hidden = true;
  info.addEventListener('click', () => {
    note.hidden = !note.hidden;
    info.setAttribute('aria-expanded', !note.hidden);
  });
  note.before(info);
}

// On the light page a chapter is its name, its words, what there is to see and then the way to more; in a wide window the way to more stands
// with the words. (The front page is its own name: it comes first.)
function order() {
  for (const step of story.querySelectorAll('.story-act--last .story-step')) {
    const links = step.querySelector('.home-links');
    if (links) (wide.matches && !step.matches('.story-step--news') ? step.querySelector('.story-step__words') : step).append(links);
  }
}

// The number's digits stand at others until they are seen, and then roll to their places, once (what is returned sets them off, or takes them
// away). The number itself keeps the width, and is what a screen reader reads.
function roll(value) {
  const digits = document.createElement('span'), animations = [];
  digits.className = 'story-digits';
  digits.setAttribute('aria-hidden', 'true');
  for (const char of value.textContent) {
    if (!/\d/.test(char)) { digits.append(char); continue; }
    const column = document.createElement('span'), count = Math.min(4, Number(char) || 10);
    column.textContent = Array.from({ length: count + 1 }, (_, i) => (10 + Number(char) - count + i) % 10).join('\n');
    digits.append(column);
    animations.push(column.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${count * 100}%)` }], { duration: 540 + animations.length * 50, easing: 'cubic-bezier(.18,.68,.22,1)', fill: 'both' }));
    animations.at(-1).pause();
  }
  value.append(digits);
  return go => {
    if (!go) return digits.remove();
    for (const animation of animations) animation.play();
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => digits.remove());
  };
}

// The guests, the figures and the front page's rule arrive once, when they are well in the window (`is-waiting`: story.css), and not at its foot already,
// where one does not look yet and Safari's bar is
function arrive() {
  let rolls; // (in a wide window the figures count along with the map: world.js)
  const enter = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, intersectionRatio, boundingClientRect, rootBounds } of entries) {
      const waits = target.classList.contains('is-waiting');
      if (!isIntersecting && waits || waits && intersectionRatio < (boundingClientRect.height > rootBounds?.height ? 0.2 : 0.56)) continue;
      enter.unobserve(target);
      target.classList.remove('is-waiting');
      if (waits && target.matches('[data-story-figures]')) rolls?.(true);
    }
  }, { rootMargin: `0px 0px ${wide.matches ? -2 : -13}% 0px`, threshold: [0, 0.2, 0.56] });
  const all = [...story.querySelectorAll('[data-story-guests], [data-story-sheethead]' + (wide.matches ? '' : ', [data-story-figures]'))].filter(one => one.getBoundingClientRect().top >= innerHeight - 20);
  for (const one of all) {
    one.classList.add('is-waiting');
    const number = one.querySelector('[data-story-figure="downloads"]');
    if (number) rolls = roll(number);
    enter.observe(one);
  }
  return () => {
    enter.disconnect();
    rolls?.(false);
    for (const one of all) one.classList.remove('is-waiting');
  };
}

// Safari asks for a lazy picture only once it is in the window, sideways too: a cover that drifts in from the side would be blank at first. So
// all of them are asked for well ahead, as the map's data are (world.js).
function fetchCovers(covers) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    for (const image of covers.querySelectorAll('img')) if (image.offsetWidth) image.removeAttribute('loading');
  }, { rootMargin: '150% 0px' });
  near.observe(covers);
  return () => near.disconnect();
}

if (story) {
  const part = name => story.querySelector(name);
  story.querySelectorAll('.story-media--live').forEach(credit);
  order();
  wide.addEventListener('change', order);
  const note = part('[data-story-reachnote]');
  if (note) explain(note);
  exploreCircuits(story);

  // a guest's link plays the episode here (a click that asks for a new tab or window gets the episode's page)
  const template = part('template[data-story-player]'), player = template && createPlayer(template);
  part('[data-story-guests]')?.addEventListener('click', event => {
    const link = event.target.closest('a[data-story-episode]');
    if (!link || !player || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    player.open(link);
  });

  // The header is black until the light page has come up to it, and the browser's own bar with it. It is not there on the first screen, whose
  // large line says the same as its logo: it comes when that line has gone up to it (story.css; the mouse and the keyboard find it before)
  const name = part('.home-intro__name'), light = part('.story-act--last'), bar = document.querySelector('meta[name="theme-color"]');
  const shade = () => {
    const night = light.getBoundingClientRect().top > header.offsetHeight + 1, color = night ? '#000000' : getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.documentElement.classList.toggle('is-story-night', night);
    // (on a phone that line fades with the first scroll, words.js: the header waits until it is nearly gone, so that the two are never there together)
    const stage = !wide.matches && innerHeight > innerWidth && part('.story-stage');
    document.documentElement.classList.toggle('is-story-start', stage ? scrollY < 0.13 * stage.offsetHeight : name.getBoundingClientRect().top > header.offsetHeight);
    if (bar && bar.content !== color) bar.content = color;
  };
  shade();
  addEventListener('scroll', shade, { passive: true });
  addEventListener('resize', shade);
  // Below the last line the browser shows the page's own ground (behind its bar, or pulled past the end): there it is the footer's
  if (footer) new IntersectionObserver(([entry]) => {
    const ground = entry.isIntersecting ? getComputedStyle(footer).backgroundColor : '';
    document.documentElement.style.backgroundColor = document.body.style.backgroundColor = ground;
  }).observe(footer);

  const parts = [
    [startWorld, '[data-story-world]'], [covers => perform(covers, 0.45), '[data-story-covers]'], [fetchCovers, '[data-story-covers]'], [startBook, '.story-media--book'], [startCable, '[data-story-logo]'],
    [perform, '[data-story-latte]'], [gather, '[data-story-lab]'], [startCampus, '[data-story-drawing]'],
  ];
  let stops = [];
  const move = () => {
    for (const stop of stops) stop?.();
    stops = still.matches ? [] : [startJourney(story), arrive(), ...parts.map(([start, name]) => part(name) && start(part(name))), ...[...document.querySelectorAll('[data-funders]')].map(startFunders)];
  };
  move();
  still.addEventListener('change', move);
}
