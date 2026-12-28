// The article behind a journal cover (data/covers.yaml: `article`; layouts/_partials/cover.html). A cover is
// a link that opens its picture in the image viewer, which prints the article under it (gallery.js). Here,
// for a pointer that can hover and for the keyboard: while the pointer rests on a cover, or the keyboard is
// on it, a box beside the cover names the article and links to it. The pointer can go into the box; from
// the cover the Tab key goes into it and on from it to what follows the cover; Escape puts it away.
// A finger gets no box: its tap opens the viewer.
const template = document.querySelector('template[data-cover-note]');
const GAP = 8; // px between a cover and the box
const EDGE = 12; // px that the box keeps from the window's edges
const STAY = 220; // ms the box stays once the pointer has left: the time to cross over into it

if (template) {
  const note = template.content.firstElementChild.cloneNode(true);
  document.body.append(note);
  const part = name => note.querySelector(`[data-note-${name}]`);
  let cover = null; // the cover whose article the box shows
  let byKeys = false;
  let timer = 0;
  let framed = 0;
  let pointer = null; // where the pointer was last seen

  const read = link => { try { return JSON.parse(link.dataset.article); } catch { return null; } };
  // under the cover, or above it where the window ends too soon; never beyond the window's sides
  const place = () => {
    const at = cover.getBoundingClientRect();
    const across = document.documentElement.clientWidth;
    const wide = note.offsetWidth;
    const tall = note.offsetHeight;
    const under = at.bottom + GAP + tall + EDGE <= innerHeight || at.top - GAP - tall < EDGE;
    note.style.left = `${Math.round(Math.min(Math.max(EDGE, at.left + at.width / 2 - wide / 2), across - wide - EDGE))}px`;
    note.style.top = `${Math.round(under ? at.bottom + GAP : at.top - GAP - tall)}px`;
  };
  const hide = () => {
    clearTimeout(timer);
    if (!cover) return;
    cover.removeAttribute('aria-describedby');
    cover = null;
    note.hidden = true;
    note.classList.remove('is-shown');
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(hide, STAY); };
  const show = (link, keys) => {
    clearTimeout(timer);
    if (cover === link) return;
    const article = read(link);
    if (!article?.url) { hide(); return; }
    hide();
    cover = link;
    byKeys = keys;
    part('title').textContent = article.title;
    part('by').textContent = [article.by, article.year].filter(Boolean).join(' · ');
    part('in').textContent = article.in;
    part('link').href = article.url;
    note.id ||= 'cover-note';
    link.setAttribute('aria-describedby', note.id);
    note.hidden = false;
    place();
    note.classList.add('is-shown');
  };

  // the pointer: onto a cover, across into the box, away from both
  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    pointer = [event.clientX, event.clientY];
    const link = event.target.closest?.('a[data-article]');
    if (link) show(link, false);
    else if (note.contains(event.target)) clearTimeout(timer);
    else if (cover && !byKeys) later();
  });
  document.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') pointer = [event.clientX, event.clientY]; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (cover && !byKeys) later(); });
  // the page moves under a pointer that stands still: the box follows its cover, and goes once the pointer
  // is on neither of them
  addEventListener('scroll', () => {
    if (!cover || framed) return;
    framed = requestAnimationFrame(() => {
      framed = 0;
      if (!cover) return;
      const under = !byKeys && pointer && document.elementFromPoint(pointer[0], pointer[1]);
      if (under && !cover.contains(under) && !note.contains(under)) hide();
      else place();
    });
  }, { passive: true, capture: true });
  addEventListener('resize', hide);
  // a click on the cover opens the viewer
  document.addEventListener('click', event => { if (cover && !note.contains(event.target)) hide(); }, true);

  // the keyboard
  document.addEventListener('focusin', event => {
    const link = event.target.closest?.('a[data-article]');
    if (link?.matches(':root:not(.is-pointed) :focus-visible')) show(link, true);
    else if (cover && byKeys && !note.contains(event.target)) hide();
  });
  // the keyboard leaves the cover and the box (also to nowhere, which no focusin tells)
  document.addEventListener('focusout', event => {
    if (cover && byKeys && event.relatedTarget !== cover && !note.contains(event.relatedTarget)) hide();
  });
  document.addEventListener('keydown', event => {
    if (!cover) return;
    if (event.key === 'Escape') { hide(); return; }
    if (event.key !== 'Tab') return;
    const link = part('link');
    if (document.activeElement === cover && !event.shiftKey) {
      event.preventDefault();
      link.focus();
    } else if (document.activeElement === link) {
      // back to the cover; forwards the browser goes on from the cover, past the box
      const from = cover;
      if (event.shiftKey) event.preventDefault();
      else hide();
      from.focus({ preventScroll: true });
    }
  });
}
