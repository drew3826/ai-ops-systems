"""D (generic short-video feed) + E (white phone)."""

SYS = "body{font-family:system-ui,'Helvetica Neue',sans-serif;color:#fff;-webkit-font-smoothing:antialiased}"
SH = "filter:drop-shadow(0 2px 6px rgba(0,0,0,.45))"

def ico(path, sw=3.6, fill='none'):
    return f'<svg width="76" height="76" viewBox="0 0 32 32" fill="{fill}" stroke="#fff" stroke-width="{sw / 2.4:.2f}" stroke-linecap="round" stroke-linejoin="round">{path}</svg>'

HEART = '<path d="M16 27.5S3.5 20.4 3.5 11.6A6.6 6.6 0 0 1 16 8.4a6.6 6.6 0 0 1 12.5 3.2C28.5 20.4 16 27.5 16 27.5z"/>'
COMMENT = '<path d="M16 4.5c-6.9 0-12.5 4.8-12.5 10.8 0 3.3 1.7 6.2 4.4 8.2L7 28l5.2-2.6c1.2.3 2.5.5 3.8.5 6.9 0 12.5-4.8 12.5-10.8S22.9 4.5 16 4.5z"/>'
SHARE = '<path d="M18 5.5l10 9.3-10 9.3v-5.4c-7.4 0-11.6 2.3-14.5 7.3.8-8.4 5.4-14.2 14.5-15.1z"/>'
BOOK = '<path d="M8 4.5h16v23l-8-5.6-8 5.6z"/>'

FEED_CSS = SYS + f"""
.rail{{position:absolute;left:942px;top:1060px;width:100px;display:flex;flex-direction:column;align-items:center;gap:34px}}
.it{{display:flex;flex-direction:column;align-items:center;gap:6px;{SH}}}
.it span{{font:600 27px/1 system-ui;letter-spacing:.2px;text-shadow:0 1px 3px rgba(0,0,0,.5)}}
"""
def feed_body():
    items = [('like', HEART, '24.1K'), ('comment', COMMENT, '812'), ('share', SHARE, '1,904'), ('save', BOOK, '3,411')]
    r = ''.join(f'<div class="it" data-anchor="{a}">{ico(p)}<span>{t}</span></div>' for a, p, t in items)
    return f'<div class="rail">{r}</div><div data-anchor="user_card_slot" style="position:absolute;left:40px;top:1640px;width:820px;height:190px"></div>'

USERS = [
    ('glowupdaily', '@glowupdaily', True, 'This changed my skin 😍✨ #ad', 'linear-gradient(135deg,#ffd3b5,#ff8f8f 60%,#d65b8f)'),
    ('velvet_hour', '@velvet_hour', True, 'Feel like a dream. #ad', 'linear-gradient(135deg,#f6d8a8,#c9875a 55%,#6b3a2a)'),
    ('superslicer_tv', '@superslicer_tv', True, 'BUT WAIT THERE\'S MORE #ad', 'linear-gradient(135deg,#9be7ff,#3a8de0 55%,#1d3fa8)'),
    ('lead_creator', '@lead_creator', False, 'okay real talk', 'linear-gradient(135deg,#ffe7c2,#f0a96f 55%,#b8613a)'),
]
USER_CSS = SYS + """
.c{position:absolute;left:0;top:0;width:820px;height:190px;display:flex;flex-direction:column;justify-content:flex-end;gap:14px;padding-bottom:10px;
  text-shadow:0 1px 4px rgba(0,0,0,.55)}
.r{display:flex;align-items:center;gap:18px}
.av{width:78px;height:78px;border-radius:50%;box-shadow:0 0 0 3px #fff,0 2px 8px rgba(0,0,0,.35);position:relative;overflow:hidden;flex:none}
.av::after{content:'';position:absolute;left:24%;top:16%;width:52%;height:52%;border-radius:50%;background:rgba(255,255,255,.28)}
.av::before{content:'';position:absolute;left:8%;top:62%;width:84%;height:70%;border-radius:50%;background:rgba(255,255,255,.28)}
.h{font:700 38px/1 system-ui;letter-spacing:-.2px}
.sp{font:500 32px/1 system-ui;opacity:.86;margin-left:4px}
.cap{font:400 35px/1.25 system-ui;padding-left:2px}
"""
def user_body(u):
    slug, h, sp, cap, g = u
    return f"""<div class="c"><div class="r"><div class="av" style="background:{g}" data-anchor="avatar"></div>
<div><span class="h">{h}</span>{'<span class="sp">&nbsp;· Sponsored</span>' if sp else ''}</div></div><div class="cap">{cap}</div></div>"""

