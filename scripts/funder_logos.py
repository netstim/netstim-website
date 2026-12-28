# /// script
# dependencies = ["potracer", "pillow", "numpy", "scipy"]
# ///
"""The funders' logos in one tone, as outlines: assets/media/funders/*.svg, for the rows on Home.

The logos come in every color and as small pictures. A row of them is only quiet in one full tone, and only sharp on a
phone as outlines. Nothing is redrawn: each file is the funder's own logo, traced. What is light inside a filled shape
(the nerve cell in the Schilling Foundation's seal) is cut out of it, and the shades of the Horten Health Foundation's
sign stay shades.

    uv run scripts/funder_logos.py
"""
import re
from pathlib import Path

import numpy as np
import potrace
from PIL import Image
from scipy.ndimage import gaussian_filter

MEDIA = Path(__file__).resolve().parent.parent / 'assets/media'
INK = '#2f3437'  # --ink in assets/css/base.css
WIDE = 2400  # the picture is enlarged to about this for the tracing, and is as wide in the file


def read(name):
    image = Image.open(MEDIA / name).convert('RGBA')
    left, top, right, bottom = image.getchannel('A').point(lambda a: 255 * (a > 40)).getbbox()
    pixels = np.asarray(image.crop((left - 2, top - 2, right + 2, bottom + 2))).astype(float) / 255
    return pixels[..., :3], pixels[..., 3]


def outline(ink, level=.46):
    """The path of what is inked (0 to 1), in the size of the file."""
    scale = WIDE / ink.shape[1]
    large = Image.fromarray((np.clip(ink, 0, 1) * 255).astype('uint8')).resize((WIDE, round(ink.shape[0] * scale)), Image.LANCZOS)
    solid = gaussian_filter(np.asarray(large).astype(float) / 255, .22 * scale) > level
    path, here = '', (0, 0)

    def go(command, *points):
        nonlocal path, here
        ends = [(round(p.x), round(p.y)) for p in points]
        path += command + ' '.join(f'{x - here[0]} {y - here[1]}' for x, y in ends).replace(' -', '-')
        here = ends[-1]

    for curve in potrace.Bitmap(~solid).trace(turdsize=60, alphamax=1.0, opttolerance=1.2):
        start = (round(curve.start_point.x), round(curve.start_point.y))
        path, here = path + f'M{start[0]} {start[1]}', start
        for part in curve.segments:
            if part.is_corner:
                go('l', part.c)
                go('l', part.end_point)
            else:
                go('c', part.c1, part.c2, part.end_point)
        path += 'z'
    return path


def write(name, shape, layers):
    paths = ''.join(f'<path{f" fill-opacity=\"{shade}\"" if shade < 1 else ""} d="{path}"/>' for shade, path in layers if path)
    (MEDIA / 'funders').mkdir(exist_ok=True)
    (MEDIA / f'funders/{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDE} {round(shape[0] * WIDE / shape[1])}" fill="{INK}" fill-rule="evenodd">{paths}</svg>\n')


for name, source in {'dfg': '57c49ab4b6d9-DFG_Logo.png', 'dystonia': 'faa4a95d93b4-Dystonia-Medical-Research-Foundation.png', 'bih': '95e381583581-logo_bihealth_en.png',
                     'stiftung-charite': '35c4f19ac7b0-stiftungcharite-1500x275.png', 'thiemann': 'c069f491051a-Logo-Thiemann-Stiftung-web.png', 'ffor': 'ffor-logo.png', 'jpnd': 'jpnd-logo.png'}.items():
    _, alpha = read(source)
    write(name, alpha.shape, [(1, outline(alpha))])

# The seal: the nerve cell, which is coral, is cut out of the disc
color, alpha = read('schilling-stiftung-logo.png')
y, x = np.indices(alpha.shape)
disc = np.hypot(y - alpha.shape[0] / 2, x - alpha.shape[1] / 2) < .425 * alpha.shape[1]
coral = np.clip((color[..., 0] - .1) / .8, 0, 1)
write('schilling', alpha.shape, [(1, outline(np.where(disc, alpha * (1 - coral), alpha)))])

# The sign: its sides are dark, middle and light. The name is black.
color, alpha = read('horten-health-foundation-logo.png')
dark = alpha * (1 - color.mean(axis=2))
side = alpha.shape[0] + 4
sign, rest = dark.copy(), dark.copy()
sign[:, side:], rest[:, :side] = 0, 0
blue = (color[..., 2] - color[..., 0] > .2) * alpha
layers = [(1, outline(np.clip(rest * 1.15, 0, 1))), (1, outline(np.where(np.indices(blue.shape)[1] < side, blue, 0)))]
gray = np.where(blue > .3, 0, sign)
layers += [(.55, outline((gray > .36).astype(float))), (.24, outline(((gray > .09) & (gray <= .36)).astype(float)))]
write('horten', alpha.shape, layers)

# The institute's own file is outlines already: only its colors go
nimh = (MEDIA / 'nimh-logo.svg').read_text()
nimh = re.sub(r'<defs>.*?</defs>', '', nimh, flags=re.S)
(MEDIA / 'funders/nimh.svg').write_text(re.sub(r'<svg [^>]*?viewBox', f'<svg xmlns="http://www.w3.org/2000/svg" fill="{INK}" viewBox', re.sub(r' class="[^"]*"', '', nimh)))
