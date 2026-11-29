"""P16: pixel comparison of React Flow and WebGL screenshots taken at the same viewport.

Usage: python diff.py <run folder> [<copy folder>]
For every `<view>-reactflow.png` / `<view>-webgl.png` pair writes `<view>-side.png` (RF | WebGL | diff heat map)
and prints/stores metrics in diff.json. A pixel "differs" when any channel differs by more than 24/255.
Overlays (toolbar, notices) are identical DOM in both renderers, so they only lower the difference.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

run = Path(sys.argv[1])
copy_to = Path(sys.argv[2]) if len(sys.argv) > 2 else None
out = {}
for rf in sorted(run.glob("*-reactflow.png")):
    view = rf.name[: -len("-reactflow.png")]
    gl = run / f"{view}-webgl.png"
    if not gl.exists():
        continue
    a = Image.open(rf).convert("RGB")
    b = Image.open(gl).convert("RGB")
    if a.size != b.size:
        b = b.resize(a.size)
    A = np.asarray(a).astype(np.int16)
    B = np.asarray(b).astype(np.int16)
    d = np.abs(A - B).max(axis=2)
    differs = d > 24
    heat = np.zeros_like(A, dtype=np.uint8)
    heat[..., 0] = np.clip(d * 3, 0, 255)
    heat[..., 1] = np.clip(d * 1, 0, 255) // 3
    w, h = a.size
    side = Image.new("RGB", (w * 3 + 20, h + 28), (20, 20, 24))
    side.paste(a, (0, 28))
    side.paste(b, (w + 10, 28))
    side.paste(Image.fromarray(heat), (2 * w + 20, 28))
    draw = ImageDraw.Draw(side)
    draw.text((6, 8), f"React Flow  [{view}]", fill=(230, 230, 230))
    draw.text((w + 16, 8), "WebGL (PixiJS)", fill=(230, 230, 230))
    draw.text((2 * w + 26, 8), f"|diff| > 24: {differs.mean() * 100:.2f}%", fill=(230, 230, 230))
    side_path = run / f"{view}-side.png"
    side.save(side_path)
    out[view] = {
        "size": [w, h],
        "meanAbsDiff": round(float(np.abs(A - B).mean()), 3),
        "pixelsDifferPct": round(float(differs.mean() * 100), 3),
        "p99AbsDiff": int(np.percentile(d, 99)),
    }
    if copy_to:
        copy_to.mkdir(parents=True, exist_ok=True)
        for f in (rf, gl, side_path):
            shutil.copy2(f, copy_to / f"{run.name}-{f.name}")
(run / "diff.json").write_text(json.dumps(out, indent=2))
print(json.dumps(out, indent=2))