STATUS_CSS = SYS + """
.t{position:absolute;left:92px;top:38px;font:600 44px/1 system-ui;letter-spacing:-.5px}
.ic{position:absolute;right:70px;top:40px;display:flex;align-items:center;gap:14px}
"""
STATUS_BODY = """<div class="t">9:41</div><div class="ic">
<svg width="46" height="30" viewBox="0 0 46 30"><g fill="#fff"><rect x="0" y="20" width="8" height="10" rx="2"/><rect x="12" y="14" width="8" height="16" rx="2"/><rect x="24" y="7" width="8" height="23" rx="2"/><rect x="36" y="0" width="8" height="30" rx="2"/></g></svg>
<svg width="42" height="30" viewBox="0 0 42 30"><g fill="#fff"><path d="M21 30l-6-6.6a8.6 8.6 0 0 1 12 0z"/><path d="M21 13.5c4.4 0 8.4 1.7 11.3 4.5l-3.4 3.7a11.3 11.3 0 0 0-15.8 0L9.7 18c2.9-2.8 6.9-4.5 11.3-4.5z"/><path d="M21 3c7.3 0 14 2.9 18.8 7.6l-3.4 3.7A21.9 21.9 0 0 0 21 8 21.9 21.9 0 0 0 5.6 14.3L2.2 10.6C7 5.9 13.7 3 21 3z"/></g></svg>
<svg width="64" height="30" viewBox="0 0 64 30"><rect x="1.5" y="1.5" width="54" height="27" rx="8" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3"/><rect x="6" y="6" width="38" height="18" rx="4.5" fill="#fff"/><path d="M59 10v10c2.5-.7 4-2.7 4-5s-1.5-4.3-4-5z" fill="#fff" fill-opacity=".45"/></svg></div>"""

THUMB_BODY = """<svg width="300" height="760" viewBox="0 0 300 760" style="position:absolute;left:0;top:0;overflow:visible">
<defs>
 <linearGradient id="sk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9785a"/><stop offset=".22" stop-color="#e2a98a"/><stop offset=".55" stop-color="#efbfa3"/><stop offset=".85" stop-color="#d79b7c"/><stop offset="1" stop-color="#a86a4e"/></linearGradient>
 <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <mask id="m"><rect width="300" height="760" fill="url(#fade)"/></mask>
 <linearGradient id="nl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe6dc"/><stop offset=".7" stop-color="#f1c9b6"/><stop offset="1" stop-color="#e5b29b"/></linearGradient>
 <radialGradient id="tipshade" cx=".5" cy=".1" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
 <filter id="b"><feGaussianBlur stdDeviation="14"/></filter>
</defs>
<g mask="url(#m)">
 <path d="M58 760 C52 600 30 430 34 300 C38 130 86 34 150 30 C214 26 262 120 266 290 C270 430 250 600 244 760 Z" fill="#000" opacity=".28" filter="url(#b)" transform="translate(14 24)"/>
 <path d="M58 760 C52 600 30 430 34 300 C38 130 86 34 150 30 C214 26 262 120 266 290 C270 430 250 600 244 760 Z" fill="url(#sk)"/>
 <path d="M58 760 C52 600 30 430 34 300 C38 130 86 34 150 30 C214 26 262 120 266 290 C270 430 250 600 244 760 Z" fill="url(#tipshade)"/>
 <path d="M92 118 C94 74 118 52 150 51 C182 50 206 72 209 118 L212 238 C212 262 186 274 150 274 C114 274 90 262 90 238 Z" fill="url(#nl)" stroke="#c98d73" stroke-width="2"/>
 <path d="M96 236 C110 254 190 254 206 236" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round"/>
 <path d="M112 90 C122 72 140 66 160 68" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/>
 <path d="M96 400 C126 390 176 390 206 402 M104 418 C134 410 170 410 198 420 M112 436 C138 430 166 430 190 438" fill="none" stroke="#a2654a" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>
 <path d="M44 300 C48 200 80 110 120 70" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="10" stroke-linecap="round"/>
</g>
<circle cx="150" cy="60" r="1" fill="none" data-anchor="tip"/>
</svg>
<div data-anchor="contact" style="position:absolute;left:140px;top:44px;width:20px;height:20px"></div>"""

