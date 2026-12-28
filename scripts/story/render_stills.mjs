// Render the Home story's stills with the page's own scripts (scene.js, shot.js):
//
//     node scripts/story/render_stills.mjs
//
// assets/media/story/start.webp and start-wide.webp are the first picture, on a phone and in a wide window, from which the live one takes
// over; still-*.jpg what a reader sees of the others without scripts, with less motion, and where WebGL 2 is missing; and
// assets/media/story-symptom-*.jpg one picture for each symptom, which a click on its name then shows. It opens a browser without a window
// (Playwright: `npm install`, as for the checks in .github/scripts), draws each once and saves the canvas. Run it again whenever the data
// (draw_circuits.py, pack_scene.py) or the drawing changes.
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../.github/scripts/browser-lib.mjs';
import {serve} from '../../.github/scripts/serve.mjs';

const assets = fileURLToPath(new URL('../../assets/', import.meta.url));
const circuits = JSON.parse(await readFile(new URL('../../data/story_circuits.json', import.meta.url), 'utf8'));
const WIDTH = 1800, HEIGHT = 1200; // 3:2, the shape of a still's frame in a wide window

const {origin, close} = await serve(assets);
// software drawing, so the stills do not depend on the machine's graphics card
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport: {width: WIDTH, height: HEIGHT}, deviceScaleFactor: 1});
  await page.route(origin + '/still.html', route => route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Stills</title><canvas></canvas>'}));
  await page.goto(origin + '/still.html');
  const drawn = await page.evaluate(async ({circuits, width, height}) => {
    const [{createScene}, {picture: shot}] = await Promise.all([import('/js/story/scene.js'), import('/js/story/shot.js')]);
    const canvas = document.querySelector('canvas');
    const scene = createScene(canvas, {circuits});
    if (!scene) throw new Error('This browser has no WebGL 2');
    const files = {near: 'near.bin', atlas: 'atlas.bin', right: 'atlas-right.bin', wiring: 'wiring.bin', scan: 'scan.webp', side: 'side.webp', surfaces: 'surfaces.webp', circuits: 'circuits.webp', arrival: 'arrival.webp'};
    const urls = Object.fromEntries(Object.entries(files).map(([name, file]) => [name, `/media/story/${file}`]));
    for (const part of ['lead', 'near', 'atlas', 'wiring', 'circuits']) await scene.add(part, urls);
    // (as fine as on a phone, with three device pixels to one)
    const plain = {width: width / 3, height: height / 3, wide: 1.08 * height / 3, ratio: 3, detail: 1, shift: [0, 0], top: 0, foot: 0};
    const picture = (q, {beside, ...change} = {}, type = 'image/jpeg') => {
      // (twice: what has been loaded comes up with time; at 5 pi the camera's sway is over its middle)
      for (const time of q ? [0, 5 * Math.PI] : [0]) scene.draw({...shot(q, q, time, {beside}), ...plain, ...change});
      return canvas.toDataURL(type, q ? .9 : .82);
    };
    // The circuits' names are placed on their still (.story-legend in assets/css/story.css): their view 1.3 times as large as the frame, its
    // middle in the middle.
    const named = {across: 1.08 * 2 * 92.35 / 1.3, pulse: 0};
    // (the connectome as it makes way for what passes the site, all of which is there already)
    const {site, side} = shot(4.5, 4.5, 0), making = {across: 200, centre: [0, -10, 8], half: {gone: .47}, site: {...site, trace: 1, gone: 0}, side: {...side, to: 62}};
    return {
      'story/start.webp': picture(0, {width: 590, height: 800, wide: 590, ratio: 2}, 'image/webp'),
      // (for a window 1 high: 1.9 wide and 1.4 high, its middle in the picture's, which is 0.9 wide: `broad` in journey.js)
      'story/start-wide.webp': picture(0, {beside: true, width: 1710, height: 1260, wide: 810, ratio: 1.25}, 'image/webp'),
      'story/still-focus.jpg': picture(3, {across: 156, centre: [0, -13, 9]}), 'story/still-connectome.jpg': picture(4.5, making),
      'story/still-circuits.jpg': picture(5, named),
      ...Object.fromEntries(circuits.groups.map((_, k) => [`story-symptom-${k}.jpg`, picture(5, {...named, circuits: shot(5, 5, 0).circuits.map((one, i) => ({...one, light: i === k ? one.light : 0}))})])),
    };
  }, {circuits, width: WIDTH, height: HEIGHT});
  for (const [name, data] of Object.entries(drawn)) {
    await writeFile(`${assets}media/${name}`, Buffer.from(data.split(',')[1], 'base64'));
    console.log(name);
  }
} finally {
  await browser.close();
  await close();
}
