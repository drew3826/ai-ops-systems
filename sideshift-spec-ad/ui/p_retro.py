"""A (2003 desktop), B (1994 CALL NOW), C (2007 player)."""

# ---------------------------------------------------------------- A. CRT bezel
NOISE = ("url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'>"
         "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/>"
         "<feColorMatrix values='0 0 0 0 0.35  0 0 0 0 0.31  0 0 0 0 0.24  0 0 0 0.55 0'/></filter>"
         "<rect width='240' height='240' filter='url(%23n)'/></svg>\")")

CRT_CSS = """
.shell{position:absolute;left:10px;top:8px;width:980px;height:844px;border-radius:44px 44px 34px 34px;
  background:%s, linear-gradient(180deg,#ebe4d2 0%%,#e2dac6 45%%,#d6cdb6 85%%,#c9bfa6 100%%);
  box-shadow: inset 0 3px 0 rgba(255,255,255,.75), inset 3px 0 0 rgba(255,255,255,.35), inset -3px 0 0 rgba(120,108,84,.25),
              inset 0 -5px 0 rgba(120,108,84,.35), inset 0 -18px 30px rgba(110,98,74,.18), 0 0 0 1.5px rgba(96,86,66,.55);}
.shell::after{content:'';position:absolute;inset:0;border-radius:inherit;
  background:radial-gradient(120%% 70%% at 30%% 0%%,rgba(255,255,255,.35),rgba(255,255,255,0) 55%%);}
/* sloped inner bezel */
.slope{position:absolute;left:58px;top:40px;width:884px;height:668px;border-radius:30px;
  background:linear-gradient(180deg,#b9af97 0%%,#cbc2ab 18%%,#d9d1bc 70%%,#e6dfcd 100%%);
  box-shadow: 0 2px 0 rgba(255,255,255,.7), 0 -1px 0 rgba(110,98,74,.35), inset 0 3px 6px rgba(70,60,40,.35), inset 0 -2px 3px rgba(255,255,255,.6);}
.slope::before{content:'';position:absolute;inset:22px 26px;border-radius:22px;
  background:linear-gradient(90deg,rgba(0,0,0,.10),rgba(0,0,0,0) 12%%,rgba(0,0,0,0) 88%%,rgba(0,0,0,.10));}
.gasket{position:absolute;left:92px;top:66px;width:816px;height:616px;border-radius:24px;background:#151513;
  box-shadow: inset 0 0 0 2px #2a2925, 0 0 0 2px rgba(80,72,56,.45);}
.screen{position:absolute;left:100px;top:74px;width:800px;height:600px;border-radius:18px;background:#000}
/* chin */
.badge{position:absolute;left:50%%;transform:translateX(-50%%);top:728px;padding:5px 14px 4px;border-radius:5px;
  font:700 15px/1 'Futura','Trebuchet MS',sans-serif;letter-spacing:4px;color:#a59b83;
  text-shadow:0 1px 0 rgba(255,255,255,.8), 0 -1px 0 rgba(90,80,60,.35);}
.badge small{font:600 10px/1 'Futura';letter-spacing:2px;margin-left:6px;vertical-align:2px}
.grille{position:absolute;left:84px;top:740px;width:150px;height:62px;
  background:repeating-linear-gradient(180deg,rgba(80,70,50,.55) 0 3px,rgba(255,255,255,.45) 3px 4px,transparent 4px 9px);
  -webkit-mask:linear-gradient(90deg,transparent,#000 6%%,#000 94%%,transparent);}
.ctrls{position:absolute;right:84px;top:742px;display:flex;align-items:center;gap:13px}
.btn{width:30px;height:13px;border-radius:7px;background:linear-gradient(180deg,#cfc6b0,#e6dfcc);
  box-shadow: inset 0 2px 2px rgba(70,60,40,.45), 0 1px 0 rgba(255,255,255,.8);}
.bc{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:14px}
.bc span{font:600 7.5px/1 'Verdana';color:#a1977f;letter-spacing:.3px;text-shadow:0 1px 0 rgba(255,255,255,.7)}
.pwr{width:44px;height:44px;border-radius:50%%;margin-left:16px;position:relative;
  background:radial-gradient(circle at 50%% 35%%,#efe9da,#d2c9b2 70%%);
  box-shadow: 0 0 0 4px #d0c7b0, 0 0 0 5px rgba(90,80,60,.35), inset 0 -3px 5px rgba(80,70,50,.3), 0 3px 4px rgba(80,70,50,.25);}
.pwr::after{content:'';position:absolute;left:15px;top:12px;width:14px;height:14px;border-radius:50%%;
  border:2.5px solid #9d937b;border-top-color:transparent;}
.pwr::before{content:'';position:absolute;left:20.5px;top:9px;width:3px;height:10px;border-radius:2px;background:#9d937b;z-index:2}
.led{width:9px;height:9px;border-radius:50%%;background:radial-gradient(circle at 40%% 35%%,#d6ffb8,#4fe03a 45%%,#1f8a14);
  box-shadow:0 0 6px 2px rgba(110,255,80,.55), 0 0 0 1.5px rgba(70,60,40,.35)}
.seam{position:absolute;left:30px;right:30px;top:820px;height:2px;background:rgba(110,98,74,.25);box-shadow:0 1px 0 rgba(255,255,255,.5)}
""" % NOISE

