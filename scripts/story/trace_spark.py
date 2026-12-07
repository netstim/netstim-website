#!/usr/bin/env python3
"""Redraw the masthead of the Home story's newspapers, "The Spark", as a vector (assets/media/the-spark.svg).

    python3 scripts/story/trace_spark.py thespark_logo.png

The source is the lab's own lettering: black on a clear ground. Its shapes are followed along the edge of the
ink (see `outline` in tracing.py) and written as one path; nothing is redrawn. The drawing is cut to the ink
with MARGIN pixels around it.
Needs numpy, scipy, Pillow and contourpy.
"""
import pathlib
import sys

import numpy as np
from PIL import Image

from tracing import outline

INK = "#1c1b19"  # the ink of the newspapers (.story-paper in assets/css/story.css)
OUT = pathlib.Path(__file__).resolve().parents[2] / "assets" / "media" / "the-spark.svg"
MARGIN = 12  # px of the source


def main(source):
    ink = np.asarray(Image.open(source).convert("RGBA"))[..., 3] >= 128
    rows, columns = np.flatnonzero(ink.any(axis=1)), np.flatnonzero(ink.any(axis=0))
    left, top = max(columns[0] - MARGIN, 0), max(rows[0] - MARGIN, 0)
    ink = ink[top:rows[-1] + MARGIN + 1, left:columns[-1] + MARGIN + 1]
    d, points = outline(ink)
    height, width = ink.shape
    OUT.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}"><path fill="{INK}" fill-rule="evenodd" d="{d}"/></svg>\n')
    print(f"{OUT.name}: {width} x {height}, {points} points, {OUT.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main(sys.argv[1])
