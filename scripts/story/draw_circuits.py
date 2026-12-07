#!/usr/bin/env python3
"""Draw the four symptom circuits of the Home story as flat pictures (assets/media/story-circuits.png,
data/story_circuits.json).

    python3 scripts/story/draw_circuits.py ".../DBS Symptom Network Mapping Atlas (Rajamani 2023)"

THE ATLAS ITSELF MUST NOT BE PUBLISHED: no streamline, no coordinate of it may be in this repository or on
the site. So the page never gets the tracts. It gets one picture of each, taken here from ONE fixed point of
view (VIEW), and lays those pictures over the connectome that it draws itself. From a single view the tracts
cannot be rebuilt in space. This script reads the atlas where it is installed and writes pictures only; do
not add an output that holds points, and do not render more views of it for the site.

What is drawn: the tracts of four symptoms from the atlas's `midline` folder (SYMPTOMS), every streamline, as
soft lines of light that add up, seen through the camera of assets/js/story/gl.js. The page holds its camera
at VIEW for as long as the circuits are on show: it takes VIEW from the JSON file written here, so the two
cannot disagree. A streamline grows from its point nearest to a subthalamic nucleus (ORIGINS), as the
streamlines that the page draws itself do.

The picture: a sheet of 2 x 2 tiles, one per symptom, without colour (the page tints each with the atlas's
own colour, `fibcolor`, which the JSON file carries). In a tile
    red    how much light the tract's lines add up to there (1 - exp(-light))
    green  when the first of those lines arrives as the tract grows (0 at once, 1 last)
    blue   when the last of them has arrived
so the page can let a tract grow out of the nucleus without having its lines.
Needs numpy, scipy and Pillow.
"""
import json
import math
import pathlib
import sys

import numpy as np
import scipy.io
from PIL import Image
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "media" / "story-circuits.png"
META = ROOT / "data" / "story_circuits.json"

SYMPTOMS = [
    ("Tremor", "Motor_Mixed-Postop-Tremor-perc_improvements_thresholded2.mat"),
    ("Bradykinesia", "Motor_Mixed-Postop-Bradykinesia-perc_improvements.mat"),
    ("Rigidity", "Motor_Mixed-Postop-Rigidity-perc_improvements.mat"),
    ("Axial symptoms", "Motor_Mixed-Postop-Axial-perc_improvements.mat"),
]
# The one point of view. Angles in degrees (azimuth 180: from the front, 90: from the right side); distance
# and target in MNI millimetres; fov: the camera's vertical angle of view, as in gl.js.
VIEW = dict(azimuth=66.0, elevation=10.0, distance=400.0, target=[0.0, -10.0, 16.0], fov=26.0)
ORIGINS = np.array([[11.9, -13.6, -7.4], [-11.9, -13.6, -7.4]])  # the subthalamic nuclei (FOCUS atlas)
TILE = 1024        # px: the sheet is 2 x 2 tiles (2048 px is the largest picture every WebGL 2 device takes)
EDGE = 12          # px of every tile's edge that stay empty, so tiles do not bleed into each other
FINE = 3           # the lines are drawn this many times finer and then reduced
WIDTH = 2.3        # px: a line's width at half its light
LIGHT = 0.42       # a line's light at its middle, before the distance dims it
FAR = 0.3          # light left at the far end of the brain (from 70 mm before the target to 80 mm behind it)
SPREAD = 0.35      # how much of the growing is the wait of streamlines that start far from a nucleus
REACH = 30.0       # mm from a nucleus at which that wait is longest
SOFT = 0.08        # the soft tip of a growing line, as in gl.js
SEED = 20261207


def camera():
    az, el = math.radians(VIEW["azimuth"]), math.radians(VIEW["elevation"])
    target = np.array(VIEW["target"])
    eye = target + VIEW["distance"] * np.array([math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)])
    z = (eye - target) / np.linalg.norm(eye - target)
    x = np.cross([0.0, 0.0, 1.0], z)
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    f = 1.0 / math.tan(math.radians(VIEW["fov"]) / 2)

    def project(points):
        """for each point: across and up (1: the edge of a square window), and its distance from the camera"""
        rel = points - eye
        depth = -(rel @ z)
        return np.stack([rel @ x / depth * f, rel @ y / depth * f, depth], axis=1)

    return project


def growth(line):
    """for each point of a streamline: when it appears as the tract grows, from 0 to 1"""
    arc = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    away = np.linalg.norm(line[:, None, :] - ORIGINS[None], axis=2).min(axis=1)
    nearest = int(away.argmin())
    span = max(arc[nearest], arc[-1] - arc[nearest], 1e-3)
    along = np.abs(arc - arc[nearest]) / span
    wait = round(min(away[nearest] / REACH, 1.0) * 255) / 255
    return along * (1 - SPREAD) / (1 + SOFT) + wait * SPREAD


