"""F. Chaos of managing creators by hand (all fictional names/data)."""
import random

FIRST = "Ava Jordan Priya Marcus Tess Leo Mia Noah Zoe Eli Nina Omar Lily Kai Ruby Sam Isla Theo Maya Jade Finn Cleo Ezra Ivy Luca Aria Max Nora Remy Sky Dani Gia Hugo June Kofi Lena Milo Nia Owen Paz Quinn Rhea Sol Tara Uma Vik Wren Yara Zane Bea Cal Dev Esme Gus Hana Ines Jax Kira Lux Mae Neel Olive Pia Rio Suki Tom Vera Wyatt Xio Yuki".split()
LAST = "Reyes Patel Lee Moreno Kim Nguyen Santos Brooks Diaz Okafor Chen Rossi Ward Ali Park Silva Grant Foster Hale Ibarra Jones Kaur Lund Mendez Novak Ortiz Price Quint Rivera Shah Torres Vance Webb Young Zhou Bauer Cruz Doyle Ellis Fox".split()
SUF = ['makes', 'daily', '.ugc', 'creates', '_films', 'tries', '.co', 'eats', 'glow', 'reviews', '_vlogs', 'xo', 'lately', 'tbh', '.studio']
NOTES = ['follow up', 'no reply', 'sent twice??', 'check DMs', 'resend brief', 'wrong product shipped', 'invoice?', 'asked for more $', 'ghosted',
         'PAID?? check w/ finance', 'link broken', 'needs W-9', 'draft v3', 'posted wrong caption', 'which campaign?', 'no reply x3', 'contract in email?',
         'call her', '', '', '', 'waiting', 'DUPLICATE?', 'usage rights??', 'emailed 9/14', 'pls confirm address']

SHEET_CSS = """
body{background:#fff;font:13px/1 Arial,Helvetica,sans-serif;color:#222}
table{border-collapse:collapse;table-layout:fixed;position:absolute;left:0;top:0}
td,th{border:1px solid #d5d5d5;height:29px;padding:0 7px;white-space:nowrap;overflow:hidden;text-overflow:clip}
th{background:#f1f3f4;color:#5f6368;font-weight:normal;font-size:12px;text-align:center;height:24px}
.rn{background:#f1f3f4;color:#5f6368;text-align:center;font-size:11px}
.hd td{font-weight:bold;background:#e8eef7;color:#1f2a44;border-bottom:2px solid #9aa7bd}
.no{background:#fcd2d2;color:#c00000;font-weight:bold;text-align:center}
.yes{text-align:center;color:#333}
.q{text-align:center;color:#a06000;font-weight:bold;background:#fff1c2}
.hl{background:#fff59d}
.red{color:#c00000}
.sel{outline:2px solid #1a73e8;outline-offset:-2px}
.num{text-align:right}
"""
def sheet_body(rows=400):
    r = random.Random(11)
    cols = [('', 46), ('A', 180), ('B', 180), ('C', 250), ('D', 86), ('E', 116), ('F', 96), ('G', 86), ('H', 360)]
    h = '<table><colgroup>' + ''.join(f'<col style="width:{w}px">' for _, w in cols) + '</colgroup>'
    h += '<tr>' + ''.join(f'<th>{c}</th>' for c, _ in cols) + '</tr>'
    h += '<tr class="hd"><td class="rn">1</td>' + ''.join(f'<td>{t}</td>' for t in ['Creator', 'Handle', 'Email', 'Rate', 'Contract', 'Posted?', 'Paid?', 'Notes']) + '</tr>'
    for i in range(rows):
        f, l = r.choice(FIRST), r.choice(LAST)
        handle = '@' + f.lower() + r.choice(['', '.', '_']) + r.choice(SUF)
        email = f.lower() + r.choice(['.', '', '_']) + l.lower() + str(r.randint(1, 99) if r.random() < .4 else '') + '@' + r.choice(['mail.com', 'inbox.com', 'post.net', 'email.co'])
        rate = r.choice(['$150', '$200', '$250', '$300', '$350', '$400', '$500', '$750', '$1,000', '$1,200', '$2,000', 'TBD', '$??'])
        con = r.choice(['Signed', 'Signed', 'Sent', 'Sent', 'Pending', '—', 'Sent (x2)', 'Unsigned'])
        post = r.choice(['Yes', 'Yes', 'No', 'No', '??', 'Draft'])
        paid = 'NO' if r.random() < .5 else r.choice(['yes', 'yes', 'partial', '?'])
        note = r.choice(NOTES)
        nc = 'hl' if note and r.random() < .22 else ('red' if note and r.random() < .2 else '')
        sel = ' sel' if i == 23 else ''
        pc = 'no' if paid == 'NO' else ('q' if paid in ('?', 'partial') else 'yes')
        oc = 'q' if post in ('??',) else 'yes'
        cc = 'red' if con in ('Unsigned', '—') else ''
        h += (f'<tr><td class="rn">{i + 2}</td><td>{f} {l}</td><td>{handle}</td><td>{email}</td><td class="num{" red" if "?" in rate or rate == "TBD" else ""}">{rate}</td>'
              f'<td class="{cc}">{con}</td><td class="{oc}">{post}</td><td class="{pc}{sel}">{paid}</td><td class="{nc}">{note}</td></tr>')
    h += ''.join(f'<tr><td class="rn">{rows + 2 + k}</td>' + '<td></td>' * 8 + '</tr>' for k in range(12))
    return h + '</table>'