CRT_BODY = """
<div class="shell"></div>
<div class="slope"></div>
<div class="gasket"></div>
<div class="screen" data-hole="1" data-anchor="screen"></div>
<div class="grille"></div>
<div class="badge">PROVIEW<small>17</small></div>
<div class="ctrls"><div class="bc"><div class="btn"></div><span>MENU</span></div><div class="bc"><div class="btn"></div><span>&#9664;</span></div><div class="bc"><div class="btn"></div><span>&#9654;</span></div><div class="bc"><div class="btn"></div><span>AUTO</span></div><div class="led"></div><div class="pwr" data-anchor="power_button"></div></div>
<div class="seam"></div>
"""

GLASS_CSS = """
.g{position:absolute;left:100px;top:74px;width:800px;height:600px;border-radius:18px;overflow:hidden}
.v{position:absolute;inset:0;background:radial-gradient(130% 120% at 50% 50%,rgba(0,0,0,0) 55%,rgba(0,0,0,.42) 100%)}
.s{position:absolute;inset:0;background:repeating-linear-gradient(180deg,rgba(0,0,0,.13) 0 1px,rgba(0,0,0,0) 1px 3px)}
.r{position:absolute;left:-10%;top:-30%;width:80%;height:85%;border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,255,255,.16),rgba(255,255,255,.05) 60%,rgba(255,255,255,0));transform:rotate(-18deg)}
.e{position:absolute;inset:0;border-radius:18px;box-shadow:inset 0 0 18px 6px rgba(0,0,0,.45)}
"""
GLASS_BODY = '<div class="g"><div class="v"></div><div class="s"></div><div class="r"></div><div class="e"></div></div>'

# ---------------------------------------------------------------- A. XP-era desktop (pixel)
PIX = """
body{font-family:Tahoma,Verdana,sans-serif;-webkit-font-smoothing:none;font-smooth:never;font-size:11px;color:#000}
"""

ICONS = {
 'folder': """<svg width="32" height="32" viewBox="0 0 32 32"><path d="M2 7h10l3 3h14v17H2z" fill="#e0a52c"/>
   <path d="M2 11h27v16H2z" fill="url(#fg)"/><path d="M2 11h27" stroke="#fff6c8" stroke-width="1"/>
   <path d="M2 7h10l3 3h14v17H2z" fill="none" stroke="#9a6a10" stroke-width="1"/>
   <defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe189"/><stop offset="1" stop-color="#f2b938"/></linearGradient></defs></svg>""",
 'globe': """<svg width="32" height="32" viewBox="0 0 32 32"><defs><radialGradient id="gg" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#bfe3ff"/><stop offset=".45" stop-color="#3d8ee6"/><stop offset="1" stop-color="#103f8f"/></radialGradient></defs>
   <circle cx="16" cy="16" r="13" fill="url(#gg)" stroke="#0c2f6b"/>
   <path d="M8 9c3-1 5 1 6 3s-1 4-3 4-2 3-4 3-3-3-3-5 2-4 4-5zM18 6c3 0 6 2 7 5-2 0-3 2-5 2s-1-3-3-3-2-3 1-4zM17 19c2-1 5 0 6 2s-2 5-4 5-3-2-3-3 0-3 1-4z" fill="#5fbf3a" stroke="#2e7a18" stroke-width=".6"/>
   <ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="#fff" stroke-opacity=".35"/><ellipse cx="16" cy="16" rx="5" ry="13" fill="none" stroke="#fff" stroke-opacity=".35"/></svg>""",
 'trash': """<svg width="32" height="32" viewBox="0 0 32 32"><path d="M7 9h18l-2 19H9z" fill="#dfe6ee" stroke="#5a6675"/>
   <path d="M11 11l1 15M16 11v15M21 11l-1 15M8 14h16M8.5 19h15M9 24h14" stroke="#8d9aab" stroke-width=".8"/>
   <ellipse cx="16" cy="9" rx="10" ry="2.5" fill="#c9d3de" stroke="#5a6675"/>
   <path d="M12 7c1-3 5-4 7-2 2-1 4 1 3 3" fill="#fff" stroke="#9aa6b4"/></svg>""",
 'page': """<svg width="32" height="32" viewBox="0 0 32 32"><path d="M7 3h13l6 6v20H7z" fill="#fff" stroke="#6b7685"/><path d="M20 3v6h6" fill="#dfe6ee" stroke="#6b7685"/>
   <path d="M10 13h12M10 16h12M10 19h12M10 22h8" stroke="#3a64b0" stroke-width="1"/></svg>""",
}

