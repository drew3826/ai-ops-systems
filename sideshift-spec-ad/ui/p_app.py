"""SideShift mobile app screen (v16): what opens when the "284 creators applied" notification is tapped.
400x820 css @2x = 800x1640 (the phone_white screen hole). Neutral v3 palette; six transparent 9:16 photo holes for creator clips."""
import os
UI = os.path.dirname(os.path.abspath(__file__))
MARK = open(os.path.join(UI, "..", "..", "sideshift-shared", "ae", "layers", "mark-white.svg")).read()

CREATORS = [("Maya C.", "Health · TikTok"), ("Andre D.", "Finance · TikTok"), ("Grace O.", "Travel · Instagram"),
            ("Robert V.", "Tech · TikTok"), ("Luke B.", "Gaming · TikTok"), ("Sarah L.", "Social · Instagram")]

CSS = """
body{background:#F6F5F2;font-family:Geist,system-ui;color:#111;-webkit-font-smoothing:antialiased}
.sb{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 26px 0 30px;font:600 15px Geist}
.sb i{display:inline-block;width:17px;height:10px;border-radius:2px;background:#111;margin-left:5px;vertical-align:middle}
.sb i.b{width:24px;height:11px;border-radius:3px;background:none;border:1.5px solid #111;position:relative}
.sb i.b:after{content:'';position:absolute;left:1.5px;top:1.5px;width:15px;height:5px;background:#111;border-radius:1px}
.hd{display:flex;align-items:center;gap:10px;padding:6px 20px 0}
.tile{width:34px;height:34px;border-radius:11px;background:#111;display:grid;place-items:center}
.tile svg{width:17px;height:17px}
.hd span{font:500 13px Geist;color:#6E6E73}
.tb{padding:16px 20px 0}
.url{font:500 12.5px Geist;color:#6E6E73}
h1{font:700 30px/1.05 Lausanne;letter-spacing:-.02em;margin:4px 0 12px}
.chips{display:flex;gap:6px}
.chip{font:600 11.5px Geist;padding:6px 10px;border-radius:999px;background:#fff;border:1px solid rgba(17,17,17,.10)}
.chip.k{background:#111;color:#fff;border-color:#111}
.lab{display:flex;justify-content:space-between;align-items:center;padding:18px 20px 10px;font:600 12px Geist;letter-spacing:.06em;text-transform:uppercase;color:#6E6E73}
.lab b{font:600 12px Geist;letter-spacing:0;text-transform:none;color:#111}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 14px}
.card{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,.05),0 6px 18px rgba(0,0,0,.07);border:1px solid rgba(17,17,17,.06)}
.ph{height:212px;border-radius:15px 15px 0 0}
.meta{padding:8px 10px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px}
.nm{font:600 13px Geist}
.ni{font:500 10.5px Geist;color:#6E6E73;margin-top:1px}
.ap{font:600 10.5px Geist;border:1px solid #111;border-radius:999px;padding:4px 8px;white-space:nowrap}
.tab{position:absolute;left:0;right:0;bottom:0;height:70px;background:rgba(255,255,255,.94);border-top:1px solid rgba(17,17,17,.08);
     display:flex;justify-content:space-around;padding-top:10px;font:500 10px Geist;color:#8a8a8f}
.tab div{display:flex;flex-direction:column;align-items:center;gap:4px}
.tab div:before{content:'';width:20px;height:20px;border-radius:6px;border:1.6px solid currentColor}
.tab .on{color:#111}
"""

def body():
    cards = "".join(
        f'<div class="card"><div class="ph" data-hole="1" data-anchor="photo_{i + 1}"></div>'
        f'<div class="meta"><div><div class="nm">{n}</div><div class="ni">{t}</div></div><div class="ap">Approve</div></div></div>'
        for i, (n, t) in enumerate(CREATORS))
    return (f'<div class="sb"><span>9:41</span><span><i></i><i></i><i class="b"></i></span></div>'
            f'<div class="hd"><div class="tile">{MARK}</div><span>Campaigns</span></div>'
            f'<div class="tb"><div class="url">glowlab.com</div><h1>Spring launch</h1>'
            f'<div class="chips"><span class="chip k">284 applied</span><span class="chip">48 hours</span><span class="chip">Organic</span></div></div>'
            f'<div class="lab">New applicants <b>See all</b></div>'
            f'<div class="grid" data-anchor="grid">{cards}</div>'
            f'<div class="tab"><div>Home</div><div class="on">Campaigns</div><div>Creators</div><div>Payouts</div></div>')

def jobs():
    return [dict(name="ss_app_screen", body=body(), css=CSS, w=400, h=820, scale=2,
                 notes="SideShift mobile app (Campaigns > Spring launch, 284 applied) opened from the notification. 800x1640 opaque except six "
                       "transparent 9:16-ish photo holes photo_1..6 (put creator clips UNDER this layer). Neutral palette, brand tile mark.")]
