#!/usr/bin/env python3
"""The FOCUS atlas's right half, laid out like the left one, for the live picture of the brain.

    python3 scripts/story/other_side.py WORK WORK-right          (numpy)

After prepare_scene.py. The light is worked out for the atlas's left half (blender_light.py, light_strands.py). The page shows both, in a
light that is the same on either side. So this writes the atlas once more to WORK-right as in a mirror: what is called left there is the
atlas's own right side, with x turned round. Both scripts then run on WORK-right as they do on WORK, pack_scene.py packs the result as
atlas-right.bin, and the page mirrors it back (scene.js, uMirror). No side is a copy of the other.
"""
import sys
from pathlib import Path

import numpy as np

work, right = map(Path, sys.argv[1:3])
right.mkdir(parents=True, exist_ok=True)
other = {"left": "right", "right": "left"}


def turned(name, between):
    first, side = name.rsplit(between, 1)
    return f"{first}{between}{other[side]}"


data = np.load(work / "nuclei.npz")
out = {key: data[key] for key in data.files if ":" not in key}
for name in map(str, data["names"]):
    # (in a mirror the corners of a triangle go round the other way)
    out[f"{name}:V"], out[f"{name}:F"] = data[f"{turned(name, '_')}:V"] * np.array([-1, 1, 1], "f4"), data[f"{turned(name, '_')}:F"][:, ::-1]
np.savez_compressed(right / "nuclei.npz", **out)

data = np.load(work / "tracts.npz")
out = {key: data[key] for key in data.files}
out["points"], out["names"] = data["points"] * np.array([-1, 1, 1], "f4"), np.array([turned(str(name), "-") for name in data["names"]])
np.savez_compressed(right / "tracts.npz", **out)
print(right, "written")
