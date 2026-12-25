import { animateIllustrations, followFigure } from './illustrations.js';

export function quoteNavigation(quotes) {
  if (quotes.length < 2) return;
  const row = quotes[0].parentElement;
  // All quotes occupy the same space. Pause offscreen, in a hidden tab or
  // after a manual selection. No automatic changes with reduced motion.
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const group = document.createElement('div');
  group.className = 'story-quote-nav';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Lead-DBS testimonials');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'story-quote-toggle';
  let index = 0;
  let visible = false;
  let paused = false;
  let timer;
  function schedule() {
    clearTimeout(timer);
    toggle.hidden = motion.matches;
    toggle.setAttribute('aria-label', paused ? 'Play quotes' : 'Pause quotes');
    toggle.classList.toggle('is-paused', paused);
    if (!paused && !motion.matches && visible && !document.hidden) {
      timer = setTimeout(() => select(index + 1), 8000);
    }
  }
  function select(next, manual = false) {
    index = (next + quotes.length) % quotes.length;
    if (manual) paused = true;
    quotes.forEach((quote, i) => {
      quote.setAttribute('aria-hidden', i !== index);
      buttons[i].setAttribute('aria-pressed', i === index);
    });
    schedule();
  }
  const buttons = quotes.map((quote, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', quote.querySelector('strong').textContent + ', ' + quote.dataset.institution);
    button.addEventListener('click', () => select(i, true));
    group.append(button);
    return button;
  });
  group.append(toggle);
  row.append(group);
  toggle.addEventListener('click', () => {
    paused = !paused;
    schedule();
  });
  const events = new AbortController();
  const options = {signal: events.signal, passive: true};
  let touch;
  row.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
    clearTimeout(timer);
  }, options);
  row.addEventListener('touchend', event => {
    const end = event.changedTouches[0];
    const dx = touch && end.clientX - touch.clientX;
    if (touch && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(end.clientY - touch.clientY) * 1.5) {
      select(index + (dx < 0 ? 1 : -1), true);
    } else schedule();
    touch = null;
  }, options);
  row.addEventListener('touchcancel', schedule, options);
  document.addEventListener('visibilitychange', schedule, options);
  motion.addEventListener('change', schedule, options);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .55;
    schedule();
  }, {threshold: .55});
  observer.observe(row);
  select(0);
  const logo = row.parentElement.querySelector('.story-reach__logo');
  const facts = logo.parentElement;
  const link = row.closest('.story-step').querySelector('.home-links li');
  link.prepend(logo);
  logo.setAttribute('aria-hidden', 'true');
  const note = facts.querySelector('[data-story-reachnote]');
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
  return () => {
    observer.disconnect();
    clearTimeout(timer);
    events.abort();
    quotes.forEach(quote => quote.removeAttribute('aria-hidden'));
    group.remove();
    info.remove();
    facts.prepend(logo);
    logo.removeAttribute('aria-hidden');
    note.hidden = false;
  };
}

// A second tap restores all four. Static layouts use the same fixed view as
// the scroll sequence. Never swap in an image after a newer tap or teardown.
export function exploreCircuits(story, legend) {
  if (!legend) return;
  const frame = story.querySelector('[data-story-live="circuits"] .story-frame');
  const items = [...legend.children];
  const anchor = document.createComment('Circuit labels');
  legend.before(anchor);
  frame.append(legend);
  let layer;
  let active = -1;
  const buttons = items.map((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.append(...item.childNodes);
    button.addEventListener('click', () => {
      active = active === index ? -1 : index;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === active));
      layer?.remove();
      layer = null;
      // (the live picture lights the chosen pathway itself)
      if (active < 0 || story.classList.contains('has-shot')) return;
      const image = new Image();
      image.className = 'story-pathway';
      image.alt = '';
      image.src = item.dataset.pathway;
      layer = image;
      image.decode().then(() => {
        if (layer === image) frame.append(image);
      }).catch(() => {
        if (layer === image) button.click();
      });
    });
    item.append(button);
    return button;
  });
  return () => {
    layer?.remove();
    layer = null;
    anchor.replaceWith(legend);
    items.forEach((item, i) => item.replaceChildren(...buttons[i].childNodes));
  };
}

