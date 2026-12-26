// The names of the symptom circuits stand on their picture and are buttons: one of them shows its circuit alone, a second time all four
// again. The live picture does that itself (journey.js); on the still each circuit has a picture of its own, from the same point of view.
// (Never an image after a newer choice.)
export function exploreCircuits(story) {
  const legend = story.querySelector('[data-story-legend]');
  if (!legend) return;
  const frame = story.querySelector('[data-story-live="circuits"] .story-frame');
  frame.append(legend);
  let layer, active = -1;
  const buttons = [...legend.children].map((item, index) => {
    item.style.setProperty('--dot', `rgb(${item.dataset.color})`); // (its tract's own colour)
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    const name = document.createElement('span');
    name.append(...[...item.childNodes].filter(node => node.nodeType === Node.TEXT_NODE));
    button.append(...item.childNodes, name);
    button.addEventListener('click', () => {
      active = active === index ? -1 : index;
      buttons.forEach((one, i) => one.setAttribute('aria-pressed', i === active));
      layer?.remove();
      layer = null;
      if (active < 0 || story.classList.contains('has-shot')) return;
      const image = layer = new Image();
      image.className = 'story-pathway';
      image.alt = '';
      image.src = item.dataset.pathway;
      image.decode().then(() => { if (layer === image) frame.append(image); }).catch(() => { if (layer === image) button.click(); });
    });
    item.append(button);
    return button;
  });
}
