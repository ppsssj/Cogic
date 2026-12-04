import sys, glob
from PIL import Image
frames = [Image.open(p).convert("RGB") for p in sorted(glob.glob(sys.argv[1] + "/f*.png"))]
w = 900; frames = [f.resize((w, int(f.height * w / f.width)), Image.LANCZOS) for f in frames]
frames = [f.quantize(colors=128, method=Image.MEDIANCUT) for f in frames]
frames[0].save(sys.argv[2], save_all=True, append_images=frames[1:], duration=[110] * len(frames), loop=0, optimize=True)
print(len(frames), "frames")
