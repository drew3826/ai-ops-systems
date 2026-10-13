import numpy as np
from PIL import Image, ImageFilter
"""G (SideShift flow), H (stat card), I (end card).
v3 (2026-10-13): Drew's note: away from blue -> white / warm off-white, ink type, hairlines, soft layered shadows (3D-ready).
Palette: page #F6F5F2, card #FFF, surface #EFEEEA, ink #111111, gray #6E6E73, hairline rgba(17,17,17,.08),
status green #10C13D only as small status dots. Every card PNG carries its own baked layered shadow with transparent
padding around it; anchor "card" = the card's own box (scale/centre cards by that, not by the PNG size)."""

SS = """
:root{--page:#F6F5F2;--card:#FFFFFF;--surf:#EFEEEA;--ink:#111111;--gray:#6E6E73;--muted:#A1A1A6;--hair:rgba(17,17,17,.08);--hair2:rgba(17,17,17,.12);--green:#10C13D;
 --sk:rgba(17,17,17,.075);--sk2:rgba(17,17,17,.045)}
body{font-family:'Geist',sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;letter-spacing:-.02em}
.card{position:absolute;background:linear-gradient(180deg,#FFFFFF 0%,#FFFFFF 60%,#FDFDFC 100%);border-radius:28px;border:.5px solid var(--hair);
  box-shadow:inset 0 1px 0 rgba(255,255,255,1),0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(0,0,0,.08),0 30px 60px rgba(0,0,0,.10)}
.card.sm{border-radius:18px;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(0,0,0,.06),0 6px 16px rgba(0,0,0,.07),0 18px 36px rgba(0,0,0,.09)}
.lz{font-family:'Lausanne',sans-serif;letter-spacing:-.03em}
.eb{font-size:13px;color:var(--gray);font-weight:450;display:flex;gap:10px;align-items:center}
.eb .no{font-family:'Geist Mono',monospace;font-size:11.5px;color:var(--muted);letter-spacing:0;border:.5px solid var(--hair2);border-radius:6px;padding:2px 5px 1px}
.st{display:inline-flex;align-items:center;gap:7px;border-radius:999px;background:var(--page);border:.5px solid var(--hair);
  padding:0 12px 0 10px;height:28px;font-size:13px;font-weight:550;color:var(--ink);white-space:nowrap;box-shadow:inset 0 1px 0 rgba(255,255,255,.9)}
.dot{width:7px;height:7px;border-radius:50%;background:var(--green);flex:none;box-shadow:0 0 0 3px rgba(16,193,61,.16)}
.sk{height:9px;border-radius:5px;background:var(--sk)}
.sk2{height:7px;border-radius:4px;background:var(--sk2)}
"""
CHECK = '<svg width="{s}" height="{s}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="#111"/><path d="M6 10.3l2.6 2.6L14.2 7.4" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'
ck = lambda s=18: CHECK.format(s=s)
GLOBE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6E6E73" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/></svg>'
SPARK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="#A1A1A6"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/></svg>'
ARROW = '<svg width="{s}" height="{s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity:{o}"><path d="M3 8h10M9 4l4 4-4 4"/></svg>'
INKBTN = ("background:linear-gradient(180deg,{a} 0%,{b} 100%);border:.5px solid rgba(0,0,0,.6);"
          "box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 -1px 0 rgba(0,0,0,.4),{sh}")

# shadow-safe padding around big cards (css px): left/right, top, bottom
PX, PT, PB = 72, 48, 104

def status(label, anchor='', big=False):
    a = f' data-anchor="{anchor}"' if anchor else ''
    st = 'height:34px;font-size:15px;padding:0 15px 0 13px;gap:9px' if big else ''
    return f'<span class="st"{a} style="{st}"><span class="dot"></span>{label}</span>'

