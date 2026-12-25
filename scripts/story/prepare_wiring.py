#!/usr/bin/env python3
"""The connectome of the phone's pictures of the brain, before it is lit (light_strands.py) and packed (pack_scene.py).

    python3 scripts/story/prepare_wiring.py WORK data.mat TEMPLATE          (numpy, scipy, h5py, nibabel)

data.mat is the normative connectome dTOR-985 as Lead-DBS has it, its quarter with 2,955,000 streamlines (Elias et al. 2024,
Sci Data 11:353; CC0, doi.org/10.6084/m9.figshare.24172989): the tracts of 985 people of the Human Connectome Project in MNI space.
TEMPLATE is Lead-DBS's folder for that space (templates/space/MNI152NLin2009bAsym), for its maps of the gray and the white matter
(c1mask.nii, c2mask.nii).

Drawn as they are, so many streamlines look like fur: they end all over the cortex, and lie across each other. As tractography is
usually shown, one sees them in the white matter and its folds, side by side. So of each streamline only what lies in the white
matter of the template is kept (or in the nuclei and the brainstem), and of that only pieces that run as most others do in the same
place; and of those pieces the longest and most orderly first, each only where there is room for it. No streamline is made up or
moved, but for the smoothing.

Writes WORK/wires.npz, pieces of streamlines as `points` (mm, STEP apart) with how many each has (`counts`):

half  the left half of the brain, cut at its middle, and without what points at a reader who looks at it from there (but for what
      crosses the middle: the callosum, the commissures and the pons)
site  SITE of the streamlines that pass within REACH mm of the electrode's active contact
"""
import sys
from pathlib import Path

import h5py
import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

AT = np.array([-12.3, -12.9, -6.6])  # the active contact (scene.js: CONTACT)
MIDDLE, STEP, SMOOTH = .6, .8, 6  # mm, mm, times
BEYOND, POINTING, ORDER = .5, .62, .78  # how far beyond the white matter (mm); the most of a piece's way to the reader; the least that it runs as the others
SHORT, SKIN, FIRST = 32, 3, 4  # mm: a short streamline, of which only what lies that close to the outside; and how much sooner it gets its place
LEAST, APART, ALONE = 9, .31, 32  # mm: how long a piece is at least, how close to another; how many points it has around it at least
SITE, REACH, FRIENDS, BESIDE = 170, 3.0, 12, 1.7
CELL, FIELD = .25, 1.5  # mm: the cubes in which it is noted where a piece lies, and those in which a direction is sought


def read(path):
    """every fourth point of each streamline and its last one; how many that are, and how long it is"""
    with h5py.File(path) as f:
        counts = np.array(f["idx"]).ravel().astype(np.int64)
        ends = np.cumsum(counts)
        points, many, long = [], [], []
        for a in range(0, len(counts), 100000):
            c = counts[a:a + 100000]
            first, last = ends[a] - c[0], ends[a + len(c) - 1]
            P = f["fibers"][:3, first:last].T.astype("f4")
            start, stop = ends[a:a + len(c)] - c - first, ends[a:a + len(c)] - 1 - first
            along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1), dtype="f8")]
            long.append(along[stop] - along[start])
            keep = (np.arange(len(P)) - np.repeat(start, c)) % 4 == 0
            keep[stop] = True
            points.append(P[keep])
            many.append(np.add.reduceat(keep, start))
    return np.concatenate(points), np.concatenate(many).astype(np.int64), np.concatenate(long)


class Room:
    """how far a place is outside of where fibres run (mm; less than nothing: inside)"""

    def __init__(self, folder):
        gray, white = (nib.load(Path(folder) / f"{name}.nii") for name in ("c1mask", "c2mask"))
        self.low, self.size = white.affine[:3, 3], white.affine[0, 0]
        gray, white = (np.asanyarray(image.dataobj) > .5 for image in (gray, white))
        x, y, z = (self.low[i] + self.size * np.arange(white.shape[i]).reshape([-1 if i == k else 1 for k in range(3)]) for i in range(3))
        parts, n = ndimage.label(white)
        white = np.isin(parts, 1 + np.flatnonzero(ndimage.sum(white, parts, range(1, n + 1)) > 400))
        far = lambda there: self.size * (ndimage.distance_transform_edt(~there) - ndimage.distance_transform_edt(there))
        nuclei = gray & ((x / 36) ** 2 + ((y + 8) / 38) ** 2 + ((z - 2) / 24) ** 2 < 1)
        stem = (gray | white) & (z < -8) & (abs(x) < 16) & (y > -46) & (y < -8)
        self.far = far(white | nuclei | stem).astype("f4")
        # (of the cerebellum its leaves too)
        self.far = np.where((z < -14) & (y < -38), np.minimum(self.far, far(gray | white) + 1.2), self.far).astype("f4")

    def __call__(self, P):
        return ndimage.map_coordinates(self.far, ((P - self.low) / self.size).T, order=1, mode="nearest")


def smooth(P, counts, times):
    ends = np.cumsum(counts)
    still = np.zeros(len(P), bool)
    still[ends - 1] = still[ends - counts] = True
    for _ in range(times):
        S = P.copy()
        S[1:-1] = .25 * (P[:-2] + P[2:]) + .5 * P[1:-1]
        P = np.where(still[:, None], P, S)
    return P


