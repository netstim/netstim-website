import assert from 'node:assert/strict';
import {chromium, devices, localOnly, webkit} from './browser-lib.mjs';
import {serve} from './serve.mjs';

const [dir = 'public', base = 'https://www.netstim.org/'] = process.argv.slice(2);
const prefix = new URL(base).pathname;
const {origin, close} = await serve(dir, {prefix});
const at = route => origin + prefix + route;

// THE HOME STORY: what holds on a phone and in a wide window
// What one sees of a part of the window (or, without its words, of where an element is): how much of it is lit (of 1), how light all of it is
// but the lightest twentieth (its luminance), and how much of it is gray, as the MRI is and hardly any fiber
async function look(page, {left = 0, right = 1, top = 0, bottom = 1, element} = {}) {
  const {width, height} = page.viewportSize();
  const clip = element ? await element.boundingBox() : {x: left * width, y: top * height, width: (right - left) * width, height: (bottom - top) * height};
  await element?.evaluate(el => { el.style.visibility = 'hidden'; });
  const shot = (await page.screenshot({clip})).toString('base64');
  await element?.evaluate(el => { el.style.visibility = ''; });
  return page.evaluate(async shot => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + shot;
    await image.decode();
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', {willReadFrequently: true});
    const read = (width, height) => {
      canvas.width = width; canvas.height = height;
      pen.drawImage(image, 0, 0, width, height);
      return pen.getImageData(0, 0, width, height).data;
    };
    const all = read(image.width, image.height), data = read(98, 108), light = [];
    let gray = 0;
    for (let i = 0; i < all.length; i += 4) {
      const most = Math.max(all[i], all[i + 1], all[i + 2]);
      gray += most > 40 && most - Math.min(all[i], all[i + 1], all[i + 2]) < 12;
    }
    const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    let bright = 0, green = 0;
    for (let i = 0; i < data.length; i += 4) {
      bright += Math.max(data[i], data[i + 1], data[i + 2]) > 34;
      green += data[i + 1] > Math.max(data[i], data[i + 2]) + 20;
      light.push(.2126 * linear(data[i]) + .7152 * linear(data[i + 1]) + .0722 * linear(data[i + 2]));
    }
    light.sort((a, b) => a - b);
    return {share: bright / light.length, green: green / light.length, light: light[Math.floor(.95 * light.length)], gray: 4 * gray / all.length};
  }, shot);
}
// The words move with the page, one to one, all of them and the question too. Only the picture stays, and the names on it: from when it fills
// the window until the light page has come over it.
const strayed = page => page.evaluate(async () => {
  const errors = [], frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const top = node => node.getBoundingClientRect().top, act = document.querySelector('.story-act--first'), question = act.querySelector('.story-step--question');
  const all = [...act.querySelectorAll('h1, h2, .story-step__tagline, .story-step__text, .home-links')].filter(node => node.getClientRects().length);
  scrollTo(0, 0);
  await frame();
  const starts = all.map(node => top(node) + scrollY), from = top(question) + scrollY, stage = act.querySelector('.story-stage'), rise = top(stage);
  const end = act.getBoundingClientRect().bottom - innerHeight;
  for (const y of [40, 170, 420, from - 500, from - 200, from, from + 300, from + 900, from + 1700, end, from - 300, 0]) {
    scrollTo(0, y);
    await frame();
    all.forEach((node, i) => {
      if (Math.abs(top(node) + scrollY - starts[i]) > 15) errors.push([y, node.className || node.textContent.trim().slice(0, 20), top(node) + scrollY - starts[i]]);
    });
    if (Math.abs(top(stage) - Math.max(0, rise - scrollY)) > 1) errors.push([y, 'the picture', top(stage)]);
  }
  return errors.concat([...act.querySelectorAll('*')].filter(node => /sticky|fixed/.test(getComputedStyle(node).position) && !node.matches('.story-stage, .story-legend')).map(node => node.className));
});
const chaptersOf = page => page.locator('.story-act--first .story-step:not(.story-step--opening)');
// scrolls until a part of a chapter is there in the window (of its height, from the top)
const bring = (chapter, where, node = 'h2') => chapter.evaluate((step, [where, node]) => {
  scrollBy({top: [...step.querySelectorAll(node)].find(one => one.getClientRects().length).getBoundingClientRect().top - innerHeight * where, behavior: 'instant'});
}, [where, node]);
// How much of each word of a chapter one sees: its own opacity and that of all it stands in
const wordsOf = (chapter, nodes = '.story-word, .home-links > li:has(> a)') => chapter.evaluate((step, nodes) => [...step.querySelectorAll(nodes)].filter(node => node.getClientRects().length).map(node => {
  let seen = 1;
  for (let one = node; one !== step; one = one.parentElement) seen *= Number(getComputedStyle(one).opacity);
  return seen;
}), nodes);
// The words are there while they are read, and then go: in a wide window from the first to the last, line by line, at an edge (`edge`, of the window's height); on a
// phone (none) all of a chapter's as one, softly, where they get to the picture, and none ever lies on a brain.
async function leaves(page, edge) {
  const chapters = chaptersOf(page);
  for (const index of [0, 1, 2, 3, 4]) {
    const chapter = chapters.nth(index), shown = () => wordsOf(chapter);
    await bring(chapter, index === 1 ? edge ? .32 : .52 : .62, 'h2'); // (what is under the question comes when its line is written)
    await page.waitForTimeout(1500);
    assert.equal(Math.min(...await shown()), 1, `Chapter ${index}: the words should be there to read`);
    if (!edge) {
      const nodes = index === 1 ? '.story-step__text .story-word, .home-links > li:has(> a)' : 'h2 .story-word, .story-step__text .story-word, .home-links > li:has(> a)', first = index === 1 ? '.story-step__text' : 'h2';
      await bring(chapter, .5, first);
      await page.waitForTimeout(300);
      const going = await wordsOf(chapter, nodes);
      assert(new Set(going).size === 1 && going[0] > .02, `Chapter ${index}: the words should go as one: ${going}`);
      await bring(chapter, .36, first);
      await page.waitForTimeout(300);
      assert.equal(Math.max(...await shown()), 0, `Chapter ${index}: the words should have left the picture`);
      continue;
    }
    await bring(chapter, edge + .1, '.story-step__text');
    await page.waitForTimeout(500);
    const there = await shown();
    assert(there[0] === 0 && there.at(-1) > (index ? .9 : .3), `Chapter ${index}: the first words should have gone, and the last ones not yet: ${there}`);
    await bring(chapter, edge, '.home-links, .story-step__text:last-child');
    await page.waitForTimeout(500);
    if (index) assert.equal(Math.max(...await shown()), 0, `Chapter ${index}: the words should have left the picture`);
  }
}
// The words go over the picture in a shadow of their own, so they can be read on every part of it, and the rest of it keeps its light. Nothing
// lies over them.
async function legible(page) {
  const chapters = chaptersOf(page);
  const text = '.story-step__text';
  for (const index of [0, 1, 2, 3, 4]) {
    for (const where of index === 1 ? [.88, .78] : [.78, .64]) {
      await bring(chapters.nth(index), where, text);
      await page.waitForTimeout(1300);
      const words = chapters.nth(index).locator(text);
      const [r, g, b] = await words.evaluate(el => getComputedStyle(el).color.match(/[\d.]+/g).map(Number));
      const linear = v => (v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4);
      const contrast = (.2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b) + .05) / ((await look(page, {element: words})).light + .05);
      assert(contrast >= 4.5, `Chapter ${index}: the words should be legible on the picture at ${where}: ${contrast.toFixed(1)} to 1`);
    }
    assert.equal(await page.locator('.story-stage__canvas').evaluate(el => getComputedStyle(el).opacity), '1', 'The picture should keep its light');
    assert(await chapters.nth(index).evaluate((step, text) => {
      const r = step.querySelector(text).getBoundingClientRect();
      return [.1, .5, .9].every(k => step.contains(document.elementFromPoint(r.left + 30, r.top + k * r.height)));
    }, text), 'The words should be free in the middle of the window');
  }
}
// A chapter's picture is traced as its words come in, and complete while one still reads all of them: it fills these parts of the window (their
// share that is lit)
async function filled(page, index, parts, where) {
  await bring(chaptersOf(page).nth(index), where);
  let there;
  for (let n = 0; n < 40; n++) {
    there = [];
    for (const [part] of parts) there.push((await look(page, part)).share);
    if (there.every((share, i) => share > parts[i][1])) return;
    await page.waitForTimeout(250);
  }
  assert.fail(`Chapter ${index}: the picture should fill the window: ${there}`);
}
// The brain's last picture is whole while one still reads its words: all four circuits are there with their names. And the light page follows
// at once: as the words go it is well in the window, and one does not scroll through a picture on which nothing happens any more.
async function ends(page, where) {
  const last = page.locator('.story-act--first .story-step:last-child');
  await bring(last, where);
  await page.waitForTimeout(3500);
  assert.equal(await last.locator('[data-story-legend] li').evaluateAll(names => names.filter(name => {
    const r = name.getBoundingClientRect(), style = getComputedStyle(name);
    return style.visibility === 'visible' && style.opacity === '1' && r.top > 60 && r.bottom < innerHeight;
  }).length), 4, 'All circuits should be there with their names while one reads');
  const comes = await last.evaluate(async step => {
    const light = document.querySelector('.story-act--last'), word = [...step.querySelectorAll('.story-word')].at(-1);
    for (let n = 0; n < 300 && getComputedStyle(word).opacity * getComputedStyle(word.closest('p')).opacity > .02; n++) {
      scrollBy({top: 8, behavior: 'instant'});
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    return light.getBoundingClientRect().top / innerHeight;
  });
  assert(comes > .4 && comes < .92, `The light page should come as the last words go: ${comes}`);
}
try {
  for (const engine of [chromium, webkit].filter(one => !process.env.ENGINE || one.name() === process.env.ENGINE)) {
    console.log(`Checking ${engine.name()} interactions at ${prefix}`);
    const browser = await engine.launch();
    try {
      const ctx = await browser.newContext({...devices['iPhone 15'], viewport:{width:390, height:844}});
      await localOnly(ctx, origin, true);
      const page = await ctx.newPage();
      await page.goto(at(''));
      const menuButton = page.getByRole('button', {name:'Open menu'});
      // The story's first screen has no header. As soon as it is there a tap opens the search, and the page stays where it is.
      const shown = () => page.waitForFunction(() => getComputedStyle(document.querySelector('.site-header')).opacity === '1' && !document.documentElement.classList.contains('is-story-start'));
      await page.evaluate(() => scrollTo({top: innerHeight * .17, behavior: 'instant'}));
      await shown();
      const [before, glass] = [await page.evaluate(() => scrollY), await page.locator('.site-header [aria-label="Search"]').boundingBox()];
      await page.touchscreen.tap(glass.x + glass.width / 2, glass.y + glass.height / 2);
      const searchBox = page.getByRole('searchbox');
      await searchBox.waitFor();
      assert.equal(await page.evaluate(() => scrollY), before, 'The page should stay where it is');
      await searchBox.fill('Normative Connectomes');
      await page.locator('[data-search-results] a').first().waitFor();
      await page.keyboard.press('Escape');
      assert(await searchBox.evaluate(el => el.value === '' && document.activeElement === el), 'Escape should clear the query and keep focus');
      assert.equal(await page.locator('[data-search-results] a').count(), 0);
      await page.keyboard.press('Escape');
      await searchBox.waitFor({state:'hidden'});
      await page.waitForFunction(() => document.activeElement === document.querySelector('[data-search-open]'));
      assert.equal(await page.evaluate(() => scrollY), before, 'Closing search should preserve the scroll position');
      await page.evaluate(() => scrollTo({top: innerHeight * .9, behavior: 'instant'})); // (a click of Playwright's scrolls up a little first)
      await shown();
      await menuButton.click();
      const menu = page.getByRole('dialog', {name:'Menu'});
      assert(await menu.isVisible());
      const closeButton = menu.getByRole('button', {name:'Close menu'});
      await closeButton.focus();
      await page.keyboard.press('Shift+Tab');
      assert(await menu.evaluate(el => el.contains(document.activeElement)));
      assert.equal(await menu.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
      // Tools and datasets are children of Resources within Research, including on a phone.
      const researchGroup = menu.getByRole('button', {name:'Research pages', exact:true});
      // One tap on a name opens its page, which the list under it does not name again; the menu and its logo have the page's ground.
      assert.match(await menu.getByRole('link', {name:'Research', exact:true}).getAttribute('href'), /research\/$/);
      assert.equal(await menu.locator('a', {hasText: /^\s*Overview\s*$/}).count(), 0);
      assert.equal(await menu.locator('.logo-on-dark').isVisible(), await menu.evaluate(el => getComputedStyle(el).backgroundColor === 'rgb(0, 0, 0)'));
      await researchGroup.click();
      const phoneResources = menu.locator('.nav-sub > li').filter({has: page.getByRole('link', {name:'Resources', exact:true})});
      assert(await phoneResources.locator('.nav-nested').getByRole('link', {name:'Lead-DBS', exact:true}).isVisible());
      assert(await phoneResources.locator('.nav-nested').getByRole('link', {name:'Normative Connectomes', exact:true}).isVisible());
      await researchGroup.click();
      // a group in the phone menu unfolds its pages; a plain item stays a link
      const group = menu.getByRole('button', {name:'Publications pages', exact:true});
      assert.equal(await group.getAttribute('aria-expanded'), 'false');
      assert.equal(await menu.getByRole('link', {name:'Posters', exact:true}).isVisible(), false);
      await group.click();
      assert.equal(await group.getAttribute('aria-expanded'), 'true');
      assert(await menu.getByRole('link', {name:'Posters', exact:true}).isVisible());
      assert.match(await menu.getByRole('link', {name:'Posters', exact:true}).getAttribute('href'), /publications\/posters\/$/);
      await group.click();
      assert.equal(await menu.getByRole('link', {name:'Posters', exact:true}).isVisible(), false);
      assert(await menu.getByRole('link', {name:'News', exact:true}).isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden', timeout:5000});
      assert(await menuButton.evaluate(el => el === document.activeElement));

      await page.getByRole('button', {name:'Search', exact:true}).click();
      await page.getByRole('searchbox').fill('Normative Connectomes');
      await page.getByRole('dialog', {name:'Search'}).getByRole('link', {name:/^Normative Connectomes/}).first().click();
      await page.waitForURL(at('research/normative-connectomes/'));

      await page.goto(at('publications/'));
      // Publications opens on Selected; clicking "All N publications" switches to the News-style All papers view
      const selectedCount = await page.locator('.sel-paper:visible').count();
      assert(selectedCount >= 5);
      assert.equal(await page.locator('.pub-row:visible').count(), 0);
      await page.locator('[data-bib-open-all]').click();
      await page.waitForURL(/\?view=all$/);
      const allRows = await page.locator('.pub-row:visible').count();
      assert(allRows > 190);
      // the filter and topic narrow papers across all years and hide empty years
      await page.getByRole('searchbox', {name:'Filter publications'}).fill('2015');
      assert(await page.locator('.pub-row:visible').count() > 0);
      assert(await page.locator('.pub-row:visible').count() < allRows);
      await page.getByRole('searchbox', {name:'Filter publications'}).fill('dysfunctome');
      assert(await page.locator('.pub-row:visible').count() < allRows);
      assert.match(await page.locator('[data-bib-count]').textContent(), /of \d+ papers/);
      await page.getByRole('searchbox', {name:'Filter publications'}).fill('');
      assert.equal(await page.locator('.pub-row:visible').count(), allRows);
      await page.getByRole('combobox', {name:'Topic'}).selectOption('lead-dbs');
      await page.waitForURL(/\?topic=lead-dbs$/);
      const topicRows = await page.locator('.pub-row:visible').count();
      assert(topicRows > 0 && topicRows < allRows);
      assert.equal(await page.locator('.pub-row:visible:not([data-topics~="lead-dbs"])').count(), 0);
      // the address alone gives the same list (Research links to it), and Back returns to it
      await page.reload();
      assert.equal(await page.locator('.pub-row:visible').count(), topicRows);
      assert.equal(await page.getByRole('combobox', {name:'Topic'}).inputValue(), 'lead-dbs');
      await page.getByRole('combobox', {name:'Topic'}).selectOption('');
      assert.equal(await page.locator('.pub-row:visible').count(), allRows);
      await page.goBack();
      assert.equal(await page.locator('.pub-row:visible').count(), topicRows);
      // switching back to Selected hides All and returns to selected papers
      await page.getByRole('tab', {name:'Selected', exact:true}).click();
      assert.equal(await page.locator('.sel-paper:visible').count(), selectedCount);
      assert.equal(await page.locator('.pub-row:visible').count(), 0);
      await page.goto(at(''));
      const storyHome = await page.locator('main.home--story').count() > 0;
      // The scrolling homepage must also expose its gallery as a plain, accessible page when motion is reduced.
      if (storyHome) {
        await page.locator('[data-story].has-shot').waitFor();
        await page.evaluate(() => document.fonts.ready);
        // On the light page every chapter is told in one order, for the keyboard too: its name (a heading, a masthead or a
        // logo), the words, what there is to see, the links. They share one left edge (or go from edge to edge) and stand
        // on the page itself, in no box of their own (a hairline is between two of them). The podcast and the journal club begin with their picture, and their name and words are one text under it.
        const misaligned = await page.evaluate(() => [...document.querySelectorAll('.story-act--last .story-step')].flatMap(chapter => {
          const place = chapter.matches('.story-step--place'), parts = place ? ['h2', '.story-step__text', '.home-links a', '.story-media--place'] : chapter.matches('.story-pair > *') ? ['.story-podcast, .story-latte', '.story-step__words', '.home-links a']
            : ['h2', '.story-sheet', '.story-step__text',
              '.story-world, .story-covers, .story-media--book, .story-frame', '.story-figures', '.home-links a'];
          const row = parts.map(part => chapter.querySelector(part)).filter(el => el?.offsetWidth > 1).map(el => el.getBoundingClientRect());
          const links = chapter.querySelector('.home-links'), {backgroundColor, borderLeftWidth, boxShadow} = getComputedStyle(chapter);
          const fine = row.length > 1 && row.every((r, i) => !i || (r.top >= row[i - 1].bottom - 1 && r.top < row[i - 1].bottom + 60)) &&
            row.every(r => Math.abs(r.left - row[0].left) < 1 || (r.left === 0 && r.right === innerWidth)) &&
            (!links || place || links === chapter.lastElementChild) && [backgroundColor, borderLeftWidth, boxShadow].join() === 'rgba(0, 0, 0, 0),0px,none';
          return fine ? [] : [[chapter.className, row.map(r => [r.left, r.top, r.right, r.bottom].map(Math.round))]];
        }));
        assert.deepEqual(misaligned, [], 'Name, words, picture, links: one order, one edge, no boxes');
        const masthead = page.locator('.story-sheet__name');
        assert.equal(await masthead.textContent(), 'The Adaptive Times');
        assert(await masthead.evaluate(el => {
          const box = el.getBoundingClientRect(), head = el.parentElement.getBoundingClientRect();
          return box.height <= parseFloat(getComputedStyle(el).lineHeight) + 1 && box.left >= head.left && box.right <= head.right;
        }), 'The masthead fits on one line within the newspaper');
        const coverList = page.locator('[data-story-covers]');
        await page.locator('[data-story-covers].is-animated').waitFor({state:'attached'});
        const coverHeight = await coverList.evaluate(list => list.offsetHeight);
        const script = page.locator('.story-script');
        assert(await page.locator('.story-step--opening .story-step__text').isHidden());
        // The first screen has the way to the lab and to the team, side by side, under the name and above its foot.
        const ways = page.locator('.story-step--opening .home-links a');
        assert.deepEqual((await ways.allInnerTexts()).map(text => text.trim()), ['Join the lab', 'Meet the team']);
        const [lab, team] = [await ways.nth(0).boundingBox(), await ways.nth(1).boundingBox()], name = await page.locator('.home-intro__place').boundingBox();
        assert(lab.y > name.y + name.height && team.x > lab.x + lab.width && Math.abs(lab.y + lab.height / 2 - team.y - team.height / 2) < 2 && lab.y + lab.height < await page.evaluate(() => innerHeight * .75), 'Both links on the first screen');
        // One live picture, as large as the window, behind the words. Its still holds its place under the name until it can be drawn.
        const cover = page.locator('.story-start img');
        assert(await cover.evaluate(async img => {
          await img.decode();
          const rect = img.parentElement.getBoundingClientRect(), above = document.querySelector('.preview-banner')?.offsetHeight ?? 0;
          return /story\/start/.test(img.currentSrc) && rect.top - above < innerHeight * .56 && rect.bottom - above <= innerHeight + 4;
        }), 'The first picture should fit the first screen');
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(0, 0, 0)');
        const stage = page.locator('.story-stage'), picture = page.locator('.story-stage.is-drawn .story-stage__canvas');
        await picture.waitFor({state:'attached', timeout:30000});
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.story-start')).opacity === '0');
        // It lives while the reader stands still.
        const before = await stage.screenshot();
        await page.waitForTimeout(600);
        assert(!before.equals(await stage.screenshot()), 'The picture should move without a scroll');
        const chapters = chaptersOf(page);
        assert.equal(await chapters.count(), 5);
        assert.deepEqual(await strayed(page), [], 'The words should move with the page, and the picture stay');
        const go = (index, ...where) => bring(chapters.nth(index), ...where);
        // A reader who never stops finds a picture at every chapter: it is made ahead of them.
        assert(await page.evaluate(async () => {
          for (let y = 0; y < 2600; y += 9) {
            scrollTo(0, y);
            await new Promise(requestAnimationFrame);
          }
          return document.querySelectorAll('.story-stage.is-drawn canvas').length === 1;
        }));
        // Every chapter has its picture in time, over the words, and all of it is there to see: it ends within the window's edges.
        for (const [index, above] of [[2, .12], [3, .25], [4, .25]]) {
          await filled(page, index, [[{top: .1, bottom: .55}, above]], index === 3 ? .72 : .58);
          await page.waitForTimeout(2500); // (until the camera is there)
          // (but the atlas's finest fibers, which go beyond it)
          if (index > 2) for (const edge of [{left: 0, right: .008}, {left: .992, right: 1}]) assert((await look(page, {...edge, top: .1, bottom: .55})).share < .03, `Chapter ${index}: all of the picture should be in the window`);
          await go(index, .8);
          assert(await chapters.nth(index).evaluate(step => {
            const row = ['h2', '.story-step__text', '.home-links a'].map(node => step.querySelector(node).getBoundingClientRect());
            return row.every((r, i) => !i || r.top >= row[i - 1].bottom - 1) && row[0].left >= 16 && row[1].right <= innerWidth - 15;
          }), `Chapter ${index}: heading, words, links`);
        }
        // The first screen's words are whole until one scrolls, and gone, all of them at once, when the next ones are there.
        const firsts = async y => {
          await page.evaluate(y => scrollTo({top: innerHeight * y, behavior: 'instant'}), y);
          await page.waitForTimeout(500);
          return page.locator('.story-step--opening').evaluate(step => [...step.querySelectorAll('h1 .story-word, .home-links > li')].map(one => Number(getComputedStyle(one).opacity)));
        };
        assert.equal(Math.min(...await firsts(0)), 1);
        assert.equal(new Set(await firsts(.08)).size, 1);
        assert.equal(Math.max(...await firsts(.18)), 0);
        // The header comes after them: the two are never there together.
        const heads = () => page.locator('.site-header').evaluate(node => Number(getComputedStyle(node).opacity));
        assert.equal(await heads(), 1);
        assert(Math.max(...await firsts(.09)) > .05 && await heads() === 0, 'The header should wait until the name has gone');
        await legible(page);
        await leaves(page);
        // The connectome adds green front-to-back fibers to the blue and gold atlas.
        // At reduced detail the two pictures can light up the same number of pixels.
        const grows = [];
        for (const where of [.92, .66, .92]) {
          await go(3, where);
          // The camera advances by at most 100 ms per frame (journey.js).
          // A software renderer may only draw a few frames in 1.8 seconds.
          await page.evaluate(async () => {
            const frame = () => new Promise(requestAnimationFrame);
            let last = await frame();
            for (let elapsed = 0; elapsed < 1800;) {
              const now = await frame();
              elapsed += Math.min(100, now - last);
              last = now;
            }
          });
          const {share, green} = await look(page, {top: .1, bottom: .55});
          assert(share > .25, `The brain should remain visible at ${where}: ${share}`);
          grows.push(green);
        }
        assert(grows[0] < .01 && grows[1] > .04 && grows[2] < .01, `The connectome should grow and recede with the scroll (green fibers): ${grows}`);
        // The question's second line is written while it goes up the window, there and back, and waits for the reader.
        const written = () => script.evaluate(el => {
          const lines = [...el.querySelectorAll('path')], drawn = lines.filter(line => getComputedStyle(line).visibility !== 'hidden').length;
          return {share: drawn / lines.length, words: Number(getComputedStyle(el.closest('.story-step__words').querySelector('.story-step__text')).opacity)};
        });
        const settled = async () => {
          for (let last = -1, now = await written(), n = 0; n < 60; n++, last = now.share, now = await written()) {
            if (now.share === last) return now;
            await page.waitForTimeout(300);
          }
        };
        const writing = async where => {
          await go(1, where, '.story-step__tagline');
          await page.waitForTimeout(300);
          return settled();
        };
        // (and not a stroke of it before its place is in the window)
        const [first, half, done, back] = [await writing(.8), await writing(.71), await writing(.6), await writing(.71)];
        assert(first.share === 0 && half.share > .2 && half.share < .9 && done.share === 1, `The scroll should write the line: ${JSON.stringify([first, half, done])}`);
        assert(half.words < .6 && done.words === 1, `The paragraph should come with the end of the line: ${JSON.stringify([half, done])}`);
        assert(Math.abs(back.share - half.share) < .06, 'The line should go back with the scroll');
        assert.equal((await writing(.71)).share, back.share, 'The line should wait for the reader');
        // The question and what is written under it are one sentence: its beginning is there when its end is, and both go together.
        const sentence = async where => {
          await go(1, where);
          await page.waitForTimeout(700);
          return wordsOf(chapters.nth(1), 'h2 .story-word, .story-script svg');
        };
        assert(Math.min(...await sentence(.45)) > .85, 'The whole sentence should be there to be read');
        assert(Math.max(...await sentence(.35)) < .1, 'The sentence should be gone before it lies on the brain');
        // After a quick flick one still sees it written; who comes from below finds it there.
        assert.equal((await writing(.9)).share, 0);
        // Start the flick and sample the strokes in the same page. On a software renderer
        // the round trip to Playwright can take longer than the entire pen animation.
        const flick = await script.evaluate(async el => {
          const paths = [...el.querySelectorAll('path')], samples = [];
          const frame = () => new Promise(requestAnimationFrame);
          const start = await frame();
          scrollBy({top: el.closest('.story-step__tagline').getBoundingClientRect().top - innerHeight * .54, behavior: 'instant'});
          for (let time = await frame(); time - start < 10000; time = await frame()) {
            const share = paths.filter(path => getComputedStyle(path).visibility !== 'hidden').length / paths.length;
            samples.push({ms: time - start, share});
            if (share === 1) break;
          }
          return samples;
        });
        assert(flick.every(({ms, share}) => ms > 300 || share < .8) &&
          flick.some(({share}) => share > 0 && share < .8) && flick.at(-1)?.share === 1,
          `The pen should not jump: ${JSON.stringify(flick)}`);
        await go(3, .1);
        await page.waitForTimeout(400);
        await go(1, .3, '.story-step__tagline');
        await page.waitForTimeout(200);
        assert.equal((await written()).share, 1, 'Coming back, the line should be there');
        assert.equal(await page.locator('.story-step--question .sr-only').first().textContent(), '… to treat which symptom?');
        await page.evaluate(() => scrollTo(0, 0));
        await page.getByRole('button', {name:'Explore deep brain stimulation'}).click();
        await page.waitForFunction(() => {
          const head = document.querySelector('.story-step--words h2').getBoundingClientRect();
          return scrollY > 80 && head.top > innerHeight * .5 && head.bottom < innerHeight;
        }, null, {timeout: 15000});
        await page.waitForTimeout(600); // (the smooth scroll comes to its end)
        await page.evaluate(() => scrollTo(0, 0));
        assert.equal(await page.locator('.story-media--live .story-frame > img:visible').count(), 0);
        assert(!await page.evaluate(() => performance.getEntriesByType('resource').some(({name}) => /still-|start-wide/.test(name))), 'A phone loads no stills of what it draws, and not the wide window\'s');
        // The book opens to its Contents as it comes by, one page at a time, which can be read and turned: with the buttons, a tap or a swipe.
        const single = page.locator('.story-media--book'), pile = page.locator('.story-pile'), leaf = page.locator('[data-story-count]');
        const opened = async f => {
          await single.evaluate((el, f) => scrollBy(0, el.getBoundingClientRect().top - innerHeight * f), f);
          await page.waitForTimeout(1040);
          return pile.locator('.story-pile__sheet').first().evaluate(el => Number(el.style.getPropertyValue('--turn')));
        };
        await pile.locator('.story-page').first().waitFor({state:'attached'});
        assert.deepEqual([await opened(1.1), await opened(.1), await opened(1.1)], [0, 1, 0], 'Open and close the book');
        await opened(.1);
        const pages = await pile.locator('.story-page').evaluateAll(all => all.map(sheet => {
          const last = sheet.lastElementChild;
          return {fits: last.offsetTop + last.offsetHeight <= sheet.clientHeight - 8, ends: last.matches('.story-toc--part, .story-toc--chapter, .story-toc--authors'), type: parseFloat(getComputedStyle(sheet).fontSize)};
        }));
        assert(pages.length > 8 && pages.every(({fits, ends, type}) => fits && !ends && type > 9), `The pages on a phone: ${JSON.stringify(pages)}`);
        assert.equal(await pile.locator('.story-toc').count(), await page.locator('.story-leaf .story-toc').count(), 'All lines of the Contents');
        assert.equal(await leaf.textContent(), `1 / ${pages.length}`);
        await page.getByRole('button', {name:'Next page'}).click();
        assert.equal(await leaf.textContent(), `2 / ${pages.length}`);
        await page.waitForTimeout(600);
        const paper = await pile.boundingBox();
        await page.touchscreen.tap(paper.x + paper.width * .8, paper.y + 200);
        assert.equal(await leaf.textContent(), `3 / ${pages.length}`);
        await page.waitForTimeout(600);
        await page.touchscreen.tap(paper.x + paper.width * .1, paper.y + 200);
        assert.equal(await leaf.textContent(), `2 / ${pages.length}`);
        assert(await page.locator('.story-latte__name').isVisible());
        await page.evaluate(() => scrollTo(0, 0));
        // Check the actual artwork and text in every chapter, including the mobile figures.
        // An easing transform or a late layout shift will break the return trip.
        const failures = await page.evaluate(async () => {
          const errors = [];
          const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const steps = [...document.querySelectorAll('.story-act--last [data-story-step]')];
          for (const [i, step] of steps.entries()) {
            const start = Math.max(0, Math.min(step.getBoundingClientRect().top + scrollY - 80,
              document.documentElement.scrollHeight - innerHeight - 80));
            const nodes = [...step.querySelectorAll('.story-media, canvas, .story-sheet, .story-frame, .story-book-link, .story-covers, .story-guests, .story-step__text')]
              .filter(node => node.getClientRects().length);
            let origin;
            for (const delta of [0, 80, 0]) {
              scrollTo(0, start + delta);
              await frame();
              const tops = nodes.map(node => node.getBoundingClientRect().top);
              origin ??= tops;
              if (tops.some((top, k) => Math.abs(origin[k] - top - delta) > 1)) errors.push([i, step.dataset.storyStep, delta]);
            }
          }
          return errors;
        });
        assert.deepEqual(failures, [], 'Every chapter must move with the document in both directions');
        assert.equal(await page.locator('[data-story] canvas:not(.story-campus, .story-stage__canvas, .story-world__canvas), [data-story] [inert]').count(), 0);
        await page.locator('.story-media--place').scrollIntoViewIfNeeded();
        await page.locator('.story-campus').waitFor({state:'visible'});
        assert.equal(await page.locator('.story-covers li:visible').count(), 12);
        assert.equal(await coverList.evaluate(list => list.offsetHeight), coverHeight);
        await page.waitForFunction(() => [...document.querySelectorAll('.story-guest')].filter(one => getComputedStyle(one).visibility === 'visible').length === 1, null, {timeout: 3000}); // one guest at a time (they fade into each other)
        const info = page.locator('.story-figures-info');
        const note = page.locator('[data-story-reachnote]');
        assert(!await note.isVisible());
        await info.click();
        assert(await note.isVisible());
        await info.click();
        assert(await page.locator('.story-world').isVisible());
        // A gesture can stop halfway or reverse at any time. Compare
        // the same positions after moving both ways through each illustration.
        for (const [figure, detail, property, stops] of [
          ['.story-world', '.story-world__canvas', 'pixels', [.2, .35, .55]],
          ['.story-covers', 'li', 'transform', [.13, .45, .8]],
          ['.story-media--book', '.story-pile__sheet', 'transform', [.3, .44, .6]],
          ['.story-podcast__logo', '.is-plug', 'transform', [.16, .36, .56]],
          ['.story-latte', '.is-lead', 'transform', [.16, .32, .56]],
          ['.story-media--place', '.story-campus', 'pixels', [.2, .42, .56]],
        ]) {
          const views = await page.locator(figure).evaluate(async (el, {detail, property, stops}) => {
            const item = el.querySelector(detail);
            const target = el.querySelector('.story-drawing') ?? el;
            const origin = target.getBoundingClientRect().top + scrollY - innerHeight;
            const distance = innerHeight + target.offsetHeight;
            const views = [];
            for (const fraction of [...stops, stops[1]]) {
              scrollTo(0, origin + distance * fraction);
              await new Promise(resolve => setTimeout(resolve, 900)); // (what a script draws eases to its place)
              views.push(property === 'pixels' ? item.toDataURL() : item.getAttribute(property) || getComputedStyle(item)[property]);
            }
            return views;
          }, {detail, property, stops});
          assert.equal(new Set(views).size, 3, figure + ' should advance through three distinct poses');
          assert(views[1] === views[3], figure + ' should reverse with the scroll');
        }
        // The covers drift by slowly enough to be looked at, their rows run through the window from edge to edge all the way,
        // the newest stands where the words begin when the reader is at them, and none drifts in without its picture.
        const passing = await coverList.evaluate(async list => {
          const from = list.getBoundingClientRect().top + scrollY - innerHeight, way = innerHeight + list.offsetHeight;
          const covers = [...list.children].filter(li => li.offsetWidth), views = [];
          for (const part of [.04, .5, .96]) {
            scrollTo(0, from + way * part);
            await new Promise(resolve => setTimeout(resolve, 900));
            const rows = [0, 1].map(k => covers.filter((_, i) => i % 2 === k).map(li => li.getBoundingClientRect()));
            views.push({first: rows.map(row => row[0].left), gaps: rows.filter(row => Math.min(...row.map(r => r.left)) > 0 || Math.max(...row.map(r => r.right)) < innerWidth).length});
          }
          return {
            speed: [0, 1].map(k => (views[2].first[k] - views[0].first[k]) / (way * .92)), gaps: views.map(view => view.gaps),
            newest: views[1].first[0] - list.closest('.story-step').querySelector('h2').getBoundingClientRect().left,
            bare: covers.filter(li => !li.querySelector('img').naturalWidth).length,
          };
        });
        assert(passing.speed[0] < -.05 && passing.speed[0] > -.2 && passing.speed[1] > .05 && passing.speed[1] < .2, `The covers should drift: ${passing.speed}`);
        assert.deepEqual([passing.gaps, passing.bare], [[0, 0, 0], 0], 'The rows of covers should be full from edge to edge');
        // (some browsers leave out the header's height when they look for the middle)
        assert(Math.abs(passing.newest) < 8, `The newest cover should stand where the words begin, not ${passing.newest}px beside them`);
        // A tap opens a cover and a tap closes it. Then the rows stand as before, with no ring and no box of the keyboard's:
        // Safari takes the focus that a script gives back for the keyboard's.
        const standing = () => coverList.evaluate(list => [...list.children].slice(0, 4).map(li => Math.round(li.getBoundingClientRect().left)));
        const touched = page.locator('.story-covers li:nth-child(3) a');
        await page.mouse.move(0, 0); // (off the covers: a resting mouse shows the box)
        await coverList.evaluate(list => list.scrollIntoView({block: 'center', behavior: 'instant'}));
        await page.waitForTimeout(900);
        const stood = await standing();
        for (let i = 0; i < 2; i++) {
          await touched.tap();
          await page.locator('#image-viewer[open]').waitFor();
          await page.locator('#image-viewer').getByRole('button', {name:'Close image'}).tap();
          await page.locator('#image-viewer').waitFor({state:'hidden'});
          await page.waitForTimeout(300);
          assert.deepEqual(await standing(), stood, 'The covers should not jump when one is closed');
          assert.equal(await page.locator('.cover-note:visible').count(), 0);
          assert.deepEqual(await touched.evaluate(el => [el === document.activeElement, getComputedStyle(el).outlineStyle]), [true, 'none']);
        }
        await page.keyboard.press('Shift');
        assert(!await page.evaluate(() => document.documentElement.classList.contains('is-pointed')), 'A key brings the rings back');
        await page.evaluate(() => document.activeElement.blur());
        assert.equal(await page.locator('.story-figures > div:visible').count(), 2);
        assert(await page.locator('.story-podcast__logo .is-cable').isVisible());
        // The first screen has no header, whose logo would say the name twice; it comes when the name has gone up to it.
        for (const [far, there] of [[0, '0'], [.3, '1'], [0, '0']]) {
          await page.evaluate(far => { document.activeElement.blur(); scrollTo({top: innerHeight * far, behavior: 'instant'}); }, far);
          await page.waitForFunction(want => getComputedStyle(document.querySelector('.site-header')).opacity === want, there, {timeout: 3000});
        }
        // The brain is told in the dark; what comes after it on a light page, and the header goes with it.
        for (const [selector, night] of [['.story-step--question', true], ['.story-step--covers', false], ['.home-funding', false], ['.story-step--words', true]]) {
          await page.locator(selector).evaluate(node => node.scrollIntoView({block: 'start', behavior: 'instant'}));
          await page.waitForFunction(dark => document.documentElement.classList.contains('is-story-night') === dark, night, {timeout: 3000});
        }
        // The chapters come in the order of the menu: what the lab does, its publications, its people, its news, its community. The page ends with the
        // invitation, with the campus, and small over the footer with who pays for it.
        assert(await page.evaluate(() => {
          const act = document.querySelector('.story-act--last'), order = ['.story-step--reach', '.story-step--covers', '.story-step--book', '.story-step--people', '.story-step--news', '.story-pair', '.story-step--place', '.home-funding'];
          return act.children.length === order.length && order.every((node, i) => act.children[i].matches(node)) && act.closest('.home').lastElementChild.contains(act);
        }), 'The order of the chapters');
        // The funders' logos are all there and whole, within the page's edges and clear of each other, and none is alone in the last line.
        const logos = await page.locator('.funders').evaluateAll(all => all.map(list => [...list.querySelectorAll('li')].map(one => {
          // (Safari measures what is scaled by `zoom` in its own, unscaled pixels)
          const box = one.getBoundingClientRect(), by = 'currentCSSZoom' in one ? 1 : Number(getComputedStyle(one).zoom);
          return [box.left * by, box.right * by, Math.round((box.top + scrollY) * by + box.height * by / 2)];
        })));
        assert.deepEqual(logos.map(list => list.length), [3, 7]);
        const lines = list => [...new Set(list.map(one => one[2]))].map(y => list.filter(one => one[2] === y));
        const inside = await page.evaluate(() => { const {left, right} = document.querySelector('.home-funding .funders__label').getBoundingClientRect(); return [left - 1, right + 1]; });
        assert(logos.every(list => list.every(([left, right]) => left >= inside[0] && right <= inside[1]) && lines(list).every(line => line.every((one, i) => !i || one[0] - line[i - 1][1] > 10))), `Whole logos: ${JSON.stringify(logos)}`);
        assert(lines(logos[1]).at(-1).length > 1, 'No logo alone in the last line');
        await go(4, 1.02);
        await page.waitForTimeout(1500);
        assert.equal(await page.locator('[data-story-legend] button:visible').count(), 0, 'No labels before their fibers');
        // the source of a picture opens under the words
        const source = chapters.nth(2);
        await go(2, .7);
        await source.locator('figcaption summary').click();
        assert.match(await source.locator('.story-note').innerText(), /FOCUS atlas .*Edlow/);
        assert(await source.locator('.story-step__text').isVisible());
        await source.locator('figcaption summary').click();
        assert(await source.locator('.story-note').isHidden());
        await go(4, .56);
        const symptoms = page.locator('[data-story-legend] button');
        assert.equal(await symptoms.count(), 4);
        for (const k of [0, 1, 2, 3]) await symptoms.nth(k).waitFor({state:'visible'});
        const missed = await chapters.nth(4).evaluate(el => {
          const image = {top: 60, bottom: el.querySelector('h2').getBoundingClientRect().top, left: 0, right: innerWidth};
          return [...el.querySelectorAll('[data-story-legend] button')].flatMap(button => {
            const r = button.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            if (r.top >= image.top && r.bottom <= image.bottom && r.left >= image.left - 1 && r.right <= image.right + 1 &&
                r.height >= 44 && button.contains(hit)) return [];
            return [{label: button.textContent, rect: r.toJSON(), image, hit: hit?.className}];
          });
        });
        assert.deepEqual(missed, [], 'Every name must be on the picture, above the heading, and tappable');
        // They stand where they point to from the first moment on, and do not come up with the page.
        const stands = [];
        for (const where of [.76, .68, .58]) {
          await go(4, where);
          await page.waitForTimeout(1200);
          stands.push(await page.locator('[data-story-legend]').evaluate(node => node.getBoundingClientRect().top));
        }
        assert(stands.every(top => Math.abs(top) < 1), `The names should stay with the picture: ${stands}`);
        await ends(page, .58);
        // The picture makes room for the words, and its names go up with it. One that the words get to goes, and none lies on them.
        for (const where of [.6, .5, .44, .3]) {
          await go(4, where);
          await page.waitForTimeout(1500);
          const [names, over] = await chapters.nth(4).evaluate(step => {
            const seen = node => getComputedStyle(node).visibility === 'visible' && Number(getComputedStyle(node).opacity) > .5;
            const names = [...step.querySelectorAll('[data-story-legend] button')].filter(seen).map(node => node.getBoundingClientRect()).map(r => r.top + r.height / 2);
            const words = [...step.querySelectorAll('.story-word, .home-links > li')].filter(node => seen(node) && seen(node.closest('h2, p, ul'))).map(node => node.getBoundingClientRect());
            return [names.length, names.filter(y => words.some(w => w.top < y + 8 && w.bottom > y - 8)).length];
          });
          assert(names >= 2 && !over, `Names of the circuits, and those on the words, at ${where}: ${names}, ${over}`);
        }
        await go(4, .56);
        await symptoms.first().waitFor({state:'visible'});
        // (the picture glides back, and the names with it)
        for (let last, now = ''; now !== last; now = JSON.stringify(await symptoms.first().boundingBox())) { last = now; await page.waitForTimeout(400); }
        await symptoms.first().click();
        assert.equal(await symptoms.first().getAttribute('aria-pressed'), 'true');
        await symptoms.first().focus();
        await page.keyboard.press('Enter');
        assert.equal(await symptoms.first().getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.story-pathway').count(), 0, 'The live picture lights the pathway itself');
        assert(await page.locator('.story-pile').isVisible());
        await page.locator('.story-step--news .home-links a').click({trial:true});
        await page.locator('.story-guest.is-now a').click({trial:true});
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.locator('.story-stage, .story-pile, .story .is-waiting').first().waitFor({state:'detached'});
        assert.equal(await page.locator('[data-story].has-shot, .story-stage, .story-campus').count(), 0);
        assert.equal(await page.locator('.story-media--live .story-frame > img:visible').count(), 3);
        assert.equal(await page.locator('.story .is-animated, .story-descend:visible').count(), 0);
        assert(await page.locator('.story-world img').isVisible());
        assert.equal(await page.locator('.story-world canvas').count(), 0);
        assert.equal(await script.locator('path[style*="hidden"]').count(), 0);
      }
      const cover = page.locator('.home-covers a[data-lightbox], .story-covers a[data-lightbox]').first();
      await cover.click();
      const viewer = page.getByRole('dialog', {name:'Image viewer'});
      assert(await viewer.isVisible());
      await page.keyboard.press('ArrowRight');
      assert.match(await viewer.locator('[role=status]').textContent(), /^2 \/ /);
      if (storyHome) {
        for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
        assert.match(await viewer.locator('[role=status]').textContent(), /^9 \/ /);
      }
      await page.keyboard.press('Escape');
      await viewer.waitFor({state:'hidden', timeout:5000});
      assert(await cover.evaluate(el => el === document.activeElement));
      if (storyHome) {
        await page.emulateMedia({reducedMotion:'no-preference'});
        await page.locator('[data-story].has-shot .story-stage.is-drawn').waitFor({state:'attached'});
      } else {
        // The optional sections view retains its changing-picture controls.
        for (const selector of ['.home-intro [data-banner-toggle]', '.home-people [data-banner-toggle]']) {
          const pictures = page.locator(selector);
          assert(await pictures.isVisible());
          assert(await pictures.evaluate(el => el.offsetWidth >= 44 && el.offsetHeight >= 44));
          await pictures.click();
          assert.equal(await pictures.getAttribute('aria-label'), 'Play the changing pictures');
          await pictures.click();
          assert.equal(await pictures.getAttribute('aria-label'), 'Pause the changing pictures');
        }
      }

      await page.goto(at('publications/talks/'));
      assert.equal(await page.locator('iframe').count(), 0);
      await page.locator('.video-start').first().click();
      assert.match(await page.locator('iframe').first().getAttribute('src'), /^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//);

      // Research on a phone: an area is its title, then its plate, then the text; its links are rows of touch height
      await page.goto(at('research/'));
      assert(await page.locator('.theme').evaluateAll(list => list.length >= 3 && list.every(theme => {
        const top = part => theme.querySelector(part).getBoundingClientRect().top;
        return top('.theme__title') < top('.theme__media') && top('.theme__media') < top('.theme__lede');
      })));
      assert(await page.locator('.theme__links a').evaluateAll(list => list.every(link => link.offsetHeight >= 44)));
      // Publications on a phone: Selected opens by default, switching to All shows the topic select beside "All papers" and filters without overflow
      await page.goto(at('publications/'));
      const selected = await page.locator('.sel-paper').count();
      assert.equal(await page.locator('.sel-paper:visible').count(), selected);
      await page.getByRole('tab', {name:/^All \(/}).click();
      const phoneTopic = page.getByRole('combobox', {name:'Topic'});
      assert(await phoneTopic.evaluate(el => el.offsetHeight >= 44 && Math.abs(el.getBoundingClientRect().top - document.getElementById('publications-h').getBoundingClientRect().top) < 44));
      await phoneTopic.selectOption('tms');
      assert(await page.locator('.pub-row:visible').count() > 0);
      assert.equal(await page.locator('.pub-row:visible:not([data-topics~="tms"])').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await ctx.close();

      // the desktop menu: the arrow button opens its sheet by keyboard, the arrow keys and Tab move
      // through it, Escape closes it (a short fade) and returns focus, and the title stays a link to
      // the section. The sheet spans the window without making the page scroll sideways.
      const wide = await browser.newContext({viewport:{width:1280, height:800}});
      await localOnly(wide, origin, true);
      const desk = await wide.newPage();
      await desk.goto(at(''));
      const bar = desk.getByRole('navigation', {name:'Main navigation'});
      const arrow = bar.getByRole('button', {name:'Research pages'});
      const sub = bar.getByRole('link', {name:/^Normative Connectomes/});
      const focusIn = () => desk.evaluate(() => document.activeElement.closest('.nav-panel')?.id || document.activeElement.className);
      assert.match(await bar.getByRole('link', {name:'Research', exact:true}).getAttribute('href'), /research\/$/);
      assert.equal(await sub.isVisible(), false);
      await arrow.focus();
      await desk.keyboard.press('Enter');
      assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
      assert(await sub.isVisible());
      assert(await desk.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      // (its words can be read: Home's first half is dark, and the header with it)
      const [ink, ground] = await sub.evaluate(link => [getComputedStyle(link).color, getComputedStyle(link.closest('.nav-panel'), '::before').backgroundColor].map(color => {
        const [r, g, b] = color.match(/[\d.]+/g).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
      }));
      assert((Math.max(ink, ground) + .05) / (Math.min(ink, ground) + .05) > 4.5, 'The menu should be legible over the dark half of Home');
      await desk.keyboard.press('ArrowDown');
      assert.equal(await focusIn(), 'nav-desktop-0');
      await desk.keyboard.press('Escape');
      assert.equal(await arrow.getAttribute('aria-expanded'), 'false');
      assert(await arrow.evaluate(el => el === document.activeElement));
      await sub.waitFor({state:'hidden', timeout:5000});
      await desk.keyboard.press('Space');
      assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
      // Tab goes into the sheet (WebKit skips links unless the reader has set it to stop at them) and
      // out again without a trap; leaving closes the sheet
      await desk.keyboard.press('Tab');
      if (engine === chromium) assert.equal(await focusIn(), 'nav-desktop-0');
      for (let i = 0; i < 6 && await arrow.getAttribute('aria-expanded') === 'true'; i++) await desk.keyboard.press('Tab');
      assert.equal(await arrow.getAttribute('aria-expanded'), 'false');
      await sub.waitFor({state:'hidden', timeout:5000});
      // a mouse opens the sheet on hover and a press outside closes it
      await bar.getByRole('link', {name:'Publications', exact:true}).hover();
      await bar.getByRole('link', {name:/^Posters/}).waitFor({state:'visible', timeout:5000});
      // the header keeps the sheet's width in by containment and never by clipping: Safari draws nothing
      // below a sticky header that clips sideways, so the sheet would vanish as soon as it has faded in
      assert.deepEqual(await desk.evaluate(() => { const s = getComputedStyle(document.querySelector('.site-header')); return [s.overflowX, s.overflowY]; }), ['visible', 'visible']);
      assert(await desk.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await bar.getByRole('button', {name:'Publications pages'}).click();
      await desk.mouse.move(640, 700);
      await desk.waitForTimeout(400);
      assert(await bar.getByRole('link', {name:/^Posters/}).isVisible());
      await desk.mouse.click(640, 700);
      await bar.getByRole('link', {name:/^Posters/}).waitFor({state:'hidden', timeout:5000});

      // The Resources hub leads to both resource pages, whose breadcrumbs link back to it.
      for (const [title, route] of [['Lead-DBS', 'research/lead-dbs/'], ['Normative Connectomes', 'research/normative-connectomes/']]) {
        await desk.goto(at('resources/'));
        const resourceCard = desk.locator('.research-card').filter({has: desk.getByText(title, {exact:true})});
        await resourceCard.click();
        await desk.waitForURL(at(route));
        const crumb = desk.getByRole('navigation', {name:'Breadcrumb'});
        assert(await crumb.getByRole('link', {name:'Resources', exact:true}).isVisible());
        assert.equal(await crumb.locator('[aria-current="page"]').textContent(), title);
        assert(await bar.locator('.nav-item.is-current > .nav-row').getByRole('link', {name:'Research', exact:true}).isVisible());
      }
      await desk.goto(at(''));

      if (storyHome) {
        // THE HOME STORY in a wide window is the same page. With less motion every chapter has its still, beside its words.
        await desk.emulateMedia({reducedMotion:'reduce'});
        await desk.locator('.story-stage').waitFor({state:'detached'});
        await desk.waitForTimeout(100); // (with less motion a change of style takes .01 ms, and so a frame: base.css)
        assert(await desk.locator('.story-step--live').evaluateAll(all => all.length === 3 && all.every(step => {
          const [words, still] = ['.story-step__text', '.story-frame > img'].map(node => step.querySelector(node).getBoundingClientRect());
          return still.width > 500 && still.left > words.right && still.top < words.top && still.bottom > words.bottom;
        })));
        const cable = desk.locator('[data-story-logo] .is-cable');
        const whole = await cable.evaluate(path => {
          const box = path.getBBox();
          return {length: path.getTotalLength(), x: box.x, y: box.y, right: box.x + box.width, bottom: box.y + box.height};
        });
        await desk.emulateMedia({reducedMotion:'no-preference'});
        // The brain stands beside the words, as large as there is room for it. The words move with the page there too, and are legible.
        await desk.locator('.story-stage.is-drawn').waitFor({state:'attached', timeout:30000});
        assert.match(await desk.locator('.story-start img').evaluate(img => img.currentSrc), /start-wide/);
        // The first screen has no header: it comes when the name has gone up to it, and before that to a mouse at the window's edge and to the keyboard.
        const bar = desk.locator('.site-header'), shows = async want => desk.waitForFunction(want => getComputedStyle(document.querySelector('.site-header')).opacity === want, want, {timeout: 3000});
        await desk.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
        await desk.mouse.move(640, 500);
        await shows('0');
        await desk.mouse.move(640, (await bar.boundingBox()).y + 20); // (a preview has a banner over it)
        await shows('1');
        await desk.mouse.move(640, 500);
        await shows('0');
        await bar.locator('.site-logo').focus();
        await shows('1');
        await desk.evaluate(() => { document.activeElement.blur(); scrollTo(0, innerHeight * .4); });
        await shows('1');
        await desk.evaluate(() => scrollTo(0, 0));
        await shows('0');
        assert.deepEqual(await desk.locator('.story .btn').allTextContents(), ['Join the lab', 'Join the lab'], 'The page has one button, at its beginning and its end');
        assert(await desk.locator('.story-step--opening .story-step__text').isVisible());
        assert.deepEqual(await strayed(desk), [], 'The words should move with the page, and the picture stay');
        for (const [index, above, below] of [[2, .2, .24], [3, .32, .2], [4, .32, .24]]) {
          await filled(desk, index, [[{left: .5, top: .12, bottom: .5}, above], [{left: .5, top: .5}, below]], .44);
        }
        await legible(desk);
        const scenes = chaptersOf(desk);
        // the circuits come one after the other while one reads about them, each with its name; in the end all four are there, and no name lies on the
        // words; the mouse lights one of them
        const circuits = desk.locator('[data-story-legend] button');
        for (const [far, count] of [[.9, 1], [.81, 2], [.4, 4]]) {
          await bring(scenes.nth(4), far);
          await circuits.nth(count - 1).waitFor({state:'visible'});
          await desk.waitForTimeout(1500);
          assert.equal(await desk.locator('[data-story-legend] button:visible').count(), count, `Circuits when their heading is ${far} down the window`);
        }
        // each stands on the picture from the start and does not come up with the page: its dot is where it points to
        const tops = [];
        for (const far of [.6, .45, .32]) {
          await bring(scenes.nth(4), far);
          await desk.waitForTimeout(900);
          tops.push(await circuits.first().evaluate(button => button.getBoundingClientRect().top));
        }
        assert(Math.max(...tops) - Math.min(...tops) < 6, `The names should stay where they point to: ${tops}`);
        // The pictures from the connectome on are whole: there is room between them and the window's edges
        for (const index of [3, 4]) { // (the atlas's finest fibers go beyond it)
          await bring(scenes.nth(index), .5);
          await desk.waitForTimeout(2600);
          for (const [side, part] of Object.entries({right: {left: .975, top: .12, bottom: .97}, foot: {left: .45, top: .985}, top: {left: .45, top: .095, bottom: .11}})) {
            assert((await look(desk, part)).share < .004, `Chapter ${index}: the picture should not run over the window's ${side}`);
          }
        }
        assert(await scenes.nth(4).evaluate(step => {
          const words = [...step.querySelectorAll('h2, .story-step__text')].map(node => node.getBoundingClientRect());
          return [...step.querySelectorAll('[data-story-legend] button')].every(button => {
            const r = button.getBoundingClientRect();
            return r.right < innerWidth && words.every(w => r.left > w.right || r.right < w.left || r.top > w.bottom || r.bottom < w.top);
          });
        }), 'The names should stand beside the words');
        await circuits.nth(2).hover();
        assert.deepEqual(await circuits.evaluateAll(all => all.map(button => getComputedStyle(button).opacity)), ['0.5', '0.5', '1', '0.5']);
        await leaves(desk, .05);
        await ends(desk, .34);
        // the source of a picture: an "i" right after the link, and what it says under both
        await bring(scenes.nth(2), .4);
        const origin = scenes.nth(2).locator('summary');
        await origin.click();
        assert(await scenes.nth(2).evaluate(step => {
          const [link, info, note] = ['.home-links a', 'summary', '.story-note'].map(node => step.querySelector(node).getBoundingClientRect());
          return info.left >= link.right && info.left < link.right + 60 && note.top >= link.bottom - 1 && Math.abs(note.left - link.left) < 2 && note.height > 10;
        }));
        await origin.click();

        // On the light page every chapter has its name and words at the page's left edge and what there is to see at the right, up to its right edge; only
        // the covers and the front page are as wide as the page. A laptop's window has room for all of a chapter, and what plays there plays by
        // itself: it gets to its end without another scroll.
        const {width: before, height: high} = desk.viewportSize();
        await desk.setViewportSize({width: 1280, height: 665});
        // The podcast and the journal club stand beside each other, all of both in a laptop's window: their logos on one middle line, the words of both
        // beginning on one line. The podcast's plug is in one of its guests. They take turns; the mouse holds the one that is there, the lamp is a
        // button for the next, and the arrow keys go through them.
        const pair = desk.locator('.story-pair'), guest = desk.locator('.is-lit .story-guest.is-now a');
        await desk.mouse.move(0, 0);
        await pair.evaluate(node => scrollBy({top: node.getBoundingClientRect().top - document.querySelector('.site-header').offsetHeight - 6, behavior: 'instant'}));
        await guest.waitFor({timeout: 9000});
        await desk.waitForTimeout(700);
        const series = await pair.evaluate(node => {
          const box = one => one.getBoundingClientRect(), all = name => [...node.querySelectorAll(name)].map(box), page = box(document.querySelector('.site-header .wrap')), middle = r => r.top + r.height / 2;
          const [words, club] = all('.story-step__words'), [logo] = all('.story-podcast__logo'), [podcast] = all('.story-podcast'), [cup] = all('.story-latte'), [face] = all('.is-now .story-guest__face'), [plug] = all('.is-plug'), [more, other] = all('.home-links');
          return {
            fits: Math.max(more.bottom, other.bottom) <= innerHeight, edge: Math.abs(words.left - page.left) < 1 && Math.abs(logo.left - page.left) < 1, line: Math.abs(words.top - club.top) < 1,
            logos: Math.abs(middle(podcast) - middle(cup)) < 12, under: words.top > podcast.bottom && club.top > cup.bottom, beside: cup.left > words.right && cup.left > podcast.right,
            plugged: Math.abs(middle(face) - middle(plug)) < 3 && Math.abs(face.left - plug.right) < 4,
          };
        });
        assert.deepEqual(series, {fits: true, edge: true, line: true, logos: true, under: true, beside: true, plugged: true}, 'The podcast and the journal club beside each other');
        const says = async () => { await guest.waitFor({timeout: 5000}); return guest.getAttribute('data-story-guest'); }, another = said => desk.waitForFunction(said => document.querySelector('.story-guest.is-now a').dataset.storyGuest !== said, said, {timeout: 9000});
        await another(await says());
        await guest.hover();
        const held = await says();
        await desk.waitForTimeout(6000);
        assert.equal(await says(), held, 'The mouse holds the guest');
        await desk.getByRole('button', {name: 'Next guest'}).click();
        await another(held);
        const next = await says();
        await guest.focus();
        await desk.waitForTimeout(500);
        await desk.keyboard.press('ArrowLeft');
        await another(next);
        assert.equal(await says(), held, 'The arrow keys go through the guests');
        assert(await guest.evaluate(link => link === document.activeElement));
        await desk.evaluate(() => document.activeElement.blur());
        // the cup is stirred when one points at it, and is as it was after that
        const lead = desk.locator('.story-latte .is-dip'), stands = () => lead.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).e);
        await desk.locator('.story-latte').hover();
        await desk.waitForFunction(() => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.story-latte .is-dip')).transform).e) > 10, null, {timeout: 3000});
        await desk.waitForTimeout(2200);
        assert.equal(await stands(), 0);
        await desk.mouse.move(0, 0);
        // The map advances by at most 50 ms per frame. Wait for the live
        // counter, which gets data-final only when the map has loaded.
        const downloads = desk.locator('[data-story-figure="downloads"][data-final]');
        const mapDone = () => downloads.filter({hasText: /^39,403$/}).waitFor();
        for (const [chapter, thing, words] of [
          ['reach', '.story-world', 'h2, .story-step__text, .story-figures, .home-links'], ['book', '.story-media--book', 'h2, .story-step__text, .home-links'],
          ['people', '.story-lab', 'h2, .story-step__text, .home-links'],
          ['place', '.story-media--place', 'h2, .story-step__text, .home-links'], ['covers', '.story-covers', 'h2, .story-step__text, .home-links'],
        ]) {
          const step = desk.locator(`.story-step--${chapter}`);
          await step.evaluate((node, [thing, words]) => {
            const all = [...node.querySelectorAll(`${thing}, ${words}`)].map(one => one.getBoundingClientRect()), top = Math.min(...all.map(r => r.top)), bottom = Math.max(...all.map(r => r.bottom));
            scrollBy({top: (top + bottom) / 2 - innerHeight / 2 - document.querySelector('.site-header').offsetHeight / 2, behavior: 'instant'});
          }, [thing, words]);
          if (chapter === 'reach') await mapDone();
          else if (chapter === 'book') await step.locator('.story-media--book.is-open').waitFor();
          else await desk.waitForTimeout(4600);
          const seen = await step.evaluate((node, [thing, words]) => {
            const {left, right} = document.querySelector('.site-header .wrap').getBoundingClientRect(), head = document.querySelector('.site-header').offsetHeight;
            const picture = node.querySelector(thing).getBoundingClientRect(), texts = [...node.querySelectorAll(words)].map(one => one.getBoundingClientRect());
            const wide = node.matches('.story-step--covers');
            return {
              fits: [picture, ...texts].every(r => r.top >= head - 1 && r.bottom <= innerHeight + 1), left: Math.abs(Math.min(...texts.map(r => r.left)) - left) < 2, right: Math.abs(picture.right - right) < 2,
              apart: texts.every(r => (wide ? r.bottom <= picture.top : r.right <= picture.left)), year: node.querySelector('[data-story-year]')?.textContent, open: node.querySelector('.story-media--book')?.classList.contains('is-open'),
            };
          }, [thing, words]);
          if (chapter === 'reach') assert.deepEqual(await step.locator('.story-figures dt:visible').allTextContents(), ['39,403', '124'], 'The numbers should have counted up to the true ones');
          assert(seen.fits && seen.left && seen.right && seen.apart && seen.open !== false, `${chapter}: words at the left, ${thing} at the right, all of it in a laptop's window: ${JSON.stringify(seen)}`);
          if (seen.year) assert.equal(seen.year, await desk.locator('[data-story-world]').evaluate(async map => String((await (await fetch(map.dataset.storyWorld)).json()).years.at(-1))), 'The map should have got to today');
        }
        // On a large screen the page grows with it: the name begins at the window's left side, under the logo, and not in the middle of it; and the
        // covers have room in the window.
        await desk.setViewportSize({width: 2790, height: 1690});
        await desk.evaluate(() => scrollTo(0, 0));
        await desk.waitForTimeout(600);
        const large = await desk.evaluate(() => {
          const [name, logo, wall] = ['.home-intro__name', '.site-header .wrap', '.story-covers'].map(node => document.querySelector(node).getBoundingClientRect());
          return [name.left / innerWidth, Math.abs(name.left - logo.left), wall.height / innerHeight, document.documentElement.scrollWidth - innerWidth];
        });
        assert(large[0] > .1 && large[0] < .15 && large[1] < 2 && large[2] < .8 && large[3] <= 0, `A large screen: ${large}`);
        await desk.setViewportSize({width: before, height: high});
        // The covers are a wall: all of them, in two rows. They come one after the other as soon as the wall is seen, by themselves, and stand in line,
        // whole and straight. When the wall has gone out at the window's foot, they are ready to come again.
        const wall = await desk.locator('.story-covers').evaluate(async list => {
          const {left, right} = document.querySelector('.site-header .wrap').getBoundingClientRect(), views = [];
          const sample = async (part, ready) => {
            scrollBy({top: list.getBoundingClientRect().top - innerHeight * part, behavior: 'instant'});
            const deadline = performance.now() + 5000;
            do {
              await new Promise(requestAnimationFrame);
              if (ready()) break;
            } while (performance.now() < deadline);
            const all = [...list.children].map(li => [Number(getComputedStyle(li).opacity), li.getBoundingClientRect(), li.offsetWidth]);
            views.push([all.filter(([seen]) => seen > .98).length, all.filter(([, r, wide]) => Math.abs(r.width - wide) < 1.5 && r.left >= left - 1 && r.right <= right + 1).length, new Set(all.map(([, r]) => Math.round(r.top))).size]);
          };
          const reset = () => !list.classList.contains('is-on');
          await sample(1.1, reset);
          await sample(.4, () => Number(getComputedStyle(list.firstElementChild).opacity) > .98);
          await sample(.4, () => list.getAnimations({subtree:true}).every(animation => animation.playState === 'finished'));
          await sample(1.1, reset);
          return views;
        });
        const covered = await desk.locator('.story-covers li').count();
        assert(wall[0][0] === 0 && wall[1][0] > 0 && wall[1][1] < covered && wall[3][0] === 0, `The covers should come one after the other: ${JSON.stringify(wall)}`);
        assert.deepEqual(wall[2], [covered, covered, Math.ceil(covered / 9)], 'The covers should stand in line');
        // The journal club's cup is filled as soon as it is seen
        const poured = await desk.locator('.story-step--latte').evaluate(async step => {
          const box = node => step.querySelector(node).getBoundingClientRect(), wait = ms => new Promise(resolve => setTimeout(resolve, ms));
          const cup = box('.is-cup'), coffee = [];
          for (const [part, ms] of [[1.1, 500], [.25, 2600]]) {
            scrollBy({top: box('.story-latte').top - innerHeight * part, behavior: 'instant'});
            await wait(ms);
            coffee.push(box('.is-coffee').width / cup.width);
          }
          return coffee;
        });
        assert(poured[0] < .1 && poured[1] > .5, `The coffee: ${poured}`);
        // The campus: its names are written when their buildings stand, and both are there to be read in the end.
        const named = await desk.locator('.story-drawing').evaluate(async drawing => {
          const pen = CanvasRenderingContext2D.prototype, plain = pen.fillText, wait = ms => new Promise(resolve => setTimeout(resolve, ms));
          scrollBy({top: drawing.getBoundingClientRect().top - innerHeight * 1.2, behavior: 'instant'});
          await wait(700);
          const at = new Map();
          const names = () => [...at].filter(([text, y]) => text.length > 1 && y > 90 && y < innerHeight - 10).map(([text]) => text.split(' ')[0]).sort();
          pen.fillText = function (...call) { at.set(call[0], this.canvas.getBoundingClientRect().top + call[2]); return plain.apply(this, call); };
          try {
            scrollBy({top: drawing.getBoundingClientRect().top - innerHeight * .2, behavior: 'instant'});
            await wait(900);
            const first = names();
            const deadline = performance.now() + 15000;
            while (names().length < 2 && performance.now() < deadline) await wait(100);
            return [first.join(' '), names().join(' ')];
          } finally {
            pen.fillText = plain;
          }
        });
        assert.deepEqual(named, ['', 'Forum LFI'], 'The names on the campus');
        // The photo of the lab: it comes by itself, is whole in the window, and a click opens it in the image viewer. What the lab does is said once.
        const lab = desk.locator('[data-story-lab]');
        await lab.evaluate(node => node.scrollIntoView({block: 'center', behavior: 'instant'}));
        await desk.waitForTimeout(1300);
        assert.deepEqual(await lab.locator('> *').evaluateAll(all => all.map(one => getComputedStyle(one).opacity)), ['1'], 'One photo');
        const photo = await lab.boundingBox();
        assert(photo.width > 560 && photo.height < await desk.evaluate(() => innerHeight - document.querySelector('.site-header').offsetHeight), `The photo should be large, and whole in the window: ${JSON.stringify(photo)}`);
        await lab.locator('a[data-lightbox]').click();
        await desk.locator('#image-viewer[open]').waitFor();
        assert((await desk.locator('#image-viewer img').getAttribute('alt')).length > 20);
        await desk.keyboard.press('Escape');
        await desk.locator('#image-viewer[open]').waitFor({state: 'detached'});
        // The funders' logos stand still, today's and those of before in a row each, beside their words, within the page.
        assert.deepEqual(await desk.locator('.funders').evaluateAll(all => all.map((row, k) => {
          const {left, right} = document.querySelector('.site-header .wrap').getBoundingClientRect(), word = document.querySelectorAll('.funders__label')[k].getBoundingClientRect(), logos = [...row.querySelectorAll('li')].map(one => {
            // (Safari measures what is scaled by `zoom` in its own, unscaled pixels)
            const box = one.getBoundingClientRect(), by = 'currentCSSZoom' in one ? 1 : Number(getComputedStyle(one).zoom);
            return new DOMRect(box.x * by, (box.y + scrollY) * by - scrollY, box.width * by, box.height * by);
          });
          const middle = one => one.top + one.height / 2;
          return Math.abs(word.left - left) < 1 && logos[0].left > word.left + 100 && logos.at(-1).right < right + 1 && logos.every((one, i) => Math.abs(middle(one) - middle(word)) < 2 && (!i || one.left - logos[i - 1].right > 12));
        })), [true, true]);
        // The map's numbers count up while it fills, by themselves.
        await desk.locator('.story-world').evaluate(node => scrollBy({top: node.getBoundingClientRect().top - 130, behavior: 'instant'}));
        await desk.waitForTimeout(300);
        await desk.locator('.story-world').evaluate(node => scrollBy({top: node.getBoundingClientRect().top - innerHeight * 1.1, behavior: 'instant'}));
        await downloads.filter({hasText: /^0$/}).waitFor();
        await desk.locator('.story-world').evaluate(node => scrollBy({top: node.getBoundingClientRect().top - 130, behavior: 'instant'}));
        await desk.waitForFunction(() => {
          const count = Number(document.querySelector('[data-story-figure="downloads"]').textContent.replace(',', ''));
          return count > 100 && count < 39403;
        });
        await mapDone();
        assert.equal(await desk.locator('[data-story-year]').textContent(), '2026');
        // the front page: the lead, two stories at its right, three headlines in a row under them
        assert(await desk.locator('.story-sheet').evaluate(sheet => {
          const [lead, one, two, ...briefs] = [...sheet.querySelectorAll('.story-item')].map(item => item.getBoundingClientRect());
          return one.left >= lead.right - 1 && two.top >= one.bottom - 1 && briefs.length === 3 && briefs.every((r, i) => r.top >= Math.max(lead.bottom, two.bottom) - 1 && Math.abs(r.top - briefs[0].top) < 1 && (!i || r.left > briefs[i - 1].left));
        }));
        // a cover under the mouse names its article
        const covers = desk.locator('.story-covers');
        await covers.evaluate(list => list.scrollIntoView({block: 'center', behavior: 'instant'}));
        await desk.waitForTimeout(900);
        await covers.locator('li:nth-child(5) a[data-article]').hover();
        await desk.locator('.cover-note').waitFor({state:'visible', timeout:5000});

        // The book shows its cover, and opens by itself when it is in the window. Then its leaves are the reader's to turn, and all lines of every page
        // are on it.
        const book = desk.locator('.story-media--book'), pageAt = desk.locator('[data-story-count]');
        const ajar = () => book.locator('.story-book').evaluate(el => parseFloat(el.style.getPropertyValue('--open')));
        await desk.mouse.move(0, 0);
        await book.evaluate(el => scrollBy({top: el.getBoundingClientRect().top - innerHeight * 1.1, behavior: 'instant'}));
        await desk.waitForTimeout(500);
        await book.evaluate(el => scrollBy({top: el.getBoundingClientRect().top - innerHeight * .75, behavior: 'instant'}));
        await desk.waitForTimeout(900);
        assert.equal(await ajar(), 0, 'The cover should be seen whole before the book opens');
        assert(!await book.evaluate(el => el.classList.contains('is-open')));
        await book.evaluate(el => scrollBy({top: el.getBoundingClientRect().top + el.offsetHeight / 2 - innerHeight / 2 - 20, behavior: 'instant'}));
        await desk.locator('.story-media--book.is-open').waitFor({state:'attached'});
        assert.equal(await pageAt.textContent(), '1 / 5');
        const middle = await desk.locator('[data-story-book]').evaluate(el => { const r = el.getBoundingClientRect(); return [r.left, r.top]; });
        await desk.mouse.click(middle[0] + 150, middle[1]);
        await desk.waitForFunction(() => document.querySelectorAll('.story-leaf.is-over').length === 2 && document.querySelector('[data-story-count]').textContent === '2 / 5' && document.querySelectorAll('.story-leaf')[1].style.getPropertyValue('--turn') === '1.0000'); // (it lies)
        await desk.mouse.click(middle[0] - 150, middle[1]);
        await desk.waitForFunction(() => document.querySelectorAll('.story-leaf.is-over').length === 1);
        await desk.locator('[data-story-book]').focus();
        for (let i = 0; i < 6; i++) await desk.keyboard.press('ArrowRight');
        assert.equal(await pageAt.textContent(), '5 / 5');
        assert.equal(await desk.getByRole('button', {name:'Next page'}).getAttribute('aria-disabled'), 'true');
        await desk.getByRole('button', {name:'Page back'}).click();
        assert.equal(await pageAt.textContent(), '4 / 5');
        const spilt = await desk.locator('.story-leaf .story-page:not(.story-page--title)').evaluateAll(pages => pages.filter(page => {
          const last = [...page.querySelectorAll('.story-toc')].at(-1);
          return last.offsetTop + last.offsetHeight > page.querySelector('.story-page__folio').offsetTop;
        }).length);
        assert.equal(spilt, 0, 'The lines of every page of the book should fit on it');

        // The podcast's cable is drawn as soon as the logo is seen. Its path is minified and may use relative, horizontal, vertical or exponent
        // syntax: what is drawn of it must stay on the artwork.
        const logo = desk.locator('[data-story-logo]');
        await logo.evaluate(node => node.scrollIntoView({block: 'center', behavior: 'instant'})); // (it is made ready again as it goes out at the window's foot)
        await desk.waitForTimeout(400);
        await logo.evaluate(node => scrollBy({top: node.getBoundingClientRect().top - innerHeight * 1.1, behavior: 'instant'}));
        await desk.waitForTimeout(500);
        const drawing = [];
        await logo.evaluate(node => scrollBy({top: node.getBoundingClientRect().top - innerHeight * .4, behavior: 'instant'}));
        for (let n = 0; n < 16 && !(drawing.at(-1) > .999); n++) {
          const drawn = await cable.evaluate(path => {
            const box = path.getBBox();
            return {length: path.getTotalLength(), x: box.x, y: box.y, right: box.x + box.width, bottom: box.y + box.height};
          });
          drawing.push(drawn.length / whole.length);
          assert(drawn.x >= whole.x - 1 && drawn.y >= whole.y - 1 && drawn.right <= whole.right + 1 && drawn.bottom <= whole.bottom + 1, 'The cable must stay on the artwork');
          await desk.waitForTimeout(300);
        }
        assert(drawing[0] < .3 && drawing.some(far => far > .3 && far < .9) && drawing.at(-1) > .999, `The cable should be drawn: ${drawing}`);
        // no window, however wide, scrolls sideways
        for (const width of [900, 1100, 1920]) {
          await desk.setViewportSize({width, height: 800});
          await desk.waitForTimeout(300);
          assert(await desk.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `No sideways scroll at ${width}px`);
        }
        await desk.setViewportSize({width: 1280, height: 800});
        await desk.evaluate(() => scrollTo(0, 0));
      }
      // Every inner page's title stands at one place, at the left edge and at one height, whatever comes over or beside it
      const titles = [];
      for (const route of ['research/', 'research/deep-brain-stimulation/', 'research/lead-dbs/', 'resources/', 'publications/', 'publications/talks/', 'book/', 'people/', 'people/andreas-horn/', 'news/', 'community/', 'stimu-latte/', 'jobs/', 'imprint/']) {
        await desk.goto(at(route));
        titles.push(await desk.locator('main h1').evaluate(h1 => { const box = h1.getBoundingClientRect(); return [Math.round(box.left), Math.round(box.top / 4)].join(); }));
      }
      assert.equal(new Set(titles).size, 1, `The titles should stand at one place: ${titles.join(' ')}`);
      // Research on a desktop: every text starts on the line of the page title and every plate on that of the seventh column, all of one size; they
      // stay inside the page's column, and no plate lies over its own text
      await desk.goto(at('research/'));
      const areas = await desk.locator('.theme').evaluateAll(list => list.map(theme => Object.fromEntries(['frame', 'title', 'lede'].map(part => {
        const box = theme.querySelector(`.theme__${part}`).getBoundingClientRect();
        return [part, [box.left, box.right, box.top, box.bottom].map(Math.round)];
      }))));
      assert(areas.length >= 3);
      const [pageLeft, pageRight, titleLeft] = await desk.evaluate(() => {
        const page = document.querySelector('.theme-group__themes').getBoundingClientRect();
        return [page.left, page.right, document.querySelector('h1').getBoundingClientRect().left].map(Math.round);
      });
      const parts = areas.flatMap(area => Object.values(area));
      assert(parts.every(([left, right]) => left >= pageLeft && right <= pageRight));
      const starts = new Set(parts.map(([left]) => left));
      assert(starts.size === 2 && starts.has(titleLeft));
      assert.equal(new Set(areas.map(({frame}) => frame[1] - frame[0])).size, 1);
      const apart = (a, b) => a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2];
      assert(areas.every(({frame, title, lede}) => apart(frame, title) && apart(frame, lede)));
      assert(areas[0].title[0] === titleLeft && areas[0].lede[0] === titleLeft);
      // Publications on a desktop: every title, selected or all, and the filter box start on one line
      await desk.goto(at('publications/'));
      const selLefts = await desk.evaluate(() => [...new Set([...document.querySelectorAll('.sel-paper h3')].map(el => Math.round(el.getBoundingClientRect().left)))]);
      assert.equal(selLefts.length, 1);
      await desk.getByRole('tab', {name:/^All \(/}).click();
      const allLefts = await desk.evaluate(() => [...new Set([...document.querySelectorAll('.pub-row h4, .bib-filter')].map(el => Math.round(el.getBoundingClientRect().left)))]);
      assert.deepEqual(allLefts, selLefts);
      // Publications, the Metrics view: the tab shows it and hides the lists; three figures, both charts and the network's picture are there
      await desk.getByRole('tab', {name:'Metrics'}).click();
      assert.equal(new URL(desk.url()).searchParams.get('view'), 'metrics');
      assert.equal(await desk.locator('.pub-row:visible, .sel-paper:visible').count(), 0);
      assert.equal(await desk.locator('.met-figures dd').count(), 3);
      await desk.locator('.met-chart svg').nth(1).waitFor({state:'visible', timeout:5000});
      await desk.locator('[data-met-stage]').scrollIntoViewIfNeeded();
      await desk.locator('[data-met-stage] canvas').waitFor({state:'visible', timeout:10000});
      assert(await desk.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      // the journal covers beside the title open in the image viewer
      await desk.locator('.pub-covers a[data-lightbox]').first().click();
      const coverViewer = desk.getByRole('dialog', {name:'Image viewer'});
      await coverViewer.waitFor({state:'visible', timeout:5000});
      await desk.keyboard.press('Escape');
      await coverViewer.waitFor({state:'hidden', timeout:5000});
      await wide.close();
      // Where nothing can be drawn live (an old or a blocked graphics card), the brain's story is told with its stills.
      if (storyHome) {
        // A slow connection can leave the reader several chapters ahead of the picture.
        const slow = await browser.newContext({viewport:{width:390, height:844}});
        await localOnly(slow, origin, true);
        const delayed = await slow.newPage();
        const hold = pattern => new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Missing story request ' + pattern)), 30000);
          delayed.route(pattern, route => { clearTimeout(timeout); resolve(route); });
        });
        const near = hold(/\/story\/near\.[^/]+\.bin$/), circuits = hold(/\/story\/circuits\.[^/]+\.webp$/);
        await delayed.goto(at(''), {waitUntil:'domcontentloaded'});
        await delayed.locator('.story.has-shot').waitFor();
        const end = chaptersOf(delayed).last();
        await bring(end, .62);
        await delayed.locator('.story-stage.is-buffering .story-poster img').waitFor();
        await (await near).continue();
        await delayed.locator('.story-stage.is-drawn.is-buffering .story-loading').waitFor();
        const late = await circuits;
        assert.equal(await delayed.locator('.story-legend button:visible').count(), 0, 'No circuit names over an earlier brain view');
        await bring(chaptersOf(delayed).first(), .62);
        await delayed.locator('.story-stage:not(.is-buffering)').waitFor();
        await bring(end, .62);
        await delayed.locator('.story-loading').waitFor();
        const heading = end.locator('h2'), before = await heading.boundingBox();
        await late.fulfill({status:503, body:''});
        await delayed.locator('.story-frame.is-still').first().waitFor();
        assert(Math.abs((await heading.boundingBox()).y - before.y) < 3, 'Switching to stills should keep the chapter in view');
        await slow.close();

        const old = await browser.newContext({viewport:{width:390, height:844}});
        await old.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
        await localOnly(old, origin, true);
        const still = await old.newPage();
        await still.goto(at(''));
        await still.locator('.story-shot.is-still, .story-frame.is-still').first().waitFor({state:'attached'});
        await still.locator('.story-act--first .story-media--live .story-frame > img').first().scrollIntoViewIfNeeded();
        assert.equal(await still.locator('.story-media--live .story-frame > img:visible').count(), 3, 'The stills should be there where nothing can be drawn');
        assert.equal(await still.locator('[data-story].has-shot, .story-stage').count(), 0);
        await old.close();
      }
    } finally { await browser.close(); }
    console.log(`Passed ${engine.name()} interactions at ${prefix}`);
  }
} finally { await close(); }
