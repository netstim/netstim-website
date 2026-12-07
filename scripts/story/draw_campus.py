#!/usr/bin/env python3
"""Draw the hospital campus as a line drawing for the Home story (assets/media/story-campus.svg), and write
what it is drawn from (assets/media/story-campus.json), so that the page can draw it from a moving view.

    curl -o campus.osm "https://api.openstreetmap.org/api/0.6/map?bbox=6.9085,50.9200,6.9250,50.9290"
    python3 scripts/story/draw_campus.py campus.osm

The drawing is made from OpenStreetMap's data and from nothing else (© OpenStreetMap contributors, ODbL:
the page that shows it says so). Every building whose middle lies on the hospital's grounds (the area
mapped as `amenity=hospital` and named NAME) is drawn as a box on its mapped outline: as high as its
`height` says, or its `building:levels` times FLOOR; a building with neither is drawn LOW. Parts of a
building (`building:part`) are drawn instead of its outline. The view is a plan turned by TURN degrees and
raised (an oblique projection: lengths on the ground and heights keep one scale; depth is shortened to
DEPTH). Nothing is drawn by hand; roofs are flat, since the data has no roof shapes here.

In the file the far buildings come first, so each covers what stands behind it; the page draws the lines in
that order as the reader scrolls. Classes: is-ground (the grounds' outline and the streets), is-face (a
wall or roof: filled with the page's colour), is-named (a building that MARKS names: filled, and labelled
above the drawing), is-label.

The second file holds the same things as numbers, in metres east and north of the middle of the grounds
(not turned): `edge` (the grounds' outline), `streets`, and `boxes`, each a building's outline (`ring`,
counter-clockwise), its height (`tall`) and, for a building of MARKS, its label (`mark`), in the order of the
drawing; `turn` and `depth` are the drawing's view. Where the page's script can, it draws the campus from
these while the view comes round and closer to that view (assets/js/story/campus.js); the SVG is what the
page shows without scripts, and what gives the moving drawing its colours.
"""
import json
import math
import pathlib
import sys
import xml.etree.ElementTree as ET

OUT = pathlib.Path(__file__).resolve().parents[2] / "assets" / "media" / "story-campus.svg"
DATA = OUT.with_suffix(".json")
NAME = "Universitätsklinikum Köln"
# the buildings that are filled and labelled: OpenStreetMap's `name` of each, and the words of its label
# (a building named here is drawn even where it stands outside the mapped grounds)
MARKS = {"LFI": "LFI (building 13)", "Gebäude 42": "Forum (building 42)"}
TURN = 293.0                    # degrees: which way the plan is turned (0: north is up)
DEPTH = 0.5
FLOOR = 3.5                     # metres per level
LOW = 7.0                       # metres, where the data gives no height
STREETS = {"primary", "secondary", "tertiary", "residential", "unclassified"}
MARGIN = 60.0                   # metres around the grounds in which streets are drawn


