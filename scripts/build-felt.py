"""Makes site/felt.webp, the wool texture of the mattes: pale and dark fibres on
a clear background, so any colour can go behind it. The Mac app uses the same
file (Resources/felt.webp). Run: python3 scripts/build-felt.py (needs Pillow and numpy)."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE, SS = 512, 2  # shown at half this size, so it's sharp on Retina screens
rng = np.random.default_rng(7)

def fibres(count, longest, width):
    """Short curved hairs, wrapped at the edges so the tile repeats."""
    n = SIZE * SS
    big = Image.new("L", (n, n))
    draw = ImageDraw.Draw(big)
    for _ in range(count):
        x, y = rng.uniform(0, n, 2)
        angle, bend = rng.uniform(0, math.tau), rng.normal(0, 0.09)
        shade, points = int(rng.uniform(60, 255)), [(x, y)]
        for _ in range(int(rng.uniform(4, longest))):
            angle += bend + rng.normal(0, 0.07)
            x, y = x + 7 * math.cos(angle), y + 7 * math.sin(angle)
            points.append((x, y))
        for dx in (-n, 0, n):
            for dy in (-n, 0, n):
                draw.line([(px + dx, py + dy) for px, py in points], fill=shade, width=width)
    return np.asarray(big.resize((SIZE, SIZE), Image.LANCZOS), float) / 255

def clouds(radius):
    """Soft, uneven thickness (blurred noise that wraps)."""
    noise = Image.fromarray((np.tile(rng.random((SIZE, SIZE)), (3, 3)) * 255).astype("uint8"))
    a = np.asarray(noise.filter(ImageFilter.GaussianBlur(radius)), float)[SIZE:2 * SIZE, SIZE:2 * SIZE]
    return (a - a.mean()) / max(a.std(), 1e-6)

grain = clouds(0.8)
light = fibres(7000, 9, 1) * 0.16
dark = fibres(9000, 8, 2) * 0.17
mix = light - dark + 0.022 * grain + 0.012 * clouds(6)
mix -= mix.mean()
rgba = np.zeros((SIZE, SIZE, 4), "uint8")
rgba[..., :3] = (mix > 0)[..., None] * 255
rgba[..., 3] = np.clip(np.abs(mix) * 255, 0, 255)
Image.fromarray(rgba).save("site/felt.webp", quality=40, alpha_quality=40, method=6)
