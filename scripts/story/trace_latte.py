#!/usr/bin/env python3
"""Redraw the Stimu-Latte logo as vectors in parts, so that the Home story can bring them in one by one:
the cup (assets/media/story-latte-cup.svg) and the lettering (assets/media/story-latte-name.svg).

    python3 scripts/story/trace_latte.py assets/media/5d84ece1bc6e-Stimulate_logo-2-1500x430.png

The source is the journal club's logo as a picture of flat colours on a tan ground, 1500 px wide. Nothing is
redesigned: every shape is followed along its edge (see `outline` in tracing.py) and filled with its colour.

The cup's drawing, from the back to the front, each a group with a class that the stylesheet and the script
use (assets/css/story.css, assets/js/home-story.js):
  is-cup     the cup: its shadow, its body, its rim
  is-inside  the dark inside of the cup, as wide as the coffee, which hides it when it is all there
  is-coffee  the coffee: the darker edge, the surface
  is-art     the brain in the milk foam
  is-lead    the electrode that stirs it: drawn, not traced (lead_svg), in is-dip, which shows it only above
             the coffee. Its shaft is there twice, one of them shown: is-shaft runs on and is cut by the edge
             of the tan ground, is-stirrer ends above the cup, for the logo on a page without that ground
Each colour's area takes in the areas that lie on it, so no gap can show between two colours. Where the
electrode covers the cup, the coffee and the brain, their shapes are closed under it (`mend`), because the
electrode comes in last.

The electrode is not followed but measured and drawn anew: a straight strip (AXIS: its direction, MIDDLE: a
point on its centre line, the numbers below: its stripes and its four contacts). The picture cuts it off at
its upper edge; here it runs on for LONGER px as a plain shaft, so that it can come in from outside the
window. Only its lower end, where it dips into the coffee, is followed from the picture: the strip and
that end together are the outline that the stripes are cut to (a clipPath).

The lettering: its three lines keep their places. The first is white, the others navy; the letters of the
name are a path each (class is-name), so they can come in one after the other.

Needs numpy, scipy, Pillow and contourpy.
"""
import pathlib
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from tracing import outline

MEDIA = pathlib.Path(__file__).resolve().parents[2] / "assets" / "media"
TAN = (197, 156, 107)  # the ground (.community-item__art--latte, .story-media--latte)
COLOURS = {"white": (254, 254, 254), "body": (22, 48, 64), "rim": (32, 59, 75), "shadow": (14, 34, 46),
           "coffee": (192, 106, 29), "edge": (149, 80, 14), "brain": (247, 186, 112), "black": (33, 35, 34),
           "grey": (162, 173, 180), "tan": TAN}
CUP_FROM = 985          # px: the cup begins here; the lettering lies left of it (its colon reaches over)
LINES = (160, 310)      # px: the lettering's first line ends above the first, its second above the second
# the electrode, in px of the picture
AXIS = np.array([0.55655, -0.83082])     # its direction, upwards
MIDDLE = np.array([1334.27, 20.0])       # a point on its centre line
HALF = 17.4                              # half its width
GREY = (-11.5, -3.5)                     # across it, from its left edge: the light stripe
BLACK = (8.5, HALF + 2)                  # and the dark edge
BANDS = [(-88.5, -71.5), (-55.5, -38.5), (-22.5, -5.5), (10.5, 27.5)]  # along it, from MIDDLE: the contacts
TIP = -120              # along it: below this the picture decides where the electrode ends
REACH = 120             # px: the radius of the disc that closes the cup and the coffee under the electrode
REACH_FOAM = 40         # px: and the brain
LONGER = 1100           # px that the shaft runs on beyond the picture
ZOOM = 3                # fine shapes are followed in a picture enlarged this much