// Digit columns move independently with transforms, once. The original number
// always owns the width and is the only value exposed to screen readers.
function rollDownloads(figures) {
  const value = figures.querySelector('[data-story-figure="downloads"]');
  if (!value) return;
  const digits = document.createElement('span');
  digits.className = 'story-digits';
  digits.setAttribute('aria-hidden', 'true');
  const number = value.textContent;
  value.append(digits);
  const animations = [];
  for (const char of number) {
    if (!/\d/.test(char)) {
      digits.append(char);
      continue;
    }
    const column = document.createElement('span');
    const count = Math.min(4, Number(char) || 10);
    column.textContent = Array.from({length: count + 1}, (_, i) => (10 + Number(char) - count + i) % 10).join('\n');
    digits.append(column);
    animations.push(column.animate([{transform:'translateY(0)'}, {transform:'translateY(-' + count * 100 + '%)'}], {
      duration: 540 + animations.length * 50, easing: 'cubic-bezier(.18,.68,.22,1)', fill: 'both',
    }));
  }
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => digits.remove());
  return () => {
    animations.forEach(animation => animation.cancel());
    digits.remove();
  };
}

// The plug follows its original cable. The light comes on as it connects.
export function animateReader(story, question, write, plugAt) {
  const stopIllustrations = animateIllustrations(story, t => write(question, t));
  // (on a phone the scroll writes it: journey.js)
  const script = matchMedia('(min-width: 900px)').matches ? question?.tagline?.querySelector('.story-script') : null;
  const marks = story.querySelectorAll('[data-story-guests], [data-story-sheethead], [data-story-figures]');
  const logo = story.querySelector('[data-story-logo]');
  const stopCable = logo && followFigure(logo, t => {
    const run = Math.min(1, t / .87);
    plugAt(run * run * (3 - 2 * run));
    logo.style.setProperty('--lit', Math.max(.08, (t - .8) * 5));
  }, .1, .46);
  let stopRoll;
  let pen = 0;
  let closed = false;

  const finish = target => {
    target.classList.remove('is-waiting');
    if (target === script) {
      cancelAnimationFrame(pen);
      write(question, 1);
    }
  };
  // Don't leave fully visible elements dimmed above the toolbar on short phones.
  const enter = new IntersectionObserver(entries => {
    if (closed) return;
    for (const {target, isIntersecting, intersectionRatio, boundingClientRect, rootBounds} of entries) {
      if (!isIntersecting) {
        if (!target.classList.contains('is-waiting')) {
          finish(target);
          enter.unobserve(target);
        }
        continue;
      }
      // Wait until the center of the illustration is visible. The handwriting
      // starts sooner, so the first line is already in ink when it reaches the eye.
      const threshold = target === script || boundingClientRect.height > rootBounds?.height ? 0.2 : 0.56;
      if (intersectionRatio < threshold || !target.classList.contains('is-waiting')) continue;
      target.classList.remove('is-waiting');
      if (target === script) {
        const start = performance.now();
        const trace = now => {
          const t = Math.min(1, Math.max(0, (now - start) / 1050));
          write(question, t);
          if (t < 1) pen = requestAnimationFrame(trace);
        };
        pen = requestAnimationFrame(trace);
      } else if (target.hasAttribute('data-story-figures')) {
        stopRoll = rollDownloads(target);
      }
    }
  }, {rootMargin: '0px 0px -20px 0px', threshold: [0, 0.2, 0.56]});

  const targets = [...marks];
  if (script) targets.push(script);
  const upcoming = targets.filter(target => target.getBoundingClientRect().top >= innerHeight - 20);
  for (const target of upcoming) {
    target.classList.add('is-waiting');
    if (target === script) write(question, 0);
    enter.observe(target);
  }
  return () => {
    closed = true;
    stopIllustrations();
    if (stopCable) {
      stopCable();
      logo.style.removeProperty('--lit');
      plugAt(1);
    }
    stopRoll?.();
    enter.disconnect();
    upcoming.forEach(finish);
  };
}
