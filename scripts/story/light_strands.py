#!/usr/bin/env python3
"""The light on the strands of the live picture of the brain, which of them can be seen at all, and when each is traced.

    python3 scripts/story/light_strands.py WORK          (numpy, scipy, torch; a graphics processor helps)

After prepare_scene.py, prepare_wiring.py and blender_light.py. The page draws every strand as a round cable in the light of two
lamps (assets/js/story/scene.js). What it cannot work out is how much of that light gets through all the other strands: that is
done here, for every point, with a fog as thick as the strands are close. And as a cable that lies behind others is never seen, only
those parts are kept that can be seen from somewhere on the camera's way (WAYS, which must cover those of shot.js).

The page traces the strands before one's eyes, as tractography does. When it gets to a point of them is worked out here too (`traced`): a
trace sets out from the electrode's contact, follows the strands, and goes over from one to those beside it, for which it takes longer.

Writes WORK/strands.npz, for each SET its strands: `points` (mm), how many each has (`counts`), whether its first and its last
point are the strand's own ends or only where it goes out of sight (`whole`), its `kinds` (the tract's colour), and for each
point `sun` and `room`, how much of the first lamp and of the light from everywhere gets there (0 to 1):

tracts  the FOCUS atlas's tracts, of its left half, with its nuclei (light.npz)
half    the left half of the connectome, cut at the middle of the brain (wires.npz); both as one sees them from the right
site    the streamlines that pass the electrode's active contact

`name:when`, for each point: how long the way of the trace is until it gets there (mm).

`palette`: the colours that the kinds of `tracts` mean; `faces|name`: which triangles of a nucleus can be seen.
"""
import sys
from pathlib import Path

import numpy as np
import torch
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

device = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
RADIUS = {"tracts": .2, "half": .155, "site": .3}  # mm, as in scene.js
FAR = 2.139  # as in scene.js
PICTURE = (804, 860)  # px, about as fine as a phone or a wide window shows it
# where the camera goes: degrees round and up, mm across the picture and in its middle
WAYS = {
    "tracts": [(a, e, 134, (-10, -10, 10)) for a in range(92, 158, 5) for e in (11, 20, 30)] + [(a, 27, 78, (-12, -9, 3)) for a in range(124, 158, 8)] + [(a, e, 134, (0, -10, 7)) for a in range(157, 266, 7) for e in (11, 18)],
    "half": [(a, e, 182, (0, -12, 13)) for a in range(62, 136, 5) for e in (8, 15, *((22, 29) if a > 100 else ()))],
}
SHOWN = {"tracts": 13, "half": 36}  # px that a piece must have on all of these together
CONTACT = np.array([-12.3, -12.9, -6.6])  # as in scene.js
# the trace: how near the contact a strand must come to be one of the first (mm); how far another may lie beside it (mm), how many of
# those are asked, and how much longer the way to it is than along a strand: so many times, and so many mm more
STRIDE = 10
NEAR, BESIDE, MANY, ACROSS, CHANGE = {"tracts": 3.5, "half": 9, "site": 4}, {"tracts": 3.2, "half": 1.7, "site": 3}, 8, 2.6, .4
# (the tracts that end in the striatum are out of sight in it, but for stubble all over it)
HIDDEN = ("cd_to_", "put_to_", "cm_to_put", "pf_to_cau", "pf_to_put")
STUB, FEW = 4.5, 12  # what of a tract only pokes through a nucleus is left out: pieces shorter than that (mm), and tracts with fewer pieces to be seen
FINE = {"tracts": .07, "half": .1, "site": .1}  # mm: how closely a strand is followed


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


def towards(azimuth, elevation):
    a, e = np.radians(azimuth), np.radians(elevation)
    return np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)])


KEY = towards(130, 52)  # the first lamp, as in scene.js and blender_light.py


