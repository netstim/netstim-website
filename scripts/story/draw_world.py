#!/usr/bin/env python3
"""Where Lead-DBS has been downloaded: the picture of the phone's open-science step.

    python3 scripts/story/draw_world.py downloads.json world-110m.json          (numpy)

Both files are the Lead-DBS website's own (github.com/netstim/lead-dbs-website: data/downloads.json and
assets/data/world-110m.json, the latter Natural Earth's countries, public domain). The land is a grid of dots, each of
the country it lies in. The downloads are counted by country, never by place, so a dot says nothing about where in a
country somebody is. A country that the map is too coarse for gets one dot of its own.

Writes
    assets/media/story-world.json    the dots, and each country's downloads up to the end of each year
    assets/media/story-world.svg     the same at the end, for where the page does not draw it
Update the figures in content/_index.md together with these files: this prints them.
"""
from pathlib import Path
import json
import math
import sys
import numpy as np

MEDIA = Path(__file__).resolve().parents[2] / "assets/media"
WIDTH, STEP = 1000, 8.4             # the picture's width and the distance between dots, in its own units
SOUTH, NORTH = -56, 79              # degrees of latitude shown
WEST, EAST = 104, 976               # and what is kept of the width (the rest is the Pacific)
SMALL = {"702": (103.8, 1.35), "344": (114.2, 22.3), "446": (113.5, 22.2), "020": (1.5, 42.5), "312": (-61.5, 16.2),
         "316": (144.8, 13.4), "638": (55.5, -21.1), "660": (-63.0, 18.2)}
INK, LIT = "#2f3437", "#00566e"


def project(lon, lat):
    """Natural Earth projection (Patterson), in radians of the globe's width"""
    p, l = np.radians(lat), np.radians(lon)
    p2 = p * p
    p4 = p2 * p2
    return (l * (.8707 - .131979 * p2 + p4 * (-.013791 + p4 * (.003971 * p2 - .001529 * p4))),
            p * (1.007226 + p2 * (.015085 + p4 * (-.044475 + .028874 * p2 - .005916 * p4))))


def rings(world):
    (sx, sy), (tx, ty) = world["transform"]["scale"], world["transform"]["translate"]
    arcs = [np.cumsum(np.array(a, float), 0) * (sx, sy) + (tx, ty) for a in world["arcs"]]
    for shape in world["objects"]["countries"]["geometries"]:
        parts = shape["arcs"] if shape["type"] == "MultiPolygon" else [shape["arcs"]]
        lines = [np.concatenate([arcs[i] if i >= 0 else arcs[~i][::-1] for i in ring]) for part in parts for ring in part]
        for line in lines:                                          # (Russia goes on beyond 180 degrees)
            line[:, 0] = np.unwrap(line[:, 0], period=360)
        yield str(shape.get("id", "")), lines


def inside(x, y, ring):
    hit = np.zeros(x.shape, bool)
    for (x0, y0), (x1, y1) in zip(ring, np.roll(ring, -1, 0)):
        if y0 != y1:
            hit ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return hit


if __name__ == "__main__":
    downloads, world = (json.load(open(name)) for name in sys.argv[1:3])
    # a fine net of the globe, from which each dot of the grid takes the nearest point's place
    half = project(180, 0)[0]
    scale = WIDTH / (2 * half)
    top, bottom = project(0, NORTH)[1], project(0, SOUTH)[1]
    height = (top - bottom) * scale
    gx, gy = np.meshgrid(np.arange(STEP / 2, WIDTH, STEP), np.arange(STEP / 2, height, STEP))
    gx = gx + (np.arange(gx.shape[0])[:, None] % 2) * STEP / 2      # rows set off by half a step
    lats = np.linspace(SOUTH - 1, NORTH + 1, 4000)
    lat = np.interp((top - gy / scale), project(0, lats)[1], lats)
    lon = np.degrees((gx / scale - half) / (project(math.degrees(1), lat)[0]))
    ok = np.abs(lon) < 180
    ids = np.full(gx.shape, "", object)
    for code, shape in rings(world):
        hit = np.zeros(gx.shape, bool)
        for ring in shape:
            for turn in (-360, 0, 360):
                hit ^= inside(lon + turn, lat, ring)
        ids[hit & ok] = code or "-"

    years = sorted({month[:4] for month, _ in downloads["months"]})
    counts = {code: [0] * len(years) for code, *_ in downloads["countries"]}
    for month, by in downloads["months"]:
        for code, n in by.items():
            counts[code][years.index(month[:4])] += n
    counts = {code: np.cumsum(n).tolist() for code, n in counts.items()}
    for code, name, n in downloads["countries"]:
        assert counts[code][-1] == n, name
    dots = [[round(float(x)), round(float(y)), i] for x, y, i in zip(gx.ravel(), gy.ravel(), ids.ravel()) if i]
    for code, name, _ in downloads["countries"]:
        if any(d[2] == code for d in dots):
            continue
        if code in SMALL:
            place = SMALL[code]
        else:
            ring = max(next(shape for c, shape in rings(world) if c == code), key=len)
            place = ring.mean(0)
        x, y = project(*place)
        dots.append([round((x + half) * scale), round((top - y) * scale), code])
    dots = [[x - WEST, y, i] for x, y, i in dots]
    order = sorted(counts, key=lambda c: -counts[c][-1])
    index = {code: k for k, code in enumerate(order)}
    dots = [[x, y, index.get(i, -1)] for x, y, i in dots]
    (MEDIA / "story-world.json").write_text(json.dumps(dict(
        width=EAST - WEST, height=round(height), step=STEP, years=[int(y) for y in years], total=downloads["total"],
        countries=[counts[c] for c in order], dots=[v for d in dots for v in d]), separators=(",", ":")))

    most = math.log1p(max(n[-1] for n in counts.values()))
    parts = {}
    for x, y, k in dots:
        light = 0 if k < 0 else round(.4 + .6 * (math.log1p(counts[order[k]][-1]) / most) ** 1.7, 1)
        parts.setdefault(light, []).append(f"M{x} {y}h0")
    (MEDIA / "story-world.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {EAST - WEST} {round(height)}" fill="none" stroke-width="{STEP * .6:.1f}" stroke-linecap="round">'
        + "".join(f'<path stroke="{LIT if light else INK}" stroke-opacity="{light or .15}" d="{"".join(d)}"/>' for light, d in sorted(parts.items())) + "</svg>\n")
    print(f"{downloads['total']:,} downloads in {len(downloads['countries'])} countries, {downloads['from']} to {downloads['to']}; {len(dots)} dots")
