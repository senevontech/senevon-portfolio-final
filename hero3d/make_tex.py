"""LED facade texture for the Senevon tower: the real logo artwork (S mark + SENEVON INC)."""
from PIL import Image
import numpy as np, sys
src = Image.open(sys.argv[1]).convert("RGBA")  # logo-light.png
a = np.array(src)
alpha = a[..., 3]
cols = alpha.max(axis=0) > 0
# the mark ends at the first empty column after x=200
end = next(x for x in range(200, a.shape[1]) if not cols[x])
mark = src.crop((0, 0, end, src.height)); mark = mark.crop(mark.getchannel("A").getbbox())
text = src.crop((end, 0, src.width, src.height)); text = text.crop(text.getchannel("A").getbbox())
# lettering: light grey in the artwork -> warm white on the LEDs
t = np.array(text).astype(np.float32)
t[..., :3] = np.array([255, 228, 196], np.float32)
text = Image.fromarray(t.astype(np.uint8))

W, H = 512, 1856  # facade 80 m x 290 m
out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
mw = 300; mark = mark.resize((mw, mw), Image.LANCZOS)
out.alpha_composite(mark, ((W - mw) // 2, 80))
tw = 440; th = round(text.height * tw / text.width); text = text.resize((tw, th), Image.LANCZOS)
out.alpha_composite(text, ((W - tw) // 2, 80 + mw + 50))
out.save("tex/led.png")
print("mark", mark.size, "text", text.size)