# ---------------- brief
BRIEF = f"""<div class="card" data-anchor="card" style="left:{PX}px;top:{PT}px;width:480px;padding:26px 26px 24px">
 <div class="eb"><span class="no">01</span>Launch campaigns</div>
 <div style="margin-top:16px;height:60px;border-radius:16px;border:.5px solid var(--hair2);background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.05),inset 0 -1px 0 rgba(17,17,17,.03);display:flex;align-items:center;gap:12px;padding:0 18px" data-anchor="url_field">
  {GLOBE}<span style="font-size:20px;font-weight:450;letter-spacing:-.03em">glowlab.com</span><span style="margin-left:-9px;width:1.5px;height:24px;background:var(--ink);border-radius:1px"></span></div>
 <div style="margin-top:12px;display:flex;align-items:center;gap:7px;font-size:13px;color:var(--gray)">{SPARK}Brief written from your site</div>
 <div style="margin-top:18px;border-radius:18px;background:var(--page);border:.5px solid var(--hair);padding:6px 16px">
  {''.join(f'<div style="display:flex;align-items:center;gap:12px;padding:12px 0;{"border-top:.5px solid var(--hair);" if i else ""}"><span style="display:flex">{ck(18)}</span><span style="font-size:15px;font-weight:500;width:170px">{t}</span><div style="flex:1;display:flex;flex-direction:column;gap:6px"><div class="sk" style="width:{a}%"></div><div class="sk2" style="width:{b}%"></div></div></div>' for i, (t, a, b) in enumerate([('Ideal customer profile', 88, 60), ('Campaign goals', 72, 82), ('Pay structure', 64, 44)]))}
 </div>
 <div style="margin-top:18px">{status('Complete', 'complete', True)}</div>
</div>"""

# ---------------- post button (canvas + centre unchanged from v2)
def post_btn(down):
    a, b = ('#1C1C1C', '#000000') if down else ('#2B2B2B', '#111111')
    sh = '0 1px 1px rgba(0,0,0,.25),0 3px 8px rgba(0,0,0,.14)' if down else '0 1px 2px rgba(0,0,0,.22),0 6px 18px rgba(0,0,0,.20)'
    tf = 'translate(-50%,-50%) translateY(2px) scale(.97)' if down else 'translate(-50%,-50%)'
    return f"""<div data-anchor="button" style="position:absolute;left:50%;top:50%;transform:{tf};height:60px;padding:0 28px 0 32px;border-radius:999px;display:flex;align-items:center;gap:12px;
 {INKBTN.format(a=a, b=b, sh=sh)};color:#fff;font-size:19px;font-weight:550;letter-spacing:-.02em;white-space:nowrap">Post campaign{ARROW.format(s=17, o=.7)}</div>"""

# ---------------- applicants
def applicants():
    rows = ''
    sk = [(46, 30), (38, 26), (52, 34), (34, 22), (44, 28), (40, 32), (50, 24), (36, 30)]
    for i in range(8):
        rows += f"""<div style="display:flex;align-items:center;gap:14px;height:66px;{'border-top:.5px solid var(--hair);' if i else ''}">
  <div style="width:46px;height:46px;border-radius:50%;flex:none;position:relative;box-shadow:0 0 0 1px var(--hair2);background:var(--surf)" data-hole="circle" data-anchor="avatar_{i + 1}"></div>
  <div style="flex:1;display:flex;flex-direction:column;gap:7px"><div class="sk" style="width:{sk[i][0]}%"></div><div class="sk2" style="width:{sk[i][1]}%"></div></div>
  <div data-anchor="approve_{i + 1}" style="width:118px;height:36px;display:flex;align-items:center;justify-content:center"><div style="width:96px;height:30px;border-radius:999px;background:var(--sk2)"></div></div></div>"""
    return f"""<div class="card" data-anchor="card" style="left:{PX}px;top:{PT}px;width:500px;padding:24px 24px 10px">
 <div class="eb"><span class="no">02</span>Source creators</div>
 <div class="lz" style="font-weight:700;font-size:30px;margin:12px 0 4px" data-anchor="headline">284 applied in 48 hours</div>
 <div style="font-size:14px;color:var(--gray);margin-bottom:14px">Get hundreds of creator applications overnight.</div>
 <div style="border-top:.5px solid var(--hair)">{rows}</div></div>"""

def approve(done):
    if done:
        inner = '<span class="st" style="height:36px;font-size:15px;padding:0 16px 0 14px;gap:9px;background:#fff;border-color:var(--hair2);box-shadow:0 1px 2px rgba(0,0,0,.05)"><span class="dot"></span>Approved</span>'
    else:
        inner = '<span style="display:inline-flex;align-items:center;height:36px;padding:0 20px;border-radius:999px;border:1.25px solid var(--ink);background:#fff;color:var(--ink);font-size:15px;font-weight:550;box-shadow:0 1px 2px rgba(0,0,0,.06)">Approve</span>'
    return f'<div data-anchor="pill" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex">{inner}</div>'

