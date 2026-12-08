import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium, webkit} from '../.github/scripts/browser-lib.mjs';
import {serve} from '../.github/scripts/serve.mjs';

const [dir = 'public', base = 'https://www.netstim.org/', mode] = process.argv.slice(2);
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
      if (mode === '--static-preview') {
        assert.equal(await page.locator('[data-jobs-form]').count(), 0);
        assert(await page.locator('#contact-lab a[href="https://www.netstim.org/dev/jobs/#contact-lab"]').isVisible());
        continue;
      }
      const form = page.locator('[data-jobs-form]');
      const button = form.getByRole('button', {name: 'Send message', exact: true});
      let requests = 0;
      let received = '';
      await page.route('**/contact/jobs.php', async route => {
        requests++;
        received = route.request().postData() || '';
        await route.fulfill({status: 503, contentType: 'application/json',
          body: JSON.stringify({ok: false, message: 'Please try again later.'})});
      });
      await button.click();
      assert.equal(requests, 0, 'Native validation must prevent empty submissions');
      await form.getByLabel('Name', {exact: true}).fill('Test Applicant');
      await form.getByLabel('Email', {exact: true}).fill('applicant@example.org');
      await form.getByLabel('Area of interest', {exact: true}).selectOption('student');
      const message = 'I would like to ask about a thesis project in brain stimulation.';
      await form.getByLabel('Message', {exact: true}).fill(message);
      await form.locator('[name="privacy"]').check();
      await form.locator('[name="cv"]').setInputFiles({name: 'CV.pdf', mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n')});
      await button.click();
      const status = form.locator('[data-jobs-status]');
      await status.getByText('Please try again later.', {exact: true}).waitFor();
      assert.equal(await form.locator('[name="message"]').inputValue(), message);
      assert.equal(await button.isEnabled(), true);
      assert(received.includes('name="cv"; filename="CV.pdf"'));
      assert(received.includes('applicant@example.org'));
      assert(!received.includes('andreas.horn@uni-koeln.de'));
      await page.unroute('**/contact/jobs.php');
      await page.route('**/contact/jobs.php', async route => {
        requests++;
        await route.fulfill({status: 200, contentType: 'application/json',
          body: JSON.stringify({ok: true, message: 'Thank you. Your message has been sent to the lab.'})});
      });
      await button.click();
      await status.getByText('Thank you. Your message has been sent to the lab.', {exact: true}).waitFor();
      assert.equal(await form.locator('[name="message"]').inputValue(), '');
      assert.equal(await form.locator('[name="cv"]').inputValue(), '');
      assert.equal(requests, 2);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await mkdir('/tmp/netstim-jobs-audit/screenshots', {recursive: true});
      await page.screenshot({path: `/tmp/netstim-jobs-audit/screenshots/jobs-${engine.name()}-mobile.png`, fullPage: true});
    } finally { await browser.close(); }
  }
  console.log(mode === '--static-preview'
    ? 'Jobs preview links to the live form without publishing an address or PHP.'
    : 'Jobs form passes validation, multipart upload, error retention and confirmed success in Chromium and WebKit.');
} finally { await close(); }