def main(atlas):
    source = pathlib.Path(atlas) / "midline"
    project = camera()
    rng = np.random.default_rng(SEED)
    tracts = []
    for label, filename in SYMPTOMS:
        mat = scipy.io.loadmat(source / filename)
        lines = []
        for side in range(mat["fibcell"].shape[1]):
            cell = mat["fibcell"][0, side]
            lines += [cell[i, 0].astype(np.float64) for i in range(cell.shape[0])]
        colour = [round(float(c), 4) for c in np.asarray(mat["fibcolor"], float)[0]]
        tracts.append((label, colour, lines))
        print(f"  {label}: {len(lines)} streamlines")

    # the part of the view that the four tracts fill, the same square for all
    seen = np.concatenate([project(line)[:, :2] for _, _, lines in tracts for line in lines])
    low, high = seen.min(axis=0), seen.max(axis=0)
    side = (high - low).max() * TILE / (TILE - 2 * EDGE - 8)
    mid = (low + high) / 2
    rect = [mid[0] - side / 2, mid[1] - side / 2, mid[0] + side / 2, mid[1] + side / 2]
    size = TILE * FINE
    scale = size / side
    sigma = WIDTH * FINE / 2.355
    near, far = VIEW["distance"] - 70.0, VIEW["distance"] + 80.0

    sheet = np.zeros((2 * TILE, 2 * TILE, 3), np.uint8)
    groups = []
    for n, (label, colour, lines) in enumerate(tracts):
        light = np.zeros(size * size)
        first = np.ones(size * size)
        last = np.zeros(size * size)
        for line in lines:
            p = project(line)
            when = growth(line)
            px = (p[:, 0] - rect[0]) * scale
            py = (rect[3] - p[:, 1]) * scale  # rows run down
            fog = 1.0 + (FAR - 1.0) * np.clip((p[:, 2] - near) / (far - near), 0.0, 1.0)
            own = LIGHT * (0.6 + 0.4 * rng.integers(0, 256) / 255)  # no two streamlines are equally bright
            length = np.hypot(np.diff(px), np.diff(py))
            steps = np.maximum(1, np.ceil(length / 0.6).astype(int))
            # points along every segment, evenly spaced
            seg = np.repeat(np.arange(len(length)), steps)
            k = (np.arange(len(seg)) - np.repeat(np.cumsum(steps) - steps, steps) + 0.5) / steps[seg]
            x = px[seg] + (px[seg + 1] - px[seg]) * k
            y = py[seg] + (py[seg + 1] - py[seg]) * k
            w = own * (fog[seg] + (fog[seg + 1] - fog[seg]) * k) * (length[seg] / steps[seg])
            t = when[seg] + (when[seg + 1] - when[seg]) * k
            x0, y0 = np.floor(x - 0.5).astype(int), np.floor(y - 0.5).astype(int)
            fx, fy = x - 0.5 - x0, y - 0.5 - y0
            for dx, dy, share in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                at = (y0 + dy) * size + (x0 + dx)
                light += np.bincount(at, weights=w * share, minlength=size * size)
            at = np.clip(y.astype(int), 0, size - 1) * size + np.clip(x.astype(int), 0, size - 1)
            np.minimum.at(first, at, t)
            np.maximum.at(last, at, t)
        light = ndimage.gaussian_filter(light.reshape(size, size), sigma) * sigma * math.sqrt(2 * math.pi)
        # the times reach as far as the soft edge of a line does
        reach = 2 * int(math.ceil(2 * sigma)) + 1
        first = ndimage.minimum_filter(first.reshape(size, size), size=reach)
        last = ndimage.maximum_filter(last.reshape(size, size), size=reach)
        blocks = lambda a: a.reshape(TILE, FINE, TILE, FINE)
        tile = np.stack([1 - np.exp(-blocks(light).mean(axis=(1, 3))), blocks(first).min(axis=(1, 3)), blocks(last).max(axis=(1, 3))], axis=2)
        assert not tile[:EDGE // 2, :, 0].any() and not tile[-EDGE // 2:, :, 0].any() and not tile[:, :EDGE // 2, 0].any() and not tile[:, -EDGE // 2:, 0].any()
        row, column = divmod(n, 2)
        sheet[row * TILE:(row + 1) * TILE, column * TILE:(column + 1) * TILE] = np.rint(np.clip(tile, 0, 1) * 255)
        # the tile's place in the sheet: left, top, width, height, as shares of the sheet
        groups.append(dict(name=label, color=colour, tile=[column / 2, row / 2, 0.5, 0.5]))
        print(f"  {label}: brightest {blocks(light).mean(axis=(1, 3)).max():.2f}")

    Image.fromarray(sheet).save(OUT, optimize=True)
    META.write_text(json.dumps(dict(
        note="Written by scripts/story/draw_circuits.py; do not edit. `view` is the camera the pictures in `image` were taken with, `rect` the part of that view a tile shows (left, bottom, right, top; 1 is the edge of a square window).",
        source="DBS Symptom Network Mapping Atlas (Rajamani 2023), Lead-DBS atlas",
        image="media/story-circuits.png", view=VIEW, rect=[round(float(v), 5) for v in rect], groups=groups), indent=2) + "\n")
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB, {2 * TILE} px; {META.name}")

    if len(sys.argv) > 2:  # to look at the result: draw_circuits.py <atlas> preview.png
        tiles = sheet.astype(np.float64) / 255
        total = np.zeros((TILE, TILE, 3))
        for n, (_, colour, _) in enumerate(tracts):
            row, column = divmod(n, 2)
            tile = tiles[row * TILE:(row + 1) * TILE, column * TILE:(column + 1) * TILE]
            total += -np.log(1 - np.minimum(tile[..., :1], 0.996)) * np.array(colour)
        peak = total.max(axis=2, keepdims=True)
        mapped = np.where(peak > 0, total * (1 - np.exp(-peak)) / np.maximum(peak, 1e-9), 0)
        Image.fromarray(np.rint(np.clip(mapped, 0, 1) * 255).astype(np.uint8)).save(sys.argv[2])


if __name__ == "__main__":
    main(sys.argv[1])
