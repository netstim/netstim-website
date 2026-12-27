#!/usr/bin/env python3
"""Make the files of the live picture of the brain (assets/js/story/scene.js) from what blender_light.py and light_strands.py
worked out.

    python3 scripts/story/pack_scene.py WORK          (numpy, scipy, Pillow)

Writes to assets/media/story/:

near.bin      the nuclei around the target, both sides, as they stand on the MRI
half.bin      the left half of a normative connectome (light_strands.py: `half`), with the light that gets to it
site.bin      the streamlines of a normative connectome that pass the electrode's active contact (light_strands.py)
scan.webp     the MRI's axial plane in the light of the scene
surfaces.webp four balls in a row, of the electrode's materials and the stimulated volume; each is asked for the way a surface faces
circuits.webp the symptom circuits' pictures (draw_circuits.py): how bright each line is against those around it
arrival.webp  half as fine: when a trace from the nucleus gets there (black: at once), as draw_circuits.py wrote it down, some lines a
              little sooner than those beside them, so that one sees lines being traced and not a picture being uncovered

The .bin files are like the other ones here: a uint32 with the length of a JSON header, the header, then the blocks that it
names ([offset, bytes]). `vertices`, 12 bytes each: x, y, z (int16, `unit` mm), the normal (octahedral, 2 x int8), the colour (3 x
uint8). `indices`: how far back a corner is from the next new one, a byte each (255: two bytes follow). Of streamlines: `counts`
(uint8), how many points each has; `starts` (3 x int16) and `steps` (3 x int8 from point to point), in `lines` mm;
and `light` (uint8 for each point), how much of the first lamp gets there and how much of the light from everywhere, four bits each.
(focus.bin, connectome.bin and connectome-more.bin: pack_light.py.)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from packing import in_order, octahedral, write

UNIT = .005
SCAN, BOX, TISSUE = -15.0, (-72.0, -108.0, 72.0, 74.0), .32  # as in blender_light.py
root = Path(__file__).resolve().parents[2]
media = root / "assets" / "media"
out = media / "story"


def picture(name, a, quality):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype("uint8")).save(out / name, quality=quality, method=6)
    print(f"{name}: {a.shape[1]} x {a.shape[0]}, {(out / name).stat().st_size / 1000:.0f} kB")


def surfaces(light, state, names):
    vertex = np.dtype([("p", "<i2", 3), ("n", "i1", 2), ("c", "u1", 3), ("rest", "u1")])
    meshes, vertices, indices, first = [], [], b"", 0
    for name in names:
        F = light[f"{state}|{name}:F"]
        order, code = in_order(F)
        a = np.zeros(len(order), vertex)
        a["p"], a["n"] = np.round(light[f"{state}|{name}:V"][order] / UNIT), octahedral(light[f"{state}|{name}:N"][order])
        a["c"] = np.round(np.clip(light[f"{state}|{name}:L"][order], 0, 1) * 255)
        meshes.append({"name": name, "vertices": [first, len(a)], "indices": [len(indices), len(code)]})
        vertices.append(a)
        indices += code
        first += len(a)
    print(f"  {len(meshes)} surfaces, {first} corners")
    return {"meshes": meshes}, {"vertices": np.concatenate(vertices).tobytes(), "indices": indices}


def streamlines(data, name, unit):
    counts, starts, steps, bright = [], [], [], []
    ends = np.cumsum(data[f"{name}:counts"])[:-1]
    for line, lit in zip(np.split(data[f"{name}:points"].astype("f8"), ends), np.split(np.stack([data[f"{name}:sun"], data[f"{name}:room"]], 1), ends)):
        q = np.round(line / unit).astype(int)
        # (a step fits into a byte)
        parts, shine = [q[:1]], [lit[:1]]
        for a, b, m, n in zip(q[:-1], q[1:], lit[:-1], lit[1:]):
            k = max(1, int(np.ceil(np.abs(b - a).max() / 127)))
            t = np.arange(1, k + 1)[:, None] / k
            parts.append(np.round(a + t * (b - a)).astype(int))
            shine.append(m + t * (n - m))
        shine = np.round(15 * np.vstack(shine)).astype(int)
        bright.append(shine[:, 0] * 16 + shine[:, 1])
        q = np.vstack(parts)
        assert len(q) < 256
        counts.append(len(q))
        starts.append(q[0])
        steps.append(np.diff(q, axis=0))
    print(f"  {name}: {len(counts)} streamlines, {sum(counts)} points")
    return {"counts": np.array(counts, "u1").tobytes(), "starts": np.array(starts, "<i2").tobytes(), "steps": np.concatenate(steps).astype("i1").tobytes(),
            "light": np.concatenate(bright).astype("u1").tobytes()}


def crisp(L):
    """the lines of a symptom's picture, whose light adds up in it, each against what is around it, so that they can be told apart"""
    L = np.minimum(L, 4.2)
    around = ndimage.gaussian_filter(L, 4.5)
    line = np.clip((L - .55 * around) / (.6 * around + .16), 0, 1.35)
    side = np.clip(ndimage.gaussian_filter(L, 1.1, order=(0, 1)) / (around + .25), -.5, .7)
    return np.clip((1 - np.exp(-1.6 * L)) * (.34 + .6 * line) * (1 + .8 * side), 0, 1.2) / 1.2