def traced(lines, near, beside):
    """for each line, how long the way of a trace from the contact is to each of its points (mm). Each has one point from which it is
    traced, the one that is reached first; from there it goes on both ways"""
    P, counts = np.vstack(lines), np.array([len(line) for line in lines])
    ends, of = np.cumsum(counts), np.repeat(np.arange(len(lines)), counts)
    i = np.setdiff1d(np.arange(len(P)), ends - 1)
    far, to = cKDTree(P).query(P, k=MANY + 1, distance_upper_bound=beside, workers=-1)
    a, b, far = np.repeat(np.arange(len(P)), MANY + 1), to.ravel(), far.ravel()
    a, b, far = a[b < len(P)], b[b < len(P)], far[b < len(P)]
    other = of[a] != of[b]
    way = coo_matrix((np.r_[np.linalg.norm(P[i + 1] - P[i], axis=1), far[other] * ACROSS + CHANGE], (np.r_[i, a[other]], np.r_[i + 1, b[other]])), (len(P),) * 2).tocsr()
    when = dijkstra(way, directed=False, indices=np.flatnonzero(np.linalg.norm(P - CONTACT, axis=1) < near), min_only=True)
    # (what no strand leads to comes a little after what is nearest to it)
    lost = ~np.isfinite(when)
    if lost.any():
        far, to = cKDTree(P[~lost]).query(P[lost], workers=-1)
        when[lost] = when[~lost][to] + ACROSS * far
    out = []
    for line, t in zip(lines, np.split(when, ends[:-1])):
        along, k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))], t.argmin()
        out.append(t[k] + np.abs(along - along[k]))
    return out


def around(way, degrees, n):
    """n directions within so many degrees of one"""
    u = np.cross(way, [0, 0, 1.])
    u /= np.linalg.norm(u)
    v = np.cross(way, u)
    k, a = np.sqrt((np.arange(n) + .5) / n) * np.tan(np.radians(degrees)), np.arange(n) * 2.39996
    out = way + k[:, None] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v)
    return out / np.linalg.norm(out, axis=1)[:, None]


def everywhere(n):
    i = np.arange(n) + .5
    z, a = 1 - 2 * i / n, np.pi * (1 + 5 ** .5) * i
    r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(a), r * np.sin(a), z], 1)


class Fog:
    """what is in the way of the light, per mm, in cubes of `cell` mm"""

    def __init__(self, P, cell):
        self.low, self.cell = P.min(0) - 3, cell
        self.n = np.ceil((P.max(0) + 3 - self.low) / cell).astype(int) + 1
        self.d = np.zeros(self.n, "f4")

    def lines(self, lines, radius, step=.5):
        for a in range(0, len(lines), 2000):
            P, W = [], []
            for line in lines[a:a + 2000]:
                along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
                n = max(2, int(along[-1] / step))
                t = (np.arange(n) + .5) / n * along[-1]
                P.append(np.stack([np.interp(t, along, line[:, i]) for i in range(3)], 1))
                W.append(np.full(n, along[-1] / n))
            q = (np.vstack(P) - self.low) / self.cell
            w = np.concatenate(W) * 2 * radius * .785 / self.cell ** 3
            i = np.floor(q).astype(int)
            f = q - i
            for c in range(8):
                o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
                np.add.at(self.d, tuple((i + o).T), np.prod(np.where(o, f, 1 - f), 1) * w)

    def solid(self, V, F, thick=2.5):
        P, _ = skin(V, F, self.cell / 3)
        i = np.floor((P - self.low) / self.cell).astype(int)
        i = i[((i >= 0) & (i < self.n)).all(1)]
        self.d[tuple(i.T)] = np.maximum(self.d[tuple(i.T)], thick)

    def through(self, P, ways, far):
        """for each point, the mean over all `ways` (their weights last) of the light that gets through"""
        d, n = torch.tensor(self.d, device=device).reshape(-1), [int(x) for x in self.n]
        p = torch.tensor(((P - self.low) / self.cell).astype("f4"), device=device)
        steps = [.5]
        while steps[-1] < far:
            steps.append(steps[-1] + max(self.cell, steps[-1] * .12))
        steps, out = np.array(steps), 0
        for *way, weight in ways:
            s, way = torch.zeros(len(P), device=device), torch.tensor(np.array(way, "f4"), device=device)
            for middle, wide in zip((steps[1:] + steps[:-1]) / 2, np.diff(steps)):
                q = torch.round(p + way * float(middle / self.cell)).long()
                inside = ((q >= 0) & (q < torch.tensor(n, device=device))).all(1)
                q = torch.minimum(q.clamp(min=0), torch.tensor(n, device=device) - 1)
                s += torch.where(inside, d[(q[:, 0] * n[1] + q[:, 1]) * n[2] + q[:, 2]], torch.zeros_like(s)) * float(wide)
            out = out + torch.exp(-s) * float(weight)
        return (out / sum(w[3] for w in ways)).cpu().numpy()

    def light(self, P, key, far=60):
        room = everywhere(40)
        flat = np.ones(8)
        return (np.clip(self.through(P, np.c_[around(key, 9, 8), flat], far), 0, 1),
                np.clip(self.through(P, np.c_[room, 1 + .35 * room[:, 2]], 40), 0, 1))