DESK_CSS = PIX + """
.sky{position:absolute;inset:0;background:linear-gradient(180deg,#1452c2 0%,#2f74dc 28%,#5d9ce9 50%,#a9d0f4 66%,#d9ecfa 74%)}
.cl{position:absolute;border-radius:50%;background:radial-gradient(closest-side,rgba(255,255,255,.92),rgba(255,255,255,.55) 55%,rgba(255,255,255,0));}
.hill{position:absolute;border-radius:50%}
.h1{left:420px;top:420px;width:1100px;height:520px;background:radial-gradient(70% 60% at 45% 30%,#5fae3a 0%,#3f8a24 55%,#2b6a17 100%)}
.h2{left:-260px;top:470px;width:1500px;height:640px;background:radial-gradient(60% 55% at 42% 22%,#a4e05e 0%,#79c43c 30%,#4f9e26 62%,#367c18 100%)}
.sheen{position:absolute;left:120px;top:500px;width:560px;height:120px;border-radius:50%;background:radial-gradient(closest-side,rgba(230,255,170,.45),rgba(230,255,170,0));transform:rotate(-6deg)}
.icon{position:absolute;width:76px;text-align:center;color:#fff;text-shadow:1px 1px 0 #000,1px 1px 1px #000}
.icon svg{display:block;margin:0 auto 4px}
.tb{position:absolute;left:0;right:0;bottom:0;height:30px;
  background:linear-gradient(180deg,#9db2d1 0,#6a87b2 2px,#55729f 10px,#4a6693 50%,#3f5986 100%);border-top:1px solid #c5d3e8}
.menu{position:absolute;left:0;top:0;height:29px;width:88px;border-radius:0 12px 12px 0;
  background:linear-gradient(180deg,#b8c6da 0,#8fa2bf 3px,#7489aa 50%,#62789b 100%);
  box-shadow:inset -1px 0 0 #3d527a, inset 0 1px 0 #dbe4f0, 2px 0 3px rgba(0,0,0,.35);
  color:#fff;font:bold 13px Tahoma;display:flex;align-items:center;gap:6px;padding-left:10px;text-shadow:1px 1px 0 #2a3a58}
.dot{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#d9e2ee 40%,#8798b3);box-shadow:0 0 0 1px #2f4268}
.ql{position:absolute;left:100px;top:6px;display:flex;gap:6px}
.ql i{width:16px;height:16px;display:block}
.task{position:absolute;left:160px;top:3px;height:23px;width:170px;border-radius:3px;background:linear-gradient(180deg,#7f9bc4,#5d7aa8);
  box-shadow:inset 0 0 0 1px #3c547f, inset 0 1px 0 #aebfd8;color:#fff;display:flex;align-items:center;gap:5px;padding-left:6px;text-shadow:1px 1px 0 #2a3a58}
.tray{position:absolute;right:0;top:0;height:29px;width:118px;background:linear-gradient(180deg,#5d7eae,#3a5788);
  box-shadow:inset 1px 0 0 #2b416a, inset 2px 0 0 #7d98c2;color:#fff;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding-right:12px}
"""
def desk_body():
    import random
    rnd = random.Random(3)
    clouds = ''.join(f'<div class="cl" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"></div>'
                     for x, y, w, h in [(40, 90, 300, 70), (150, 60, 220, 60), (520, 120, 360, 80), (640, 90, 240, 60),
                                        (820, 210, 260, 60), (300, 230, 200, 40), (-40, 260, 220, 50)])
    icons = [('My Files', 'folder'), ('Internet', 'globe'), ('Trash', 'trash'), ('readme.txt', 'page')]
    ih = ''.join(f'<div class="icon" style="left:14px;top:{14 + i * 78}px" data-anchor="icon_{n.split(".")[0].replace(" ", "_").lower()}">{ICONS[k]}{n}</div>'
                 for i, (n, k) in enumerate(icons))
    sm = lambda k: ICONS[k].replace('width="32" height="32"', 'width="16" height="16"')
    return f"""<div class="sky"></div><div style="position:absolute;inset:0;filter:blur(6px)">{clouds}</div>
<div class="hill h1"></div><div class="hill h2"></div><div class="sheen"></div>{ih}
<div class="tb"><div class="menu" data-anchor="menu_button"><span class="dot"></span>Menu</div>
<div class="ql"><i>{sm('globe')}</i><i>{sm('folder')}</i></div>
<div class="task">{sm('globe')}<span>Welcome! - Web Browser</span></div>
<div class="tray"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6h3l4-3v10l-4-3H2z" fill="#fff"/><path d="M11 5c1.5 1.5 1.5 4.5 0 6" stroke="#fff" fill="none"/></svg>
<svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="4" width="10" height="8" fill="#cfe0f5" stroke="#1d3256"/><rect x="5" y="2" width="10" height="8" fill="#e8f1fc" stroke="#1d3256"/></svg><span>3:47 PM</span></div></div>"""

