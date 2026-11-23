#!/usr/bin/env python3
"""Fake attribution seed: writes attr.sql (DB binding) and attr_funnel.sql (FUNNEL binding). All invented.
Usage: python3 gen_attr.py <output dir>"""
import os, random, uuid, hashlib, json, sys, datetime as dt
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
random.seed(7)
TZ = dt.timezone(dt.timedelta(hours=-6))
_t = dt.date.fromisoformat(os.environ['DEMO_TODAY']) if os.environ.get('DEMO_TODAY') else dt.date.today()
NOW = dt.datetime(_t.year, _t.month, _t.day, 12, 0, tzinfo=TZ)   # data runs for the 90 days before today
START = NOW - dt.timedelta(days=90)
ms = lambda d: int(d.timestamp() * 1000)
def q(v):
    if v is None: return 'NULL'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"
A, Fq = [], []
def ins(buf, t, **kw): buf.append(f"INSERT INTO {t} ({','.join(kw)}) VALUES ({','.join(q(v) for v in kw.values())});")

CH = [  # channel, source, weight(first touch), host/referrer, utm_source, utm_medium
 ('meta_paid','meta',34,'l.facebook.com','fb','paid_social'),
 ('google_paid','google',16,'www.google.com','google','cpc'),
 ('organic_social','instagram',16,'instagram.com',None,None),
 ('organic_search','google',11,'www.google.com',None,None),
 ('ai_search','chatgpt',5,'chatgpt.com',None,None),
 ('email','newsletter',6,None,'newsletter','email'),
 ('referral','partner-blog',4,'agencyhub.example',None,None),
 ('direct',None,8,None,None,None)]
LASTW = {c[0]: c[2] for c in CH}
campaigns = {'meta_paid':['Prospecting_UGC_Q4','Retarget_Engaged_30d','Founder_Story_Video'],'google_paid':['Brand_Search','Agency_Growth_Generic'],'email':['Dec_Newsletter','Nurture_Sequence']}
paths = ['/', '/pricing', '/case-studies', '/about', '/book', '/blog/creative-testing-guide', '/blog/hook-rate-explained']
CAL = [('Direct To Calendar',45),('Strategy Session',25),('Calendar (Website)',18),('Google Ads Calendar',12)]
STAGES = [('Demo Booked',6),('No Show',20),('Cancelled',5),('Reschedule',3),('Proposal Sent',22),('Follow Up',14),('DFY Closed',22),('UGC-Only Closed',8)]
wc = lambda lst: random.choices([x[0] for x in lst], [x[-1] if not isinstance(x[2], str) else x[2] for x in lst] if False else [x[1] if len(x)==2 else x[2] for x in lst])[0]
def pick_ch(): return random.choices(CH, [c[2] for c in CH])[0]

def touch(vid, ts, ch, path, new_v, new_s, camp=None, cid=None, ref=None):
    c = ch
    ins(A, 'touches', vid=vid, ts=ms(ts), env='live', host='www.example.com', path=path, served_by='cf', status=200,
        referrer_host=c[3], utm_source=c[4], utm_medium=c[5], utm_campaign=camp, channel=c[0], channel_source=c[1],
        new_visitor=1 if new_v else 0, new_session=1 if new_s else 0, device=random.choices(['mobile','desktop','tablet'],[55,40,5])[0], country='US', cid=cid)

DAYS = (NOW - START).days
# anonymous visitors (never book)
for _ in range(5200):
    d = START + dt.timedelta(seconds=random.randint(0, DAYS * 86400))
    if d > NOW: continue
    c = pick_ch(); vid = str(uuid.uuid4())
    touch(vid, d, c, random.choice(paths), True, True, random.choice(campaigns.get(c[0], [None])))
