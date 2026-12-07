// Publications, the Metrics view (layouts/_partials/bibliography.html).
//   charts    Citations and papers per year. The numbers are a table in the page; the two column charts are
//             drawn from it at the size they stand at, and drawn again when that changes. A bar answers the
//             pointer and the arrow keys with its year and value; a button brings the table back.
//   network   The lab's papers and the papers that cite them (assets/data/publication-network.json, fetched
//             when the view comes near the window). A paper stands in the column of its year: left to right
//             in a wide window, newest at the top in a narrow one. Across the columns the papers find their
//             own places: papers that cite each other pull toward one line, all of them keep their distance.
//             The picture settles while it is watched (at once under reduced motion). A dot answers the
//             pointer with its paper; a click or a tap holds that card open, with a link to the paper; with
//             a mouse a dot can be dragged, and the others make room. Choosing a topic keeps that topic's
//             papers in color and grays the rest.
// Colors, type and sizes are in assets/css/publications.css; the script reads the colors from the legend.
const root = document.querySelector('[data-pub-metrics]');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const count = new Intl.NumberFormat('en-US');
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const shape = (name, attributes = {}, text) => {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
};

// ---------------------------------------------------------------------------------------------- charts
// the axis: a round step that gives about four lines, and the top line
function axis(most) {
  const rough = Math.max(most, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(m => m * power).find(s => s >= rough);
  return { step, top: Math.ceil(Math.max(most, 1) / step) * step };
}

function charts(box) {
  const table = box.querySelector('table');
  const running = box.dataset.running;
  const rows = [...table.tBodies[0].rows].map(row => ({
    year: row.cells[0].textContent.trim(),
    // a cell without a value is a year the source has no count for (null), which is not a count of none
    values: [row.cells[1], row.cells[2]].map(cell => cell.dataset.value === undefined ? null : Number(cell.dataset.value)),
  }));
  if (rows.length < 2) return;
  const years = rows.map(row => row.year);

  const grid = document.createElement('div');
  grid.className = 'met-charts__grid';
  const drawn = [
    { title: 'Citations per year', one: 'citation', many: 'citations', values: rows.map(row => row.values[0]) },
    { title: 'Papers per year', one: 'paper', many: 'papers', values: rows.map(row => row.values[1]) },
  ].map(series => {
    const figure = document.createElement('figure');
    figure.className = 'met-chart';
    const caption = document.createElement('figcaption');
    caption.textContent = series.title;
    const plot = document.createElement('div');
    plot.className = 'met-chart__plot';
    const tip = document.createElement('p');
    tip.className = 'met-tip';
    tip.hidden = true;
    plot.append(tip);
    figure.append(caption, plot);
    grid.append(figure);
    return { ...series, plot, tip, width: 0, first: Math.max(0, series.values.findIndex(value => value !== null)) };
  });

  const note = document.createElement('p');
  note.className = 'met-charts__note';
  for (const chart of drawn) if (chart.first) note.append(`${chart.title.split(' ')[0]} per year are counted from ${years[chart.first]}. `);
  if (years.includes(running)) note.append(`The lighter bar is ${running}, so far. `);
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'met-table-toggle';
  const showTable = open => {
    table.hidden = !open;
    toggle.textContent = open ? 'Hide the table' : 'Show as a table';
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => showTable(table.hidden));
  note.append(toggle);
  table.before(grid, note);
  showTable(false);

  const draw = chart => {
    const width = chart.plot.clientWidth;
    if (!width || width === chart.width) return;
    chart.width = width;
    chart.plot.querySelector('svg')?.remove();
    const height = chart.plot.clientHeight || 208, gutter = 44, top = 24, bottom = 26;
    const most = Math.max(...chart.values);
    const { step, top: peak } = axis(most);
    const band = (width - gutter) / years.length;
    const bar = clamp(band - 6, 3, 24);
    const y = value => top + (height - top - bottom) * (1 - value / peak);
    const x = index => gutter + band * (index + 0.5);
    const peakAt = chart.values.indexOf(most);
    const last = years.length - 1;
    const picture = shape('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', tabindex: 0, focusable: 'true' });
    picture.setAttribute('aria-label', `${chart.title}, ${years[chart.first]} to ${years[last]}. Most: ${count.format(most)} in ${years[peakAt]}. The numbers are in the table below.`);

    for (let value = 0; value <= peak; value += step) {
      const line = shape('line', { x1: gutter, x2: width, y1: y(value), y2: y(value) });
      line.classList.add(value ? 'met-rule' : 'met-base');
      const label = shape('text', { x: gutter - 10, y: y(value) + 4, 'text-anchor': 'end' }, count.format(value));
      label.classList.add('met-tick');
      picture.append(line, label);
    }
    // every year is named where there is room; otherwise every second or third, counted from the newest
    const every = Math.ceil(38 / band);
    const bars = chart.values.map((value, index) => {
      if ((last - index) % every === 0) {
        const label = shape('text', { x: x(index), y: height - 6, 'text-anchor': 'middle' }, years[index]);
        label.classList.add('met-tick');
        picture.append(label);
      }
      const tall = y(0) - y(value), round = Math.min(4, tall, bar / 2), left = x(index) - bar / 2;
      // a column: square on the baseline, rounded at the value
      const column = shape('path', { d: `M${left} ${y(0)}V${y(value) + round}q0 ${-round} ${round} ${-round}h${bar - 2 * round}q${round} 0 ${round} ${round}V${y(0)}z` });
      column.classList.add('met-bar');
      if (years[index] === running) column.classList.add('is-running');
      if (value) picture.append(column);
      return column;
    });
    // the value is written on the newest bar and on the tallest; the axis and the pointer give the others
    for (const index of new Set([peakAt, last])) {
      if (!chart.values[index]) continue;
      const end = index === last && band < 44;
      const label = shape('text', { x: end ? x(index) + bar / 2 : x(index), y: y(chart.values[index]) - 7, 'text-anchor': end ? 'end' : 'middle' }, count.format(chart.values[index]));
      label.classList.add('met-value');
      picture.append(label);
    }

    let active = -1;
    const show = index => {
      bars[active]?.classList.remove('is-hot');
      active = index;
      chart.tip.hidden = index < 0;
      if (index < 0) return;
      bars[index].classList.add('is-hot');
      const value = chart.values[index];
      const strong = document.createElement('strong');
      strong.textContent = count.format(value);
      chart.tip.replaceChildren(strong, ` ${value === 1 ? chart.one : chart.many} · ${years[index]}${years[index] === running ? ', so far' : ''}`);
      const half = chart.tip.offsetWidth / 2;
      chart.tip.style.left = `${clamp(x(index), half, width - half)}px`;
      chart.tip.style.top = `${y(value) - 10}px`;
    };
    // the whole band of a year is its target, not only the bar
    chart.values.forEach((value, index) => {
      if (index < chart.first) return;
      const target = shape('rect', { x: gutter + band * index, y: top - 16, width: band, height: height - top - bottom + 16, fill: 'transparent' });
      target.addEventListener('pointerenter', () => show(index));
      picture.append(target);
    });
    picture.addEventListener('pointerleave', () => show(-1));
    picture.addEventListener('focus', () => { if (picture.matches(':focus-visible')) show(last); });
    picture.addEventListener('blur', () => show(-1));
    picture.addEventListener('keydown', event => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (move) show(clamp((active < 0 ? last : active) + move, chart.first, last));
      else if (event.key === 'Home') show(chart.first);
      else if (event.key === 'End') show(last);
      else if (event.key === 'Escape') show(-1);
      else return;
      event.preventDefault();
    });
    chart.plot.prepend(picture);
  };
  new ResizeObserver(() => drawn.forEach(draw)).observe(grid);
}

