#!/usr/bin/env python3
"""What the phone's scene of the brain is made from, before it is lit (blender_light.py) and packed (pack_scene.py).

    python3 scripts/story/prepare_scene.py WORK ATLAS MRI.nii.gz          (numpy, scipy, Pillow)

ATLAS is the FOCUS atlas's public web export (focusatlas.org/atlas: manifest.json, atlas.bin, fibres.json, fibres.bin). MRI is
Synthesized_FLASH25_in_MNI_v2_100um.nii.gz of the 100 micron 7 T MRI of Edlow et al. 2019 (OpenNeuro ds002179, CC0; 7 GB, read
once). Writes to WORK:

nuclei.npz  the atlas's surfaces that the pictures show, of both sides: NEAR, those around the target; FAR, the thalamus and the
            striatum. And the colour that the atlas gives to each (sRGB, 0 to 1).
tracts.npz  every streamline of that export (64 of each tract at most) without the kinks of its samples: `points` (mm), how many
            each has (`counts`), which of `names` it belongs to (`kinds`), and the `colours` of those.
scan.png    the MRI's axial plane at SCAN mm, 0.125 mm to a pixel, over BOX: without the gel around the brain, and with the
            coil's fall in brightness evened out.
side.png    in the same way its sagittal plane at SIDE mm, a little to the left of the middle, over SIDE_BOX, anterior to the right
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SCAN = -15.0
BOX = (-72.0, -108.0, 72.0, 74.0)  # left, posterior, right, anterior (mm)
SIDE, SIDE_BOX = -4.0, (-110.0, -72.0, 78.0, 84.0)  # posterior, inferior, anterior, superior
STEP = 0.125
NEAR = ["STN", "RN", "SN", "GPi", "GPe"]
FAR = ["AD", "AM", "AV", "CL", "CM", "CeM", "Ld", "Li", "Lp", "LGN", "MGN", "PuA", "PuI", "PuMPuL", "Pf", "Po", "VLP", "VLa",
       "VM", "VP", "VPI", "VPL", "VPM", "Va", "mdmc", "mdpc", "Hbl", "Hbm", "ST"]


def nuclei(atlas):
    manifest = json.loads((atlas / "manifest.json").read_text())
    binary = (atlas / "atlas.bin").read_bytes()
    wanted = [(name, side) for group in (NEAR, FAR) for name in group for side in ("right", "left")]
    found = {(m["name"], m["hemisphere"]): m for m in manifest["meshes"] if m["kind"] != "tract"}
    out = {}
    for name, side in wanted:
        m = found[name, side]
        out[f"{name}_{side}:V"] = np.frombuffer(binary, "<f4", m["vertexCount"] * 3, m["positionByteOffset"]).reshape(-1, 3)
        out[f"{name}_{side}:F"] = np.frombuffer(binary, "<u4", m["indexCount"], m["indexByteOffset"]).reshape(-1, 3)
    return out | {"names": np.array([f"{name}_{side}" for name, side in wanted]), "near": np.array(2 * len(NEAR)),
                  "colours": np.array([found[one]["color"] for one in wanted])}


def even(line, step, times):
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    t = np.linspace(0, along[-1], max(6, int(along[-1] / step)))
    line = np.stack([np.interp(t, along, line[:, i]) for i in range(3)], 1)
    for _ in range(times):
        line[1:-1] = .25 * line[:-2] + .5 * line[1:-1] + .25 * line[2:]
    return line


def tracts(atlas):
    index = json.loads((atlas / "fibres.json").read_text())
    points = np.fromfile(atlas / "fibres.bin", "<i2").reshape(-1, 3) * index["coordinates"]["stepMm"]
    colours = {m["id"]: m["color"] for m in json.loads((atlas / "manifest.json").read_text())["meshes"]}
    lines, kinds = [], []
    for kind, tract in enumerate(index["tracts"]):
        at = np.r_[0, np.cumsum(tract["lengths"])] + tract["pointOffset"]
        lines += [even(points[a:b], 1.5, 3) for a, b in zip(at[:-1], at[1:])]
        kinds += [kind] * len(tract["lengths"])
    return {"points": np.concatenate(lines).astype("f4"), "counts": np.array([len(line) for line in lines]), "kinds": np.array(kinds),
            "names": np.array([t["id"].removeprefix("tract-") for t in index["tracts"]]), "colours": np.array([colours[t["id"]] for t in index["tracts"]])}


def planes(path, z, x):
    """the mean of the three slices around the height z, as posterior to anterior rows, and around x, as inferior to superior ones;
    mm to a voxel, and where the first one lies"""
    with gzip.open(path, "rb") as f:
        head = f.read(352)
        nx, ny, nz = struct.unpack("<8h", head[40:56])[1:4]
        rows = np.array([struct.unpack("<4f", head[280 + 16 * i:296 + 16 * i]) for i in range(3)])
        f.read(int(struct.unpack("<f", head[108:112])[0]) - 352)
        step, first = rows[0, 0], rows[:, 3]
        i, k = round((x - first[0]) / step), round((z - first[2]) / step)
        axial, side = np.zeros((ny, nx), "f4"), np.zeros((nz, ny), "f4")
        for n in range(nz):
            slab = np.frombuffer(f.read(nx * ny * 4), "<f4").reshape(ny, nx)
            side[n] = slab[:, i - 1:i + 2].mean(1)
            if abs(n - k) < 2:
                axial += slab / 3
    return axial, side, step, first


def clean(s, step, vessels=True):
    # the gel is the commonest brightness; the brain is what is brighter and hangs together
    counts, edges = np.histogram(s[s > 1], 300)
    gel = edges[np.argmax(counts)]
    t = np.clip((s - gel * 1.22) / (np.percentile(s, 99.7) - gel * 1.22), 0, 1)
    mask = ndimage.binary_opening(t > .05, iterations=round(.4 / step))
    label, n = ndimage.label(ndimage.binary_dilation(mask, iterations=round(.4 / step)))
    size = ndimage.sum(mask, label, range(1, n + 1))
    keep = np.isin(label, 1 + np.flatnonzero(size > .02 * size.max())) & mask
    if not vessels:  # (and what is left of the skins around the brain)
        keep &= ndimage.binary_dilation(ndimage.binary_opening(keep, iterations=round(1.3 / step)), iterations=round(.8 / step))
    v = t * ndimage.gaussian_filter(ndimage.binary_dilation(keep, iterations=round(.4 / step)).astype("f4"), .2 / step)
    # what the coil sees less of is made brighter: the brightest there is within some 20 mm (a mean of fourth powers) is to be
    # the same everywhere
    tissue = (v > .1).astype("f4")
    near = lambda a: ndimage.zoom(ndimage.gaussian_filter(a[::4, ::4], 20 / step / 4), 4, order=1)[:a.shape[0], :a.shape[1]]
    pad = [(0, -n % 4) for n in v.shape]
    v, tissue = np.pad(v, pad), np.pad(tissue, pad)
    seen = (near(v ** 4) / np.maximum(near(tissue), 1e-3)) ** .25
    v = np.clip(v * np.percentile(seen[tissue > 0], 50) / np.maximum(seen, .12), 0, 1.4)
    low, high = np.percentile(v[tissue > 0], [1, 99.4])
    return np.clip((v - low * .75) / (high - low * .75), 0, 1) ** 1.2


if __name__ == "__main__":
    work, atlas, mri = (Path(p) for p in sys.argv[1:4])
    work.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(work / "nuclei.npz", **nuclei(atlas))
    np.savez_compressed(work / "tracts.npz", **tracts(atlas))
    axial, side, step, (x0, y0, z0) = planes(mri, SCAN, SIDE)
    for name, s, (left, low, right, high), (u0, v0) in (("scan", axial, BOX, (x0, y0)), ("side", side, SIDE_BOX, (y0, z0))):
        # to its box, what is anterior or superior up
        us, vs = np.arange(left + STEP / 2, right, STEP), np.arange(high - STEP / 2, low, -STEP)
        v = ndimage.gaussian_filter(clean(s, step, name == "scan"), .4)
        v = ndimage.map_coordinates(v, np.meshgrid((vs - v0) / step, (us - u0) / step, indexing="ij"), order=1)
        Image.fromarray((v * 255 + .5).astype("uint8")).save(work / f"{name}.png")
        print(f"{name}.png {v.shape[1]} x {v.shape[0]}")
