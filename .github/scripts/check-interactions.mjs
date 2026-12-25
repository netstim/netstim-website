import assert from 'node:assert/strict';
import {chromium, devices, localOnly, webkit} from './browser-lib.mjs';
import {serve} from './serve.mjs';

const [dir = 'public', base = 'https://www.netstim.org/'] = process.argv.slice(2);
const prefix = new URL(base).pathname;
const {origin, close} = await serve(dir, {prefix});
const at = route => origin + prefix + route;
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const ctx = await browser.newContext({...devices['iPhone 15'], viewport:{width:390, height:844}});
      await localOnly(ctx, origin, true);
      const page = await ctx.newPage();
      await page.goto(at(''));
      const menuButton = page.getByRole('button', {name:'Open menu'});
      await menuButton.click();
      const menu = page.getByRole('dialog', {name:'Menu'});
      assert(await menu.isVisible());
      const closeButton = menu.getByRole('button', {name:'Close menu'});
      await closeButton.focus();
      await page.keyboard.press('Shift+Tab');
      assert(await menu.evaluate(el => el.contains(document.activeElement)));
      assert.equal(await menu.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
      // Tools and datasets are children of Resources within Research, including on a phone.
      const researchGroup = menu.getByRole('button', {name:'Research', exact:true});
      await researchGroup.click();
      const phoneResources = menu.locator('.nav-sub > li').filter({has: page.getByRole('link', {name:'Resources', exact:true})});
      assert(await phoneResources.locator('.nav-nested').getByRole('link', {name:'Lead-DBS', exact:true}).isVisible());
      assert(await phoneResources.locator('.nav-nested').getByRole('link', {name:'Normative Connectomes', exact:true}).isVisible());
      await researchGroup.click();
      // a group in the phone menu unfolds its pages; a plain item stays a link
      const group = menu.getByRole('button', {name:'Publications', exact:true});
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
        await page.locator('[data-story].is-reader').waitFor();
        await page.evaluate(() => document.fonts.ready);
        // On the light page every chapter is told in one order, for the keyboard too: its name (a heading, a masthead or a
        // logo), the words, what there is to see, the links. They share one left edge (or go from edge to edge) and stand
        // on the page itself, in no box of their own.
        const misaligned = await page.evaluate(() => [...document.querySelectorAll('.story-act--last .story-step')].flatMap(chapter => {
          const parts = chapter.matches('.story-step--people')
            ? ['.home-people__title', '.story-frame', '.home-people__subtitle', '.story-step__text', '.home-links a']
            : ['h2', '.story-sheet, .story-podcast__logo, .story-latte', '.story-step__text',
              '.story-world, .story-covers, .story-book-link, .story-guests, .story-drawing', '.story-figures', '.home-links a'];
          const row = parts.map(part => chapter.querySelector(part)).filter(el => el?.offsetWidth > 1).map(el => el.getBoundingClientRect());
          const links = chapter.querySelector('.home-links'), {backgroundColor, borderTopWidth, boxShadow} = getComputedStyle(chapter);
          const fine = row.length > 1 && row.every((r, i) => !i || (r.top >= row[i - 1].bottom - 1 && r.top < row[i - 1].bottom + 60)) &&
            row.every(r => Math.abs(r.left - row[0].left) < 1 || (r.left === 0 && r.right === innerWidth)) &&
            (!links || links === chapter.lastElementChild) && [backgroundColor, borderTopWidth, boxShadow].join() === 'rgba(0, 0, 0, 0),0px,none';
          return fine ? [] : [[chapter.className, row.map(r => [r.left, r.top, r.right, r.bottom].map(Math.round))]];
        }));
        assert.deepEqual(misaligned, [], 'Name, words, picture, links: one order, one edge, no boxes');
        assert.equal(await page.locator('.story-sheet__name').textContent(), 'The Spark');
        const coverList = page.locator('[data-story-covers]');
        await page.locator('[data-story-covers].is-animated').waitFor({state:'attached'});
        const coverHeight = await coverList.evaluate(list => list.offsetHeight);
        const script = page.locator('.story-script');
        assert(await page.locator('.story-step--opening .story-step__text').isHidden());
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
        // The words move with the finger, one to one, all of them and the question too. Only the picture stays, and the names on it:
        // from when it fills the window until the light page has come over it.
        const chapters = page.locator('.story-act--first .story-step:not(.story-step--opening)');
        assert.equal(await chapters.count(), 5);
        const strayed = await page.evaluate(async () => {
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
        assert.deepEqual(strayed, [], 'The words should move with the page, and the picture stay');
        const go = (index, where, node = 'h2') => chapters.nth(index).evaluate((step, [where, node]) => {
          scrollBy({top: step.querySelector(node).getBoundingClientRect().top - innerHeight * where, behavior: 'instant'});
        }, [where, node]);
        // how much of the window's picture is lit (of 1), and how much light it has
        const lit = async () => {
          const shot = (await page.screenshot({clip: {x: 0, y: 90, width: 390, height: 430}})).toString('base64');
          return page.evaluate(async shot => {
            const image = new Image();
            image.src = 'data:image/png;base64,' + shot;
            await image.decode();
            const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
            canvas.width = 98; canvas.height = 108;
            pen.drawImage(image, 0, 0, 98, 108);
            const {data} = pen.getImageData(0, 0, 98, 108);
            let bright = 0;
            for (let i = 0; i < data.length; i += 4) bright += Math.max(data[i], data[i + 1], data[i + 2]) > 34;
            return {share: bright / data.length * 4, light: Number(getComputedStyle(document.querySelector('.story-stage__canvas')).opacity)};
          }, shot);
        };
        // A reader who never stops finds a picture at every chapter: it is made ahead of them.
        assert(await page.evaluate(async () => {
          for (let y = 0; y < 2600; y += 9) {
            scrollTo(0, y);
            await new Promise(requestAnimationFrame);
          }
          return document.querySelectorAll('.story-stage.is-drawn canvas').length === 1;
        }));
        // Every chapter: when its heading comes in, the picture above it is complete and has all its light. When the words lie on it,
        // it is darker; nothing lies over them, they stand on black or on what has a third of its light.
        for (const [index, least] of [[2, .12], [3, .2], [4, .2]]) {
          await go(index, .8);
          await page.waitForFunction(() => document.querySelector('.story-stage__canvas')?.style.getPropertyValue('--lit') === '1.000');
          let there;
          for (let n = 0; n < 40 && !((there = await lit()).share > least); n++) await page.waitForTimeout(250);
          assert(there.share > least && there.light > .98, `Chapter ${index}: the picture should be there, and light: ${JSON.stringify(there)}`);
          assert(await chapters.nth(index).evaluate(step => {
            const row = ['h2', '.story-step__text', '.home-links a'].map(node => step.querySelector(node).getBoundingClientRect());
            return row.every((r, i) => !i || r.top >= row[i - 1].bottom - 1) && row[0].left >= 16 && row[1].right <= innerWidth - 15;
          }), `Chapter ${index}: heading, words, links`);
          await go(index, .4, '.story-step__text');
          await page.waitForTimeout(700);
          assert((await lit()).light < .45, `Chapter ${index}: the picture should be darker behind the words`);
          assert(await chapters.nth(index).evaluate(step => {
            const r = step.querySelector('.story-step__text').getBoundingClientRect();
            return [.1, .5, .9].every(k => step.contains(document.elementFromPoint(r.left + 30, r.top + k * r.height)));
          }), 'The words should be free in the middle of the window');
        }
        // The fibers are traced before one's eyes, also after a quick flick: the picture grows for a while, and is complete then.
        await go(1, .1);
        await page.waitForTimeout(1500);
        await go(2, .8);
        const grows = [];
        for (const wait of [250, 700, 3600]) { await page.waitForTimeout(wait); grows.push((await lit()).share); }
        assert(grows[0] < .75 * grows[2] && grows[1] < .97 * grows[2], `The atlas should be traced and not just be there: ${grows}`);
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
        const [first, half, done, back] = [await writing(1), await writing(.73), await writing(.5), await writing(.73)];
        assert(first.share === 0 && half.share > .2 && half.share < .9 && done.share === 1, `The scroll should write the line: ${JSON.stringify([first, half, done])}`);
        assert(half.words < .6 && done.words === 1, `The paragraph should come with the end of the line: ${JSON.stringify([half, done])}`);
        assert(Math.abs(back.share - half.share) < .06, 'The line should go back with the scroll');
        assert.equal((await writing(.73)).share, back.share, 'The line should wait for the reader');
        // After a quick flick one still sees it written; who comes from below finds it there.
        await writing(1);
        await go(1, .5, '.story-step__tagline');
        await page.waitForTimeout(300);
        const flick = [await written(), await settled()];
        assert(flick[0].share < .8 && flick[1].share === 1, `The pen should not jump: ${JSON.stringify(flick)}`);
        await go(3, .1);
        await page.waitForTimeout(400);
        await go(1, .3, '.story-step__tagline');
        await page.waitForTimeout(200);
        assert.equal((await written()).share, 1, 'Coming back, the line should be there');
        assert.equal(await page.locator('.story-step--question .sr-only').first().textContent(), '… to treat which symptom?');
        await page.evaluate(() => scrollTo(0, 0));
        await page.getByRole('button', {name:'Explore deep brain stimulation'}).click();
        await page.waitForFunction(() => {
          const head = document.querySelector('.story-step--film h2').getBoundingClientRect();
          return scrollY > 80 && head.top > innerHeight * .5 && head.bottom < innerHeight;
        }, null, {timeout: 15000});
        await page.waitForTimeout(600); // (the smooth scroll comes to its end)
        await page.evaluate(() => scrollTo(0, 0));
        assert.equal(await page.locator('.story-act--first video:visible, .story-media--live .story-frame > img:visible').count(), 0);
        assert(!await page.evaluate(() => performance.getEntriesByType('resource').some(({name}) => /story-connectome|story-focus|still-|electrode.*mp4/.test(name))),
          'A phone loads neither the wide window\'s data, nor its film, nor the stills of what it draws');
        const bookLink = page.locator('.story-book-link');
        const coverFace = bookLink.locator('.story-spread__cover img');
        const positions = [];
        for (const fraction of [1.1, .2, 1.1]) {
          await bookLink.evaluate((el, f) => scrollBy(0, el.getBoundingClientRect().top - innerHeight * f), fraction);
          await page.waitForTimeout(1040);
          positions.push(await coverFace.evaluate(el => el.getBoundingClientRect().width));
        }
        assert(positions[0] > 110 && positions[1] < 2 && positions[2] > 110, 'Open and close the inline book');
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
            const nodes = [...step.querySelectorAll('[data-story-words], [data-story-media], video, canvas, .story-sheet, .story-frame, .story-book-link, .story-covers, .story-guests, .story-voices, .story-step__text')]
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
        assert(await page.locator('[data-story-video]').evaluate(v => !v.controls && v.hidden && v.paused && !v.seeking && v.currentTime === 0));
        assert.equal(await page.locator('[data-watch], .story-film').count(), 0);
        assert.equal(await page.locator('.story-covers li:visible').count(), 12);
        assert.equal(await coverList.evaluate(list => list.offsetHeight), coverHeight);
        assert.equal(await page.locator('.story-guest:visible').count(), 4);
        const info = page.locator('.story-figures-info');
        const note = page.locator('[data-story-reachnote]');
        assert(!await note.isVisible());
        await info.click();
        assert(await note.isVisible());
        await info.click();
        assert(await page.locator('.story-voices').isHidden());
        assert(await page.locator('.story-world').isVisible());
        // A gesture can stop halfway or reverse at any time. Compare
        // the same positions after moving both ways through each illustration.
        for (const [figure, detail, property, stops] of [
          ['.story-world', '.story-world__canvas', 'pixels', [.2, .35, .55]],
          ['.story-covers', 'li', 'transform', [.13, .45, .8]],
          ['.story-book-link', '.story-spread__cover img', 'transform', [.15, .26, .56]],
          ['.story-podcast__logo', '.is-plug', 'transform', [.16, .26, .56]],
          ['.story-latte', '.is-lead', 'transform', [.16, .26, .56]],
          ['.story-media--place', '.story-campus', 'pixels', [.16, .26, .56]],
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
        // The brain is told in the dark; what comes after it on a light page, and the header goes with it.
        for (const [selector, night] of [['.story-step--question', true], ['.story-step--covers', false], ['.home-funding', false], ['.story-step--film', true]]) {
          await page.locator(selector).evaluate(node => node.scrollIntoView({block: 'start', behavior: 'instant'}));
          await page.waitForFunction(dark => document.documentElement.classList.contains('is-story-night') === dark, night, {timeout: 3000});
        }
        await go(4, 1.75);
        await page.waitForTimeout(1500);
        assert.equal(await page.locator('[data-story-legend] button:visible').count(), 0, 'No labels before their fibers');
        // the source of a picture opens under the words
        const source = chapters.nth(2);
        await go(2, .7);
        await source.locator('figcaption summary').click();
        assert.match(await source.locator('.story-note .story-narrow').innerText(), /FOCUS atlas .*Edlow/);
        assert(await source.locator('.story-step__text').isVisible() && await source.locator('.story-note .story-wide').isHidden());
        await source.locator('figcaption summary').click();
        assert(await source.locator('.story-note').isHidden());
        await go(4, .8);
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
        await symptoms.first().click();
        assert.equal(await symptoms.first().getAttribute('aria-pressed'), 'true');
        await symptoms.first().focus();
        await page.keyboard.press('Enter');
        assert.equal(await symptoms.first().getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.story-pathway').count(), 0, 'The live picture lights the pathway itself');
        assert(await page.locator('.story-book-link').isVisible());
        await page.locator('.story-step--news .home-links a').click({trial:true});
        await page.locator('.story-guest a').first().click({trial:true});
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.locator('.story-stage, .story-spread, .story .is-waiting').first().waitFor({state:'detached'});
        assert.equal(await page.locator('[data-story].is-live, .story-stage, .story-campus:visible').count(), 0);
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
        await page.locator('[data-story].is-reader').waitFor({state:'attached'});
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
        // Check the actual minified SVG through forward and reverse scrolling. Its path may use
        // relative, horizontal, vertical or exponent syntax; the drawn cable must stay on the artwork.
        await desk.emulateMedia({reducedMotion:'reduce'});
        await desk.locator('[data-story].is-live').waitFor({state:'detached'});
        const cable = desk.locator('[data-story-logo] .is-cable');
        const whole = await cable.evaluate(path => {
          const box = path.getBBox();
          return {length:path.getTotalLength(), x:box.x, y:box.y, right:box.x + box.width, bottom:box.y + box.height};
        });
        await desk.emulateMedia({reducedMotion:'no-preference'});
        await desk.locator('[data-story].is-live').waitFor({state:'attached'});
        for (const progress of [0.28, 0.5, 0.205, 0.28]) {
          await desk.evaluate(progress => {
            const header = document.querySelector('.site-header').offsetHeight;
            const room = innerHeight - header;
            const track = document.querySelector('[data-story-step="podcast"] [data-story-track]');
            const top = track.getBoundingClientRect().top + scrollY;
            // (home-story.js: the podcast changes in place from the step before over 0.8 window heights and builds
            // from half-way through that change until REST, 0.1, before the change into the next begins; it lies
            // still for its height less a window)
            const span = (track.offsetHeight - room) / room;
            scrollTo(0, top - header + room * (0.4 + progress * (span - 0.8 - 0.1 - 0.4)));
          }, progress);
          const fraction = Math.min(1, Math.max(0, (progress - 0.1) / 0.28));
          await desk.waitForFunction(({length, fraction}) =>
            Math.abs(document.querySelector('[data-story-logo] .is-cable').getTotalLength() / length - fraction) < 0.015,
          {length:whole.length, fraction});
          const drawn = await cable.evaluate(path => {
            const box = path.getBBox();
            return {x:box.x, y:box.y, right:box.x + box.width, bottom:box.y + box.height};
          });
          assert(drawn.x >= whole.x - 1 && drawn.y >= whole.y - 1 && drawn.right <= whole.right + 1 && drawn.bottom <= whole.bottom + 1,
            'Animated podcast cable must stay inside the original SVG path bounds');
        }
      }
      // Research on a desktop: the rows take turns (a plate at the right, a smaller one at the left, one across the
      // page), so the plates are not one size. Yet every plate, title and paragraph starts on one of two lines, the
      // page title's or the seventh column's, and stays inside the page's column; no plate lies over its own text;
      // the first row's text starts on the line of the page title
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
      assert(new Set(areas.map(({frame}) => frame[1] - frame[0])).size >= 2);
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
    } finally { await browser.close(); }
  }
} finally { await close(); }
console.log('Chromium and WebKit passed the phone menu and its groups, the desktop menu sheets by keyboard and mouse, scroll lock, search, publications, gallery and consent-before-video checks.');
