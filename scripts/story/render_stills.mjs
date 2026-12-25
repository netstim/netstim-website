// Render the stills of the Home story's three live pictures: assets/media/story-{focus,connectome,circuits}-still.jpg
// (what a reader sees of them without scripts, under reduced motion, and where WebGL 2 is missing).
//
//     node scripts/story/render_stills.mjs
//     node scripts/story/render_stills.mjs --phone
//
// The first writes the desktop's, which assets/js/story/gl.js draws; it opens a browser without a window (Playwright: `npm
// install`, as for the checks in .github/scripts), draws each picture once at the point of the story named in STILLS, and
// saves the canvas. The second writes the phone's, drawn by the same scripts as its scene (scene.js, shot.js):
// assets/media/story/start.webp, its first picture, from which the live one takes over; still-*.jpg; and one picture for each
// symptom, which a tap on its name shows. Run them again whenever the data (build_story_data.py, draw_circuits.py,
// pack_scene.py) or the drawing changes.
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../.github/scripts/browser-lib.mjs';
import {serve} from '../../.github/scripts/serve.mjs';

const assets = fileURLToPath(new URL('../../assets/', import.meta.url));
const circuits = JSON.parse(await readFile(new URL('../../data/story_circuits.json', import.meta.url), 'utf8'));
const phone = process.argv.includes('--phone');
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
  await page.addStyleTag({content: 'html, body { margin: 0; background: #000; } canvas { display: block; width: 100vw; }'});
  if (phone) {
    const drawn = await page.evaluate(async ({circuits, width, height}) => {
      const [{createScene}, {picture: shot}] = await Promise.all([import('/js/story/scene.js'), import('/js/story/shot.js')]);
      const canvas = document.querySelector('canvas');
      const scene = createScene(canvas, {circuits});
      if (!scene) throw new Error('This browser has no WebGL 2');
      const files = {near: 'near.bin', atlas: 'atlas.bin', wiring: 'wiring.bin', scan: 'scan.webp', side: 'side.webp', surfaces: 'surfaces.webp', circuits: 'circuits.webp', arrival: 'arrival.webp'};
      const urls = Object.fromEntries(Object.entries(files).map(([name, file]) => [name, `/media/story/${file}`]));
      for (const part of ['lead', 'near', 'atlas', 'wiring', 'circuits']) await scene.add(part, urls);
      // (as fine as on a phone, with three device pixels to one)
      const plain = {width: width / 3, height: height / 3, wide: 1.08 * height / 3, ratio: 3, detail: 1, shift: [0, 0], top: 0, foot: 0};
      const picture = (q, change = {}, type = 'image/jpeg') => {
        // (twice: what has been loaded comes up with time; at 5 pi the camera's sway is over its middle)
        for (const time of q ? [0, 5 * Math.PI] : [0]) scene.draw({...shot(q, q, time), ...plain, ...change});
        return canvas.toDataURL(type, q ? .9 : .82);
      };
      // The circuits' names are placed on their still (.story-legend in assets/css/story.css): their view 1.3 times as large as the
      // frame, its middle in the middle.
      const named = {across: 1.08 * 2 * 92.35 / 1.3, pulse: 0};
      // (the connectome as it makes way for what passes the site, all of which is there already)
      const {site} = shot(4.5, 4.5, 0), making = {across: 200, centre: [0, -10, 8], half: {gone: .47}, site: {...site, trace: 1, gone: 0}};
      return {
        'story/start.webp': picture(0, {width: 590, height: 800, wide: 590, ratio: 2}, 'image/webp'),
        'story/still-focus.jpg': picture(3.02, {across: 152}), 'story/still-connectome.jpg': picture(4.5, making),
        'story/still-circuits.jpg': picture(5, named),
        ...Object.fromEntries(circuits.groups.map((_, k) => [`story-symptom-${k}.jpg`, picture(5, {...named, circuits: shot(5, 5, 0).circuits.map((one, i) => ({...one, light: i === k ? one.light : 0}))})])),
      };
    }, {circuits, width: WIDTH, height: HEIGHT});
    for (const [name, data] of Object.entries(drawn)) {
      await writeFile(`${assets}media/${name}`, Buffer.from(data.split(',')[1], 'base64'));
      console.log(name);
    }
  } else await page.evaluate(async circuits => {
    const {createBrain} = await import('/js/story/gl.js');
    const urls = {focus: '/media/story-focus.bin', circuits: '/' + circuits.image, connectome: ['/media/story-connectome-a.bin', '/media/story-connectome-b.bin']};
    const brain = createBrain(document.querySelector('canvas'), urls, {dense: true, circuits});
    if (!brain) throw new Error('This browser has no WebGL 2');
    await brain.load(true);
    window.brain = brain;
  }, circuits);
  for (const [name, u, large] of phone ? [] : STILLS) {
    // the canvas is read in the task that drew it, before the browser clears it
    const data = await page.evaluate(([u, large]) => {
      window.brain.draw({u, wide: true, still: large});
      return document.querySelector('canvas').toDataURL('image/jpeg', 0.86);
    }, [u, large]);
    const file = `${assets}media/story-${name}-still.jpg`;
    await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
    console.log(`${file} (u = ${u})`);
  }
} finally {
  await browser.close();
  await close();
}
