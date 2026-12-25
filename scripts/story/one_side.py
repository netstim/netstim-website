"""One side of a symptom circuit's picture (draw_circuits.py), for pack_scene.py.

The phone's picture stays with one side of the brain: the electrode is in the left subthalamic nucleus, and so is what passes it.
The circuits' pictures show both sides at once, in one layer. Whoever has the atlas could draw the left side alone (`side` in
draw_circuits.py); from the pictures it is found again as follows, without a line being drawn that is not in them.

Seen from there, the two sides' lines lie apart at their feet and cross farther up, where those of the left side lean to the right
and those of the right side to the left. So the picture is taken apart by the direction in which its lines run (`oriented`), and
from the row where the two are apart (LEVEL) upwards it is followed, for every place and direction, which side the light there comes
from. What is known besides: where only the one or the other can be (ONLY_LEFT, ONLY_RIGHT), and, below that row, a line between
them (BELOW). A few single lines that run far away from all the others are left out (STRAYS, and what is to the right of OFF_LEFT or
OFF).

All places are rows and columns of a tile of 1024 x 1024 px.
"""
import numpy as np
from scipy import ndimage

SIZE, WAYS, PAD = 1024, 48, 96  # px; how many directions; px of dark around it
LEVEL, APART = 640, (440, 440, 484, 440)  # the row, and the column between the two sides there, in each of the four pictures
# (row, column): left of it there is only the left side, right of it only the right side; and beyond OFF only what has gone astray
ONLY_LEFT = [(0, 340), (70, 360), (110, 368), (180, 394), (300, 424), (400, 462), (500, 486), (600, 474), (640, 440)]
ONLY_RIGHT = [(0, 700), (120, 665), (200, 655), (300, 632), (400, 606), (480, 575), (560, 540), (640, 470)]
OFF_LEFT = [
    [(0, 560), (200, 590), (300, 570), (400, 530), (480, 480), (560, 440), (640, 430), (720, 400), (1023, 400)],
    [(0, 534), (200, 528), (290, 486), (360, 474), (480, 470), (560, 430), (640, 420), (720, 400), (1023, 400)],
    [(0, 620), (120, 606), (220, 566), (320, 544), (430, 526), (520, 490), (600, 452), (640, 474), (690, 452), (720, 400), (1023, 400)],
    [(0, 380), (180, 392), (300, 412), (400, 446), (500, 470), (600, 440), (700, 384), (1023, 380)],
]
OFF = [(0, 1100), (330, 1100), (400, 960), (440, 850), (480, 780), (540, 705), (600, 660), (640, 632), (700, 600), (1023, 590)]
BELOW = [
    [(640, 440), (690, 420), (740, 402), (777, 370), (785, 340), (796, 312), (827, 297), (850, 262), (890, 220), (930, 172), (1000, 110), (1023, 90)],
    [(640, 440), (690, 420), (745, 395), (1023, 380)],
    [(640, 484), (690, 455), (745, 405), (1023, 340)],
    [(640, 440), (705, 400), (735, 370), (775, 330), (820, 305), (1023, 250)],
]
STRAYS = .022, .05  # light around a line, within 10 px, at which it is alone and at which it is not


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def border(points):
    return np.interp(np.arange(SIZE), [row for row, _ in points], [column for _, column in points])[:, None]


def oriented(light):
    """what runs in each of WAYS directions (0: across, then turning down to the right), and what is too broad to run anywhere;
    all of it together is the picture"""
    whole = np.fft.rfft2(np.pad(light, PAD))
    fy, fx = np.fft.fftfreq(SIZE + 2 * PAD)[:, None], np.fft.rfftfreq(SIZE + 2 * PAD)[None]
    along, broad = (np.arctan2(fy, fx) + np.pi / 2) % np.pi, np.exp(-(np.hypot(fx, fy) / .016) ** 2)
    back = lambda part: np.fft.irfft2(whole * part, s=(SIZE + 2 * PAD,) * 2)[PAD:-PAD, PAD:-PAD].astype("f4")
    step = np.pi / WAYS
    off = lambda k: np.abs((along - k * step + np.pi / 2) % np.pi - np.pi / 2) / step
    return np.array([back(np.where(off(k) < 1, np.cos(np.pi / 2 * np.minimum(off(k), 1)) ** 2, 0) * (1 - broad)) for k in range(WAYS)]), back(broad)