def arrival(first, lines):
    """when a trace gets to each place of a symptom's picture (0 to 1): `first`, and by up to SPREAD of it sooner or later, alike all along a
    line. That is noise smeared along the lines, each way as far as LONG px"""
    there = lines > .02
    gy, gx = (ndimage.gaussian_filter(lines, 1.2, order=o) for o in ((1, 0), (0, 1)))
    xx, yy, xy = (ndimage.gaussian_filter(a, 3) for a in (gx * gx, gy * gy, gx * gy))
    across = .5 * np.arctan2(2 * xy, xx - yy)  # (the way in which it changes most; the lines run square to it)
    u, v = -np.sin(across), np.cos(across)
    noise = ndimage.gaussian_filter(np.random.default_rng(4).normal(size=lines.shape), 3.4)  # (as wide as a line)
    y0, x0 = np.mgrid[:lines.shape[0], :lines.shape[1]].astype("f8")
    total = noise.copy()
    for sign in (1, -1):
        y, x, du, dv = y0.copy(), x0.copy(), sign * u, sign * v
        for _ in range(LONG // 2):
            y, x = y + 2 * dv, x + 2 * du
            i, j = np.clip(y.round().astype(int), 0, len(u) - 1), np.clip(x.round().astype(int), 0, len(u) - 1)
            turned = np.where(u[i, j] * du + v[i, j] * dv < 0, -1, 1)
            du, dv = u[i, j] * turned, v[i, j] * turned
            total += noise[i, j]
    rank = np.empty(there.sum())
    rank[total[there].argsort()] = np.linspace(0, 1, len(rank))
    when = np.zeros_like(lines)
    when[there] = first[there] / np.percentile(first[there], 99.5) * (1 - SPREAD) + rank * SPREAD
    # (beside a line it is as in it)
    i, j = ndimage.distance_transform_edt(~there, return_distances=False, return_indices=True)
    return np.clip(ndimage.gaussian_filter(when[i, j], 1.8), 0, 1)


SPREAD, LONG = .24, 90
work = Path(sys.argv[1])
out.mkdir(exist_ok=True)
light, lit = np.load(work / "light.npz"), np.load(work / "strands.npz")
names, near = [str(n) for n in light["names"]], int(light["near"])

head, blocks = surfaces(light, "A", names[:near])
write("near.bin", {"unit": UNIT, "scan": {"z": SCAN, "box": BOX}} | head, blocks)
for name in ("half", "site"):
    write(f"{name}.bin", {"lines": .1, "source": "dTOR-985 connectome (Elias et al., 2024), CC0"}, streamlines(lit, name, .1))

# the MRI's plane as the scene's light and the view transform leave it, gray (its light is 2% bluer than it is red)
shown = lambda x: np.interp(np.log2(np.maximum(x, 2 ** -12)), np.log2(light["ramp"]), light["seen"])
scan = np.asarray(Image.open(work / "scan.png")).astype("f4") / 255
fall = light["scanA"][::-1].mean(-1)
picture("scan.webp", np.dstack([shown(scan * TISSUE * ndimage.zoom(fall, np.array(scan.shape) / fall.shape, order=1))] * 3), 80)

balls = []
for kind in ("contact", "insulation", "stripe", "body"):
    a = np.asarray(Image.open(work / f"ball-{kind}.png").convert("RGBA").resize((160, 160), Image.LANCZOS)).astype("f4") / 255
    # (the colour of its edge goes on around it)
    y, x = ndimage.distance_transform_edt(a[..., 3] < .98, return_distances=False, return_indices=True)
    balls.append(a[y, x, :3])
picture("surfaces.webp", np.hstack(balls), 92)

sheet = np.asarray(Image.open(media / "story-circuits.png").convert("RGB")).astype(float) / 255
size = sheet.shape[0] // 2
tiles = [sheet[y:y + size, x:x + size] for y in (0, size) for x in (0, size)]
light_in = [-np.log(1 - np.minimum(tile[..., 0], .996)) for tile in tiles]  # (as draw_circuits.py wrote it)
lines = [crisp(one) for one in light_in]
together = lambda four: np.dstack([np.block([four[:2], four[2:]])] * 3)
picture("circuits.webp", together(lines), 84)
picture("arrival.webp", together([arrival(tile[..., 1], one)[:size, :size].reshape(size // 2, 2, size // 2, 2).mean((1, 3)) for tile, one in zip(tiles, lines)]), 84)
