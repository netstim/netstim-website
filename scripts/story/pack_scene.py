#!/usr/bin/env python3
"""Make the files of the live picture of the brain (assets/js/story/scene.js) from what blender_light.py and light_strands.py
worked out.

    python3 scripts/story/pack_scene.py WORK WORK-right          (numpy, scipy, Pillow)

Writes to assets/media/story/:

near.bin      the nuclei around the target, both sides, as they stand on the MRI
atlas.bin     the FOCUS atlas around them, its left half: what can be seen of the thalamus and the striatum, and of the tracts
atlas-right.bin  its right half, as in a mirror (other_side.py)
wiring.bin    the connectome: `half`, `site` (see light_strands.py)
scan.webp     the MRI's axial plane in the light of the scene
side.webp     its sagittal one
surfaces.webp four balls in a row, of the electrode's materials and the stimulated volume; each is asked for the way a surface faces
circuits.webp the symptom circuits' pictures (draw_circuits.py): of each the lines of the left side (one_side.py), and
              how bright they are against those around them
arrival.webp  half as fine: when a trace from the nucleus gets there (black: at once), as draw_circuits.py wrote it down, some lines a
              little sooner than those beside them, so that one sees lines being traced and not a picture being uncovered

The .bin files are like the other ones here: a uint32 with the length of a JSON header, the header, then the blocks that it
names ([offset, bytes]). `vertices`, 12 bytes each: x, y, z (int16, `unit` mm), the normal (octahedral, 2 x int8), the colour (3 x
uint8). `indices`: how far back a corner is from the next new one, a byte each (255: two bytes follow). Of a set of strands:
`Counts` (uint8), how many points each has; `Kinds` (uint8), whether its first point is the strand's own end (1), its last one (2),
and four times which of the `palette` is its colour (as the atlas has them: sRGB, 0 to 1); `Starts` (3 x int16) and `Steps` (3 x int8
from point to point), in `unit` mm; `Light` (uint8 for each point), how much of the first lamp gets there and how much of the
light from everywhere, four bits each; and `When` (uint8 for each point), when a trace from the electrode's contact gets there: 255 is
a way of so many mm (`reach`).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from one_side import left_side

UNIT = .005
SCAN, BOX, TISSUE = -15.0, (-72.0, -108.0, 72.0, 74.0), .32  # as in blender_light.py
SIDE, SIDE_BOX = -4.0, (-110.0, -72.0, 78.0, 84.0)  # as in prepare_scene.py
root = Path(__file__).resolve().parents[2]
media = root / "assets" / "media"
out = media / "story"


def write(name, header, blocks):
    table, parts, at = {}, [], 0
    for key, data in blocks.items():
        data = bytes(data)
        table[key] = [at, len(data)]
        parts.append(data + b"\0" * (-len(data) % 4))
        at += len(parts[-1])
    head = json.dumps(header | {"blocks": table}, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    (out / name).write_bytes(struct.pack("<I", len(head)) + head + b"".join(parts))
    print(f"{name}: {(out / name).stat().st_size / 1000:.0f} kB")


def picture(name, a, quality):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype("uint8")).save(out / name, quality=quality, method=6)
    print(f"{name}: {a.shape[1]} x {a.shape[0]}, {(out / name).stat().st_size / 1000:.0f} kB")


def in_order(F):
    """the triangles so that each lies beside one before it, and the corners in the order in which they come up"""
    beside = {}
    for t, f in enumerate(F.tolist()):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            beside.setdefault((min(a, b), max(a, b)), []).append(t)
    done, order = np.zeros(len(F), bool), []
    for first in range(len(F)):
        queue = [first]
        while queue:
            t = queue.pop(0)
            if done[t]:
                continue
            done[t] = True
            order.append(t)
            f = F[t].tolist()
            for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
                queue += [u for u in beside[min(a, b), max(a, b)] if not done[u]]
    F, new = F[order], {}
    for i in F.ravel().tolist():
        new.setdefault(i, len(new))
    code, top = bytearray(), 0
    for i in F.ravel().tolist():
        back = top - new[i]
        code += bytes([back]) if back < 255 else b"\xff" + struct.pack("<H", back)
        top += back == 0
    return list(new), bytes(code)


def octahedral(N):
    n = N / np.abs(N).sum(1)[:, None]
    fold = (1 - np.abs(n[:, [1, 0]])) * np.where(n[:, :2] < 0, -1, 1)
    return np.round(np.where(n[:, 2:] < 0, fold, n[:, :2]) * 127).astype("i1")


def filled(L, F, rings=5):
    """the light on a surface without its small dark spots, where something touches it that is not shown: each is as light as what is
    around it"""
    a, b = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]], F[:, [1, 0]], F[:, [2, 1]], F[:, [0, 2]]]).T
    many = np.bincount(a, minlength=len(L))[:, None]
    out = L.copy()
    for reach in (np.maximum, np.minimum):
        for _ in range(rings):
            next_ = out.copy()
            reach.at(next_, a, out[b])
            out = next_
    for _ in range(3):
        out = (out + np.stack([np.bincount(a, out[b, i], len(L)) for i in range(3)], 1) / many) / 2
    return np.maximum(L, out)


def surfaces(light, state, names, seen=None):
    vertex = np.dtype([("p", "<i2", 3), ("n", "i1", 2), ("c", "u1", 3), ("rest", "u1")])
    meshes, vertices, indices, first = [], [], b"", 0
    for name in names:
        F = light[f"{state}|{name}:F"]
        F = F[seen[f"faces|{name}"]] if seen else F
        if not len(F):
            continue
        order, code = in_order(F)
        a = np.zeros(len(order), vertex)
        a["p"], a["n"] = np.round(light[f"{state}|{name}:V"][order] / UNIT), octahedral(light[f"{state}|{name}:N"][order])
        lit = light[f"{state}|{name}:L"]
        a["c"] = np.round(np.clip((filled(lit, light[f"{state}|{name}:F"]) if name.startswith("ST_") else lit)[order], 0, 1) * 255)
        meshes.append({"name": name, "vertices": [first, len(a)], "indices": [len(indices), len(code)]})
        vertices.append(a)
        indices += code
        first += len(a)
    print(f"  {len(meshes)} surfaces, {first} corners")
    return {"meshes": meshes}, {"vertices": np.concatenate(vertices).tobytes(), "indices": indices}


def strands(data, name, prefix, unit):
    P = np.split(data[f"{name}:points"].astype("f8"), np.cumsum(data[f"{name}:counts"])[:-1])
    reach = float(data[f"{name}:when"].max())
    light = np.split(np.stack([data[f"{name}:sun"], data[f"{name}:room"], data[f"{name}:when"] / reach], 1), np.cumsum(data[f"{name}:counts"])[:-1])
    counts, kinds, starts, steps, bright, when = [], [], [], [], [], []
    for line, lit, whole, kind in zip(P, light, data[f"{name}:whole"], data[f"{name}:kinds"]):
        q = np.round(line / unit).astype(int)
        # (a step fits into a byte)
        parts, shine = [q[:1]], [lit[:1]]
        for a, b, m, n in zip(q[:-1], q[1:], lit[:-1], lit[1:]):
            k = max(1, int(np.ceil(np.abs(b - a).max() / 127)))
            t = np.arange(1, k + 1)[:, None] / k
            parts.append(np.round(a + t * (b - a)).astype(int))
            shine.append(m + t * (n - m))
        q, lit = np.vstack(parts), np.round(np.vstack(shine) * (15, 15, 255)).astype(int)
        assert len(q) < 256
        counts.append(len(q))
        kinds.append(whole + 4 * kind)
        starts.append(q[0])
        steps.append(np.diff(q, axis=0))
        bright.append(lit[:, 0] * 16 + lit[:, 1])
        when.append(lit[:, 2])
    print(f"  {name}: {len(P)} strands, {sum(counts)} points")
    return {f"{prefix}Reach": round(reach, 1)}, {f"{prefix}Counts": np.array(counts, "u1").tobytes(), f"{prefix}Kinds": np.array(kinds, "u1").tobytes(), f"{prefix}Starts": np.array(starts, "<i2").tobytes(),
            f"{prefix}Steps": np.concatenate(steps).astype("i1").tobytes(), f"{prefix}Light": np.concatenate(bright).astype("u1").tobytes(),
            f"{prefix}When": np.concatenate(when).astype("u1").tobytes()}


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
work, right = map(Path, sys.argv[1:3])
out.mkdir(exist_ok=True)
light, lit = np.load(work / "light.npz"), np.load(work / "strands.npz")
names, near = [str(n) for n in light["names"]], int(light["near"])

head, blocks = surfaces(light, "A", names[:near])
write("near.bin", {"unit": UNIT, "scan": {"z": SCAN, "box": BOX}} | head, blocks)
for file, light_, lit_ in (("atlas.bin", light, lit), ("atlas-right.bin", np.load(right / "light.npz"), np.load(right / "strands.npz"))):
    head, blocks = surfaces(light_, "C", [n for n in names[near:] if f"C|{n}:V" in light_], lit_)
    more, lines = strands(lit_, "tracts", "tract", .05)
    write(file, {"unit": UNIT, "source": "FOCUS atlas (Friedrich et al., 2026), web export", "strands": .05, "palette": lit_["palette"].round(3).tolist()} | head | more, blocks | lines)
(more, half), (extra, site) = (strands(lit, name, name, .1) for name in ("half", "site"))
write("wiring.bin", {"strands": .1, "source": "dTOR-985 connectome (Elias et al., 2024), CC0", "side": {"x": SIDE, "box": SIDE_BOX}} | more | extra, half | site)

# the MRI's plane as the scene's light and the view transform leave it, gray (its light is 2% bluer than it is red)
shown = lambda x: np.interp(np.log2(np.maximum(x, 2 ** -12)), np.log2(light["ramp"]), light["seen"])
scan = np.asarray(Image.open(work / "scan.png")).astype("f4") / 255
fall = light["scanA"][::-1].mean(-1)
picture("scan.webp", np.dstack([shown(scan * TISSUE * ndimage.zoom(fall, np.array(scan.shape) / fall.shape, order=1))] * 3), 80)
# (the sagittal plane as bright as that one is where the lamps meet it; darker in its shadows, and towards the spinal cord)
side = np.asarray(Image.open(work / "side.png")).astype("f4") / 255
down = np.linspace(SIDE_BOX[3], SIDE_BOX[1], side.shape[0])[:, None]
picture("side.webp", np.dstack([shown(side ** 1.25 * TISSUE * np.percentile(fall, 97)) * np.clip((down + 70) / 26, 0, 1)] * 3), 78)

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
left = [left_side(tile[..., 0], n) for n, tile in enumerate(tiles)]
together = lambda four: np.dstack([np.block([four[:2], four[2:]])] * 3)
picture("circuits.webp", together([crisp(lines) for lines in left]), 84)
picture("arrival.webp", together([arrival(tile[..., 1], lines)[:size, :size].reshape(size // 2, 2, size // 2, 2).mean((1, 3)) for tile, lines in zip(tiles, left)]), 84)