def even(P, counts):
    """the same lines with a point every STEP mm, which line each is of, and which way it runs there"""
    ends = np.cumsum(counts)
    long = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1)]
    long[ends[:-1]] = 0
    along = np.cumsum(long, dtype="f8")
    first, last = along[ends - counts], along[ends - 1]
    n = np.maximum(2, ((last - first) / STEP).astype(int) + 1)
    of = np.repeat(np.arange(len(counts)), n)
    t = first[of] + (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)) * ((last - first) / (n - 1))[of]
    Q = np.stack([np.interp(t, along + np.arange(len(along)) * 1e-9, P[:, i]) for i in range(3)], 1).astype("f4")
    U = np.zeros_like(Q)
    same = of[2:] == of[:-2]
    U[1:-1][same] = (Q[2:] - Q[:-2])[same]
    for i, j in ((np.cumsum(n) - n, 1), (np.cumsum(n) - 1, -1)):
        U[i] = U[i + j]
    return Q, of, U / np.maximum(np.linalg.norm(U, axis=1), 1e-6)[:, None]


def crossing(P):
    """where what points at the reader is the picture: the callosum, the commissures, the pons and the cerebellum"""
    x, y, z = P.T
    return (x > -13) & ((y / 42 + .32) ** 2 + ((z - 14) / 24) ** 2 < 1) | (z < -14) & (x > np.where(y > -42, -13, -30))


def runs(ok, of):
    """from where to where the points of a line are all `ok`"""
    edge = np.flatnonzero(np.r_[True, (ok[1:] != ok[:-1]) | (of[1:] != of[:-1])])
    stop = np.r_[edge[1:], len(ok)]
    return edge[ok[edge]], stop[ok[edge]]


class Field:
    """which way most of the lines run in a place"""
    low, n = np.array([-78., -118, -84]), (106, 132, 116)

    def __init__(self):
        self.sum = np.zeros((np.prod(self.n), 6))

    def cell(self, P):
        i = np.clip(((P - self.low) / FIELD).astype(int), 0, np.array(self.n) - 1)
        return (i[:, 0] * self.n[1] + i[:, 1]) * self.n[2] + i[:, 2]

    def add(self, P, U, weight):
        at = self.cell(P)
        for k, (a, b) in enumerate(((0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2))):
            self.sum[:, k] += np.bincount(at, weight * U[:, a] * U[:, b], len(self.sum))

    def settle(self, soft):
        T = np.stack([ndimage.gaussian_filter(self.sum[:, k].reshape(self.n), soft) for k in range(6)], -1).reshape(-1, 6)
        self.main = np.linalg.eigh(T[:, [[0, 3, 4], [3, 1, 5], [4, 5, 2]]] + 1e-9 * np.eye(3))[1][..., 2].astype("f4")

    def order(self, P, U):
        """1: runs as the others do, 0: across them"""
        return (self.main[self.cell(P)] * U).sum(1) ** 2


class Taken:
    """where there is a piece already"""
    low = Field.low

    def __init__(self, apart):
        self.n = np.ceil(np.array([156, 198, 174]) / CELL).astype(int)
        self.there = np.zeros(np.prod(self.n), bool)
        r = np.arange(-int(np.ceil(apart / CELL)), int(np.ceil(apart / CELL)) + 1)
        ball = np.stack(np.meshgrid(r, r, r, indexing="ij"), -1).reshape(-1, 3)
        ball = ball[np.linalg.norm(ball, axis=1) * CELL <= apart + 1e-6]
        self.ball = (ball[:, 0] * self.n[1] + ball[:, 1]) * self.n[2] + ball[:, 2]

    def cell(self, P):
        i = ((P - self.low) / CELL).astype(int)
        return (i[..., 0] * self.n[1] + i[..., 1]) * self.n[2] + i[..., 2]

    def add(self, P):
        fine = np.concatenate([P[:-1] + (P[1:] - P[:-1]) * t for t in (0, 1 / 3, 2 / 3)] + [P[-1:]])
        self.there[(self.cell(fine)[:, None] + self.ball).ravel()] = True


