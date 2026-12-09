"""P17-DOCS-R2 renderer: screencast frames + pointer track → 30 fps master (FFV1, lossless), MP4 (H.264) and a 24 fps GIF.

The screencast delivers a frame each time the compositor draws a change; the pointer track holds every commanded pointer
position. Each 1/30 s tick shows the latest screen frame and the pointer at that instant (the OS cursor is not part of
CDP frames, so it is drawn here). Nothing is interpolated between screen frames.

Usage: python render.py <frames_dir> <out_basename> [--crop x,y,w,h] [--gif-width 1440] [--cut a-b,...] [--captions file]
"""
import argparse
import json
import os
import subprocess

from PIL import Image, ImageDraw, ImageFont

FFMPEG = r"C:\Users\SCH\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin\ffmpeg.exe"
ARROW = [(0, 0), (0, 18), (4.5, 13.8), (7.6, 21), (10.8, 19.7), (7.8, 12.6), (13.2, 12.6)]


def draw_cursor(img, x, y, click_age, down):
    d = ImageDraw.Draw(img, "RGBA")
    if click_age is not None and 0 <= click_age < 420:
        r = 9 + click_age / 420 * 15
        a = int(210 * (1 - click_age / 420))
        d.ellipse([x - r, y - r, x + r, y + r], outline=(56, 189, 248, a), width=3)
    if down:
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(56, 189, 248, 70))
    pts = [(x + px, y + py) for px, py in ARROW]
    d.polygon(pts, fill=(255, 255, 255, 255))
    d.line(pts + [pts[0]], fill=(0, 0, 0, 255), width=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("frames")
    ap.add_argument("out")
    ap.add_argument("--crop", default=None)
    ap.add_argument("--gif-width", type=int, default=1440)
    ap.add_argument("--gif-fps", type=int, default=24)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--cut", default="")
    ap.add_argument("--captions", default=None)
    ap.add_argument("--hold-end", type=int, default=1200)
    a = ap.parse_args()

    m = json.load(open(os.path.join(a.frames, "manifest.json"), encoding="utf-8"))
    frames, track, clicks = m["frames"], m.get("track") or [], m.get("clicks") or []
    vw, vh = m["viewport"]
    first = Image.open(os.path.join(a.frames, frames[0]["file"]))
    s = first.width / vw
    crop = [int(float(v)) for v in a.crop.split(",")] if a.crop else [0, 0, vw, vh]
    box = (round(crop[0] * s), round(crop[1] * s), round((crop[0] + crop[2]) * s), round((crop[1] + crop[3]) * s))
    W, H = box[2] - box[0], box[3] - box[1]
    W -= W % 2; H -= H % 2
    box = (box[0], box[1], box[0] + W, box[1] + H)
    cuts = [tuple(int(v) for v in r.split("-")) for r in a.cut.split(",") if r]
    captions = json.load(open(a.captions, encoding="utf-8")) if a.captions else None
    band = 52 if captions else 0
    font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 22) if captions else None

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    master = a.out + ".master.mkv"
    enc = subprocess.Popen([FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H + band}",
                            "-r", str(a.fps), "-i", "-", "-c:v", "ffv1", "-level", "3", master], stdin=subprocess.PIPE)
    cache = {}
    def base(i):
        if i not in cache:
            if len(cache) > 4:
                cache.clear()
            cache[i] = Image.open(os.path.join(a.frames, frames[i]["file"])).convert("RGB").crop(box)
        return cache[i]
    step = 1000 / a.fps
    t_end = frames[-1]["t"] + a.hold_end
    t, fi, ti, ticks, src_used = 0.0, 0, 0, 0, set()
    while t <= t_end:
        if any(lo <= t < hi for lo, hi in cuts):
            t += step
            continue
        while fi + 1 < len(frames) and frames[fi + 1]["t"] <= t:
            fi += 1
        while ti + 1 < len(track) and track[ti + 1]["t"] <= t:
            ti += 1
        src_used.add(fi)
        img = base(fi).copy()
        if track:
            c = track[ti]
            ages = [t - ct for ct in clicks if 0 <= t - ct < 420]
            draw_cursor(img, (c["x"] - crop[0]) * s, (c["y"] - crop[1]) * s, min(ages) if ages else None, c.get("down", False))
        if captions:
            framed = Image.new("RGB", (W, H + band), (14, 17, 23))
            framed.paste(img, (0, 0))
            text = None
            for ct, ctext in captions:
                if t >= ct:
                    text = ctext
            if text:
                ImageDraw.Draw(framed).text((20, H + 13), text, fill=(235, 238, 243), font=font)
            img = framed
        enc.stdin.write(img.tobytes())
        ticks += 1
        t += step
    enc.stdin.close(); enc.wait()

    mp4 = a.out + ".mp4"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", master, "-c:v", "libx264", "-preset", "slow", "-crf", "14",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], check=True)
    gif = a.out + ".gif"
    gw = min(a.gif_width, W)
    vf = (f"fps={a.gif_fps},scale={gw}:-2:flags=lanczos,split[x][y];"
          f"[x]palettegen=max_colors=256:stats_mode=full:reserve_transparent=0[p];"
          f"[y][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle")
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", master, "-filter_complex", vf, "-loop", "0", gif], check=True)
    print(json.dumps({"master": master, "mp4": mp4, "gif": gif, "ticks30": ticks, "sourceFramesUsed": len(src_used),
                      "sourceFrames": len(frames), "durationS": round(ticks / a.fps, 2), "size": [W, H + band],
                      "bytes": {"mp4": os.path.getsize(mp4), "gif": os.path.getsize(gif)}}))


if __name__ == "__main__":
    main()