# ---------------------------------------------------------------- A. pop-ups
WIN_CSS = PIX + """
.win{position:absolute;left:0;top:0;background:#d4d0c8;padding:3px;
  box-shadow: inset -1px -1px 0 #404040, inset 1px 1px 0 #d4d0c8, inset -2px -2px 0 #808080, inset 2px 2px 0 #fff;}
.tt{height:18px;background:linear-gradient(90deg,#0a246a,#a6caf0);color:#fff;font-weight:bold;display:flex;align-items:center;
  padding:0 2px 0 3px;gap:4px}
.tt.red{background:linear-gradient(90deg,#8a0000,#ff5a3c)} .tt.grn{background:linear-gradient(90deg,#0d5a12,#7fd06a)}
.tt b{flex:1;white-space:nowrap;overflow:hidden}
.tt .ti{width:14px;height:14px;flex:none}
.x{width:16px;height:14px;background:#d4d0c8;color:#000;font:bold 11px/12px Verdana;text-align:center;
  box-shadow: inset -1px -1px 0 #404040, inset 1px 1px 0 #fff, inset -2px -2px 0 #808080, inset 2px 2px 0 #d4d0c8;}
.bd{padding:12px 12px 10px;display:flex;gap:12px;align-items:flex-start}
.bd p{line-height:14px;margin-bottom:6px}
.btns{display:flex;justify-content:center;gap:8px;padding:2px 0 8px}
.bt{min-width:75px;height:23px;padding:0 10px;background:#d4d0c8;display:flex;align-items:center;justify-content:center;
  box-shadow: inset -1px -1px 0 #404040, inset 1px 1px 0 #fff, inset -2px -2px 0 #808080, inset 2px 2px 0 #d4d0c8;}
.bt.def{box-shadow: 0 0 0 1px #000, inset -1px -1px 0 #404040, inset 1px 1px 0 #fff, inset -2px -2px 0 #808080, inset 2px 2px 0 #d4d0c8;}
.bt u{text-decoration:underline}
.sunk{box-shadow: inset 1px 1px 0 #808080, inset -1px -1px 0 #fff, inset 2px 2px 0 #404040, inset -2px -2px 0 #d4d0c8;background:#fff;padding:4px}
.big{font-family:Impact,'Arial Black';font-size:34px;line-height:1;letter-spacing:.5px}
.ab{font-family:'Arial Black';}
.cs{font-family:'Comic Sans MS'}
.star{clip-path:polygon(50% 0%,61% 26%,90% 12%,76% 40%,100% 50%,76% 60%,90% 88%,61% 74%,50% 100%,39% 74%,10% 88%,24% 60%,0% 50%,24% 40%,10% 12%,39% 26%)}
.lights{position:absolute;inset:3px;top:21px;pointer-events:none;
  background:repeating-linear-gradient(90deg,#ff0 0 6px,#f00 6px 12px) top/100% 4px no-repeat,
             repeating-linear-gradient(90deg,#f00 0 6px,#ff0 6px 12px) bottom/100% 4px no-repeat,
             repeating-linear-gradient(180deg,#ff0 0 6px,#f00 6px 12px) left/4px 100% no-repeat,
             repeating-linear-gradient(180deg,#f00 0 6px,#ff0 6px 12px) right/4px 100% no-repeat;}
"""
IC_WARN = '<svg width="32" height="32" viewBox="0 0 32 32"><path d="M16 2L31 29H1z" fill="#ffd800" stroke="#000"/><path d="M15 11h2l-.5 10h-1zM15 23h2v2h-2z" fill="#000"/></svg>'
IC_INFO = '<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#fff" stroke="#003" /><circle cx="16" cy="16" r="12" fill="#1c5fd1"/><path d="M14.5 13h3v10h-3zM14.5 8h3v3h-3z" fill="#fff"/></svg>'
IC_Q = '<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#fff" stroke="#003"/><circle cx="16" cy="16" r="12" fill="#1c5fd1"/><text x="16" y="22" text-anchor="middle" font-family="Verdana" font-weight="bold" font-size="17" fill="#fff">?</text></svg>'
IC_GIFT = '<svg width="32" height="32" viewBox="0 0 32 32"><rect x="4" y="13" width="24" height="16" fill="#e2231a" stroke="#600"/><rect x="2" y="9" width="28" height="5" fill="#ff4a3a" stroke="#600"/><rect x="14" y="9" width="4" height="20" fill="#ffd800" stroke="#a80"/><path d="M16 9c-3-6-9-5-7-1 1 1 4 1 7 1 3 0 6 0 7-1 2-4-4-5-7 1z" fill="#ffd800" stroke="#a80"/></svg>'
IC_TI = '<svg class="ti" viewBox="0 0 14 14"><rect x="1" y="2" width="12" height="10" fill="#fff" stroke="#123"/><rect x="1" y="2" width="12" height="3" fill="#2d62c9"/></svg>'