def main(source):
    root = ET.parse(source).getroot()
    nodes = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in root.iter("node")}
    ways = {w.get("id"): w for w in root.iter("way")}
    tags = lambda e: {t.get("k"): t.get("v") for t in e.findall("tag")}
    refs = lambda w: [nd.get("ref") for nd in w.findall("nd")]

    grounds = next(w for w in ways.values() if tags(w).get("name") == NAME and tags(w).get("amenity") == "hospital")
    lat0 = sum(nodes[r][0] for r in refs(grounds)) / len(refs(grounds))
    lon0 = sum(nodes[r][1] for r in refs(grounds)) / len(refs(grounds))
    turn = math.radians(TURN)

    def ground(ref):
        """metres east and north of the middle of the grounds, turned"""
        lat, lon = nodes[ref]
        x = (lon - lon0) * 111320.0 * math.cos(math.radians(lat0))
        y = (lat - lat0) * 110540.0
        return (x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn))

    def screen(p, z=0.0):
        return (p[0], -(p[1] * DEPTH + z))

    def area(ring):
        return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2

    def inside(p, ring):
        hit = False
        for a, b in zip(ring, ring[1:] + ring[:1]):
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
                hit = not hit
        return hit

    def middle(ring):
        return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))

    def ring_of(way_refs):
        ring = [ground(r) for r in way_refs]
        if len(ring) > 1 and way_refs[0] == way_refs[-1]:
            ring = ring[:-1]
        return ring if len(ring) >= 3 else None

    def outer_rings(relation):
        """the outer ways of a multipolygon, joined end to end into rings"""
        parts = [refs(ways[m.get("ref")]) for m in relation.findall("member") if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("ref") in ways]
        rings = []
        while parts:
            ring = parts.pop(0)
            while ring[0] != ring[-1]:
                for i, part in enumerate(parts):
                    if part[0] == ring[-1]:
                        ring += parts.pop(i)[1:]
                        break
                    if part[-1] == ring[-1]:
                        ring += parts.pop(i)[-2::-1]
                        break
                else:
                    break
            if ring[0] == ring[-1]:
                rings.append(ring)
        return rings

    def height(t):
        try:
            if "height" in t:
                return float(t["height"].replace("m", "").strip())
            if "building:levels" in t:
                return float(t["building:levels"]) * FLOOR
        except ValueError:
            pass
        return LOW

    edge = ring_of(refs(grounds))
    boxes = []  # (ring, height, the label of a named one, is a part)
    for way in ways.values():
        t = tags(way)
        if "building" in t or "building:part" in t:
            ring = ring_of(refs(way))
            if ring and (t.get("name") in MARKS or inside(middle(ring), edge)):
                boxes.append((ring, height(t), MARKS.get(t.get("name")), "building:part" in t))
    for relation in root.iter("relation"):
        t = tags(relation)
        if "building" in t or "building:part" in t:
            for way_refs in outer_rings(relation):
                ring = ring_of(way_refs)
                if ring and (t.get("name") in MARKS or inside(middle(ring), edge)):
                    boxes.append((ring, height(t), MARKS.get(t.get("name")), "building:part" in t))
    missing = set(MARKS.values()) - {b[2] for b in boxes}
    if missing:
        sys.exit(f"no building in {source} for: {', '.join(sorted(missing))}")
    # a building that has parts is drawn by its parts; they take its name with them
    parts = [b for b in boxes if b[3]]
    named = [(b[0], b[2]) for b in boxes if b[2]]
    boxes = [b for b in boxes if b[3] or not any(inside(middle(p[0]), b[0]) for p in parts)]
    boxes = [(ring, tall, mark or next((label for outline, label in named if inside(middle(ring), outline)), None), part) for ring, tall, mark, part in boxes]
    known = sum(1 for b in boxes if b[1] != LOW)
    # far ones first: by the nearest point of the outline
    boxes.sort(key=lambda b: -min(p[1] for p in b[0]))

    out, lows, highs = [], [1e9, 1e9], [-1e9, -1e9]
    # the same as numbers: back from the turned ground to metres east and north
    plain = lambda ring: [[round(x * math.cos(turn) + y * math.sin(turn), 1), round(-x * math.sin(turn) + y * math.cos(turn), 1)] for x, y in ring]
    data = {"turn": TURN, "depth": DEPTH, "edge": plain(edge), "streets": [], "boxes": []}

    def path(points, cls, close=True):
        for x, y in points:
            lows[0], lows[1] = min(lows[0], x), min(lows[1], y)
            highs[0], highs[1] = max(highs[0], x), max(highs[1], y)
        return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + ("Z" if close else ""), cls

    # the streets around the grounds, then the grounds' outline
    reach = [min(p[0] for p in edge) - MARGIN, max(p[0] for p in edge) + MARGIN, min(p[1] for p in edge) - MARGIN, max(p[1] for p in edge) + MARGIN]
    for way in ways.values():
        if tags(way).get("highway") in STREETS:
            run = []
            for r in refs(way):
                p = ground(r)
                if reach[0] < p[0] < reach[1] and reach[2] < p[1] < reach[3]:
                    run.append(p)
                else:
                    if len(run) > 1:
                        out.append(path([screen(q) for q in run], "is-ground", close=False))
                        data["streets"].append(plain(run))
                    run = []
            if len(run) > 1:
                out.append(path([screen(q) for q in run], "is-ground", close=False))
                data["streets"].append(plain(run))
    out.append(path([screen(p) for p in edge], "is-ground"))

    label_at = {}  # label -> the highest point of its building's roofs
    for ring, tall, named, _ in boxes:
        if area(ring) < 0:
            ring = ring[::-1]  # counter-clockwise: a wall faces the viewer where it runs to the right
        cls = "is-named" if named else "is-face"
        data["boxes"].append({"ring": plain(ring), "tall": round(tall, 1), **({"mark": named} if named else {})})
        walls = [(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if b[0] - a[0] > 0.01]
        walls.sort(key=lambda w: -(w[0][1] + w[1][1]))
        if walls:
            d = "".join(path([screen(a), screen(b), screen(b, tall), screen(a, tall)], cls)[0] for a, b in walls)
            out.append((d, cls))
        roof = [screen(p, tall) for p in ring]
        out.append(path(roof, cls))
        if named:
            top = min(roof, key=lambda p: p[1])
            if named not in label_at or top[1] < label_at[named][1]:
                label_at[named] = top

    pad = 26.0
    head = 48.0  # room above the drawing for the label, whose size the page sets (up to 28 units)
    x0, y0 = lows[0] - pad, lows[1] - pad - head
    width, tall = highs[0] - lows[0] + 2 * pad, highs[1] - lows[1] + 2 * pad + head
    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {width:.0f} {tall:.0f}" preserveAspectRatio="xMidYMid meet" focusable="false">']
    lines += [f'<path class="{cls}" d="{d}"/>' for d, cls in out]
    # The labels stand in one row above the drawing, in the order of their buildings from left to right, and
    # each one's line ends on the roof of the building it names. A label is up to 28 units high (the page sets
    # the size), so about 15 units wide a letter: the labels keep clear of each other and of the edges.
    row = sorted(label_at.items(), key=lambda item: item[1][0])
    wide = [15.0 * len(label) for label, _ in row]
    at = [min(max(top[0], x0 + w / 2 + 8), x0 + width - w / 2 - 8) for (_, top), w in zip(row, wide)]
    for _ in range(40):  # push neighbours apart until none overlap
        for i in range(len(at) - 1):
            over = (wide[i] + wide[i + 1]) / 2 + 24 - (at[i + 1] - at[i])
            if over > 0:
                at[i] -= over / 2
                at[i + 1] += over / 2
        at = [min(max(x, x0 + w / 2 + 8), x0 + width - w / 2 - 8) for x, w in zip(at, wide)]
    for (label, top), tx in zip(row, at):
        ty = y0 + 30
        lines.append(f'<path class="is-label" d="M{top[0] + 3:.1f} {top[1] + 3:.1f}L{tx:.1f} {ty + 8:.1f}"/>')
        lines.append(f'<text x="{tx:.1f}" y="{ty:.1f}" text-anchor="middle">{label}</text>')
    # north
    nx, ny = x0 + width - 70, y0 + tall - 30
    north = (-math.sin(turn), math.cos(turn))  # where north points on the turned ground
    tip = (nx + north[0] * 22, ny - north[1] * 22 * DEPTH)
    lines.append(f'<path class="is-label" d="M{nx:.1f} {ny:.1f}L{tip[0]:.1f} {tip[1]:.1f}"/>')
    lines.append(f'<text x="{tip[0] + north[0] * 16:.1f}" y="{tip[1] - north[1] * 16 * DEPTH + 5:.1f}" text-anchor="middle">N</text>')
    lines.append("</svg>")
    OUT.write_text("\n".join(lines) + "\n")
    if OUT.with_suffix(".json") == DATA:  # (not for a trial view written elsewhere)
        DATA.write_text(json.dumps(data, separators=(",", ":")) + "\n")
        print(f"{DATA.name}: {len(data['boxes'])} buildings, {len(data['streets'])} streets, {DATA.stat().st_size / 1e3:.0f} kB")
    print(f"{OUT.name}: {len(boxes)} buildings ({known} with a mapped height), {len(out)} paths, {OUT.stat().st_size / 1e3:.0f} kB, {width:.0f} x {tall:.0f}")


if __name__ == "__main__":
    if len(sys.argv) > 2:  # to try another view: draw_campus.py campus.osm <degrees> <file>
        TURN, OUT = float(sys.argv[2]), pathlib.Path(sys.argv[3])
    main(sys.argv[1])
