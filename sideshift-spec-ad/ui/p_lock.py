import numpy as np
from PIL import Image
"""Lock screen + SideShift notification for the "Now." phone reveal (2026-10-13).
lock_screen: 400x820 css @2x = 800x1640 px (exactly phone_white's screen hole; corners masked in AE).
ss_lock_notif: 370 css card @2x = 740 px card, light frosted glass, baked shadow with transparent padding.
Modelled on a lock-screen notification layout; generic glyphs, no Apple branding. Warm graphite, no blue
besides the official app icon."""

LW, LH = 400, 820
NX, NT, NB = 34, 20, 46          # notif shadow padding (css): left/right, top, bottom
CARD_W = 370                     # css -> 740 px
SLOT_Y = 280                     # css -> 560 px (top of the banner on the lock screen)

LOCK_CSS = """
body{font-family:'Geist',sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
.wall{position:absolute;inset:0;background:
  radial-gradient(90% 55% at 78% 8%,rgba(120,104,92,.22) 0%,rgba(120,104,92,0) 70%),
  radial-gradient(110% 60% at 18% 104%,rgba(96,80,70,.30) 0%,rgba(96,80,70,0) 72%),
  linear-gradient(178deg,#1d1a18 0%,#151311 46%,#0e0d0c 100%)}
.vig{position:absolute;inset:0;background:radial-gradient(130% 90% at 50% 45%,rgba(0,0,0,0) 55%,rgba(0,0,0,.35) 100%)}
.isl{position:absolute;left:50%;top:12px;width:104px;height:31px;margin-left:-52px;border-radius:16px;background:#000;box-shadow:0 0 0 .5px rgba(255,255,255,.04)}
.sb{position:absolute;top:22px;right:28px;height:14px;display:flex;align-items:center;gap:6px}
.sbl{position:absolute;top:21px;left:36px;font:600 14.5px/16px 'Geist';letter-spacing:-.01em;color:#fff}
.date{position:absolute;top:84px;width:100%;text-align:center;font:500 19px/1 'Geist';letter-spacing:-.005em;color:rgba(255,255,255,.80)}
.clock{position:absolute;top:104px;width:100%;text-align:center;font:200 112px/1 'Geist';letter-spacing:-.045em;color:rgba(255,255,255,.94);
  text-shadow:0 1px 18px rgba(0,0,0,.25);font-feature-settings:'tnum' 0}
.slot{position:absolute;left:15px;width:370px}
.btn{position:absolute;bottom:44px;width:50px;height:50px;border-radius:25px;display:grid;place-items:center;
  background:rgba(255,255,255,.10);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.10)}
.bar{position:absolute;bottom:8px;left:50%;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgba(255,255,255,.88)}
"""
SIGNAL = ('<svg width="18" height="12" viewBox="0 0 18 12">' +
          ''.join(f'<rect x="{i * 4.6:.1f}" y="{9 - i * 3}" width="3.2" height="{3 + i * 3}" rx=".9" fill="#fff"/>' for i in range(4)) + '</svg>')
WIFI = ('<svg width="16" height="12" viewBox="0 0 16 12" fill="#fff"><path d="M8 2.2c2.5 0 4.8 1 6.5 2.6l1.1-1.2C13.6 1.7 10.9.6 8 .6S2.4 1.7.4 3.6l1.1 1.2C3.2 3.2 5.5 2.2 8 2.2z"/>'
        '<path d="M8 5.6c1.6 0 3 .6 4.1 1.6l1.1-1.2C11.8 4.7 10 4 8 4S4.2 4.7 2.8 6l1.1 1.2C5 6.2 6.4 5.6 8 5.6z"/>'
        '<path d="M8 9c.7 0 1.3.3 1.8.7L8 11.6 6.2 9.7C6.7 9.3 7.3 9 8 9z"/></svg>')
BATT = ('<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".6" y=".6" width="22.8" height="11.8" rx="3.6" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1.1"/>'
        '<rect x="2.3" y="2.3" width="16.4" height="8.4" rx="2.1" fill="#fff"/><path d="M24.8 4.4v4.2c.9-.3 1.5-1.1 1.5-2.1s-.6-1.8-1.5-2.1z" fill="rgba(255,255,255,.45)"/></svg>')
TORCH = ('<svg width="20" height="22" viewBox="0 0 20 22" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">'
         '<path d="M5 1.5h10v3.2l-2.4 3.6V20a.8.8 0 01-.8.8H8.2a.8.8 0 01-.8-.8V8.3L5 4.7z"/><path d="M5 4.7h10"/><circle cx="10" cy="12.3" r="1.1" fill="#fff" stroke="none"/></svg>')