def win(w, title, body, buttons='', tt_cls='', extra=''):
    return f"""<div class="win" style="width:{w}px">{extra}<div class="tt {tt_cls}">{IC_TI}<b>{title}</b><div class="x" data-anchor="close">&#215;</div></div>
{body}{('<div class="btns">' + buttons + '</div>') if buttons else ''}</div>"""

def B(t, d=False, a=None):
    cls = 'bt def' if d else 'bt'
    an = ' data-anchor="%s"' % a if a else ''
    return '<div class="%s"%s>%s</div>' % (cls, an, t)

POPUPS = [
 # 1 YOU'VE WON
 (360, lambda: win(360, 'Congratulations!!!', f"""<div class="bd" style="background:#fff;margin:2px 2px 6px;box-shadow:inset 1px 1px 0 #808080">
 <div class="star" style="width:64px;height:64px;background:#ffd800;flex:none;display:flex;align-items:center;justify-content:center;font:bold 13px Verdana;color:#d00">WIN!</div>
 <div><div class="big" style="color:#e00000;text-shadow:2px 2px 0 #ffd800">YOU'VE WON!</div><p style="margin-top:6px">You have been selected to receive a <b>FREE</b> prize.<br>Click <b>Claim Now</b> before it's gone!</p></div></div>""",
   B('<u>C</u>laim Now', True, 'ok') + B('Cancel', a='cancel'))),
 # 2 CLICK HERE garish
 (300, lambda: win(300, '*** CLICK HERE ***', """<div style="background:#ffff00;margin:2px;position:relative;height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center">
 <div class="big" style="color:#ff0000;font-size:44px;text-shadow:2px 2px 0 #000">CLICK HERE</div>
 <div class="ab" style="color:#0000cc;font-size:14px;margin-top:6px">&#9660; &#9660; &#9660; &#9660; &#9660;</div>
 <div class="cs" style="color:#000;font-weight:bold;margin-top:4px">you won't believe it!!!</div></div>""", B('OK', True, 'ok'), 'red',
   '<div class="lights"></div>')),
 # 3 FREE TRIAL
 (340, lambda: win(340, 'Special Offer', f"""<div class="bd">{IC_INFO}<div><div class="ab" style="font-size:26px;color:#0033cc;letter-spacing:-.5px">FREE TRIAL!!!</div>
 <p style="margin-top:4px">Try it <b>FREE</b> for 30 days.<br>No credit card required.*</p><p style="font-size:9px;color:#555">*Credit card required.</p></div></div>""",
   B('<u>S</u>tart Trial', True, 'ok') + B('No thanks', a='cancel'))),
 # 4 visitor #1,000,000
 (480, lambda: win(480, 'Congratulations! You are visitor #1,000,000', f"""<div class="bd">{IC_GIFT}<div style="flex:1">
 <p><b>Congratulations!</b> You are our <b>1,000,000th</b> visitor today!</p>
 <div style="display:flex;gap:2px;margin:8px 0">{''.join(f'<span style="background:#000;color:#3f3;font:bold 22px/30px Courier New;width:24px;text-align:center;box-shadow:inset 0 0 0 1px #555">{c}</span>' for c in '1,000,000')}</div>
 <p>Click OK to claim your <span style="color:#c00;font-weight:bold">exclusive reward</span>.</p></div></div>""",
   B('OK', True, 'ok') + B('Cancel', a='cancel'))),
 # 5 PC may be slow
 (420, lambda: win(420, 'System Alert', f"""<div class="bd">{IC_WARN}<div style="flex:1"><p><b>Your PC may be slow.</b></p>
 <p>We found <b style="color:#c00">1,284</b> problems that may be slowing down your computer.</p>
 <div class="sunk" style="height:18px;padding:2px;margin:6px 0 2px"><div style="height:100%;width:62%;background:repeating-linear-gradient(90deg,#0a246a 0 8px,transparent 8px 10px)"></div></div>
 <p style="color:#444">Scanning... 62%</p></div></div>""",
   B('<u>S</u>can now', True, 'ok') + B('Later', a='cancel'))),
 # 6 3 for 1
 (320, lambda: win(320, 'Limited offer!', """<div style="margin:2px;background:#fff;box-shadow:inset 1px 1px 0 #808080;padding:12px;text-align:center">
 <div class="ab" style="font-size:13px;color:#000">Limited offer:</div>
 <div class="big" style="color:#d40000;font-size:52px;margin:2px 0">3 for 1</div>
 <div style="font:bold 11px Verdana;background:#ffd800;display:inline-block;padding:2px 8px;border:1px solid #000">while supplies last!</div></div>""",
   B('<u>O</u>rder', True, 'ok') + B('Close', a='cancel'), 'red')),
 # 7 Claim your prize
 (300, lambda: win(300, 'Claim your prize', f"""<div class="bd">{IC_GIFT}<div><p style="font-size:13px"><b>Claim your prize!</b></p>
 <p>Your gift is waiting. Enter your e-mail to claim it now.</p>
 <div class="sunk" style="height:20px;width:180px;color:#888;font-size:11px;padding:3px 4px">you@example.test</div></div></div>""",
   B('<u>C</u>laim', True, 'ok') + B('Cancel', a='cancel'))),
 # 8 Download toolbar?
 (400, lambda: win(400, 'Download toolbar?', f"""<div class="bd">{IC_Q}<div><p>Do you want to install the <b>FREE Search Toolbar</b>?</p>
 <p>Search faster, get coupons, smileys and more!</p>
 <p style="display:flex;align-items:center;gap:5px;margin-top:8px"><span class="sunk" style="width:13px;height:13px;padding:0;display:inline-flex;align-items:center;justify-content:center;font:bold 11px Verdana">&#10003;</span>Make this my homepage</p></div></div>""",
   B('<u>Y</u>es', True, 'ok') + B('<u>N</u>o', a='cancel'))),
 # 9 LAST CHANCE garish red
 (280, lambda: win(280, '!! LAST CHANCE !!', """<div style="margin:2px;background:#e00000;height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative">
 <div class="star" style="position:absolute;width:180px;height:180px;background:#ff7a00;opacity:.55"></div>
 <div class="big" style="position:relative;color:#ffff00;font-size:40px;text-shadow:3px 3px 0 #000">LAST</div>
 <div class="big" style="position:relative;color:#ffff00;font-size:40px;text-shadow:3px 3px 0 #000">CHANCE</div></div>""", B('OK', True, 'ok'), 'red')),
 # 10 Act now
 (340, lambda: win(340, 'Act now!', f"""<div class="bd">{IC_WARN}<div><p style="font-size:13px"><b>Act now!</b> This offer will not be repeated.</p>
 <p>Offer expires in:</p><div style="background:#000;color:#f33;font:bold 20px/26px Courier New;padding:0 8px;display:inline-block;letter-spacing:2px">00:04:59</div></div></div>""",
   B('<u>B</u>uy now', True, 'ok') + B('Remind me', a='cancel'))),
 # 11 90% OFF wide garish banner
 (520, lambda: win(520, 'HOT DEAL - Web Page Dialog', """<div style="margin:2px;height:110px;background:linear-gradient(90deg,#ff0 0 50%,#ff0 50%);position:relative;display:flex;align-items:center;justify-content:space-around;overflow:hidden">
 <div class="star" style="width:96px;height:96px;background:#f00;display:flex;align-items:center;justify-content:center;color:#ff0;font:bold 20px Impact;text-align:center;line-height:20px">HOT<br>DEAL</div>
 <div style="text-align:center"><div class="big" style="color:#f00;font-size:50px;text-shadow:3px 3px 0 #000">90% OFF</div>
 <div class="cs" style="font-weight:bold;font-size:13px;color:#00c">!!! today only !!! today only !!!</div></div>
 <div class="star" style="width:96px;height:96px;background:#00c;display:flex;align-items:center;justify-content:center;color:#fff;font:bold 18px Impact;text-align:center;line-height:20px">SAVE<br>$$$</div></div>""",
   '', 'red', '<div class="lights"></div>')),
 # 12 free smileys
 (380, lambda: win(380, 'FREE Smiley Pack!', f"""<div class="bd"><div style="display:grid;grid-template-columns:repeat(3,22px);gap:3px;flex:none">{''.join(f'<span style="width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7a0,#ffd400 55%,#e0a000);box-shadow:0 0 0 1px #8a6000;display:flex;align-items:center;justify-content:center;font:bold 11px Verdana;color:#5a3a00">{f}</span>' for f in [':)', ';)', ':D', ':P', ':O', 'B)'])}</div>
 <div><p style="font-size:13px"><b>Download 1,000 FREE smileys!</b></p><p>Add fun to your e-mails and chats.<br>100% free. No spyware!</p></div></div>""",
   B('<u>D</u>ownload', True, 'ok') + B('Cancel', a='cancel'))),
]

