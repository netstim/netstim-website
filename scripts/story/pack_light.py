#!/usr/bin/env python3
"""Make the files of what is drawn as light in the live picture of the brain (assets/js/story/light.js): the FOCUS atlas's tracts and
some of its nuclei, both sides, and a connectome.

    python3 scripts/story/pack_light.py FOLDER          (numpy; FOLDER has what build_story_data.py writes)

Writes to assets/media/story/:

focus.bin            the tracts, and of the nuclei those that near.bin does not have (NUCLEI)
connectome.bin       16,000 streamlines of the connectome, for a phone and to begin with
connectome-more.bin  44,000 others, for a wide window

They are like the other .bin files (pack_scene.py), the nuclei too, with the light of LAMP on them. Of the streamlines: `counts`
(uint8), how many points each has, `starts` (3 x int16) and `steps` (3 x int8 from point to point), in `lines` mm; and of the tracts
`kinds` (uint8), which of the `palette` is a streamline's colour (as the atlas has them: sRGB, 0 to 1).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

from build_story_data import simplify
from packing import in_order, octahedral, write

UNIT, LINES = .005, .06  # mm
NUCLEI = "VLa", "VLP", "VM", "Va", "DN"
LAMP = np.array([.52, .5, .69])  # (from the front, the side and above, about as in shot.js)


def read(path):
    raw = path.read_bytes()
    length = struct.unpack("<I", raw[:4])[0]
    head = json.loads(raw[4:4 + length])
    return head, lambda name, kind: np.frombuffer(raw, kind, head["blocks"][name][1] // np.dtype(kind).itemsize, 4 + length + head["blocks"][name][0])


def packed(lines, close):
    """no point more than `close` off; whole numbers; a step fits into a byte, and no streamline has more than 255 points"""
    counts, starts, steps, index = [], [], [], []
    for i, q in enumerate(lines):
        q = q[simplify(q.astype(float), close)]
        parts = [q[:1]]
        for a, b in zip(q[:-1], q[1:]):
            k = max(1, int(np.ceil(np.abs(b - a).max() / 127)))
            if (b != a).any():
                parts.append(np.round(a + np.arange(1, k + 1)[:, None] / k * (b - a)).astype(int))
        q = np.vstack(parts)
        for at in range(0, len(q) - 1, 254):
            piece = q[at:at + 255]
            counts.append(len(piece))
            starts.append(piece[0])
            steps.append(np.diff(piece, axis=0))
            index.append(i)
    print(f"  {len(counts)} streamlines, {sum(counts)} points")
    return {"counts": np.array(counts, "u1"), "starts": np.array(starts, "<i2"), "steps": np.concatenate(steps).astype("i1")}, index


def even(V, F, rounds=14):
    """a smoother surface that keeps its volume (Taubin)"""
    a, b = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]], F[:, [1, 0]], F[:, [2, 1]], F[:, [0, 2]]]).T
    many = np.maximum(1, np.bincount(a, minlength=len(V)))[:, None]
    for i in range(2 * rounds):
        V = V + (np.stack([np.bincount(a, V[b, k], len(V)) for k in range(3)], 1) / many - V) * (-.53 if i % 2 else .5)
    return V


def shadows(packs, unit, cell=1.6, thick=.012):
    """how much of the lamp's light, and of that from everywhere, gets to each point through all the other streamlines (four bits each)"""
    ends = np.cumsum(packs["counts"].astype(int))
    steps = np.split(packs["steps"].astype(int), np.cumsum(packs["counts"].astype(int) - 1)[:-1])
    P = np.vstack([np.vstack([a, a + np.cumsum(d, axis=0)]) for a, d in zip(packs["starts"].astype(int), steps)]) * unit
    low = P.min(0) - 4
    shape = np.ceil((P.max(0) + 4 - low) / cell).astype(int)
    long = np.append(np.linalg.norm(np.diff(P, axis=0), axis=1), 0)
    long[ends - 1] = 0
    many = np.minimum(40, np.ceil(long / cell)).astype(int)
    at = np.repeat(np.arange(len(P)), many)
    t = np.concatenate([np.arange(k) / k for k in many if k]) if many.sum() else np.zeros(0)
    full = np.zeros(shape)
    Q = P[at] + t[:, None] * (P[np.minimum(at + 1, len(P) - 1)] - P[at])
    np.add.at(full, tuple(((Q - low) / cell).astype(int).T), (long[at] / np.maximum(1, many[at])))
    full = ndimage.gaussian_filter(full, .7)
    way = lambda d: sum(ndimage.map_coordinates(full, ((P + d * (k + 1) * 2 - low) / cell).T, order=1) for k in range(28)) * thick
    sun = np.exp(-way(LAMP / np.linalg.norm(LAMP)))
    room = np.mean([np.exp(-.6 * way(np.array(d) / np.linalg.norm(d))) for d in ((1, 0, .3), (-1, 0, .3), (0, 1, .3), (0, -1, .3), (0, 0, 1), (0, 0, -1))], axis=0)
    print(f"  light: {np.percentile(sun, (5, 50, 95)).round(2)}, {np.percentile(room, (5, 50, 95)).round(2)}")
    return (np.round(15 * sun).astype(int) * 16 + np.round(15 * room).astype(int)).astype("u1")