def in_order(P, counts, long, room):
    """the pieces of the lines P that make the left half"""
    ends, fields, found, r = np.cumsum(counts), (Field(), Field()), [], np.random.default_rng(0)
    for seek in (True, False):
        for a in range(0, len(counts), 150000):
            c = counts[a:a + 150000]
            part = P[ends[a] - c[0]:ends[a + len(c) - 1]]
            near = np.minimum.reduceat(part[:, 0], np.cumsum(c) - c) < MIDDLE
            part, c, short = part[np.repeat(near, c)], c[near], long[a:a + 150000][near] < SHORT
            Q, of, U = even(smooth(part, c, SMOOTH), c)
            inside = Q[:, 0] < MIDDLE
            Q, of, U = Q[inside], of[inside], U[inside]
            far = room(Q)
            inside = far < BEYOND
            Q, of, U, far, short = Q[inside], of[inside], U[inside], far[inside], short[of[inside]]
            open_ = crossing(Q)
            for field, some in zip(fields, (~short | open_, short & ~open_)):
                if seek:
                    field.add(Q[some], U[some], np.where(open_[some], 1, (1 - U[some, 0] ** 2) ** 2))
                    continue
                q, u, line = Q[some], U[some], of[some]
                order = field.order(q, u)
                if field is fields[1]:
                    ok = (far[some] > -SKIN) & (np.abs(u[:, 0]) < .8)
                else:
                    ok = open_[some] | (np.abs(u[:, 0]) < POINTING)
                # (a line that has left the white matter and come back is two)
                line = line + np.cumsum(np.r_[0, np.linalg.norm(np.diff(q, axis=0), axis=1) > 1.5 * STEP])
                start, stop = runs(ok, line)
                total = np.r_[0, np.cumsum(order)]
                size, mean = (stop - start) * STEP, (total[stop] - total[start]) / (stop - start)
                good = (size >= LEAST) & (mean >= ORDER)
                score = np.minimum(size, 45) ** .7 * mean ** 2 * r.uniform(.75, 1.25, len(size)) * (FIRST if field is fields[1] else 1)
                found += [(s, q[i:j].copy()) for s, i, j in zip(score[good], start[good], stop[good])]
        for field in fields if seek else ():
            field.settle(.8)
    found.sort(key=lambda one: -one[0])
    print(f"  {len(found)} pieces to choose from")
    taken, out, least = Taken(APART), [], LEAST * .85 / STEP
    for a in range(0, len(found), 20000):
        some = [one[1] for one in found[a:a + 20000]]
        free = ~taken.there[taken.cell(np.concatenate(some))]
        for Q, is_free in zip(some, np.split(free, np.cumsum([len(one) for one in some])[:-1])):
            if is_free.sum() < least:
                continue
            is_free = ~taken.there[taken.cell(Q)]
            is_free[1:-1] |= is_free[:-2] & is_free[2:]  # (a touch in passing is none)
            for i, j in zip(*runs(is_free, np.zeros(len(Q)))):
                if j - i >= least:
                    taken.add(Q[i:j])
                    out.append(Q[i:j])
    # (none that hangs about almost alone: a point has some 80 of all pieces' points around it. The fornix is as thin as that, and stays)
    for _ in range(3):
        of = np.repeat(np.arange(len(out)), [len(one) for one in out])
        beside = cKDTree(np.concatenate(out)).query_ball_point(np.concatenate(out), 1.6, return_length=True, workers=-1)
        middle = np.array([one[len(one) // 2] for one in out])
        out = [out[i] for i in np.flatnonzero((np.bincount(of, beside) / np.bincount(of) > ALONE) | crossing(middle) & (middle[:, 2] > -10))]
    return out


def passing(P, counts, long, room):
    """SITE of the lines P that pass the contact, no two of them side by side all along, and none that runs alone"""
    first = np.cumsum(counts) - counts
    some = np.unique(np.searchsorted(first, np.flatnonzero(((P - AT) ** 2).sum(1) < REACH ** 2), "right") - 1)
    print(f"  {len(some)} of {len(counts)} streamlines pass within {REACH} mm of the contact")
    some = np.random.default_rng(0).permutation(some[long[some] > 40])[:4000]
    lines = []
    for i in some:
        line = P[first[i]:first[i] + counts[i]]
        Q = even(smooth(line, counts[i:i + 1], 16), counts[i:i + 1])[0]
        ok = room(Q) < BEYOND + .8
        # (from the contact to where it leaves the white matter)
        k = np.linalg.norm(Q - AT, axis=1).argmin()
        ok[max(0, k - 4):k + 5] = True
        out = np.flatnonzero(~ok)
        i, j = out[out < k].max(initial=-1) + 1, out[out > k].min(initial=len(Q))
        if (j - i) * STEP > 30:
            lines.append(Q[i:j] if Q[i, 2] > Q[j - 1, 2] else Q[i:j][::-1])
    E = np.array([line[np.linspace(0, len(line) - 1, 16).round().astype(int)] for line in lines])
    away = lambda i, others: np.linalg.norm(others - E[i], axis=2)
    taken = []
    for i in range(len(lines)):
        if (away(i, E).max(1) < 10).sum() > FRIENDS and not (taken and away(i, E[taken]).mean(1).min() < BESIDE):
            taken.append(i)
        if len(taken) == SITE:
            break
    return [lines[i] for i in taken]


if __name__ == "__main__":
    work, source, template = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    P, counts, long = read(source)
    room, out = Room(template), {}
    site = passing(P, counts, long, room)
    keep = (counts > 5) & (long > 1.5 * LEAST)
    half = in_order(P[np.repeat(keep, counts)], counts[keep], long[keep], room)
    for name, lines in (("half", half), ("site", site)):
        print(f"{name}: {len(lines)} pieces, {np.mean([len(one) for one in lines]) * STEP:.0f} mm long")
        out |= {f"{name}:points": np.concatenate(lines).astype("f4"), f"{name}:counts": np.array([len(one) for one in lines])}
    np.savez(work / "wires.npz", **out)