def skin(V, F, step):
    """points all over a surface, and the triangle of each"""
    r = np.random.default_rng(0)
    A, B, C = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    area = np.linalg.norm(np.cross(B - A, C - A), axis=1) / 2
    n = max(100, int(area.sum() / step ** 2))
    t = r.choice(len(F), n, p=area / area.sum())
    u, v = r.random(n), r.random(n)
    over = u + v > 1
    u[over], v[over] = 1 - u[over], 1 - v[over]
    return A[t] + u[:, None] * (B - A)[t] + v[:, None] * (C - A)[t], t


def views(q, radius, ways):
    """the points q in the pictures along the way: how far to the right and down (px), how far away (mm), how wide (px)"""
    w, h = PICTURE
    for azimuth, elevation, across, centre in ways:
        out = towards(azimuth, elevation)
        x = np.cross([0, 0, 1.], out)
        x /= np.linalg.norm(x)
        view = torch.tensor(np.stack([x, np.cross(out, x), out], 1).astype("f4"))
        r = (q - torch.tensor(np.array(centre, "f4"))) @ view
        deep = across * FAR - r[:, 2]
        scale = FAR * w / deep  # px to a mm
        yield r[:, 0] * scale + w / 2, h / 2 - r[:, 1] * scale, deep, scale * radius


def pixel(u, v):
    w, h = PICTURE
    a, b = torch.floor(u), torch.floor(v)
    return (b * w + a).long(), (a >= 0) & (a < w) & (b >= 0) & (b < h)


def seen(lines, radius, ways, least, solids=()):
    """for each line, which of its points can be seen from anywhere on the way, in front of the `solids` (V, F)"""
    counts = np.array([len(line) for line in lines])
    P = np.vstack(lines)
    last = np.zeros(len(P), bool)
    last[np.cumsum(counts) - 1] = True
    i = np.flatnonzero(~last)
    long = np.linalg.norm(P[i + 1] - P[i], axis=1)
    n = np.maximum(1, np.ceil(long / .3)).astype(int)
    of = np.repeat(i, n)
    t = (np.arange(n.sum()) - np.repeat(np.r_[0, np.cumsum(n)[:-1]], n) + .5) / np.repeat(n, n)
    Q = P[of] + t[:, None] * (P[of + 1] - P[of])
    first = np.cumsum([len(P)] + [len(F) for _, F in solids])
    skins = [skin(V, F, .13) for V, F in solids]
    q = torch.tensor(np.vstack([Q] + [S for S, _ in skins]).astype("f4"))
    of = torch.tensor(np.concatenate([of] + [a + t for a, (_, t) in zip(first, skins)]))
    count, (w, h) = torch.zeros(int(first[-1])), PICTURE
    for u, v, deep, wide in views(q, radius, ways):
        nearest, hits = torch.full((w * h,), 1e9), []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                a, b = torch.floor(u) + dx, torch.floor(v) + dy
                ok = (a >= 0) & (a < w) & (b >= 0) & (b < h) & ((a + .5 - u).abs() <= wide.clamp(min=.5)) & ((b + .5 - v).abs() <= wide.clamp(min=.5))
                at = (b[ok] * w + a[ok]).long()
                nearest.scatter_reduce_(0, at, deep[ok], "amin")
                hits.append((at, deep[ok], of[ok]))
        for at, d, o in hits:
            count.index_add_(0, o, (d <= nearest[at] + .05).float())
    ok = count.numpy()[:len(P)] >= least
    ok[1:] |= ok[:-1] & ~last[:-1]  # (a piece is seen, not a point: both its ends)
    return np.split(ok, np.cumsum(counts)[:-1])