PRODUCT = win(300, 'Today Only! - Special Offer', """<div style="margin:2px;background:#fff;box-shadow:inset 1px 1px 0 #808080;padding:10px;text-align:center">
<div class="ab" style="color:#d40000;font-size:15px;letter-spacing:.5px">AS SEEN ON TV!</div>
<div style="margin:8px auto 8px;width:208px;height:208px;padding:4px;box-shadow: inset 1px 1px 0 #808080, inset -1px -1px 0 #fff, inset 2px 2px 0 #404040, inset -2px -2px 0 #d4d0c8;background:#d4d0c8">
 <div data-hole="1" data-anchor="product" style="width:200px;height:200px;background:#000"></div></div>
<div style="font:bold 12px Verdana">Only <span style="color:#d40000;font-size:20px">$19.99</span> <s style="color:#777;font-weight:normal">$49.99</s></div>
<div data-anchor="buy_now" style="margin:10px auto 4px;width:180px;height:38px;display:flex;align-items:center;justify-content:center;
 background:linear-gradient(180deg,#ffe36a,#ffb400);color:#c00000;font:bold 20px Arial Black;letter-spacing:1px;
 box-shadow: 0 0 0 1px #000, inset -2px -2px 0 #b07800, inset 2px 2px 0 #fff6c0;">BUY NOW</div>
<div style="font-size:9px;color:#666">Plus shipping &amp; handling.</div></div>""", '', 'red')