TOUCH_CSS = """.t{position:absolute;left:10px;top:10px;width:180px;height:180px;border-radius:50%;
 background:radial-gradient(closest-side,rgba(255,255,255,.55),rgba(255,255,255,.38) 70%,rgba(255,255,255,.18) 92%,rgba(255,255,255,0));
 box-shadow:0 0 0 3px rgba(255,255,255,.55), 0 0 24px rgba(0,0,0,.18)}"""

PHONE_CSS = """
.ph{position:absolute;left:8px;top:8px;width:440px;height:860px;border-radius:64px;background:linear-gradient(160deg,#ffffff,#f6f7f9 60%,#eceff3);
  box-shadow: 0 0 0 1px rgba(112,112,112,.16), inset 0 0 0 1px rgba(255,255,255,.9), inset 0 0 0 4px #f2f4f7, inset 0 0 0 5px rgba(112,112,112,.10);}
.edge{position:absolute;left:28px;top:28px;width:400px;height:820px;border-radius:46px;box-shadow:0 0 0 1px rgba(112,112,112,.18), 0 0 0 4px rgba(255,255,255,.9)}
.scr{position:absolute;left:28px;top:28px;width:400px;height:820px;border-radius:46px;background:#000}
.bt{position:absolute;width:6px;border-radius:3px;background:linear-gradient(90deg,#e4e7eb,#ffffff);box-shadow:0 0 0 1px rgba(112,112,112,.16)}
"""
PHONE_BODY = """<div class="bt" style="left:4px;top:190px;height:46px"></div><div class="bt" style="left:4px;top:262px;height:80px"></div><div class="bt" style="left:4px;top:356px;height:80px"></div>
<div class="bt" style="left:446px;top:280px;height:120px"></div>
<div class="ph"></div><div class="edge"></div><div class="scr" data-hole="1" data-anchor="screen"></div>"""


def jobs():
    J = [dict(name='feed_overlay', body=feed_body(), css=FEED_CSS, w=1080, h=1920, scale=1,
              notes='Full-screen feed chrome: right action rail only (like 24.1K, comment 812, share 1,904, save 3,411). anchor user_card_slot = where feed_user_* go (top-left 40,1640).'),
         dict(name='feed_statusbar', body=STATUS_BODY, css=STATUS_CSS, w=1080, h=120, scale=1, notes='Generic status bar, 9:41, white.'),
         dict(name='feed_scrim', body='<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.18) 40%,rgba(0,0,0,.55))"></div>',
              w=1080, h=620, scale=1, notes='Optional bottom legibility gradient; place at y=1300 under the overlay/user cards.'),
         dict(name='thumb', body=THUMB_BODY, w=320, h=780, scale=2,
              notes='Stylised thumb (nail side, fades out at the base). anchor contact = fingertip contact point. Rotate/position in AE.'),
         dict(name='touch', body='<div class="t"></div>', css=TOUCH_CSS, w=200, h=200, scale=1, notes='Touch indicator (centre = contact).'),
         dict(name='phone_white', body=PHONE_BODY, css=PHONE_CSS, w=456, h=876, scale=2, mask_name='phone_white_mask',
              notes='Rounded WHITE phone frame (SideShift brand). anchor screen = 400x820 css hole (800x1640 px, r=46css). Rendered x2.')]
    for u in USERS:
        J.append(dict(name=f'feed_user_{u[0]}', body=user_body(u), css=USER_CSS, w=820, h=190, scale=1,
                      notes=f'Feed post user block: {u[1]}{" · Sponsored" if u[2] else ""} / "{u[3]}". Place at feed_overlay anchor user_card_slot.'))
    return J