// --------------------------------------------------------------------------------------------- network
const EDGE = 30;        // room at both ends of the years
const LABELS = 30;      // room for the year labels: under the picture, or at its left when it stands upright
const LOOSE = 0.3;      // how far from the middle of its year a paper may stand freely, in years
const TO_YEAR = 0.3;    // how firmly it is held beyond that
const TO_MIDDLE = 0.009; // how firmly every paper is drawn to the middle line (one that cites nothing here: more)
const TOGETHER = 0.2;   // how firmly two papers that cite each other are drawn to one line
const APART = 64;       // how strongly two papers push each other away …
const REACH = 64;       // … and up to which distance
const ROOM = 2.4;       // the least gap between two dots

function network(block) {
  const stage = block.querySelector('[data-met-stage]');
  const select = block.querySelector('[data-met-topic]');
  const keys = { own: block.querySelector('.met-key--own'), citing: block.querySelector('.met-key--citing') };
  new IntersectionObserver((entries, observer) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    fetch(block.dataset.src)
      .then(response => response.ok ? response.json() : Promise.reject(new Error(response.status)))
      .then(build, () => { block.hidden = true; });
  }, { rootMargin: '600px' }).observe(stage);

  function build(data) {
    // the lab's papers are the rows of the list: a paper the page does not list is not drawn
    const rows = new Map([...document.querySelectorAll('.pub-row[data-work]')].map(row => [row.dataset.work, row]));
    const papers = data.papers.map(([work, cited, year]) => {
      const row = rows.get(work);
      return row && {
        // the count the page shows for this paper: its row's (Google Scholar's), else the file's (OpenAlex's)
        own: true, cited: Number(row.dataset.cited) || cited, row, links: [],
        year: Number(row.dataset.year) || year,
        title: row.querySelector('h4').textContent.trim(),
        by: row.querySelector('.pub-row__by').textContent.replace(/\s+/g, ' ').trim(),
        topics: (row.dataset.topics || '').split(' '),
      };
    });
    const nodes = papers.filter(paper => paper && paper.year);
    const links = [];
    const join = (a, b) => {
      if (!a || !b || a === b || !a.year || !b.year) return;
      const link = { a, b };
      links.push(link); a.links.push(link); b.links.push(link);
    };
    for (const [a, b] of data.cites) join(papers[a], papers[b]);
    const lab = nodes.length;
    for (const work of data.citing) {
      const cited = work.cites.map(index => papers[index]).filter(paper => paper && paper.year);
      if (!cited.length || !work.year) continue;
      const node = { own: false, cited: work.cited_by, year: work.year, title: work.title, by: [work.authors, work.venue].filter(Boolean).join(' · '), doi: work.doi, links: [] };
      nodes.push(node);
      for (const paper of cited) join(node, paper);
    }
    if (!lab) { block.hidden = true; return; }

    const first = Math.min(...nodes.slice(0, lab).map(node => node.year));
    const last = Math.max(...nodes.slice(0, lab).map(node => node.year));
    const most = Math.max(...nodes.slice(0, lab).map(node => node.cited), 1);
    nodes.forEach((node, index) => {
      // a dot's area follows the citations; a citing paper is a small dot of one size
      node.size = node.own ? 3.4 + 12.6 * Math.sqrt(node.cited / most) : 2.5;
      node.r = node.size;
      node.column = clamp(node.year, first, last) - first;
      node.hold = node.own ? TO_YEAR : TO_YEAR * 0.6;
      node.seed = (Math.sin((index + 1) * 12.9898) * 43758.5453) % 1;   // the same start on every visit
      node.vt = node.vc = 0;
    });
    for (const link of links) {
      const a = link.a.links.length, b = link.b.links.length;
      link.pull = TOGETHER / Math.min(a, b);
      link.share = a / (a + b);
    }
    // large dots are drawn first, so that a small one is never hidden under them
    const order = [...nodes].sort((a, b) => (a.own - b.own) || (b.r - a.r));

    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Citation network: ${count.format(lab)} papers by the lab and ${count.format(nodes.length - lab)} papers that cite them, placed by year from ${first} to ${last}. The lab’s papers are listed under All.`);
    const card = document.createElement('div');
    card.className = 'met-card';
    card.hidden = true;
    stage.append(canvas, card);
    const context = canvas.getContext('2d');

    // t runs along the years and c across them; a wide picture shows t as x, an upright one as y
    let width = 0, height = 0, upright = false, band = 0, across = 0, laid = false;
    const place = node => upright ? [LABELS + 14 + node.c, node.t] : [node.t, node.c];
    const home = node => EDGE + band * ((upright ? last - first - node.column : node.column) + 0.5);
    const measure = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h || (w === width && h === height)) return false;
      const before = { band, across, upright };
      width = w; height = h; upright = h > w;
      band = ((upright ? h : w) - 2 * EDGE) / (last - first + 1);
      across = upright ? w - LABELS - 14 : h - LABELS;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const node of nodes) {
        node.r = node.own && upright ? 2.8 + (node.size - 3.4) * 0.8 : node.size;   // less room across a phone
        if (!laid) { node.t = home(node) + node.seed * LOOSE * band; node.c = across / 2 + ((node.seed * 7) % 1) * across * 0.16; }
        else {
          // a new size: every paper keeps its place within its year and across the picture
          node.t = before.upright === upright ? EDGE + (node.t - EDGE) * band / before.band : home(node);
          node.c *= across / before.across;
        }
      }
      laid = true;
      return true;
    };

    let heat = 1, kept = 0;   // the movement left in the picture, and the least of it while a dot is dragged
    const tick = () => {
      heat += (kept - heat) * 0.024;
      const middle = across / 2;
      for (const { a, b, pull, share } of links) {
        const shift = (b.c + b.vc - a.c - a.vc) * pull * heat;
        b.vc -= shift * share; a.vc += shift * (1 - share);
      }
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const off = home(a) - a.t, free = LOOSE * band;
        if (off > free || off < -free) a.vt += (off - Math.sign(off) * free) * a.hold * heat;
        a.vc += (middle - a.c) * TO_MIDDLE * (a.links.length ? 1 : 4) * heat;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dt = b.t - a.t, dc = b.c - a.c;
          if (dt > REACH || dt < -REACH || dc > REACH || dc < -REACH) continue;
          let far = dt * dt + dc * dc;
          if (!far) { dc = 0.01 * (i % 2 ? 1 : -1); dt = 0.01; far = dt * dt + dc * dc; }
          const gap = Math.sqrt(far), near = a.r + b.r + ROOM;
          // two dots that touch are moved apart; all others push each other away, the lab's papers most
          const push = gap < near ? (near - gap) / gap * 0.42 : 0;
          const away = APART * (a.own && b.own ? 1 : 0.35) * heat / Math.max(far, 36);
          const force = push + away;
          a.vt -= dt * force; a.vc -= dc * force;
          b.vt += dt * force; b.vc += dc * force;
        }
      }
      const long = upright ? height : width;
      for (const node of nodes) {
        node.vt *= 0.6; node.vc *= 0.6;
        if (node.held) { node.vt = node.vc = 0; continue; }
        node.t = clamp(node.t + node.vt, node.r + 3, long - node.r - 3);
        node.c = clamp(node.c + node.vc, node.r + 3, across - node.r - 3);
      }
    };

    let colors = {}, shown = null, pinned = null, topic = '';
    const read = () => {
      const look = getComputedStyle(stage);
      colors = {
        own: getComputedStyle(keys.own).backgroundColor,
        quiet: getComputedStyle(keys.citing).backgroundColor,
        ground: look.backgroundColor,
        label: look.color,
        line: getComputedStyle(block).color,
        font: `12px ${look.fontFamily}`,
      };
    };
    const paint = () => {
      const focus = pinned || shown;
      const near = focus && new Set(focus.links.flatMap(link => [link.a, link.b]));
      const inTopic = node => node.own && (!topic || node.topics.includes(topic));
      context.clearRect(0, 0, width, height);

      context.font = colors.font;
      context.fillStyle = colors.label;
      context.textBaseline = 'middle';
      context.textAlign = upright ? 'left' : 'center';
      const every = Math.ceil((upright ? 22 : 44) / band);
      for (let year = last; year >= first; year -= every) {
        const at = EDGE + band * ((upright ? last - year : year - first) + 0.5);
        if (upright) context.fillText(year, 6, at); else context.fillText(year, at, height - LABELS / 2 + 2);
      }

      context.strokeStyle = colors.line;
      context.lineWidth = 1;
      context.globalAlpha = focus ? 0.025 : topic ? 0.035 : 0.075;
      context.beginPath();
      for (const link of links) {
        if (focus && (link.a === focus || link.b === focus)) continue;
        if (!focus && topic && inTopic(link.a) && inTopic(link.b)) continue;
        context.moveTo(...place(link.a)); context.lineTo(...place(link.b));
      }
      context.stroke();
      if (focus || topic) {
        context.globalAlpha = focus ? 0.55 : 0.16;
        context.lineWidth = focus ? 1.2 : 1;
        context.beginPath();
        for (const link of focus ? focus.links : links) {
          if (!focus && !(inTopic(link.a) && inTopic(link.b))) continue;
          context.moveTo(...place(link.a)); context.lineTo(...place(link.b));
        }
        context.stroke();
      }

      for (const node of order) {
        const [x, y] = place(node);
        const lit = !near || near.has(node);
        context.globalAlpha = lit ? 1 : 0.22;
        context.beginPath();
        context.arc(x, y, node.r, 0, 2 * Math.PI);
        context.fillStyle = inTopic(node) ? colors.own : colors.quiet;
        context.fill();
        if (node.own) {   // a ring in the ground's color keeps touching dots apart
          context.lineWidth = 1.5;
          context.strokeStyle = colors.ground;
          context.stroke();
        }
        if (node === focus) {
          context.globalAlpha = 1;
          context.beginPath();
          context.arc(x, y, node.r + 3, 0, 2 * Math.PI);
          context.lineWidth = 1.5;
          context.strokeStyle = colors.line;
          context.stroke();
        }
      }
      context.globalAlpha = 1;
      if (focus && !card.hidden) moveCard(focus);
    };

    let frame = 0;
    const step = () => {
      frame = 0;
      tick();
      paint();
      if (heat > 0.006 || kept) frame = requestAnimationFrame(step);
    };
    const stir = level => {
      heat = Math.max(heat, level);
      if (still.matches) { while (heat > 0.006) tick(); paint(); }
      else if (!frame) frame = requestAnimationFrame(step);
    };

    // the card of a paper: its title, its authors and journal, its year and citations; held open by a
    // click or a tap, it also links to the paper
    const moveCard = node => {
      const [x, y] = place(node);
      const w = card.offsetWidth, h = card.offsetHeight;
      const above = y - node.r - 12 - h;
      card.style.left = `${clamp(x - w / 2, 8, width - w - 8)}px`;
      card.style.top = `${above >= 8 ? above : Math.min(y + node.r + 12, height - h - 8)}px`;
    };
    const fill = (node, held) => {
      const title = document.createElement('strong');
      title.textContent = node.title;
      const by = document.createElement('span');
      by.textContent = node.by;
      const facts = document.createElement('span');
      const cites = node.links.filter(link => link.a === node).length;
      facts.textContent = node.own
        ? `${node.year} · ${count.format(node.cited)} ${node.cited === 1 ? 'citation' : 'citations'}`
        : `${node.year} · cites ${cites} of the lab’s papers · ${count.format(node.cited)} citations`;
      card.replaceChildren(title, by, facts);
      if (held && (node.own || node.doi)) {
        const link = document.createElement('a');
        link.href = node.own ? `#${node.row.id}` : `https://doi.org/${node.doi}`;
        link.textContent = node.own ? 'Show in the list' : 'Open the paper';
        if (!node.own) { link.rel = 'noopener'; link.target = '_blank'; }
        card.append(link);
      }
      card.classList.toggle('is-held', held);
      card.hidden = false;
    };
    const point = node => {
      if (pinned || node === shown) return;
      shown = node;
      card.hidden = !node;
      if (node) fill(node, false);
      canvas.classList.toggle('is-over', Boolean(node));
      if (!frame) paint();
    };
    const pin = node => {
      pinned = node === pinned ? null : node;
      shown = null;
      card.hidden = !pinned;
      if (pinned) fill(pinned, true);
      if (!frame) paint();
    };
    // the dot under the pointer: the nearest one, with a few pixels of grace around it
    const under = event => {
      const box = canvas.getBoundingClientRect();
      const px = event.clientX - box.left, py = event.clientY - box.top;
      const grace = event.pointerType === 'mouse' ? 5 : 12;
      let best = null, least = grace;
      for (const node of nodes) {
        const [x, y] = place(node);
        const off = Math.hypot(px - x, py - y) - node.r;
        if (off < least) { least = off; best = node; }
      }
      return { node: best, px, py };
    };

    let grip = null;
    canvas.addEventListener('pointermove', event => {
      const { node, px, py } = under(event);
      if (grip && (grip.moved || Math.hypot(px - grip.px, py - grip.py) > 4)) {
        if (!grip.moved) {   // the drag begins: the card steps aside, the dot's lines stay lit
          grip.moved = true; grip.node.held = true;
          canvas.setPointerCapture(event.pointerId); canvas.classList.add('is-dragging');
          pinned = null; shown = grip.node; card.hidden = true;
          kept = 0.3; stir(0.3);
        }
        const t = upright ? py : px, c = upright ? px - LABELS - 14 : py;
        grip.node.t = clamp(t, grip.node.r + 3, (upright ? height : width) - grip.node.r - 3);
        grip.node.c = clamp(c, grip.node.r + 3, across - grip.node.r - 3);
        return;
      }
      if (event.pointerType === 'mouse') point(node);
    });
    canvas.addEventListener('pointerdown', event => {
      const { node, px, py } = under(event);
      if (node && event.pointerType === 'mouse' && event.button === 0 && !still.matches) grip = { node, px, py, moved: false };
    });
    const release = () => {
      if (grip?.moved) { grip.node.held = false; canvas.classList.remove('is-dragging'); kept = 0; fill(grip.node, false); }
      const dragged = grip?.moved;
      grip = null;
      return dragged;
    };
    canvas.addEventListener('pointerup', event => { if (!release()) pin(under(event).node); });
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => { if (!grip) point(null); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && pinned) pin(null); });
    // "Show in the list" leaves this view: the card closes behind it
    card.addEventListener('click', event => { if (event.target.closest('a')) pin(null); });

    select?.addEventListener('change', () => { topic = select.value; if (!frame) paint(); });
    const retint = () => { read(); if (!frame) paint(); };
    new MutationObserver(retint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retint);
    new ResizeObserver(() => {
      const fresh = !laid;
      if (!measure()) return;
      read();
      stir(fresh ? 1 : 0.4);
    }).observe(stage);
  }
}

if (root) {
  const tables = root.querySelector('[data-met-charts]');
  if (tables) charts(tables);
  const net = root.querySelector('[data-met-network]');
  if (net) network(net);
}

