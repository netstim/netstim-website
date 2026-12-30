import assert from 'node:assert/strict';
import {chromium, webkit} from '../.github/scripts/browser-lib.mjs';
import {serve} from '../.github/scripts/serve.mjs';

const [dir = 'public', base = 'https://www.netstim.org/'] = process.argv.slice(2);
const prefix = new URL(base).pathname;
const {origin, close} = await serve(dir, {prefix});
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({viewport: {width: 390, height: 844}});
      await page.goto(origin + prefix + 'jobs/');
      const source = await page.content();
      assert(!source.includes('mail@andreas-horn.de'));
      assert(!source.includes('andreas.horn@uni-koeln.de'));
      assert.equal(await page.locator('a[href^="mailto:"]').count(), 0);
      assert.equal(await page.locator('.jobs-page form, [data-jobs-form], [action*="contact/jobs.php"]').count(), 0);
      assert.equal(await page.locator('#contact-lab, a[href*="#contact-lab"], a[href*="contact/jobs.php"]').count(), 0);
      assert(await page.locator('.jobs-page h1').isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await browser.close(); }
  }
  console.log('Jobs page has no inquiry form, submission links or exposed email address in Chromium and WebKit.');
} finally { await close(); }