# bookings
buyers = []
n_book = 0
for i in range(DAYS):
    day = START + dt.timedelta(days=i)
    k = max(1, int(random.gauss(4.8 if day.weekday() < 5 else 2.2, 1.6)))
    for _ in range(k):
        n_book += 1
        booked = day.replace(hour=random.randint(8, 19), minute=random.randint(0, 59))
        if booked > NOW: continue
        cid = f"ct_demo_{n_book:04d}"
        email = f"lead{n_book:04d}@example.test"
        eh = hashlib.sha256(email.encode()).hexdigest()
        cal = random.choices([c[0] for c in CAL], [c[1] for c in CAL])[0]
        stage = random.choices([s[0] for s in STAGES], [s[1] for s in STAGES])[0]
        if booked > NOW - dt.timedelta(days=2): stage = 'Demo Booked'
        status = 'cancelled' if stage == 'Cancelled' else 'confirmed'
        start_at = booked + dt.timedelta(days=random.randint(1, 3))
        r = random.random()
        method = 'cid' if r < .68 else 'click_id' if r < .78 else 'confirm_time' if r < .86 else None
        first = pick_ch() if cal != 'Google Ads Calendar' else CH[1]
        last = first if random.random() < .55 else pick_ch()
        ghl_first = ghl_last = None
        if method is None:
            if random.random() < .6:
                src = first[4] or ''
                ghl_first = json.dumps({'source': src, 'medium': first[5] or '', 'campaign': random.choice(campaigns.get(first[0], [''])), 'referrer': first[3] or ''})
                ghl_last = ghl_first
        ins(A, 'bookings', appt_id=f"appt_demo_{n_book:04d}", contact_id=cid, calendar=cal, booked_at=ms(booked), start_at=ms(start_at), status=status,
            email_hash=eh, ghl_first=ghl_first, ghl_last=ghl_last, click_ids='[]', updated_at=ms(booked), stage=stage, stage_checked_at=ms(NOW))
        if method:
            vid = str(uuid.uuid4())
            ins(A, 'identities', vid=vid, contact_id=cid, method=method, linked_at=ms(booked))
            nt = random.choices([1,2,3,4,5],[38,28,18,10,6])[0]
            chans = [first] + [last if j == nt - 2 else pick_ch() for j in range(nt - 1)] if nt > 1 else [first]
            if nt > 1: chans[-1] = last
            span = random.choice([0, 0, 1, 2, 4, 7, 12]) if nt > 1 else 0
            times = sorted([booked - dt.timedelta(days=span * random.random(), minutes=random.randint(5, 300)) for _ in range(nt)])
            for j, (t, c) in enumerate(zip(times, chans)):
                touch(vid, t, c, '/' if j == 0 else random.choice(paths), j == 0, True, random.choice(campaigns.get(c[0], [None])), cid=None)
            ins(A, 'touches', vid=vid, ts=ms(booked) - 1000, env='live', host='www.example.com', path='/confirmation-page', served_by='cf', status=200,
                channel='internal', new_visitor=0, new_session=0, device='desktop', country='US', cid=cid)
        # buyers: closed deals + a few others
        if stage in ('DFY Closed', 'UGC-Only Closed') and random.random() < .85:
            paid = (start_at + dt.timedelta(days=random.randint(0, 2))).date().isoformat()
            buyers.append((email, paid, f"Buyer {n_book:04d}"))
for j in range(1, 6):
    ins(A, 'runs', ts=ms(NOW) - j * 900000, ok=1, summary=f"bookings seen {random.randint(2,9)}, new {random.randint(0,2)}, linked {random.randint(0,2)}; stages checked {random.randint(0,6)}")
for e, d, n in buyers:
    ins(Fq, 'whop_buyers', user_id='u_' + hashlib.md5(e.encode()).hexdigest()[:10], email=e, name=n, first_paid_day=d, traced=1, bucket='funnel')
open(OUT + '/attr.sql', 'w').write("\n".join(A) + "\n")
open(OUT + '/attr_funnel.sql', 'w').write("CREATE TABLE IF NOT EXISTS whop_buyers (user_id TEXT PRIMARY KEY, membership_id TEXT, email TEXT, name TEXT, first_paid_day TEXT NOT NULL, traced INTEGER, override INTEGER, checked_at TEXT, bucket TEXT, reason TEXT);\n" + "\n".join(Fq) + "\n")
print(n_book, len(buyers))