def faces(solids, ways):
    """for each of the `solids` (V, F) which triangles can be seen from anywhere on the way, when nothing else is there"""
    skins = [skin(V, F, .13) for V, F in solids]
    first = np.cumsum([0] + [len(F) for _, F in solids])
    q = torch.tensor(np.vstack([S for S, _ in skins]).astype("f4"))
    of = torch.tensor(np.concatenate([a + t for a, (_, t) in zip(first, skins)]))
    count = torch.zeros(int(first[-1]))
    for u, v, deep, _ in views(q, 0, ways):
        at, ok = pixel(u, v)
        nearest = torch.full((PICTURE[0] * PICTURE[1],), 1e9).scatter_reduce(0, at[ok], deep[ok], "amin")
        count.index_add_(0, of[ok], (deep[ok] <= nearest[at[ok]] + .1).float())
    out = []
    for (V, F), some in zip(solids, np.split(count.numpy(), first[1:-1])):
        # (and those beside them)
        corner = np.zeros(len(V), bool)
        corner[F[some >= 1]] = True
        out.append(corner[F].any(1))
    return out


def pieces(lines, ok, kinds, when, room=1, least=0):
    """the parts of the lines that can be seen, with a little more on either side, if that is `least` mm or more"""
    out, whole, of, then = [], [], [], []
    for line, seen_, kind, t in zip(lines, ok, kinds, when):
        s = np.convolve(seen_, np.ones(2 * room + 1), "same") > 0
        edges = np.flatnonzero(np.diff(np.r_[0, s, 0]))
        for a, b in zip(edges[::2], edges[1::2]):
            if b - a > 1 and np.linalg.norm(np.diff(line[a:b], axis=0), axis=1).sum() >= least:
                for c in range(a, b - 1, 250):
                    d = min(b, c + 251)
                    out.append(line[c:d])
                    whole.append((c == 0) + 2 * (d == len(line)))
                    of.append(kind)
                    then.append(t[c:d])
    return out, np.array(whole), np.array(of), then


