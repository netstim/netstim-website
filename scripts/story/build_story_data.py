#!/usr/bin/env python3
"""Take from the FOCUS atlas and from a connectome what the Home story draws as light (assets/js/story/light.js).

Nothing here runs in the site build: run it by hand when a source changes, then pack_light.py, which makes the
site's files from what this one writes. It needs numpy, scipy and h5py.

    python3 scripts/story/build_story_data.py connectome --out FOLDER --source ".../MGH Single Subject 760um (Wang 2021)/data.mat"
    python3 scripts/story/build_story_data.py focus      --out FOLDER --focus ".../focusatlas_website/public/atlas"

What each one writes, and what is done to the data:

connectome  story-connectome-a.bin (every window) and story-connectome-b.bin (added from 900px).
            A random sample of the 5,000,000 streamlines of the Lead-DBS connectome "MGH Single Subject
            760um (Wang 2021)", drawn without replacement with a fixed seed; streamlines shorter than
            MIN_LENGTH are left out, longer ones are a little likelier to be drawn (see `sample`).
            Each streamline keeps a subset of its own points, so that the drawn line is never more than
            CONNECTOME_TOLERANCE from the original; coordinates are rounded to CONNECTOME_UNIT.
focus       story-focus.bin: from the FOCUS atlas's web export (focusatlas_website/public/atlas): the
            surfaces named in FOCUS_SURFACES, both sides, and the first FOCUS_PER_TRACT streamlines of
            every tract, in the atlas's own colours.

All coordinates stay in MNI152NLin2009bAsym millimetres (x right, y anterior, z superior).

The symptom circuits are NOT built here, and must not be: that atlas (Rajamani 2023) is not to be published,
so no file with its streamlines may be written for the site. The page shows pictures of them instead, which
scripts/story/draw_circuits.py makes; read its head before changing anything about them.

File format: a uint32 with the length of a JSON header, the header (UTF-8, padded with spaces to a
multiple of four bytes), then the blocks the header names as [offset from the end of the header, bytes].
"""
import argparse
import json
import pathlib
import sys

import numpy as np


SEED = 20261207
MIN_LENGTH = 18.0             # mm
CONNECTOME_BASE = 16000       # streamlines in file a
CONNECTOME_MORE = 44000       # streamlines in file b
CONNECTOME_TOLERANCE = 0.35   # mm
CONNECTOME_UNIT = 0.2         # mm
FINE_TOLERANCE = 0.08         # mm, FOCUS tracts
FINE_UNIT = 0.02              # mm
FOCUS_PER_TRACT = 32
# abbreviations of the FOCUS atlas: subthalamic nucleus, both pallidal segments, red nucleus, substantia
# nigra, zona incerta, the motor thalamic nuclei the pallidal and cerebellar pathways end in, dentate nucleus
FOCUS_SURFACES = ["STN", "GPi", "GPe", "RN", "SN", "ZI", "VLa", "VLP", "VM", "Va", "DN"]


