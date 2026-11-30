"""P17-A harness helper: pixel difference of two same-size images as JSON (needs Pillow and numpy)."""
import json
import sys

import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(np.int16)
b = np.asarray(Image.open(sys.argv[2]).convert("RGB")).astype(np.int16)
if a.shape != b.shape:
    print(json.dumps({"sameSize": False, "a": a.shape, "b": b.shape}))
    sys.exit(0)
d = np.abs(a - b).max(axis=2)
mse = float(((a - b) ** 2).mean())
print(json.dumps({
    "sameSize": True,
    "width": int(a.shape[1]), "height": int(a.shape[0]),
    "max": int(d.max()),
    "over16Pct": float((d > 16).mean() * 100),
    "psnr": None if mse == 0 else float(10 * np.log10(255 ** 2 / mse)),
}))