# ---------------- DMs
UI = "body{font-family:system-ui,'Helvetica Neue',sans-serif;-webkit-font-smoothing:antialiased;color:#111}"
GRADS = ['#ff9a8b,#ff6a88', '#8ec5fc,#5b7cfa', '#fbd786,#f7797d', '#a1ffce,#3fb98a', '#c471f5,#fa71cd', '#f6d365,#fda085', '#84fab0,#8fd3f4', '#fccb90,#d57eeb', '#a6c0fe,#f68084', '#ffecd2,#fcb69f']
def av(n, i, s=40):
    return f'<div style="width:{s}px;height:{s}px;border-radius:50%;flex:none;background:linear-gradient(135deg,{GRADS[i % len(GRADS)]});display:flex;align-items:center;justify-content:center;color:#fff;font:600 {s * .42:.0f}px/1 system-ui;text-shadow:0 1px 2px rgba(0,0,0,.2)">{n[0].upper()}</div>'

APPICON = ('<div style="width:38px;height:38px;border-radius:10px;flex:none;background:linear-gradient(160deg,#ffb36b,#ff5f6d);display:flex;align-items:center;justify-content:center;color:#fff;font:700 22px/1 system-ui">@</div>')

DM_CSS = UI + """
.n{position:absolute;left:12px;top:10px;width:430px;border-radius:24px;background:rgba(246,246,248,.97);padding:13px 16px 14px 13px;display:flex;gap:11px;
   box-shadow:0 10px 26px rgba(0,0,0,.20),0 1px 3px rgba(0,0,0,.10),inset 0 0 0 .5px rgba(0,0,0,.06)}
.n .m{flex:1;min-width:0}
.top{display:flex;justify-content:space-between;font-size:12px;color:#8a8a8e;margin-bottom:3px;letter-spacing:.2px}
.who{font-weight:650;font-size:15px;margin-bottom:2px}
.tx{font-size:15px;line-height:1.3}
.cnt{position:absolute;right:16px;bottom:14px;font-size:12px;color:#8a8a8e}
.b{position:absolute;left:12px;top:10px;display:flex;gap:9px;align-items:flex-end}
.bc{display:flex;flex-direction:column;gap:4px}
.nm{font-size:12px;color:#6b6b70;padding-left:12px;font-weight:500}
.bb{background:#e9e9eb;border-radius:20px;padding:10px 15px;font-size:17px;line-height:1.25;max-width:360px;box-shadow:0 4px 14px rgba(0,0,0,.14)}
.typ{display:inline-flex;gap:5px;padding:13px 15px}
.typ i{width:8px;height:8px;border-radius:50%;background:#9a9aa0;display:block}
"""
DMS = [('n', '@jaydenmakes', 'hey did u get my draft?', 'now'),
       ('n', '@mia.creates', 'when do i get paid', 'now'),
       ('b', 'leo_films', 'can you resend the brief', ''),
       ('n', '@zoe.ugc', 'which product am i posting??', '2m ago'),
       ('n', '@omarreviews', 'still waiting on contract', '4m ago'),
       ('b', 'ruby.tries', 'is the link in bio or caption?', ''),
       ('b', 'kai_vlogs', 'hello??', 'typing'),
       ('n', '@isla.daily', 'posted! can u check if it counts', '9m ago'),
       ('b', 'theo.eats', 'my discount code isn\'t working 😕', ''),
       ('n', '@ninaglow', 'do u need the raw files too? + 3 more messages', '12m ago')]