def sides(picture, n):
    """of the n-th picture (0 to 1, its lines' light as draw_circuits.py wrote it) the two sides' lines: how much light they add up to"""
    light = -np.log(1 - np.minimum(picture, .996))
    parts, broad = oriented(light)
    strong = ndimage.gaussian_filter(np.maximum(parts, 0), (0, 1.2, 1.2))
    turn, x, y = np.arange(WAYS) * np.pi / WAYS, np.arange(SIZE), np.arange(SIZE)[:, None]
    move = -np.cos(turn) / np.maximum(np.sin(turn), 1e-3)  # px to the right for each one up
    lean = np.degrees(np.arctan(move))
    steep, flat = np.abs(move) < 3.4, smooth(lean, 34, 46)

    left = border(ONLY_LEFT)
    if n == 2:  # (the left side's bundle to the pallidum comes close there)
        left[560:641, 0] = np.interp(np.arange(560, 641), [560, 600, 640], [488, 487, 484])
    here, sure = smooth(x[None], left - 5, left + 3), smooth(x[None], border(ONLY_RIGHT) - 10, border(ONLY_RIGHT) + 10)
    clear = smooth(x[None], left + 55, left + 110)

    # row by row upwards: the side of what is there is that of where it comes from
    of = np.zeros_like(parts)
    of[:, LEVEL] = smooth(x, APART[n] - 4, APART[n] + 4)
    bend = np.array([.1, .8, .1])
    for row in range(LEVEL - 1, -1, -1):
        mine, all_ = np.zeros((2, WAYS, SIZE), "f4")
        for k in np.flatnonzero(steep):
            all_[k] = np.interp(x - move[k], x, strong[k, row + 1])
            mine[k] = all_[k] * np.interp(x - move[k], x, of[k, row + 1])
        mine, all_ = (ndimage.convolve1d(a, bend, axis=0, mode="wrap") for a in (mine, all_))
        around = ndimage.gaussian_filter1d(mine.sum(0), 6) / (ndimage.gaussian_filter1d(all_.sum(0), 6) + 1e-7)
        of[:, row] = np.maximum(np.maximum((mine + 1e-4 * around) / (all_ + 1e-4), flat[:, None] * clear[row]) * here[row], sure[row])
    between = border(BELOW[n])
    below = smooth(x[None], between - 2, between + 2)[LEVEL:]
    of = smooth(of, .3, .75)
    of[:, LEVEL:] = below
    share = lambda of: ndimage.gaussian_filter((strong * of).sum(0), 4) / (ndimage.gaussian_filter(strong.sum(0), 4) + 1e-6)

    # the left side: what is not the right one's, as far as it hangs together (of the thin one, what leans to the left beside the bundle is
    # not its own either)
    mine = share(of)
    mine[LEVEL:] = below
    rest = 1 - of
    rest[~steep, :LEVEL] = (1 - mine)[:LEVEL]
    if n == 0:
        astray = smooth(x[None], left - 12, left + 14) * (1 - smooth(y, LEVEL - 30, LEVEL))
        for k in range(WAYS):
            rest[k] *= 1 - astray * smooth(-lean[k], -3, 6)
    out = np.maximum((parts * rest).sum(0) + broad * (1 - smooth(mine, .35, .85)), 0) * (1 - (smooth(mine, .68, .94) if n == 2 else smooth(mine, .42, .74)))
    out *= smooth(ndimage.gaussian_filter(out, 10), *STRAYS) * (1 - smooth(x[None], border(OFF_LEFT[n]) - 9, border(OFF_LEFT[n]) + 9))

    # the right side: what runs down or flat beside the bundle has gone astray
    beside = smooth(y, 455, 500) * smooth(x[None], left + 75, left + 120) * (1 - smooth(y, 632, 650))
    for k in range(WAYS):
        of[k] *= 1 - beside * max(smooth(-lean[k], 8, 24), smooth(lean[k], 64, 76))
    mine = np.maximum(share(of) * here, sure)
    mine[LEVEL:] = below
    of[~steep, :LEVEL] = mine[:LEVEL]
    right = np.maximum((parts * of).sum(0) + broad * smooth(mine, .35, .85), 0)
    right *= smooth(ndimage.gaussian_filter(right, 10), *STRAYS)
    return out, right * (1 - smooth(x[None], border(OFF) - 14, border(OFF) + 14))


def left_side(picture, n):
    return sides(picture, n)[0]


def right_side(picture, n):
    return sides(picture, n)[1]
