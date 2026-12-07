"""What the scripts of this folder that redraw a logo share: turning an area of a picture into the outline of
an SVG path. Needs numpy, scipy and contourpy (which comes with matplotlib)."""
import contourpy
import numpy as np
from scipy import ndimage


def thin(points, tolerance):
    """Fewer points of a line, none of the others farther than `tolerance` from it (Douglas-Peucker)."""
    keep = np.zeros(len(points), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d = points[b] - points[a]
        length = np.hypot(*d)
        rest = points[a + 1:b] - points[a]
        dist = np.hypot(rest[:, 0], rest[:, 1]) if length < 1e-9 else np.abs(rest[:, 0] * d[1] - rest[:, 1] * d[0]) / length
        i = int(dist.argmax())
        if dist[i] > tolerance:
            keep[a + 1 + i] = True
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return points[keep]


def outline(area, tolerance=0.7, grow=False, specks=60, scale=1, shift=(0, 0), blur=0.8):
    """The path data of an area (a picture of true and false): its edges as closed rings, for fill-rule
    evenodd, and how many points they have. The edge runs where the slightly blurred area is half covered,
    so it is smooth and keeps the area's size; `grow` moves it a pixel outwards (for an area that lies under
    lines, so no gap shows). Patches smaller than `specks` pixels are left out: they are the mixed pixels
    along another colour's edge. Coordinates are the picture's pixels (a pixel's middle is at .5), times
    `scale` (for an area that was enlarged first) and moved by `shift` (for one cut out of a larger picture).
    The area may also be given as how much of each pixel it covers, 0 to 1. `blur` is how much the area
    is blurred, in pixels: more for a large shape with a calm edge, whose pixel steps should not show."""
    mask = area.astype(np.float32)
    labels, count = ndimage.label(mask > 0)
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    mask[np.isin(labels, 1 + np.flatnonzero(sizes < specks))] = 0
    soft = ndimage.gaussian_filter(mask, blur)
    if grow:
        soft = ndimage.gaussian_filter(ndimage.grey_dilation(soft, size=3), 0.6)
    d, total = [], 0
    for ring in contourpy.contour_generator(z=soft, line_type="Separate").lines(0.5):
        ring = thin((np.asarray(ring) + 0.5) * scale + shift, tolerance)
        if len(ring) < 3:
            continue
        total += len(ring)
        d.append("M" + "L".join(f"{x:.1f} {y:.1f}".replace(".0", "") for x, y in ring) + "Z")
    return "".join(d), total