folder = Path(sys.argv[1])
head, block = read(folder / "story-focus.bin")
points = np.split(block("points", "<i2").reshape(-1, 3) * head["unit"], np.cumsum(block("counts", "<u2"))[:-1])
lines, index = packed([np.round(p / LINES).astype(int) for p in points], .14 / LINES)
lines["light"] = shadows(lines, LINES)
palette, kinds = np.unique(block("colours", "u1").reshape(-1, 3)[index], axis=0, return_inverse=True)
vertex = np.dtype([("p", "<i2", 3), ("n", "i1", 2), ("c", "u1", 3), ("rest", "u1")])
V, F = block("vertices", "<i2").reshape(-1, 3) * head["unit"], block("indices", "<u2").astype(int)
meshes, vertices, indices, first = [], [], b"", 0
for mesh in head["meshes"]:
    if mesh["name"] not in NUCLEI:
        continue
    (at, many), (from_, length) = mesh["vertices"], mesh["indices"]
    f, v = F[from_:from_ + length].reshape(-1, 3), V[at:at + many]
    v, same = np.unique(v, axis=0, return_inverse=True)
    f = same.ravel()[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
    v = even(v, f)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (v[f[:, 0]] * face).sum() < 0:  # (all of them face outwards)
        f, face = f[:, ::-1], -face
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], face)
    long = np.linalg.norm(n, axis=1)[:, None]
    n = np.where(long > 1e-9, n / np.maximum(long, 1e-9), v / np.linalg.norm(v, axis=1)[:, None])  # (a few lie in a fold)
    lit = .16 + .62 * np.clip(n @ LAMP * .75 + .25, 0, 1) ** 1.3 + .14 * np.clip(n[:, 2] * .5 + .5, 0, 1)
    order, code = in_order(f)
    a = np.zeros(len(order), vertex)
    a["p"], a["n"] = np.round(v[order] / UNIT), octahedral(n[order])
    a["c"] = np.round(np.clip(np.array(mesh["color"]) ** 1.25 * lit[order, None], 0, 1) * 255)
    side = "left" if v[:, 0].mean() < 0 else "right"
    meshes.append({"name": f"{mesh['name']}_{side}", "vertices": [first, len(a)], "indices": [len(indices), len(code)]})
    vertices.append(a)
    indices += code
    first += len(a)
write("focus.bin", {"unit": UNIT, "lines": LINES, "source": head["source"], "meshes": meshes, "palette": (palette / 255).round(3).tolist()},
      {k: v.tobytes() for k, v in lines.items()} | {"kinds": kinds.astype("u1").tobytes(), "vertices": np.concatenate(vertices).tobytes(), "indices": indices})
for name, source in ("connectome.bin", "story-connectome-a.bin"), ("connectome-more.bin", "story-connectome-b.bin"):
    head, block = read(folder / source)
    counts, steps, starts = block("counts", "<u2"), block("steps", "i1").reshape(-1, 3).astype(int), block("starts", "<i2").reshape(-1, 3).astype(int)
    pieces = np.split(steps, np.cumsum(counts.astype(int) - 1)[:-1])
    lines, _ = packed([np.vstack([a, a + np.cumsum(s, axis=0)]) for a, s in zip(starts, pieces)], .45 / head["unit"])
    write(name, {"lines": head["unit"], "source": head["source"]}, {k: v.tobytes() for k, v in lines.items()})
