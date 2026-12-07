#!/usr/bin/env python3
"""Write the letters of the Home story's handwriting (data/story_script.json) from a single-line script font.

    python3 scripts/story/script_letters.py HersheyScript1.svg

The second line of the story's question is written out by hand as the reader scrolls. For that a letter must
be a line that a pen follows, not an outline to fill, so the letters come from a font of single lines:
"Hershey Script 1-stroke", as an SVG font from
https://gitlab.com/inkscape/extensions/-/raw/master/svg_fonts/HersheyScript1.svg (free to use if the
acknowledgements in NOTICE go with the data; they are written into the file).

In that font a letter is a few lines of straight pieces between points of a coarse grid. Here each line
becomes a curve through its points (a corner stays where the pen turns back), a line that only doubles an
earlier one to make it look thicker is dropped, and a letter's dot goes last, as a hand writes it. The
letters are written with the baseline at y = 0 and y pointing down, as a drawing needs them: for each its
width (`adv`), how high and how low it reaches (`top`, `bottom`) and its lines in the order of writing.

layouts/_partials/home-story.html sets a text with these letters, a word a drawing; the page's script
(assets/js/home-story.js) draws the lines in their order.
"""
import json
import math
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "story_script.json"
SVG = {"s": "http://www.w3.org/2000/svg"}
CORNER = 95   # degrees: where a line turns more sharply than this, the pen turns back (no curve through it)
DOUBLE = 45   # font units: a line that stays this close to an earlier one only thickens it
DOT = 80      # font units: a closed line no larger than this is a dot
NOTICE = ("Letters: Hershey Script 1-stroke. The Hershey Fonts were originally created by Dr. A. V. Hershey while "
          "working at the U. S. National Bureau of Standards. The format of the Font data in this distribution was "
          "originally created by James Hurt, Cognition, Inc. Converted to SVG fonts by Windell H. Oskay "
          "(www.evilmadscientist.com). Curves drawn through the fonts' points by scripts/story/script_letters.py.")


def lines_of(d):
    """A glyph's lines as lists of points (the font uses M and L only for the letters taken here)."""
    lines = []
    for command, x, y in re.findall(r"([ML])\s*(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)", d or ""):
        if command == "M":
            lines.append([])
        lines[-1].append((float(x), -float(y)))
    return [line for line in lines if len(line) > 1]


def near(point, line):
    """The distance from a point to a line of straight pieces."""
    best = math.inf
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, ((point[0] - ax) * dx + (point[1] - ay) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, math.hypot(point[0] - ax - t * dx, point[1] - ay - t * dy))
    return best


def is_dot(line):
    xs, ys = zip(*line)
    return line[0] == line[-1] and max(xs) - min(xs) <= DOT and max(ys) - min(ys) <= DOT


def turn(a, b, c):
    """How sharply a line turns at b, in degrees."""
    one = math.atan2(b[1] - a[1], b[0] - a[0])
    two = math.atan2(c[1] - b[1], c[0] - b[0])
    return abs(math.degrees((two - one + math.pi) % (2 * math.pi) - math.pi))


def curve(line):
    """A curve through the points of a line (Catmull-Rom, as cubic pieces); corners stay corners."""
    closed = line[0] == line[-1] and len(line) > 3
    points = line[:-1] if closed else line
    count = len(points)

    def at(i):
        return points[i % count] if closed else points[max(0, min(count - 1, i))]

    def corner(i):
        if closed:
            return False
        return i <= 0 or i >= count - 1 or turn(points[i - 1], points[i], points[i + 1]) > CORNER

    number = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    d = f"M{number(points[0][0])} {number(points[0][1])}"
    for i in range(count if closed else count - 1):
        p1, p2 = at(i), at(i + 1)
        p0 = p1 if corner(i) else at(i - 1)
        p3 = p2 if corner(i + 1) else at(i + 2)
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += "C" + " ".join(number(v) for v in (*c1, *c2, *p2))
    return d


def main(source):
    font = ET.parse(source).getroot().find(".//s:font", SVG)
    glyphs, top, bottom = {}, 0, 0
    for glyph in font.findall("s:glyph", SVG):
        char = glyph.get("unicode")
        if not char or len(char) != 1 or not 32 < ord(char) < 127:
            continue
        kept = []
        for line in lines_of(glyph.get("d")):
            doubles = any(not is_dot(line) and all(near(point, other) <= DOUBLE for point in line) for other in kept)
            if not doubles:
                kept.append(line)
        kept = [line for line in kept if not is_dot(line)] + [line for line in kept if is_dot(line)]
        if not kept:
            continue
        high = min(y for line in kept for _, y in line)
        low = max(y for line in kept for _, y in line)
        top, bottom = min(top, high), max(bottom, low)
        glyphs[char] = {"adv": float(glyph.get("horiz-adv-x", font.get("horiz-adv-x"))), "top": high, "bottom": low,
                        "strokes": [curve(line) for line in kept]}
    data = {"notice": NOTICE, "em": float(font.find("s:font-face", SVG).get("units-per-em")), "glyphs": dict(sorted(glyphs.items()))}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{OUT.name}: {len(glyphs)} letters, {sum(len(g['strokes']) for g in glyphs.values())} lines, from y {top:g} to {bottom:g}, {OUT.stat().st_size // 1000} kB")


if __name__ == "__main__":
    main(sys.argv[1])