def dm_body(i, d):
    kind, who, tx, t = d
    if kind == 'n':
        return f'<div class="n">{APPICON}<div class="m"><div class="top"><span>INBOX</span><span>{t}</span></div><div class="who">{who}</div><div class="tx">{tx}</div></div></div>'
    extra = '<div class="bb typ"><i></i><i style="opacity:.7"></i><i style="opacity:.45"></i></div>' if t == 'typing' else ''
    return f'<div class="b">{av(who, i, 36)}<div class="bc"><div class="nm">{who}</div><div class="bb">{tx}</div>{extra}</div></div>'

# ---------------- emails
EM_CSS = UI + """
.e{position:absolute;left:12px;top:10px;width:440px;border-radius:16px;background:#fff;padding:14px 16px 14px 26px;display:flex;gap:12px;
   box-shadow:0 10px 28px rgba(0,0,0,.18),0 1px 3px rgba(0,0,0,.08)}
.dot{position:absolute;left:10px;top:30px;width:9px;height:9px;border-radius:50%;background:#2f7cf6}
.m{flex:1;min-width:0}
.r1{display:flex;justify-content:space-between;align-items:baseline}
.fr{font-weight:700;font-size:15px}
.tm{font-size:12px;color:#8a8a8e}
.sj{font-weight:600;font-size:15px;margin:3px 0 3px;display:flex;align-items:center;gap:6px}
.pv{font-size:13px;color:#6b6b70;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.flag{color:#e0262f;font-weight:800}
.tag{font-size:10px;font-weight:700;color:#fff;background:#e0262f;border-radius:4px;padding:2px 5px;letter-spacing:.3px}
"""
EMAILS = [('Jordan Reyes', "where's my payment??", "hey, it's been 3 weeks since my video went up and I still haven't seen anything. who do I talk to?", '9:12 AM', 'flag'),
          ('Priya Nair', 'RE: RE: RE: invoice', 'Attaching it again. Can you confirm you actually got it this time? This is the 4th thread...', '8:47 AM', 'clip'),
          ('Contracts Team', 'Contract — signature needed', 'Reminder: the creator agreement for "Spring Launch" is still unsigned. Posting is blocked until...', 'Yesterday', 'tag'),
          ('Tess Moreno', 'Usage rights question', "Saw my video running as an ad?? That wasn't in what I signed. Can we talk about usage + rate?", 'Yesterday', ''),
          ('Marcus Lee', 'Did the video go live?', "Posted Tuesday, can you check the link? Not sure it's showing up on your end or if I need to repost", 'Mon', ''),
          ('Ava Thompson', 'Payment still pending (3rd follow-up)', 'Following up again on invoice #0047 ($450). Please let me know an ETA, thank you!', 'Mon', 'flag')]
CLIP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8a8a8e" stroke-width="2.2" stroke-linecap="round"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg>'
def em_body(i, e):
    fr, sj, pv, tm, x = e
    pre = '<span class="flag">!</span>' if x == 'flag' else ''
    post = CLIP if x == 'clip' else ('<span class="tag">ACTION NEEDED</span>' if x == 'tag' else '')
    return f'<div class="e"><div class="dot"></div>{av(fr, i + 3, 40)}<div class="m"><div class="r1"><span class="fr">{fr}</span><span class="tm">{tm}</span></div><div class="sj">{pre}{sj}{post}</div><div class="pv">{pv}</div></div></div>'

