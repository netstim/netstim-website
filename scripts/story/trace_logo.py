#!/usr/bin/env python3
"""Redraw the Stimulating Brains logo as a vector drawing (assets/media/story-podcast-logo.svg).

    python3 scripts/story/trace_logo.py StimBrains_Logo_Vertical_Portfolio-1.png

The source is the podcast's own logo file with a clear background (2450 x 1078 px, from
stimulatingbrains.org's media library). The logo is flat: a handful of colours, each in closed areas. Every
pixel is given the nearest of those colours (COLOURS, measured in the file), each colour's area is outlined
at half coverage (marching squares) and the outline is thinned to points no more than TOLERANCE pixels off
it. Nothing is redesigned: shapes, colours and lettering are the logo's. Needs numpy, scipy, Pillow and
contourpy (which comes with matplotlib).

The cable is the exception: it is not outlined but followed. From the lamp's base (CABLE_FROM) a point walks
along the middle of the dark line, a step at a time, straight on where the cable crosses itself, until the
line widens into the plug; the cable is then one open path with the line's own width (CABLE_WIDTH, the width
at which it covers the cable in the file best), so the page can draw it from the lamp to the plug. Around the
badge the cable runs twice and leaves through a small loop: TURN names that one place, which no rule finds.
The script stops if the path does not cover the cable in the file.

Classes in the file, for the page: is-glow (the lamp's light and its rays), is-cable (the cable: one line),
is-plug, is-line (the other dark lines and the letters), is-inside (the same, cut to the lamp's glass). The lighter areas are drawn first
and a pixel larger, so no gap shows under the lines; the badge is whole under the cable.
"""
import pathlib
import re
import sys

import contourpy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from tracing import thin

OUT = pathlib.Path(__file__).resolve().parents[2] / "assets" / "media" / "story-podcast-logo.svg"
TOLERANCE = 0.7   # px of the source
# name, colour as measured, class; in the order they are painted
COLOURS = [
    ("glow", (254, 249, 214), "is-glow"),
    ("rays", (250, 204, 108), "is-glow"),
    ("grey", (228, 229, 233), None),
    ("teal", (99, 166, 170), None),
    ("white", (255, 255, 255), None),
    ("coral", (243, 139, 108), None),
    ("sand", (232, 200, 140), None),
    ("red", (240, 60, 20), None),
    ("blue", (52, 118, 184), None),
    ("ink", (56, 70, 86), "is-line"),
]
CABLE_FROM = (341, 886)       # px of the source: a point on the cable just under the lamp's base
CABLE_HEADING = (-0.3, 0.95)  # the way it leaves there
CABLE_WIDTH = 13.8            # px
STEP = 1.5                    # px
# after so many steps (the second time round the badge), go by these points in turn: into the small loop,
# round it, and out towards the plug
TURN = (2800, [(2052, 552), (2012, 586), (1986, 560), (2085, 507)])


def in_the_lamp(svg):
    """The dark lines once more, cut to the lamp's glass (is-inside): where the page is dark it draws the lines
    light (is-line), but the brain in the lamp stands on the lamp's light and has to stay dark."""
    # the glass: the light's silhouette, from its left edge to its right edge in every row, a little inside the outline
    light = next(line for line in svg.split("\n") if 'class="is-glow"' in line)
    filled = Image.new("1", (700, 760))
    pen = ImageDraw.Draw(filled)
    for piece in re.search(r' d="([^"]*)"', light).group(1).split("M")[1:]:
        numbers = [float(n) for n in re.findall(r"-?\d+\.?\d*", piece)]
        pen.polygon(list(zip(numbers[0::2], numbers[1::2])), fill=1)
    spans = [(y, np.flatnonzero(row)) for y, row in enumerate(np.array(filled))]
    spans = [(y, xs[0] + 9, xs[-1] - 9) for y, xs in spans if len(xs) > 40][9::5]
    outline = [(a, y) for y, a, _ in spans] + [(b, y) for y, _, b in reversed(spans)]
    glass = "M" + "L".join(f"{x} {y}" for x, y in outline) + "Z"
    ink = next(line for line in svg.split("\n") if 'class="is-line"' in line)
    named = ink.replace('<path class="is-line"', '<path id="podcast-ink"').replace(' fill="#%02x%02x%02x"' % COLOURS[-1][1], "")
    uses = ('<use class="is-line" href="#podcast-ink" fill="{0}"/>\n<use class="is-inside" href="#podcast-ink" fill="{0}" clip-path="url(#podcast-inside)"/>'
            .format("#%02x%02x%02x" % COLOURS[-1][1]))
    defs = f'<defs>{named}<clipPath id="podcast-inside"><path d="{glass}"/></clipPath></defs>'
    return svg.replace(ink, defs + "\n" + uses)