# ---------------------------------------------------------------- B. CALL NOW (1994)
CALL_CSS = """
.wrap{position:absolute;left:30px;top:20px;width:940px;height:290px;transform:skewX(-8deg)}
.slab{position:absolute;left:30px;top:0;width:880px;height:170px;border-radius:10px;
  background:linear-gradient(180deg,var(--s1) 0%,var(--s2) 48%,var(--s3) 52%,var(--s4) 100%);
  box-shadow: inset 0 4px 0 rgba(255,255,255,.55), inset 0 -6px 0 rgba(0,0,0,.35), inset 4px 0 0 rgba(255,255,255,.25), inset -4px 0 0 rgba(0,0,0,.25),
              0 0 0 5px var(--rim), 0 0 0 8px #111, 14px 16px 0 8px rgba(0,0,0,.55);}
.slab::after{content:'';position:absolute;left:14px;right:14px;top:8px;height:54px;border-radius:8px 8px 40px 40px;background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0))}
.t1{position:absolute;left:0;width:940px;top:8px;text-align:center;font:italic 900 142px/1 'Futura','Arial Black';letter-spacing:2px;
  color:var(--tx);-webkit-text-stroke:5px #111;paint-order:stroke fill;
  text-shadow:2px 2px 0 var(--ex),4px 4px 0 var(--ex),6px 6px 0 var(--ex),8px 8px 0 #111,12px 14px 4px rgba(0,0,0,.6)}
.t1.f{text-shadow:none;-webkit-text-stroke:0;background:linear-gradient(180deg,var(--tx1) 10%,var(--tx2) 60%,var(--tx3) 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.bar{position:absolute;left:110px;top:196px;width:720px;height:86px;border-radius:8px;
  background:linear-gradient(180deg,var(--b1),var(--b2) 50%,var(--b3) 51%,var(--b4));
  box-shadow: inset 0 3px 0 rgba(255,255,255,.4), inset 0 -4px 0 rgba(0,0,0,.4), 0 0 0 4px #fff, 0 0 0 7px #111, 12px 12px 0 7px rgba(0,0,0,.5);}
.num{position:absolute;left:110px;width:720px;top:204px;text-align:center;font:italic 800 66px/70px 'Futura','Arial Black';letter-spacing:3px;color:var(--n);
  -webkit-text-stroke:3px #111;paint-order:stroke fill;text-shadow:3px 3px 0 #111,5px 6px 2px rgba(0,0,0,.5)}
"""
def call_body(v):
    P = dict(
      a=dict(s1='#ff4e3a', s2='#e3140c', s3='#c40800', s4='#8a0000', rim='#ffd23a', tx='#ffe14a', tx1='#fffbe0', tx2='#ffe23a', tx3='#ffae00', ex='#c27a00',
             b1='#2f5bd8', b2='#1236a8', b3='#0a2a8c', b4='#061a5c', n='#ffffff'),
      b=dict(s1='#fff27a', s2='#ffd400', s3='#f2b400', s4='#c98600', rim='#e3140c', tx='#ff2a1a', tx1='#ff7a5a', tx2='#ff1a0a', tx3='#b80000', ex='#6a0000',
             b1='#ff4e3a', b2='#d81008', b3='#b80600', b4='#7a0000', n='#fff14a'))[v]
    style = ';'.join(f'--{k}:{c}' for k, c in P.items())
    return f"""<div class="wrap" style="{style}"><div class="slab"></div><div class="t1">CALL NOW</div><div class="t1 f">CALL NOW</div>
<div class="bar"></div><div class="num">1-800-555-0199</div></div>"""

