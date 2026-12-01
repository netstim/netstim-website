// News (layouts/_partials/timeline.html): on wide desktops with a fine pointer, hovering a row shows its
// picture docked in a fixed column on the right side of the row (aligned vertically to the row, never
// chasing the cursor). Touch, keyboard, narrow viewports and reduced motion never see it.
const preview = document.querySelector('[data-news-preview]');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 1100px)');
if (preview) {
  let activeRow = null;
  const place = row => {
    const rect = row.getBoundingClientRect();
    const w = preview.offsetWidth || 210;
    const h = preview.offsetHeight || 158;
    const left = Math.round(Math.min(rect.right - 44 - w, innerWidth - w - 16));
    const minTop = 88;
    const maxTop = Math.max(minTop, innerHeight - h - 16);
    const top = Math.round(Math.min(Math.max(minTop, rect.top + rect.height / 2 - h / 2), maxTop));
    preview.style.transform = `translate(${left}px, ${top}px)`;
  };
  const hide = () => {
    activeRow = null;
    preview.classList.remove('is-on');
  };
  for (const row of document.querySelectorAll('.news-row[data-preview]')) {
    row.addEventListener('pointerenter', () => {
      if (!fine.matches || !wide.matches || still.matches) return;
      const wasVisible = preview.classList.contains('is-on');
      activeRow = row;
      if (preview.getAttribute('src') !== row.dataset.preview) preview.src = row.dataset.preview;
      if (!wasVisible) {
        preview.style.transition = 'none';
        preview.hidden = false;
        place(row);
        preview.getBoundingClientRect();
        preview.style.transition = '';
        requestAnimationFrame(() => {
          if (activeRow === row) preview.classList.add('is-on');
        });
      } else {
        place(row);
      }
    });
    row.addEventListener('pointerleave', () => {
      if (activeRow === row) hide();
    });
  }
  addEventListener('scroll', () => {
    if (activeRow && preview.classList.contains('is-on')) place(activeRow);
  }, { passive: true });
}