def follow(ink):
    """The cable's middle line, from the lamp to where it widens into the plug: points (x, y)."""
    depth = ndimage.gaussian_filter(ndimage.distance_transform_edt(ink), 0.8)  # how deep in the line a point is
    at = lambda p: ndimage.map_coordinates(depth, [[p[1]], [p[0]]], order=1)[0]
    p = np.array(CABLE_FROM, float)
    d = np.array(CABLE_HEADING, float)
    d /= np.linalg.norm(d)
    across = np.array([-d[1], d[0]])
    p = p + max((at(p + o * across), o) for o in np.arange(-8, 8.5, 0.5))[1] * across  # onto the middle of the line
    half = at(p)
    points, goals = [p.copy()], [np.array(g, float) for g in TURN[1]]
    seen = np.zeros(depth.shape, np.float32)  # where the line has been, marked a little behind it
    yy, xx = np.mgrid[-5:6, -5:6]
    disc = (xx ** 2 + yy ** 2 <= 25).astype(np.float32)
    angles = np.radians(np.arange(-60, 60.1, 2.5))
    ahead = np.array([3.0, 6.0, 9.0, 12.0, 15.0])
    for n in range(20000):
        base = np.arctan2(d[1], d[0])
        scores = []
        for a in angles:
            # a way on is good if it stays in the middle of the line, turns little and is new
            u = np.array([np.cos(base + a), np.sin(base + a)])
            along = [p[1] + ahead * u[1], p[0] + ahead * u[0]]
            score = np.minimum(ndimage.map_coordinates(depth, along, order=1), half).mean() / half - 0.5 * abs(a) - 0.3 * ndimage.map_coordinates(seen, along, order=1).mean()
            if n > TURN[0] and goals and np.linalg.norm(goals[0] - p) < 70:
                score += 0.9 * (u @ (goals[0] - p)) / np.linalg.norm(goals[0] - p) + 0.5 * abs(a)
            scores.append(score)
        a = angles[int(np.argmax(scores))]
        u = np.array([np.cos(base + a), np.sin(base + a)])
        q = p + STEP * u
        side = np.array([-u[1], u[0]])
        offsets = np.arange(-0.75, 0.76, 0.25)  # back to the middle, a little at a time
        q = q + offsets[int(np.argmax([min(at(q + o * side), half * 1.05) - 0.03 * abs(o) for o in offsets]))] * side
        d = 0.5 * d + 0.5 * (q - p) / np.linalg.norm(q - p)
        d /= np.linalg.norm(d)
        p = q
        points.append(p.copy())
        if n > TURN[0] and goals and np.linalg.norm(goals[0] - p) < 9:
            goals.pop(0)
        if len(points) > 30:
            mx, my = np.rint(points[-30]).astype(int)
            seen[my - 5:my + 6, mx - 5:mx + 6] = np.maximum(seen[my - 5:my + 6, mx - 5:mx + 6], disc)
        if at(p) < 1.0:
            sys.exit(f"the cable is lost at {p} after {n} steps")
        # the plug: the dark area around the point is much wider than the cable
        x, y = np.rint(p).astype(int)
        if not goals and depth[y - 14:y + 15, x - 14:x + 15].max() > 2.4 * half:
            # a little into the plug, and at the other end back until it is well inside the lamp's base
            back = (points[0] - points[4]) / np.linalg.norm(points[0] - points[4])
            start = points[0].copy()
            for _ in range(80):
                if at(start) > 1.2 * half:  # the line's round end is then inside the base
                    break
                start = start + back
            else:
                sys.exit("the cable does not begin at the lamp's base: look at CABLE_FROM")
            return np.array([start] + points + [p + 10 * d])
    sys.exit("the cable does not reach the plug")


def stroke(points, width, shape, fine=2):
    """The pixels a line of that width along the points covers."""
    picture = Image.new("L", (shape[1] * fine, shape[0] * fine), 0)
    draw = ImageDraw.Draw(picture)
    xy = [(x * fine + fine / 2, y * fine + fine / 2) for x, y in points]
    draw.line(xy, fill=255, width=int(round(width * fine)), joint="curve")
    r = width * fine / 2
    for x, y in (xy[0], xy[-1]):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(picture.resize((shape[1], shape[0]), Image.BOX)) > 127


