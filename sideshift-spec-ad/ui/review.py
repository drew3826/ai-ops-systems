#!/usr/bin/env python3
"""review.py sheet            -> png/_review.jpg contact sheet of every png on a mid-grey checkerboard
   review.py one a.png [b.png..] [--max N] -> .tmp/_view.png quick look (checkerboard, fit to N px)"""
import sys, os, json, glob
from PIL import Image, ImageDraw, ImageFont
UI = os.path.dirname(os.path.abspath(__file__)); PNG = os.path.join(UI, 'png')

def checker(w, h, c=24):
    im = Image.new('RGB', (w, h), (118, 118, 118)); d = ImageDraw.Draw(im)
    for y in range(0, h, c):
        for x in range((y // c % 2) * c, w, 2 * c): d.rectangle([x, y, x + c - 1, y + c - 1], fill=(138, 138, 138))
    return im

def fit(im, m):
    s = min(m / im.width, m / im.height, 1)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)

def one(paths, m=1400):
    ims = [fit(Image.open(p if os.path.isabs(p) else os.path.join(PNG, p)).convert('RGBA'), m) for p in paths]
    W = sum(i.width for i in ims) + 20 * (len(ims) + 1); H = max(i.height for i in ims) + 40
    bg = checker(W, H); x = 20
    for i in ims: bg.paste(i, (x, 20), i); x += i.width + 20
    out = os.path.join(UI, '.tmp', '_view.png'); bg.save(out); print(out)

def sheet():
    files = sorted(f for f in os.listdir(PNG) if f.endswith('.png') and not f.startswith('_'))
    cell, lab = 300, 30
    cols = 8; rows = (len(files) + cols - 1) // cols
    W, H = cols * (cell + 16) + 16, rows * (cell + lab + 16) + 16
    bg = checker(W, H, 16); d = ImageDraw.Draw(bg)
    try: font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 14)
    except Exception: font = None
    for i, f in enumerate(files):
        im = Image.open(os.path.join(PNG, f)).convert('RGBA')
        sz = f'{im.width}x{im.height}'
        t = fit(im, cell); r, c = divmod(i, cols)
        x0, y0 = 16 + c * (cell + 16), 16 + r * (cell + lab + 16)
        bg.paste(t, (x0 + (cell - t.width) // 2, y0 + (cell - t.height) // 2), t)
        d.rectangle([x0, y0 + cell + 2, x0 + cell, y0 + cell + lab], fill=(40, 40, 40))
        d.text((x0 + 6, y0 + cell + 8), f'{f}  {sz}', fill=(255, 255, 255), font=font)
    out = os.path.join(PNG, '_review.jpg'); bg.save(out, quality=88); print(out, bg.size)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == 'one':
        m = 1400
        if '--max' in a: i = a.index('--max'); m = int(a[i + 1]); a = a[:i] + a[i + 2:]
        one(a[1:], m)
    else: sheet()