def lead_svg(entry=(1258.0, 132.0), axis=(0.55655, -0.83082), half=10.5, stirrer=236.0):
    """The DBS lead of the journal club's cup, drawn (not traced): a thin dark cylinder with a highlight, four
    metal ring contacts near its end and a round tip. `entry` is where it enters the coffee: the surface cuts
    it between its second and third contact, so two contacts and the tip are under the coffee (not drawn
    there: the group is-dip shows the lead only above the surface). `stirrer`: how far above the surface the
    shorter shaft ends, round."""
    down = (-axis[0], -axis[1])
    normal = (-axis[1], axis[0])
    at = lambda s, o: (entry[0] + down[0] * s + normal[0] * o, entry[1] + down[1] * s + normal[1] * o)
    quad = lambda s1, s2, o1, o2: "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in (at(s1, o1), at(s2, o1), at(s2, o2), at(s1, o2))) + "Z"
    ring, gap = 20.0, 13.0                      # a contact's length, and the insulation between two
    first = gap / 2                             # the second contact begins this far under the surface
    contacts = [first + ring + gap, first, -first - ring, -first - 2 * ring - gap]   # where each begins, the lowest first
    tip = contacts[0] + ring + 9                # the middle of the round tip
    far = -1300.0
    cx, cy = at(tip, 0)
    ex, ey = at(-stirrer, 0)
    light = lambda start: f'<path fill="#3d5a6d" d="{quad(start, tip, -half + 3.2, -half + 6.4)}"/>'
    parts = [f'<circle fill="#1f3646" cx="{cx:.1f}" cy="{cy:.1f}" r="{half:.1f}"/>',
             f'<g class="is-shaft"><path fill="#1f3646" d="{quad(far, tip, -half, half)}"/>{light(far)}</g>',
             f'<g class="is-stirrer"><circle fill="#1f3646" cx="{ex:.1f}" cy="{ey:.1f}" r="{half:.1f}"/>'
             f'<path fill="#1f3646" d="{quad(-stirrer, tip, -half, half)}"/>{light(-stirrer)}</g>']
    for s in contacts:
        parts += [f'<path fill="#b9c3c9" d="{quad(s, s + ring, -half - 0.6, half + 0.6)}"/>',
                  f'<path fill="#eef2f4" d="{quad(s, s + ring, -half + 2.4, -half + 7.2)}"/>',
                  f'<path fill="#7e8b93" d="{quad(s, s + ring, half - 3.4, half + 0.6)}"/>']
    x, y = entry
    return (f'<clipPath id="story-latte-lead"><path d="M{x - 900:.0f} {y - 1400:.0f}H{x + 1100:.0f}V{y:.1f}H{x - 900:.0f}Z"/></clipPath>'
            f'<g class="is-dip" clip-path="url(#story-latte-lead)"><g class="is-lead">{"".join(parts)}</g></g>')

def hexa(colour):
    return "#%02x%02x%02x" % tuple(colour)


def wide(mask, by):
    return ndimage.distance_transform_edt(~mask) <= by


def mend(mask, lead, by):
    """A shape closed where the electrode covers it: what a disc of radius `by` cannot reach from outside,
    under the electrode only. The larger the disc, the straighter the edge it leaves across a gap."""
    edge = int(by) + 2
    grown = wide(np.pad(mask, edge), by)
    closed = (ndimage.distance_transform_edt(grown) > by)[edge:-edge, edge:-edge]
    return mask | (closed & wide(lead, 2) & ~mask)


def solid(mask, largest=1500):
    """A shape without its small holes (the mixed pixels where two colours on it meet); a hole larger
    than `largest` px is a real one: the cup's handle."""
    holes, count = ndimage.label(ndimage.binary_fill_holes(mask) & ~mask)
    sizes = ndimage.sum(np.ones_like(holes), holes, range(1, count + 1))
    return mask | np.isin(holes, 1 + np.flatnonzero(sizes <= largest))


def share(picture, colour, ground):
    """How much of each pixel a colour covers on a ground (the mixed pixels along an edge say where it runs)."""
    way = np.subtract(colour, ground, dtype=float)
    return np.clip((picture - ground) @ way / (way @ way), 0, 1)


def fine(cover, **options):
    """The outline of an area given as cover, followed in an enlarged picture."""
    large = ndimage.zoom(cover, ZOOM, order=1)
    large[large < 0.1] = 0
    return outline(large, scale=1 / ZOOM, tolerance=0.25, **options)