# ---------------- PDFs
PDF_CSS = """
.pg{position:absolute;left:40px;top:36px;width:300px;height:388px;background:#fff;padding:26px 26px;font-family:'Times New Roman',Georgia,serif;color:#111;
    box-shadow:0 14px 30px rgba(0,0,0,.28),0 2px 4px rgba(0,0,0,.15)}
.h{font-weight:700;font-size:17px;letter-spacing:1.2px;text-align:center}
.s{font-size:9px;text-align:center;color:#555;margin:4px 0 14px;font-style:italic}
.sec{font-weight:700;font-size:9px;margin:9px 0 5px}
.ln{height:4px;background:#c9c9c9;border-radius:2px;margin:0 0 5px}
.sig{position:absolute;left:26px;right:26px;bottom:30px;display:flex;gap:18px}
.sig div{flex:1;font-size:8px;color:#555}
.sig div b{display:block;height:20px;border-bottom:1px solid #222;font:italic 16px/20px 'Times New Roman';color:#888}
.tab{position:absolute;right:-30px;bottom:36px;background:#ffd84a;color:#5a3d00;font:700 9px/1 Arial;padding:7px 10px 7px 14px;clip-path:polygon(10px 0,100% 0,100% 100%,10px 100%,0 50%);letter-spacing:.4px}
.stamp{position:absolute;left:70px;top:150px;transform:rotate(-16deg);border:3px solid rgba(214,30,30,.8);color:rgba(214,30,30,.8);font:900 26px/1 Arial;padding:5px 10px;letter-spacing:2px;border-radius:4px}
.fn{position:absolute;left:26px;bottom:10px;font:8px/1 'Courier New';color:#999}
.hlb{background:#ffe97a}
.cm{position:absolute;right:-22px;top:120px;background:#fff7c2;border:1px solid #e3c84a;font:9px/1.3 Arial;color:#5a4a00;padding:6px 8px;width:110px;box-shadow:0 3px 8px rgba(0,0,0,.2)}
"""
def pdf_body(v):
    r = random.Random(v * 7)
    def para(n, hl=False):
        return ''.join(f'<div class="ln{" hlb" if hl and k == 1 else ""}" style="width:{r.randint(70, 100) if k < n - 1 else r.randint(30, 70)}%"></div>' for k in range(n))
    secs = [('1. Scope of Work', 3), ('2. Deliverables & Timeline', 3), ('3. Compensation', 2), ('4. Usage Rights', 3), ('5. Term & Termination', 2)]
    if v == 3: secs = [('6. Exclusivity', 3), ('7. FTC Disclosure', 3), ('8. Payment Terms', 3), ('9. Revisions', 2), ('10. Governing Law', 2)]
    body = ''.join(f'<div class="sec">{t}</div>{para(n, v == 3 and i == 2)}' for i, (t, n) in enumerate(secs))
    head = '<div class="h">CREATOR AGREEMENT</div><div class="s">between Brand and Creator &middot; Campaign: Spring Launch</div>' if v != 3 else '<div class="s" style="text-align:right;margin:0 0 8px">Creator Agreement &middot; page 2 of 6</div>'
    extra = ''
    if v == 2: extra += '<div class="stamp">UNSIGNED</div>'
    if v == 3: extra += '<div class="cm"><b>Comment:</b> net 60?? creator says we agreed net 15</div>'
    fname = {1: 'Creator_Agreement.pdf', 2: 'Creator_Agreement_FINAL_v3 (2).pdf', 3: 'Creator_Agreement_FINAL_v3 (2).pdf', 4: 'Creator_Agreement_signed_maybe.pdf'}[v]
    sig = ('<div class="sig"><div><b>X</b>Creator signature</div><div><b></b>Date</div></div><div class="tab">SIGN HERE</div>' if v != 3 else '')
    if v == 4: sig = sig.replace('<b>X</b>', '<b style="color:#1b2f8a;font-family:\'Snell Roundhand\',cursive;font-size:18px">J. Rey</b>')
    rot = {1: -4, 2: 3, 3: -2, 4: 6}[v]
    return f'<div class="pg" style="transform:rotate({rot}deg)" data-anchor="page">{head}{body}{sig}{extra}<div class="fn">{fname}</div></div>'

def jobs():
    J = [dict(name='sheet_creators', body=sheet_body(), css=SHEET_CSS, w=1400, h=11980, scale=1,
              notes='Opaque spreadsheet, 400 fictional creator rows (+header), generic grid chrome. ~29 px rows. Scroll it vertically.')]
    for i, d in enumerate(DMS, 1):
        J.append(dict(name=f'dm_{i:02d}', body=dm_body(i, d), css=DM_CSS, w=460, h=0, autoh=True, pad=28, trim=4, scale=2, notes=f'DM {"notification" if d[0] == "n" else "chat bubble"}: "{d[2]}"'))
    for i, e in enumerate(EMAILS, 1):
        J.append(dict(name=f'email_{i:02d}', body=em_body(i, e), css=EM_CSS, w=470, h=0, autoh=True, pad=30, trim=4, scale=2, notes=f'Email card: "{e[1]}"'))
    for v in range(1, 5):
        J.append(dict(name=f'pdf_{v:02d}', body=pdf_body(v), css=PDF_CSS, w=380, h=460, scale=2, notes='Contract PDF page (tilted, with drop shadow).'))
    return J
