"""Classic pixel cursors (generic arrow + link hand), drawn per-pixel, delivered x2 nearest."""
from PIL import Image
import lib
ARROW = """
B
BB
BWB
BWWB
BWWWB
BWWWWB
BWWWWWB
BWWWWWWB
BWWWWWWWB
BWWWWWWWWB
BWWWWWBBBBB
BWWBWWB
BWB BWWB
BB  BWWB
B    BWWB
     BWWB
      BWWB
      BWWB
       BB
"""
HAND = """
     BB
    BWWB
    BWWB
    BWWB
    BWWB
    BWWBBB
    BWWBWWBBB
    BWWBWWBWWBB
BBB BWWBWWBWWBWB
BWWBBWWWWWWWWBWWB
BWWWBWWWWWWWWWWWB
 BWWBWWWWWWWWWWWB
  BWBWWWWWWWWWWWB
  BWWWWWWWWWWWWWB
   BWWWWWWWWWWWWB
   BWWWWWWWWWWWB
    BWWWWWWWWWWB
    BWWWWWWWWWB
     BWWWWWWWWB
     BWWWWWWWWB
     BBBBBBBBBB
"""
def draw(art, k=2, shadow=True):
    rows = [r for r in art.strip('\n').split('\n')]
    w = max(len(r) for r in rows); h = len(rows)
    im = Image.new('RGBA', (w + 2, h + 2), (0, 0, 0, 0))
    if shadow:
        for y, r in enumerate(rows):
            for x, c in enumerate(r):
                if c in 'BW': im.putpixel((x + 1, y + 1), (0, 0, 0, 70))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == 'B': im.putpixel((x, y), (0, 0, 0, 255))
            elif c == 'W': im.putpixel((x, y), (255, 255, 255, 255))
    return im.resize((im.width * k, im.height * k), Image.NEAREST)
for name, art, hot in (('cursor_arrow', ARROW, (0, 0)), ('cursor_hand', HAND, (5.5, 0))):
    im = draw(art); im.save(f'png/{name}.png')
    lib.add_manifest(name + '.png', {'w': im.width, 'h': im.height, 'scale': 2,
        'notes': 'Classic pixel cursor, x2 nearest (matches the x2 2003 assets), 1px soft shadow. Hotspot anchor = click point.',
        'anchors': {'hotspot': {'x': hot[0] * 2, 'y': hot[1] * 2, 'w': 2, 'h': 2}}})
    print(name, im.size)
