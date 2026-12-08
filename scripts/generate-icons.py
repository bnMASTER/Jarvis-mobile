"""JARVIS Mobile için özgün simge üretici (enerji çekirdeği motifi).
Kullanım: python3 scripts/generate-icons.py
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets')
NAVY = (6, 17, 39, 255)
BG = (2, 4, 11, 255)
ELECTRIC = (0, 212, 255, 255)


def core(size, transparent=False, mono=False, scale=1.0):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0) if transparent else BG)
    if not transparent:
        # koyu lacivert radyal zemin
        grad = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        g = ImageDraw.Draw(grad)
        for i in range(60, 0, -1):
            r = size * 0.75 * i / 60
            a = int(140 * (1 - i / 60))
            g.ellipse([size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r], fill=(10, 34, 80, a))
        img = Image.alpha_composite(img, grad)
    color = (255, 255, 255, 255) if mono else ELECTRIC
    c = size / 2
    R = size * 0.36 * scale

    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    lw = max(2, int(size * 0.018 * scale))
    # dış kesikli halka
    for k in range(12):
        start = k * 30 + 4
        gd.arc([c - R, c - R, c + R, c + R], start, start + 20, fill=color, width=lw)
    # ölçek çizgileri
    R2 = R * 0.82
    for k in range(48):
        ang = math.radians(k * 7.5)
        long = k % 4 == 0
        r1 = R2
        r2 = R2 - (size * (0.05 if long else 0.025) * scale)
        gd.line([c + r1 * math.cos(ang), c + r1 * math.sin(ang), c + r2 * math.cos(ang), c + r2 * math.sin(ang)],
                fill=color, width=max(1, lw // (1 if long else 2)))
    # iç yaylar
    R3 = R * 0.58
    gd.arc([c - R3, c - R3, c + R3, c + R3], 200, 320, fill=color, width=lw)
    gd.arc([c - R3, c - R3, c + R3, c + R3], 20, 140, fill=color, width=lw)
    if not mono:
        blurred = glow.filter(ImageFilter.GaussianBlur(size * 0.012))
        img = Image.alpha_composite(img, blurred)
    img = Image.alpha_composite(img, glow)
    # merkez
    cd = ImageDraw.Draw(img)
    R4 = R * 0.34
    if mono:
        cd.ellipse([c - R4, c - R4, c + R4, c + R4], fill=color)
    else:
        for i in range(30, 0, -1):
            r = R4 * i / 30
            t = i / 30
            col = (int(255 * (1 - t) + 0 * t), int(255 * (1 - t) + 212 * t), 255, 255)
            cd.ellipse([c - r, c - r, c + r, c + r], fill=col)
    return img


def main():
    core(1024).convert('RGB').save(os.path.join(ROOT, 'icon.png'))
    core(1024, transparent=True, scale=0.78).save(os.path.join(ROOT, 'android-icon-foreground.png'))
    Image.new('RGBA', (1024, 1024), BG).save(os.path.join(ROOT, 'android-icon-background.png'))
    core(1024, transparent=True, mono=True, scale=0.78).save(os.path.join(ROOT, 'android-icon-monochrome.png'))
    core(1024, transparent=True, scale=1.0).save(os.path.join(ROOT, 'splash-icon.png'))
    core(48).save(os.path.join(ROOT, 'favicon.png'))


if __name__ == '__main__':
    main()
