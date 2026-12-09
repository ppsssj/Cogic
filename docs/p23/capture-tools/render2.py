"""gdigrab master + pointer track -> cursor-overlaid MP4 and GIF.  Usage: render2.py <dir> <out_basename> [--gif-width 1440] [--gif-fps 24] [--cut a-b,...] [--hold-end 1200]"""
import argparse, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from render_base import draw_cursor, FFMPEG

ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("out")
ap.add_argument("--gif-width", type=int, default=1440); ap.add_argument("--gif-fps", type=int, default=24)
ap.add_argument("--cut", default=""); ap.add_argument("--hold-end", type=int, default=1200); ap.add_argument("--no-gif", action="store_true"); ap.add_argument("--crop", default="")
a = ap.parse_args()
m = json.load(open(os.path.join(a.dir, "manifest.json"), encoding="utf-8"))
W, H = [int(v) for v in m["size"].split("x")]; fps = m["fps"]; off = m["offsetMs"] or 0
track = [(t - off, x, y) for t, x, y in [(p["t"], p["x"], p["y"]) for p in m["track"]]]
clicks = [c - off for c in m["clicks"]]
cuts = [tuple(int(v) for v in r.split("-")) for r in a.cut.split(",") if r]  # video-time ms ranges to drop
rd = subprocess.Popen([FFMPEG, "-v", "error", "-i", m["master"], "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
cur_mp4 = a.out + ".mp4"
wr = subprocess.Popen([FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", cur_mp4], stdin=subprocess.PIPE)
fb = W * H * 3; i = 0; tp = 0; last = None; kept = 0
import bisect
tt = [p[0] for p in track]
while True:
    buf = rd.stdout.read(fb)
    if len(buf) < fb: break
    t = i * 1000 / fps; i += 1
    if any(a0 <= t < b0 for a0, b0 in cuts): continue
    img = Image.frombuffer("RGB", (W, H), buf).copy()
    k = bisect.bisect_right(tt, t) - 1
    if k >= 0:
        _, x, y = track[k]
        age = None; down = False
        for c in clicks:
            if 0 <= t - c < 420: age = t - c
            if -10 <= t - c < 110: down = True
        draw_cursor(img, x, y, age, down)
    last = img; wr.stdin.write(img.tobytes()); kept += 1
for _ in range(int(a.hold_end / 1000 * fps)):
    if last: wr.stdin.write(last.tobytes())
wr.stdin.close(); wr.wait(); rd.wait()
print("frames", kept, "mp4", cur_mp4, os.path.getsize(cur_mp4))
if not a.no_gif:
    gif = a.out + ".gif"; pal = a.out + "-pal.png"; vf = (f"crop={a.crop}," if a.crop else "") + f"fps={a.gif_fps},scale={a.gif_width}:-1:flags=lanczos"
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", cur_mp4, "-vf", vf + ",palettegen=stats_mode=diff:max_colors=256", pal], check=True)
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", cur_mp4, "-i", pal, "-lavfi", vf + "[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle", gif], check=True)
    os.remove(pal); print("gif", gif, os.path.getsize(gif))