def main(source):
    image = np.asarray(Image.open(source).convert("RGBA")).astype(np.float32)
    height, width = image.shape[:2]
    solid = image[..., 3] >= 128
    palette = np.array([c for _, c, _ in COLOURS], np.float32)
    nearest = ((image[..., None, :3] - palette[None, None]) ** 2).sum(-1).argmin(-1)
    # the cable, and the dark areas without it: the plug at its end apart from the rest
    dark = solid & (nearest == len(COLOURS) - 1)
    cable = follow(dark)
    drawn = stroke(cable, CABLE_WIDTH, dark.shape)
    # what is much wider than the cable (the lamp's base, the plug) stays whole where the cable runs into it
    depth = ndimage.distance_transform_edt(dark)
    labels, count = ndimage.label(depth > 0.75 * CABLE_WIDTH)
    bodies = np.isin(labels, 1 + np.flatnonzero(ndimage.sum(np.ones_like(depth), labels, range(1, count + 1)) > 1500))
    bodies = dark & (ndimage.distance_transform_edt(~bodies) <= 0.75 * CABLE_WIDTH + 7)  # with the neck the cable leaves by
    around = ndimage.binary_dilation(drawn, iterations=4) & ~bodies
    missed, beside = int((dark & around & ~drawn).sum()), int((drawn & ~dark).sum())
    print(f"cable: {len(cable)} points; of {int(drawn.sum())} px, {beside} lie beside the file's cable and {missed} px of it are not covered")
    if missed > 0.08 * drawn.sum() or beside > 0.03 * drawn.sum():
        sys.exit("the path does not cover the cable: look at CABLE_FROM and TURN")
    rest = dark & ~around
    labels, _ = ndimage.label(rest)
    tip = np.rint(cable[-1] + 30 * (cable[-1] - cable[-8]) / np.linalg.norm(cable[-1] - cable[-8])).astype(int)
    plug = labels == labels[tip[1], tip[0]]
    if not labels[tip[1], tip[0]]:
        sys.exit("no plug at the end of the cable")
    # the badge: in the file the cable cuts it apart. Here it is whole under the cable, so that it can stand
    # before the cable runs over it
    names = [name for name, _, _ in COLOURS]
    badge, letters = solid & (nearest == names.index("teal")), solid & (nearest == names.index("white"))
    yy, xx = np.mgrid[-15:16, -15:16]
    under = ndimage.binary_closing(badge | letters, structure=xx ** 2 + yy ** 2 <= 225) & ndimage.binary_dilation(drawn, iterations=8) & ~badge & ~letters
    line = thin(cable, 0.3)
    cable_path = (f'<path class="is-cable" fill="none" stroke="#%02x%02x%02x" stroke-width="{CABLE_WIDTH}" stroke-linecap="round" stroke-linejoin="round" d="M' % COLOURS[-1][1]
                  + "L".join(f"{x:.1f} {y:.1f}".replace(".0", "") for x, y in line) + '"/>')
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" focusable="false">']
    total = len(line)
    paint = []
    for i, (name, colour, cls) in enumerate(COLOURS[:-1]):
        paint.append((name, colour, cls, solid & (nearest == i) | (under if name == "teal" else False)))
    paint += [("plug", COLOURS[-1][1], "is-plug", plug), ("ink", *COLOURS[-1][1:], rest & ~plug)]
    for name, colour, cls, mask in paint:
        if name == "plug":
            parts.append(cable_path)  # under the plug and the lamp's base, over everything else
        mask = mask.astype(np.float32)
        # specks of a colour along another colour's edge are not areas of the logo
        labels, count = ndimage.label(mask > 0)
        sizes = ndimage.sum(mask, labels, range(1, count + 1))
        mask[np.isin(labels, 1 + np.flatnonzero(sizes < 60))] = 0
        soft = ndimage.gaussian_filter(mask, 0.8)
        if name not in ("ink", "plug", "white"):  # letters and lines keep their weight
            soft = ndimage.gaussian_filter(ndimage.grey_dilation(soft, size=3), 0.6)
        rings = contourpy.contour_generator(z=soft, line_type="Separate").lines(0.5)
        d = []
        for ring in rings:
            ring = thin(np.asarray(ring), TOLERANCE)
            if len(ring) < 3:
                continue
            total += len(ring)
            d.append("M" + "L".join(f"{x:.1f} {y:.1f}".replace(".0", "") for x, y in ring) + "Z")
        if d:
            fill = "#%02x%02x%02x" % colour
            parts.append(f'<path{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} fill="{fill}" fill-rule="evenodd" d="{"".join(d)}"/>')
    parts.append("</svg>")
    OUT.write_text(in_the_lamp("\n".join(parts)) + "\n")
    print(f"{OUT.name}: {total} points, {OUT.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main(sys.argv[1])
