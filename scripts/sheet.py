import sys, glob, re
from PIL import Image, ImageDraw
pre, out, cols = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 6
fs = sorted(glob.glob(pre + "*.jpg"), key=lambda s: int(re.findall(r"(\d+)\.jpg$", s)[0]))
ims = [Image.open(f) for f in fs]; w, h = ims[0].size; w2, h2 = w // 2, h // 2
rows = (len(ims) + cols - 1) // cols
sh = Image.new("RGB", (w2 * cols, h2 * rows), "white")
for i, (f, im) in enumerate(zip(fs, ims)):
    im = im.resize((w2, h2)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 50, 14], fill="black"); d.text((3, 1), re.findall(r"(\d+)\.jpg$", f)[0], fill="yellow")
    sh.paste(im, ((i % cols) * w2, (i // cols) * h2))
sh.save(out, quality=88)