if __name__ == "__main__":
    work = Path(sys.argv[1])
    out = {}

    def keep(name, lines, whole, kinds, when, sun, room):
        # (in no order, so that a slow phone can leave some out)
        order = np.random.default_rng(1).permutation(len(lines))
        at = np.cumsum([len(line) for line in lines])[:-1]
        sun, room = (np.concatenate([part[i] for i in order]) for part in (np.split(sun, at), np.split(room, at)))
        lines, whole, kinds, when = [lines[i] for i in order], np.asarray(whole)[order], np.asarray(kinds)[order], np.concatenate([when[i] for i in order])
        out.update({f"{name}:points": np.concatenate(lines).astype("f4"), f"{name}:counts": np.array([len(line) for line in lines]),
                    f"{name}:whole": np.asarray(whole), f"{name}:kinds": np.asarray(kinds), f"{name}:when": when.astype("f4"), f"{name}:sun": sun, f"{name}:room": room})
        print(f"{name}: {len(lines)} strands, {sum(map(len, lines))} points, traced in {when.max():.0f} mm")

    def thinner(lines, name):
        """fewer points, as many as the way of a line needs, and when each is traced"""
        when = traced(lines, NEAR[name], BESIDE[name])
        points = [simplify(line, FINE[name]) for line in lines]
        # (where the trace sets out there must be one, and none farther from the next than STRIDE: scene.js, FOLD)
        points = [np.union1d(some, [t.argmin()]) for some, t in zip(points, when)]
        points = [np.unique(np.concatenate([np.linspace(a, b, 1 + max(1, int(np.ceil(abs(t[b] - t[a]) / STRIDE)))).round().astype(int)
                                            for a, b in zip(some[:-1], some[1:])])) for some, t in zip(points, when)]
        return [line[some] for line, some in zip(lines, points)], [t[some] for t, some in zip(when, points)]

    data, light = np.load(work / "tracts.npz"), np.load(work / "light.npz")
    shown = np.array([str(name).endswith("-left") and not str(name).startswith(HIDDEN) for name in data["names"]])[data["kinds"]]
    lines = [line for line, there in zip(np.split(data["points"].astype("f8"), np.cumsum(data["counts"])[:-1]), shown) if there]
    names = [n for n in light["names"] if f"C|{n}:V" in light]
    solids = [(light[f"C|{n}:V"].astype("f8"), light[f"C|{n}:F"]) for n in names]
    fog = Fog(np.vstack(lines), .6)
    fog.lines(lines, RADIUS["tracts"])
    for V, F in solids:
        fog.solid(V, F)
    tract = data["kinds"][shown]
    thin, when = thinner(lines, "tracts")
    ok = seen(thin, RADIUS["tracts"], WAYS["tracts"], SHOWN["tracts"], solids)
    shown = faces(solids, WAYS["tracts"])
    out |= {f"faces|{n}": of for n, of in zip(names, shown)}
    print(f"faces: {sum(map(np.sum, shown))} of {sum(map(len, shown))}")
    parts, whole, tract, when = pieces(thin, ok, tract, when, least=STUB)
    many = np.bincount(tract)[tract] >= FEW
    print("left out:", ", ".join(sorted({str(data["names"][i]) for i in tract[~many]})))
    parts, when, whole = [part for part, there in zip(parts, many) if there], [t for t, there in zip(when, many) if there], whole[many]
    palette = {tuple(c): i for i, c in enumerate(sorted({tuple(c) for c in data["colours"].round(3).tolist()}))}
    kinds = np.array([palette[tuple(c)] for c in data["colours"].round(3).tolist()])[tract[many]]
    keep("tracts", parts, whole, kinds, when, *fog.light(np.vstack(parts), KEY, 70))
    out["palette"] = np.array(list(palette))

    # (the atlas's other side has no connectome: other_side.py)
    if (work / "wires.npz").exists():
        data = np.load(work / "wires.npz")
        lines, site = (np.split(data[f"{name}:points"].astype("f8"), np.cumsum(data[f"{name}:counts"])[:-1]) for name in ("half", "site"))
        fog = Fog(np.vstack(lines), .8)
        fog.lines(lines, RADIUS["half"])
        thin, when = thinner(lines, "half")
        parts, whole, kinds, when = pieces(thin, seen(thin, RADIUS["half"], WAYS["half"], SHOWN["half"]), np.zeros(len(thin), int), when, 0)
        keep("half", parts, whole, kinds, when, *fog.light(np.vstack(parts), KEY))
        # (the site's lie in front of it, in the open: they stand in their own shadow only)
        alone = Fog(np.vstack(site), .8)
        alone.lines(site, RADIUS["site"])
        parts, when = thinner(site, "site")
        keep("site", parts, np.full(len(parts), 3), np.zeros(len(parts), int), when, *alone.light(np.vstack(parts), KEY))
    np.savez_compressed(work / "strands.npz", **out)