# ---------------- tracked
PLAT = {
 'video': '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M8 5.5v13l11-6.5z"/></svg>',
 'reel': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M10 9v6l5-3z" fill="#fff" stroke="none"/></svg>',
 'short': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 9.5v5l4-2.5z" fill="#fff" stroke="none"/></svg>'}
TRACK = [('TikTok video', 'video', 64), ('Instagram Reel', 'reel', 86), ('YouTube Short', 'short', 57)]
TX, TT, TB = 40, 24, 60
def tracked(t):
    lab, k, pct = t
    return f"""<div class="card sm" data-anchor="card" style="left:{TX}px;top:{TT}px;width:360px;padding:12px 14px;display:flex;align-items:center;gap:12px">
 <div style="width:34px;height:34px;border-radius:10px;background:linear-gradient(180deg,#2B2B2B,#111);box-shadow:inset 0 1px 0 rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;flex:none">{PLAT[k]}</div>
 <div style="flex:1"><div style="font-size:15px;font-weight:500;margin-bottom:8px">{lab}</div><div style="height:4px;border-radius:2px;background:var(--surf)"><div style="height:100%;width:{pct}%;border-radius:2px;background:var(--ink)"></div></div></div>
 <div style="margin-left:6px">{status('Tracked')}</div></div>"""

# ---------------- performance (top-creators table removed in v3)
def perf():
    stats = ''.join(f'<div><div style="font-size:13px;color:var(--gray);margin-bottom:6px">{a}</div><div class="lz" style="font-size:34px;font-weight:500;letter-spacing:-.04em">{b}</div></div>'
                    for a, b in [('Views', '12.4M'), ('Creator spend', '$40.5K'), ('CPM', '$3.27')])
    grid = ''.join(f'<line x1="0" y1="{y}" x2="488" y2="{y}" stroke="rgba(17,17,17,.06)" stroke-width="1" stroke-dasharray="2 4"/>' for y in (22, 62, 102))
    return f"""<div class="card" data-anchor="card" style="left:{PX}px;top:{PT}px;width:540px;padding:24px 26px 22px">
 <div class="eb"><span class="no">03</span>Track results</div>
 <div style="font-size:14px;color:var(--gray);margin:14px 0 12px">Example campaign</div>
 <div style="display:flex;gap:44px">{stats}</div>
 <svg width="488" height="130" viewBox="0 0 488 130" style="display:block;margin-top:14px;overflow:visible" data-anchor="chart"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111" stop-opacity=".10"/><stop offset=".7" stop-color="#111" stop-opacity=".025"/><stop offset="1" stop-color="#111" stop-opacity="0"/></linearGradient></defs>
  {grid}<line x1="0" y1="129.5" x2="488" y2="129.5" stroke="rgba(17,17,17,.10)" stroke-width="1"/>
  <path d="M0 118 C90 112 150 100 210 72 C270 40 330 22 470 18 L470 130 L0 130Z" fill="url(#a)"/>
  <path d="M0 118 C90 112 150 100 210 72 C270 40 330 22 470 18" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>
  <circle cx="470" cy="18" r="9" fill="#111" fill-opacity=".08"/><circle cx="470" cy="18" r="5" fill="#111" stroke="#fff" stroke-width="2"/></svg>
</div>"""

# ---------------- payout rows (layout 1:1 with sideshift.app "Pay creators" widget, v3 palette)
PAY = [('Maya C.', '$182.49', 'maya'), ('Robert V.', '$2,981.18', 'robert'), ('Sarah L.', '$182.49', 'sarah'),
       ('Andre D.', '$946.20', 'match-andre'), ('Grace O.', '$1,408.75', 'match-grace'), ('Luke B.', '$327.60', 'match-luke')]
RX, RT, RB = 26, 14, 40
def payrow(p):
    n, a, f = p
    return f"""<div class="card sm" data-anchor="card" style="left:{RX}px;top:{RT}px;width:236px;border-radius:16px;padding:8px 8px 8px 8px;display:flex;align-items:center;justify-content:space-between;
 box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(0,0,0,.06),0 4px 10px rgba(0,0,0,.06),0 12px 24px rgba(0,0,0,.08)">
 <div style="display:flex;align-items:center;gap:8px"><img src="../assets/{f}.jpg" style="width:32px;height:32px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 .5px rgba(17,17,17,.12)">
 <div style="display:flex;flex-direction:column;gap:4px"><span style="font-size:13px;font-weight:550;line-height:1">{n}</span><span style="font-size:12px;font-weight:450;line-height:1;color:var(--gray);font-variant-numeric:tabular-nums">{a}</span></div></div>
 <span class="st" data-anchor="paid" style="height:22px;font-size:11px;padding:0 8px 0 7px;gap:5px"><span class="dot" style="width:6px;height:6px;box-shadow:0 0 0 2.5px rgba(16,193,61,.16)"></span>Paid</span></div>"""

# ---------------- stat card
STAT = f"""<div class="card" data-anchor="card" style="left:{PX}px;top:{PT}px;width:600px;height:200px;border-radius:32px;display:flex;align-items:center">
 <div style="flex:1;padding-left:44px"><div class="lz" style="font-weight:700;font-size:76px;line-height:1;color:var(--ink);letter-spacing:-.05em">1M+</div>
  <div style="font-size:19px;font-weight:500;color:var(--gray);margin-top:14px">creators</div></div>
 <div style="width:.5px;height:120px;background:var(--hair2)"></div>
 <div style="flex:1.3;padding-left:44px"><div class="lz" style="font-weight:700;font-size:76px;line-height:1;color:var(--ink);letter-spacing:-.05em">3,000+</div>
  <div style="font-size:19px;font-weight:500;color:var(--gray);margin-top:14px">brands</div></div></div>"""

END_BG = """<div style="position:absolute;inset:0;background:#F6F5F2"></div>
<div style="position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 50%,rgba(0,0,0,0) 55%,rgba(60,50,30,.045) 100%)"></div>
<div style="position:absolute;left:-260px;top:-160px;width:1600px;height:1500px;background:radial-gradient(closest-side,rgba(255,255,255,.75),rgba(255,255,255,.35) 55%,rgba(255,255,255,0))"></div>"""

END_BTN = f"""<div data-anchor="button" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);height:64px;padding:0 30px 0 34px;border-radius:999px;display:flex;align-items:center;gap:12px;
 {INKBTN.format(a='#2B2B2B', b='#111111', sh='0 1px 2px rgba(0,0,0,.22),0 7px 20px rgba(0,0,0,.20)')};color:#fff;font-size:21px;font-weight:550;white-space:nowrap">Launch your first campaign{ARROW.format(s=19, o=.6)}</div>"""

def grain(im):
    """Fine monochrome grain + dither so the off-white gradient never bands."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rng = np.random.default_rng(7)
    n = rng.normal(0, 1.6, a.shape[:2]) + rng.uniform(-.5, .5, a.shape[:2])
    a[..., :3] = np.clip(a[..., :3] + n[..., None], 0, 255)
    a[..., 3] = 255
    return Image.fromarray(np.round(a).astype(np.uint8), 'RGBA')

def floor(_im):
    """Soft contact shadow for a card resting in 3D: tight dark core + wide penumbra, centred on 540,960."""
    W, H = 1080, 1920
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    def lobe(rx, ry, a, p=2.0):
        d = ((x - 540) / rx) ** 2 + ((y - 960) / ry) ** 2
        return a * np.exp(-d * p)
    al = 1 - (1 - lobe(420, 70, .16, 1.5)) * (1 - lobe(380, 34, .16, 1.6)) * (1 - lobe(300, 14, .17, 2.0))
    al *= np.clip((1 - (np.abs(x - 540) / 540) ** 6), 0, 1)   # fade to exactly 0 at the canvas edge
    a = np.zeros((H, W, 4), np.float32); a[..., :3] = 10
    a[..., 3] = np.clip(al * 255 + np.random.default_rng(3).uniform(-.5, .5, (H, W)) * (al > .004), 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')

def jobs():
    BG_NOTE = 'v3 warm off-white #F6F5F2 field, soft top-left radial light + faint warm vignette, fine grain/dither. Opaque.'
    J = [dict(name='ss_brief', body=BRIEF, css=SS, w=480 + 2 * PX, h=0, autoh=True, pad=PB, scale=2,
              notes='v3 white brief card (glowlab.com, ICP / goals / pay structure, ink checks, green-dot Complete). Baked layered shadow; anchor card = card box. x2.'),
         dict(name='ss_post_button', body=post_btn(False), css=SS, w=340, h=120, scale=2, notes='v3 ink "Post campaign" pill, white text. Same canvas/centre as _down.'),
         dict(name='ss_post_button_down', body=post_btn(True), css=SS, w=340, h=120, scale=2, notes='Pressed state (darker ink, 2 px down, 97%, tighter shadow).'),
         dict(name='ss_applicants_frame', body=applicants(), css=SS, w=500 + 2 * PX, h=0, autoh=True, pad=PB, scale=2,
              notes='v3 applicants card "284 applied in 48 hours", 8 rows. avatar_1..8 = transparent circle holes (92 px); approve_1..8 = slots for ss_approve/ss_approved (centre the pill on the slot centre). anchor card = card box (PNG has shadow padding). x2.'),
         dict(name='ss_approve', body=approve(False), css=SS, w=180, h=70, scale=2, notes='v3 ink-outline "Approve" pill on white, centred (same canvas as ss_approved).'),
         dict(name='ss_approved', body=approve(True), css=SS, w=180, h=70, scale=2, notes='v3 green dot + ink "Approved" pill, centred.'),
         dict(name='ss_perf', body=perf(), css=SS, w=540 + 2 * PX, h=0, autoh=True, pad=PB, scale=2,
              notes='v3 performance card: Example campaign Views 12.4M / Creator spend $40.5K / CPM $3.27 + ink curve (anchor chart, for a wipe-on). Top-creators table removed (no mask needed). anchor card = card box. x2.'),
         dict(name='stat_card', body=STAT, css=SS, w=600 + 2 * PX, h=PT + 200 + PB, scale=2,
              notes='v3 white card, ink numerals: 1M+ creators / 3,000+ brands. Baked shadow; anchor card = card box (1200 px wide at x2). x2.'),
         dict(name='end_bg', body=END_BG, w=1080, h=1920, scale=1, post=grain, notes=BG_NOTE),
         dict(name='bg_offwhite', body=END_BG, w=1080, h=1920, scale=1, post=grain, notes=BG_NOTE + ' Same as end_bg; SideShift section background.'),
         dict(name='ss_floor', body='', w=1080, h=1920, scale=1, post=floor,
              notes='Transparent soft contact-shadow ellipse (~840x140 px penumbra, dark core ~600 px) centred at 540,960. Place under a floating card, near its bottom edge; scale X to card width.',
              extra={'anchors': {'center': {'x': 540, 'y': 960, 'w': 0, 'h': 0}, 'core': {'x': 240, 'y': 946, 'w': 600, 'h': 28}}}),
         dict(name='end_logo', body='<img data-anchor="logo" src="../assets/sideshift-logo.svg" style="position:absolute;left:0;top:0;width:800px">', w=800, h=139, scale=2,
              notes='Official ink lockup rasterised from sideshift-logo.svg (1600 px wide). No shadow/rotation.'),
         dict(name='end_logo_white', body='<img data-anchor="logo" src="../assets/sideshift-logo-white.svg" style="position:absolute;left:0;top:0;width:800px">', w=800, h=139, scale=2,
              notes='White lockup, 1600 px wide.'),
         dict(name='end_button', body=END_BTN, css=SS, w=420, h=130, scale=2, notes='v3 "Launch your first campaign" ink pill, white text, soft arrow. x2.'),
         dict(name='end_sub', body='<div style="position:absolute;left:0;top:0;width:100%;text-align:center;font-size:20px;line-height:30px;font-weight:450;color:#6E6E73">14 days free. Cancel anytime.</div>',
              css=SS, w=320, h=32, scale=2, notes='v3 gray (#6E6E73) sub-line under the button. x2.')]
    for i, t in enumerate(TRACK, 1):
        J.append(dict(name=f'ss_tracked_{i}', body=tracked(t), css=SS, w=360 + 2 * TX, h=0, autoh=True, pad=TB, scale=2,
                      notes=f'v3 post tag "{t[0]} · Tracked" (ink glyph tile, ink progress, green-dot status). anchor card = card box (720 px at x2). x2.'))
    for i, p in enumerate(PAY, 1):
        J.append(dict(name=f'ss_paid_row_{i}', body=payrow(p), css=SS, w=236 + 2 * RX, h=0, autoh=True, pad=RB, scale=3.5,
                      notes=f'v3 payout row: {p[0]} {p[1]} green-dot Paid (site avatar). anchor card = card box. x3.5.'))
    return J