CAM = ('<svg width="23" height="19" viewBox="0 0 23 19" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round">'
       '<path d="M2.6 4.6h4l1.6-2.6h6.6l1.6 2.6h4a1.8 1.8 0 011.8 1.8v9.4a1.8 1.8 0 01-1.8 1.8H2.6a1.8 1.8 0 01-1.8-1.8V6.4a1.8 1.8 0 011.8-1.8z"/>'
       '<circle cx="11.5" cy="10.6" r="3.7"/></svg>')

LOCK = f"""<div class="wall"></div><div class="vig"></div><div class="isl"></div>
<div class="sb">{SIGNAL}{WIFI}{BATT}</div>
<div class="date" data-anchor="date">Tuesday, October 13</div>
<div class="clock" data-anchor="clock">9:41</div>
<div class="slot" data-anchor="notif_slot" style="top:{SLOT_Y}px;height:{{NH}}px"></div>
<div class="btn" style="left:46px" data-anchor="flashlight">{TORCH}</div><div class="btn" style="right:46px" data-anchor="camera">{CAM}</div>
<div class="bar"></div>"""

NOTIF_CSS = """
body{font-family:'Geist',sans-serif;-webkit-font-smoothing:antialiased}
.n{position:absolute;border-radius:22px;padding:13px 16px 14px 13px;display:flex;gap:12px;align-items:center;
  background:linear-gradient(180deg,rgba(255,255,255,.90) 0%,rgba(252,251,249,.84) 100%);
  box-shadow:inset 0 0 0 .5px rgba(255,255,255,.65),inset 0 1px 0 rgba(255,255,255,.9),
    0 0 0 .5px rgba(0,0,0,.10),0 2px 6px rgba(0,0,0,.14),0 12px 30px rgba(0,0,0,.22),0 26px 46px rgba(0,0,0,.16)}
.ic{flex:0 0 42px;height:42px;border-radius:10px;overflow:hidden;position:relative;box-shadow:0 0 0 .5px rgba(17,17,17,.10),0 1px 2px rgba(0,0,0,.08);background:#d9eef7}
.ic img{position:absolute;left:-4%;top:-4%;width:108%;height:108%}
.t{flex:1;min-width:0}
.h{display:flex;justify-content:space-between;align-items:baseline;font:500 13px/16px 'Geist';color:#5E5E63;letter-spacing:-.005em}
.h span{font:400 13px/16px 'Geist';color:#8A8A8F}
.ti{font:600 15.5px/20px 'Geist';color:#111;letter-spacing:-.02em;margin-top:2px}
.bo{font:400 15px/19px 'Geist';color:#5E5E63;letter-spacing:-.015em;white-space:nowrap}
"""
NOTIF = f"""<div class="n" data-anchor="card" style="left:{NX}px;top:{NT}px;width:{CARD_W}px">
 <div class="ic" data-anchor="icon"><img src="../assets/app-icon.png"></div>
 <div class="t"><div class="h"><b style="font-weight:600;color:#3A3A3E">SideShift</b><span>now</span></div>
  <div class="ti">284 creators applied</div><div class="bo">to your campaign · tap to review</div></div></div>"""

def grain(im):
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rng = np.random.default_rng(11)
    n = rng.normal(0, 1.9, a.shape[:2]) + rng.uniform(-.5, .5, a.shape[:2])
    a[..., :3] = np.clip(a[..., :3] + n[..., None], 0, 255)
    a[..., 3] = 255
    return Image.fromarray(np.round(a).astype(np.uint8), 'RGBA')

def jobs():
    # notif_slot height = the rendered banner's card height (read from MANIFEST; build ss_lock_notif first, then lock_screen)
    import json, os
    nh = 84
    m = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'png', 'MANIFEST.json')
    try: nh = json.load(open(m))['ss_lock_notif.png']['anchors']['card']['h'] / 2
    except Exception: pass
    return [
        dict(name='lock_screen', body=LOCK.replace('{NH}', str(nh)), css=LOCK_CSS, w=LW, h=LH, scale=2, post=grain,
             notes='Opaque 800x1640 lock screen for phone_white screen hole (mask corners in AE). Warm graphite wallpaper + grain, '
                   'Geist thin 9:41 / Tuesday, October 13, generic status glyphs + island pill, flashlight/camera circles. '
                   'anchor notif_slot = where ss_lock_notif\'s CARD box goes (align its anchor card to this rect).'),
        dict(name='ss_lock_notif', body=NOTIF, css=NOTIF_CSS, w=CARD_W + 2 * NX, h=0, autoh=True, pad=NB, scale=2,
             notes='SideShift lock-screen notification: light frosted glass (white ~.82, translucent - add Fast Box Blur of the layer '
                   'below inside the card alpha for real frost if wanted), r=44 px, baked soft shadow. Card = 740 px wide at x2; '
                   'PNG has transparent shadow padding: position by anchor card, not PNG bounds.'),
    ]