def main(source):
    picture = np.asarray(Image.open(source).convert("RGB")).astype(float)
    height, width = picture.shape[:2]
    names = list(COLOURS)
    nearest = np.argmin([((picture - COLOURS[name]) ** 2).sum(2) for name in names], axis=0)
    is_ = lambda *which: np.isin(nearest, [names.index(name) for name in which])
    ys, xs = np.mgrid[0:height, 0:width]
    points = 0

    # ---- the lettering
    white = share(picture, COLOURS["white"], TAN)
    white[:, CUP_FROM + 30:] = 0
    white[LINES[0]:] = 0
    navy = share(picture, COLOURS["body"], TAN)
    navy[:, CUP_FROM:] = 0
    name, claim = navy.copy(), navy.copy()
    name[:LINES[0]] = name[LINES[1]:] = 0
    claim[:LINES[1]] = 0
    line_d, n = fine(white, specks=30)
    points += n
    claim_d, n = fine(claim, specks=30)
    points += n
    letters, count = ndimage.label(name > 0.3)
    spans = sorted((np.flatnonzero((letters == k).any(0))[[0, -1]].tolist(), k) for k in range(1, count + 1) if (letters == k).sum() > 40)
    name_d = []
    for _, k in spans:
        d, n = fine(np.where(wide(letters == k, 2), name, 0), specks=30)
        points += n
        name_d.append(d)
    inked = (white > 0.3) | (navy > 0.3)
    left, right = np.flatnonzero(inked.any(0))[[0, -1]]
    top, bottom = np.flatnonzero(inked.any(1))[[0, -1]]
    box = f"{left - 4} {top - 4} {right - left + 9} {bottom - top + 9}"
    (MEDIA / "story-latte-name.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" fill-rule="evenodd">'
        f'<path class="is-line" fill="#fff" d="{line_d}"/>'
        f'<g class="is-name" fill="{hexa(COLOURS["body"])}">{"".join(f"""<path d="{d}"/>""" for d in name_d)}</g>'
        f'<path class="is-claim" fill="{hexa(COLOURS["body"])}" d="{claim_d}"/></svg>\n')
    print(f"story-latte-name.svg: box {box}, {len(name_d)} letters in the name")

    # ---- the electrode: where it is in the picture
    normal = np.array([-AXIS[1], AXIS[0]])
    along = (xs - MIDDLE[0]) * AXIS[0] + (ys - MIDDLE[1]) * AXIS[1]
    across = (xs - MIDDLE[0]) * normal[0] + (ys - MIDDLE[1]) * normal[1]
    strip = np.abs(across) <= HALF + 0.5
    lead = strip & ((along > TIP) | ~is_("coffee", "edge", "brain", "tan")) & (xs >= CUP_FROM)
    lead = ndimage.binary_opening(lead, iterations=2) & (ndimage.label(lead)[0] == ndimage.label(lead)[0][int(MIDDLE[1]), int(MIDDLE[0])])

    # ---- the cup, the coffee, the brain: each colour's area with those that lie on it, closed under the electrode
    def layer(*which):
        area = is_(*which) & (xs >= CUP_FROM) & ~lead
        area = solid(ndimage.binary_opening(area, structure=np.ones((3, 3))))
        return solid(mend(area, lead, REACH))

    cup = {"shadow": layer("shadow", "body", "rim", "coffee", "edge", "brain", "black", "grey"),
           "body": layer("body", "rim", "coffee", "edge", "brain"),
           "rim": layer("rim", "coffee", "edge", "brain")}
    coffee = {"edge": layer("edge", "coffee", "brain"), "coffee": layer("coffee", "brain")}
    # the brain's fine furrows: from how much of a pixel the foam covers, inside the coffee
    inside = ndimage.binary_erosion(coffee["coffee"], iterations=2)
    foam = share(picture, COLOURS["brain"], COLOURS["coffee"]) * (inside & ~wide(lead, 1))
    large = ndimage.zoom(foam, ZOOM, order=3) > 0.5
    large = mend(large, ndimage.zoom(lead.astype(float), ZOOM, order=1) > 0.5, REACH_FOAM * ZOOM)
    parts = {}
    for key, area in {**cup, **coffee}.items():
        parts[key], n = outline(area, tolerance=0.2, specks=200, blur=1.5)
        points += n
    parts["brain"], n = outline(large, scale=1 / ZOOM, tolerance=0.2, specks=200)
    points += n

    # ---- the electrode: its outline (the picture's lower end, then the strip, far beyond the picture) and its stripes
    at = lambda t, o: MIDDLE + AXIS * t + normal * o
    end = BANDS[-1][1] + LONGER
    quad = lambda t1, t2, o1, o2: [at(t1, o1), at(t2, o1), at(t2, o2), at(t1, o2)]
    path = lambda corners: "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in corners) + "Z"
    # its outline: the strip itself, and below it the picture's last few px before the end, their steps smoothed
    low_end = ndimage.gaussian_filter(ndimage.zoom((lead & (along < TIP - 12)).astype(float), ZOOM, order=1), ZOOM * 0.8)
    end_d, n = outline(low_end, scale=1 / ZOOM, tolerance=0.2, specks=200)
    points += n
    low = TIP - 80
    stripes = (f'<path fill="{hexa(COLOURS["rim"])}" d="{path(quad(low, end + 9, -HALF - 2, HALF + 2))}"/>'
               f'<path fill="{hexa(COLOURS["grey"])}" d="{path(quad(low, end + 9, *GREY))}"/>'
               f'<path fill="{hexa(COLOURS["black"])}" d="{path(quad(low, end + 9, *BLACK))}"/>'
               + "".join(f'<path fill="#fff" d="{path(quad(a, b, -HALF - 2, BLACK[0]))}"/>' for a, b in BANDS))
    fill = lambda key, colour: f'<path fill="{hexa(COLOURS[colour])}" d="{parts[key]}"/>'
    (MEDIA / "story-latte-cup.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{CUP_FROM} 0 {width - CUP_FROM} {height}" fill-rule="evenodd">'
        f'<g class="is-cup">{fill("shadow", "shadow")}{fill("body", "body")}{fill("rim", "rim")}</g>'
        f'<path class="is-inside" fill="#0a1a24" d="{parts["edge"]}"/>'
        f'<g class="is-coffee">{fill("edge", "edge")}{fill("coffee", "coffee")}</g>'
        f'<g class="is-art">{fill("brain", "brain")}</g>'
        f'{lead_svg()}</svg>\n')
    for file in ("story-latte-cup.svg", "story-latte-name.svg"):
        print(f"{file}: {(MEDIA / file).stat().st_size / 1e3:.0f} kB")
    print(f"{points} points in all")


if __name__ == "__main__":
    main(sys.argv[1])
