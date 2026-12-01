"""Membuat ikon PWA dan webOS (desain asli: jam dengan bulan sabit). Jalankan: python3 scripts/make-icons.py"""
from PIL import Image, ImageDraw
import math, os

GOLD = (240, 201, 111, 255)
NAVY_TOP = (18, 50, 75, 255)
NAVY_BOT = (6, 21, 37, 255)

def icon(size, maskable=False):
    S = size * 4
    img = Image.new("RGBA", (S, S))
    px = ImageDraw.Draw(img)
    for y in range(S):  # gradien vertikal
        t = y / S
        c = tuple(int(NAVY_TOP[i] * (1 - t) + NAVY_BOT[i] * t) for i in range(3)) + (255,)
        px.line([(0, y), (S, y)], fill=c)
    scale = 0.60 if maskable else 0.80  # area aman untuk ikon maskable
    cx = cy = S / 2
    r = S * scale / 2
    d = ImageDraw.Draw(img)
    w = int(S * 0.028)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=GOLD, width=w)
    for i in range(12):  # penanda jam
        a = math.radians(i * 30)
        r1, r2 = r - w * 1.6, r - w * (4.2 if i % 3 == 0 else 2.8)
        d.line([(cx + r1 * math.sin(a), cy - r1 * math.cos(a)), (cx + r2 * math.sin(a), cy - r2 * math.cos(a))],
               fill=GOLD, width=int(w * (0.9 if i % 3 == 0 else 0.5)))
    # bulan sabit di tengah
    m = r * 0.46
    d.ellipse([cx - m, cy - m * 0.92, cx + m, cy + m * 1.08], fill=GOLD)
    off = m * 0.42
    d.ellipse([cx - m + off * 1.5, cy - m * 0.92 - off * 0.2, cx + m + off * 1.5, cy + m * 1.08 - off * 0.2],
              fill=(14, 38, 60, 255))
    return img.resize((size, size), Image.LANCZOS)

os.makedirs("public", exist_ok=True)
os.makedirs("webos", exist_ok=True)
icon(192).save("public/pwa-192.png")
icon(512).save("public/pwa-512.png")
icon(512, maskable=True).save("public/pwa-maskable-512.png")
icon(80).save("webos/icon.png")
icon(130).save("webos/largeIcon.png")
print("ikon dibuat")
