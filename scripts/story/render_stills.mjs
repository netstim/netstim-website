// Render the stills of the Home story's three live pictures: assets/media/story-{focus,connectome,circuits}-still.jpg
// (what a reader sees of them without scripts, under reduced motion, and where WebGL 2 is missing).
//
//     node scripts/story/render_stills.mjs
//
// It opens a browser without a window (Playwright: `npm install`, as for the checks in .github/scripts),
// lets assets/js/story/gl.js draw each picture once at the point of the story named in STILLS, and saves
// the canvas. Run it again whenever the data (build_story_data.py, draw_circuits.py) or the drawing in gl.js
// changes.
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../.github/scripts/browser-lib.mjs';
import {serve} from '../../.github/scripts/serve.mjs';

const assets = fileURLToPath(new URL('../../assets/', import.meta.url));
const circuits = JSON.parse(await readFile(new URL('../../data/story_circuits.json', import.meta.url), 'utf8'));
const WIDTH = 1800, HEIGHT = 1200; // 3:2, the shape of a picture frame on the plain page
// u: where in the three live steps (0 to 1 the atlas, 1 to 2 the connectome, 2 to 3 the circuits);
// large: how much the picture is enlarged (1: as in the story, where the words need room beside it)
const STILLS = [['focus', 0.76, 1.2], ['connectome', 1.86, 1.2], ['circuits', 2.97, 1.3]];

const {origin, close} = await serve(assets);
// software drawing, so the stills do not depend on the machine's graphics card
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport: {width: WIDTH, height: HEIGHT}, deviceScaleFactor: 1});
  await page.route(origin + '/still.html', route => route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Stills</title><canvas></canvas>'}));
  await page.goto(origin + '/still.html');
  await page.addStyleTag({content: 'html, body { margin: 0; background: #000; } canvas { display: block; width: 100vw; height: 100vh; }'});
  await page.evaluate(async circuits => {
    const {createBrain} = await import('/js/story/gl.js');
    const urls = {focus: '/media/story-focus.bin', circuits: '/' + circuits.image, connectome: ['/media/story-connectome-a.bin', '/media/story-connectome-b.bin']};
    const brain = createBrain(document.querySelector('canvas'), urls, {dense: true, circuits});
    if (!brain) throw new Error('This browser has no WebGL 2');
    await brain.load(true);
    window.brain = brain;
  }, circuits);
  for (const [name, u, large] of STILLS) {
    // the canvas is read in the task that drew it, before the browser clears it
    const data = await page.evaluate(([u, large]) => {
      window.brain.draw({u, wide: true, still: large});
      return document.querySelector('canvas').toDataURL('image/jpeg', 0.86);
    }, [u, large]);
    const file = `${assets}media/story-${name}-still.jpg`;
    await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
    console.log(`story-${name}-still.jpg (u = ${u})`);
  }
} finally {
  await browser.close();
  await close();
}
