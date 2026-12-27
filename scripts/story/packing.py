"""What pack_scene.py and pack_light.py share: the .bin files of assets/media/story/ (pack_scene.py says how they are laid out)."""
import json
import struct
from pathlib import Path

import numpy as np

out = Path(__file__).resolve().parents[2] / "assets" / "media" / "story"


def write(name, header, blocks):
    table, parts, at = {}, [], 0
    for key, data in blocks.items():
        data = bytes(data)
        table[key] = [at, len(data)]
        parts.append(data + b"\0" * (-len(data) % 4))
        at += len(parts[-1])
    head = json.dumps(header | {"blocks": table}, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    (out / name).write_bytes(struct.pack("<I", len(head)) + head + b"".join(parts))
    print(f"{name}: {(out / name).stat().st_size / 1000:.0f} kB")


def in_order(F):
    """the triangles so that each lies beside one before it, and the corners in the order in which they come up"""
    beside = {}
    for t, f in enumerate(F.tolist()):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            beside.setdefault((min(a, b), max(a, b)), []).append(t)
    done, order = np.zeros(len(F), bool), []
    for first in range(len(F)):
        queue = [first]
        while queue:
            t = queue.pop(0)
            if done[t]:
                continue
            done[t] = True
            order.append(t)
            f = F[t].tolist()
            for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
                queue += [u for u in beside[min(a, b), max(a, b)] if not done[u]]
    F, new = F[order], {}
    for i in F.ravel().tolist():
        new.setdefault(i, len(new))
    code, top = bytearray(), 0
    for i in F.ravel().tolist():
        back = top - new[i]
        code += bytes([back]) if back < 255 else b"\xff" + struct.pack("<H", back)
        top += back == 0
    return list(new), bytes(code)


def octahedral(N):
    n = N / np.abs(N).sum(1)[:, None]
    fold = (1 - np.abs(n[:, [1, 0]])) * np.where(n[:, :2] < 0, -1, 1)
    return np.round(np.where(n[:, 2:] < 0, fold, n[:, :2]) * 127).astype("i1")