# ---------------------------------------------------------------- C. 2007 web player
PLAYER_CSS = """
body{font-family:Verdana,Arial,sans-serif}
.fr{position:absolute;inset:0;border-radius:6px;background:linear-gradient(180deg,#f7f7f7,#e3e3e3);border:1px solid #a9a9a9;
  box-shadow:inset 0 1px 0 #fff}
.vid{position:absolute;left:19px;top:13px;width:322px;height:242px;background:#000;border:1px solid #8a8a8a}
.hole{position:absolute;left:20px;top:14px;width:320px;height:240px;background:#000}
.cb{position:absolute;left:19px;top:255px;width:322px;height:28px;border:1px solid #8a8a8a;border-top:none;
  background:linear-gradient(180deg,#fdfdfd 0%,#e9e9e9 49%,#d4d4d4 50%,#c9c9c9 100%);display:flex;align-items:center;gap:6px;padding:0 6px}
.pb{width:22px;height:22px;border-radius:50%;flex:none;position:relative;
  background:linear-gradient(180deg,#ffffff 0%,#e4e4e4 49%,#c2c2c2 50%,#d8d8d8 100%);box-shadow:0 0 0 1px #8c8c8c, inset 0 1px 0 #fff}
.pb::after{content:'';position:absolute;left:8px;top:6px;border-left:9px solid #333;border-top:5px solid transparent;border-bottom:5px solid transparent}
.tr{flex:1;height:8px;border-radius:4px;background:linear-gradient(180deg,#9a9a9a,#c8c8c8);box-shadow:inset 0 1px 1px rgba(0,0,0,.35);position:relative}
.ld{position:absolute;left:0;top:0;bottom:0;width:58%;border-radius:4px;background:linear-gradient(180deg,#d9d9d9,#f1f1f1)}
.pl{position:absolute;left:0;top:0;bottom:0;width:11%;border-radius:4px;background:linear-gradient(180deg,#8fc1ff,#2c74d8 50%,#1857b8 51%,#2d78dd)}
.kn{position:absolute;left:calc(11% - 6px);top:-3px;width:14px;height:14px;border-radius:50%;background:linear-gradient(180deg,#fff,#cfcfcf);box-shadow:0 0 0 1px #777,0 1px 2px rgba(0,0,0,.4)}
.tm{font-size:9.5px;color:#333;white-space:nowrap;text-shadow:0 1px 0 #fff}
.vol{display:flex;align-items:flex-end;gap:1px;height:12px}
.vol i{width:2px;background:#444;display:block}
.fs{width:13px;height:10px;border:1.5px solid #444;border-radius:1px}
.ft{position:absolute;left:20px;right:20px;top:285px;display:flex;justify-content:space-between;font-size:8.5px;color:#666}
.st{color:#f5a300;letter-spacing:1px;font-size:10px}
"""
PLAYER_BODY = """<div class="fr"></div><div class="vid"></div><div class="hole" data-hole="1" data-anchor="video"></div>
<div class="cb"><div class="pb" data-anchor="play"></div><div class="tr" data-anchor="scrubber"><div class="ld"></div><div class="pl"></div><div class="kn"></div></div>
<span class="tm">0:12 / 1:47</span><svg width="13" height="12" viewBox="0 0 13 12"><path d="M1 4h3l4-3v10L4 8H1z" fill="#444"/></svg>
<div class="vol"><i style="height:4px"></i><i style="height:6px"></i><i style="height:8px"></i><i style="height:10px"></i><i style="height:12px;background:#aaa"></i></div><div class="fs"></div></div>
<div class="ft"><span>1,204 views</span><span class="st">&#9733;&#9733;&#9733;&#9733;<span style="color:#ccc">&#9733;</span></span></div>"""


def jobs():
    J = []
    J.append(dict(name='crt_bezel', body=CRT_BODY, css=CRT_CSS, w=1000, h=860, scale=2, mask_name='crt_screen_mask',
                  notes='Beige CRT monitor (fictional "PROVIEW 17"). Transparent 4:3 screen hole (anchor "screen", rounded r=18css). Put desktop_xp under it; crt_glass over the screen.'))
    J.append(dict(name='crt_glass', body=GLASS_BODY, css=GLASS_CSS, w=1000, h=860, scale=2,
                  notes='Optional: CRT glass (vignette, scanlines, reflection) sized/aligned to crt_bezel; place over the screen content, under the bezel.'))
    J.append(dict(name='desktop_xp', body=desk_body(), css=DESK_CSS, w=1024, h=768, scale=1, nearest=2,
                  notes='Generic early-2000s desktop, procedural hills wallpaper, neutral "Menu" taskbar. Rendered 1024x768 aliased, nearest-neighbour x2 (all 2003 assets are x2).'))
    for i, (w, f) in enumerate(POPUPS, 1):
        J.append(dict(name=f'popup_{i:02d}', body=f(), css=WIN_CSS + 'body{width:%dpx}' % w, w=w, h=0, scale=1, nearest=2, autoh=True,
                      notes='Classic pop-up, aliased Tahoma, x2 nearest. anchors: close (x button), ok/cancel buttons.'))
    J.append(dict(name='popup_product', body=PRODUCT, css=WIN_CSS, w=300, h=0, scale=1, nearest=2, autoh=True,
                  notes='Last pop-up: transparent 200x200 (css) product hole = anchor "product" (400x400 px at x2). BUY NOW = anchor "buy_now".'))
    for v, n in (('a', 'call_now'), ('b', 'call_now_flash')):
        J.append(dict(name=n, body=call_body(v), css=CALL_CSS, w=1000, h=330, scale=2,
                      notes='1994 infomercial lower-third, italic heavy bevel. _flash = swapped colours for alternating flash. Sized for ~1000 px across the 1080 canvas at 0.5x.'))
    J.append(dict(name='player_2007', body=PLAYER_BODY, css=PLAYER_CSS, w=360, h=300, scale=3,
                  notes='Generic glossy 2007 web player, rendered x3. anchor "video" = 320x240css hole (960x720 px).'))
    return J