def simplify(points, tolerance):
    """Douglas-Peucker: the indices of the points to keep."""
    n = len(points)
    keep = np.zeros(n, bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        p, d = points[a + 1:b], points[b] - points[a]
        length = np.linalg.norm(d)
        if length < 1e-9:
            dist = np.linalg.norm(p - points[a], axis=1)
        else:
            dist = np.linalg.norm(np.cross(p - points[a], d / length), axis=1)
        i = int(dist.argmax())
        if dist[i] > tolerance:
            keep[a + 1 + i] = True
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return np.flatnonzero(keep)


def write(name, header, blocks):
    """blocks: {name: array}; every block starts on a multiple of four bytes."""
    offset, parts, table = 0, [], {}
    for key, array in blocks.items():
        raw = np.ascontiguousarray(array).tobytes()
        pad = -len(raw) % 4
        table[key] = [offset, len(raw)]
        parts.append(raw + b"\0" * pad)
        offset += len(raw) + pad
    header = dict(header, blocks=table)
    text = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode()
    text += b" " * (-len(text) % 4)
    path = args.out / name
    path.write_bytes(np.uint32(len(text)).tobytes() + text + b"".join(parts))
    print(f"{path.name}: {path.stat().st_size / 1e6:.2f} MB")


def lengths_of(points, counts):
    first = np.concatenate([[0], np.cumsum(counts)[:-1]])
    step = np.linalg.norm(np.diff(points, axis=0), axis=1)
    step = np.append(step, 0)
    step[first[1:] - 1] = 0
    return np.add.reduceat(step, first), first


def sample(source, rng, wanted):
    """`wanted` streamlines at random: each at least MIN_LENGTH long, and kept with a chance that rises
    with its length up to 90 mm (a long streamline carries more of the picture than a short one)."""
    import h5py
    with h5py.File(source, "r") as f:
        counts = f["idx"][0].astype(np.int64)
        first = np.concatenate([[0], np.cumsum(counts)[:-1]])
        order = rng.permutation(len(counts))
        fibres, out, at = f["fibers"], [], 0
        while len(out) < wanted:
            i = order[at]
            at += 1
            line = fibres[0:3, first[i]:first[i] + counts[i]].T.astype(np.float64)
            length = np.linalg.norm(np.diff(line, axis=0), axis=1).sum()
            if length < MIN_LENGTH or rng.random() > 0.35 + 0.65 * min(length, 90.0) / 90.0:
                continue
            out.append(line)
        print(f"connectome: read {at} streamlines to keep {wanted}")
        return out, len(counts)


def pack_delta(lines, tolerance, unit):
    """int16 start per streamline, then int8 steps between the kept points (rounded positions, so the
    rounding does not add up along a streamline)."""
    counts, starts, steps, kept, total = [], [], [], 0, 0
    for line in lines:
        total += len(line)
        q = np.rint(line[simplify(line, tolerance)] / unit).astype(np.int64)
        q = q[np.concatenate([[True], np.any(np.diff(q, axis=0) != 0, axis=1)])]
        while True:  # a step must fit a signed byte: halve the ones that do not
            d = np.diff(q, axis=0)
            far = np.flatnonzero(np.abs(d).max(axis=1) > 127)
            if not len(far):
                break
            q = np.insert(q, far + 1, q[far] + d[far] // 2, axis=0)
        if len(q) < 2:
            continue
        counts.append(len(q))
        starts.append(q[0])
        steps.append(np.diff(q, axis=0))
        kept += len(q)
    print(f"  {len(counts)} streamlines, {kept} of {total} points kept")
    return dict(counts=np.array(counts, np.uint16), starts=np.array(starts, np.int16), steps=np.concatenate(steps).astype(np.int8)), kept


def pack_fine(lines, tolerance, unit):
    counts, points, total = [], [], 0
    for line in lines:
        total += len(line)
        q = np.rint(line[simplify(line, tolerance)] / unit).astype(np.int64)
        q = q[np.concatenate([[True], np.any(np.diff(q, axis=0) != 0, axis=1)])]
        counts.append(len(q))
        points.append(q)
    points = np.concatenate(points)
    assert np.abs(points).max() < 32767
    print(f"  {len(counts)} streamlines, {len(points)} of {total} points kept")
    return np.array(counts, np.uint16), points.astype(np.int16)


def connectome(args):
    rng = np.random.default_rng(SEED)
    lines, total = sample(args.source, rng, CONNECTOME_BASE + CONNECTOME_MORE)
    for name, part in (("story-connectome-a.bin", lines[:CONNECTOME_BASE]), ("story-connectome-b.bin", lines[CONNECTOME_BASE:])):
        blocks, _ = pack_delta(part, CONNECTOME_TOLERANCE, CONNECTOME_UNIT)
        write(name, dict(format="netstim-story-1", space="MNI152NLin2009bAsym", unit=CONNECTOME_UNIT,
                         source="MGH Single Subject 760um (Wang 2021), Lead-DBS connectome", sourceStreamlines=total,
                         fibres=dict(encoding="delta8", count=int(len(blocks["counts"])))), blocks)


def focus_export(folder):
    folder = pathlib.Path(folder)
    manifest = json.loads((folder / "manifest.json").read_text())
    return folder, manifest, np.memmap(folder / manifest["binary"], mode="r")


def focus_surfaces(folder, names):
    """[(entry, vertices float32 mm, triangles uint32)] for the named surfaces, both sides."""
    folder, manifest, raw = focus_export(folder)
    out = []
    for name in names:
        found = [m for m in manifest["meshes"] if m["kind"] != "tract" and m["name"] == name]
        if not found:
            sys.exit(f"FOCUS export has no surface {name}")
        for m in found:
            v = np.frombuffer(raw, np.float32, m["vertexCount"] * 3, m["positionByteOffset"]).reshape(-1, 3)
            t = np.frombuffer(raw, np.uint32, m["indexCount"], m["indexByteOffset"]).reshape(-1, 3)
            out.append((m, v, t))
    return out


def pack_surfaces(surfaces, unit):
    meshes, vertices, indices, v_at, i_at = [], [], [], 0, 0
    for m, v, t in surfaces:
        assert len(v) < 65536
        meshes.append(dict(name=m["name"], side=m["hemisphere"], color=[round(c, 4) for c in m["color"]],
                           centre=[round(float(c), 2) for c in v.mean(axis=0)], vertices=[v_at, len(v)], indices=[i_at, t.size]))
        vertices.append(np.rint(v / unit).astype(np.int16))
        indices.append(t.astype(np.uint16).ravel())
        v_at += len(v)
        i_at += t.size
    print(f"  {len(meshes)} surfaces, {v_at} vertices, {i_at // 3} triangles")
    return meshes, np.concatenate(vertices), np.concatenate(indices)


def focus(args):
    folder = pathlib.Path(args.focus)
    index = json.loads((folder / "fibres.json").read_text())
    manifest = json.loads((folder / "manifest.json").read_text())
    colour = {m["id"]: m["color"] for m in manifest["meshes"]}
    raw = np.frombuffer((folder / index["binary"]).read_bytes(), np.int16).reshape(-1, 3)
    step = index["coordinates"]["stepMm"]
    lines, colours = [], []
    for tract in index["tracts"]:
        at = tract["pointOffset"]
        for n in tract["lengths"][:FOCUS_PER_TRACT]:
            lines.append(raw[at:at + n].astype(np.float64) * step)
            colours.append(colour[tract["id"]])
            at += n
        # the streamlines of a tract follow one another: skip to the next tract by its own offset
    counts, points = pack_fine(lines, FINE_TOLERANCE, FINE_UNIT)
    meshes, vertices, indices = pack_surfaces(focus_surfaces(folder, FOCUS_SURFACES), FINE_UNIT)
    write("story-focus.bin", dict(format="netstim-story-1", space="MNI152NLin2009bAsym", unit=FINE_UNIT,
                                  source="FOCUS atlas (Friedrich et al., 2026), web export",
                                  fibres=dict(encoding="abs16", count=int(len(counts)), colours=True, tracts=len(index["tracts"])), meshes=meshes),
          dict(counts=counts, points=points, colours=np.rint(np.array(colours) * 255).astype(np.uint8), vertices=vertices, indices=indices))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("what", choices=["connectome", "focus"])
    parser.add_argument("--out", required=True, type=pathlib.Path, help="the folder to write to")
    parser.add_argument("--source", help="the connectome's data.mat")
    parser.add_argument("--focus", help="focusatlas_website/public/atlas (manifest.json, atlas.bin, fibres.json, fibres.bin)")
    args = parser.parse_args()
    {"connectome": connectome, "focus": focus}[args.what](args)
