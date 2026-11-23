#!/usr/bin/env python3
"""Fake-data seed for the local funnel-dash demo. Everything here is invented.
Usage: python3 gen_seed.py > funnel.sql   (deterministic: same data every run)"""
import os, random, json, math, datetime as dt, sys
random.seed(42)
# Data runs for the 90 days before today (set DEMO_TODAY=YYYY-MM-DD to pin it).
TODAY = dt.date.fromisoformat(os.environ['DEMO_TODAY']) if os.environ.get('DEMO_TODAY') else dt.date.today()
START = TODAY - dt.timedelta(days=90)
DAYS = [START + dt.timedelta(days=i) for i in range(90)]   # last day = yesterday
F = 'main'
out = []
def q(v):
    if v is None: return 'NULL'
    if isinstance(v, (int, float)): return repr(round(v, 4)) if isinstance(v, float) else str(v)
    return "'" + str(v).replace("'", "''") + "'"
def ins(table, **kw):
    out.append(f"INSERT OR REPLACE INTO {table} ({', '.join(kw)}) VALUES ({', '.join(q(v) for v in kw.values())});")

cfg = dict(funnel_type='one_call_close', traffic='cold', fixed_costs=3000, team_costs=9500,
           call_slots_30d=172, closers=1)
ins('funnels', id=F, client='Meridian Growth Studio', name='Strategy call funnel', config=json.dumps(cfg), sources='{}')

def clip(x, lo, hi): return max(lo, min(hi, x))
rows = []
for i, d in enumerate(DAYS):
    wd = d.weekday()
    t = i / 89
    # --- Meta
    base = 1000 * (0.82 + 0.5 * t)                       # ramps $820 -> ~$1,300/day
    if d >= dt.date(2026, 11, 20) and d <= dt.date(2026, 11, 30): base *= 1.12
    spend = base * random.uniform(0.9, 1.1) * (0.85 if wd in (5, 6) else 1.05)
    cpm = 68 + 22 * t + random.uniform(-6, 6)
    if dt.date(2026, 11, 23) <= d <= dt.date(2026, 11, 30): cpm *= 1.22   # holiday auctions
    impr = int(spend / cpm * 1000)
    uimpr = int(impr * 0.78)
    ctr_u = clip(0.0240 - 0.0022 * t + random.uniform(-0.002, 0.002), 0.017, 0.029)
    uclicks = int(uimpr * ctr_u)
    lclicks = int(impr * ctr_u * 0.93)
    # --- GHL: calls held on d, booked on d
    c2b = clip(0.0225 + random.uniform(-0.004, 0.004), 0.014, 0.035)
    booked_made = max(0, round(uclicks * c2b * random.uniform(0.85, 1.15)))
    rows.append(dict(d=d, spend=spend, impr=impr, uimpr=uimpr, uclicks=uclicks, lclicks=lclicks, made=booked_made, wd=wd))

# calls held = bookings made ~2 days earlier, then show / close
held = []
for i, r in enumerate(rows):
    prior = rows[i - 2]['made'] if i >= 2 else rows[0]['made']
    held.append(0 if r['wd'] in (5, 6) else prior + (rows[i-1]['made'] if r['wd'] == 0 and i >= 1 else 0) + (rows[i-2]['made'] if r['wd'] == 0 and i >= 2 else 0) * 0)
for i, r in enumerate(rows):
    r['held'] = held[i]
    p_show = clip(0.50 - 0.02 * (i / 89) + random.uniform(-0.05, 0.05), 0.35, 0.65)
    r['shows'] = sum(1 for _ in range(r['held']) if random.random() < p_show)
    p_close = clip(0.27 + random.uniform(-0.04, 0.04), 0.15, 0.4)
    r['closes'] = sum(1 for _ in range(r['shows']) if random.random() < p_close)
PRICES = [3000, 3500, 4000, 5000, 7000]
buyers = []
fn = ['Avery','Jordan','Riley','Morgan','Taylor','Casey','Quinn','Harper','Rowan','Skyler','Devon','Emerson','Reese','Parker','Sage','Blake']
ln = ['Holloway','Brightwater','Okafor','Lindqvist','Marlow','Castellan','Ibarra','Fenwick','Delacroix','Thornbury','Voss','Ashgrove','Penhallow','Kessler','Ng','Abernathy']
bid = 0
for i, r in enumerate(rows):
    d = r['d']
    cash = 0; refunds = 0
    # payments land on the close day or the next
    cash_new = 0
    for _ in range(r['closes']):
        price = random.choice(PRICES)
        pay_d = d + dt.timedelta(days=random.choice([0, 0, 1, 1, 2]))
        if pay_d > DAYS[-1]: pay_d = d
        r.setdefault('pay', {}).setdefault(pay_d, 0); r['pay'][pay_d] += price
        bid += 1
        buyers.append((f"usr_demo{bid:04d}", f"mem_demo{bid:04d}", f"{random.choice(fn)} {random.choice(ln)}", pay_d.isoformat()))
by_day = {}
for r in rows:
    for pd_, amt in r.get('pay', {}).items(): by_day[pd_] = by_day.get(pd_, 0) + amt
for i, r in enumerate(rows):
    d = r['d']; iso = d.isoformat()
    ins('daily_counts', funnel_id=F, day=iso, source='meta', spend=r['spend'], impressions=r['impr'], unique_impressions=r['uimpr'],
        unique_clicks=r['uclicks'], link_clicks=r['lclicks'])
    ins('daily_counts', funnel_id=F, day=iso, source='ghl', bookings=r['held'], shows_1=r['shows'], closes=r['closes'], bookings_made=r['made'])
    cn = by_day.get(d, 0)
    rep = random.choice([0, 0, 0, 1500, 2000, 2500, 3500]) if random.random() < 0.35 else 0
    oth = random.choice([0, 0, 0, 0, 1000, 1500]) if random.random() < 0.15 else 0
    ref = 1500 if random.random() < 0.04 else 0
    ins('daily_counts', funnel_id=F, day=iso, source='whop', cash_collected=cn, cash_repeat=rep, cash_other=oth, refunds=ref)

for uid, mid, name, day in buyers:
    ins('whop_buyers', user_id=uid, membership_id=mid, email=name.lower().replace(' ', '.') + '@example.test', name=name, first_paid_day=day, traced=1, bucket='funnel')

# data health: pulled this morning
for s, n in (('meta', 90), ('ghl', 90), ('whop', 90)):
    ins('ingest_runs', funnel_id=F, source=s, window_start=START.isoformat(), window_end=DAYS[-1].isoformat(), rows=n, ok=1, warnings='{}')
out.append("UPDATE ingest_runs SET run_at = datetime('now', '-3 hours');")
# a few fixable items for the health bar
for k, ref, label, detail in [
    ('call_needs_outcome', 'ct_1', 'Priya Natarajan · Dec 14 call', 'Call date passed, deal still at Demo Booked'),
    ('call_needs_outcome', 'ct_2', 'Marcus Doyle · Dec 15 call', 'Call date passed, deal still at Demo Booked'),
    ('call_needs_outcome', 'ct_3', 'Elena Vasquez · Dec 15 call', 'Call date passed, deal still at Demo Booked'),
    ('booked_no_deal', 'ct_4', 'Tomas Ekström', 'Booked a call but has no Sales deal')]:
    ins('issues', funnel_id=F, source='ghl', kind=k, ref=ref, label=label, detail=detail, day=DAYS[-2].isoformat(), link=None)

# ---------- Ads control room (client accounts, all invented) ----------
accts = [
  ('act_DEMO001', 'Northwind Fitness', 'Northwind Fitness Group', 'America/Chicago', 'lead', 'Lead', 1, 14500, 480, 14.5, 'lead'),
  ('act_DEMO002', 'Harbor Dental', 'Harbor Dental Partners', 'America/New_York', 'lead', 'Lead', 1, 9800, 330, 31, 'lead'),
  ('act_DEMO003', 'Summit Roofing Co', 'Summit Roofing Co', 'America/Denver', 'lead', 'Lead', 1, 18200, 610, 42, 'lead'),
  ('act_DEMO004', 'Juniper Home Goods', 'Juniper Home Goods', 'America/Los_Angeles', 'purchase', 'Purchase', 0, 22600, 750, 29, 'purchase'),
  ('act_DEMO005', 'Bluebird Pet Supply', 'Bluebird Pet Co', 'America/Chicago', 'purchase', 'Purchase', 0, 6400, 215, 21, 'purchase'),
  ('act_DEMO006', 'Meridian Growth Studio', 'Meridian Growth Studio', 'America/Chicago', 'schedule', 'Booked call', 1, 31000, 1010, 190, 'schedule_total'),
]
for (aid, name, biz, tz, ra, rl, lg, monthly, perday, unit, act) in accts:
    managed = 0 if aid.endswith('5') else 1
    ins('ad_accounts', id=aid, name=name, business=biz, timezone=tz, status=1, disable_reason=0, managed=managed, owner='U_DEMO', result_action=ra,
        result_label=rl, lead_gen=lg, monthly_budget=monthly * 1.05, spend_cap=None, amount_spent=monthly * 6, today_spend=perday * 0.55,
        today_day=TODAY.isoformat(), synced_at=TODAY.isoformat() + 'T14:30:00Z', ads_synced_at=TODAY.isoformat() + 'T14:00:00Z', backfilled_at=TODAY.isoformat() + 'T08:00:00Z')
    for i, d in enumerate(DAYS):
        w = 0.8 + 0.4 * (i / 89)
        sp = perday * w * random.uniform(0.82, 1.18) * (0.8 if d.weekday() in (5, 6) else 1.05)
        cpm = random.uniform(24, 46) if ra == 'lead' else random.uniform(32, 55)
        im = int(sp / cpm * 1000); cl = int(im * random.uniform(0.012, 0.022))
        results = max(0, int(sp / unit * random.uniform(0.7, 1.3)))
        ins('ad_daily', account_id=aid, day=d.isoformat(), spend=sp, impressions=im, clicks=cl, actions=json.dumps({act: results}))
    names = ['UGC_Testimonial_Hook1', 'UGC_Testimonial_Hook2', 'Static_Offer_Blue', 'Video_Founder_Story', 'Carousel_Before_After', 'UGC_Problem_Agitate', 'Static_Social_Proof']
    camps = ['Prospecting | Broad | CBO', 'Prospecting | Lookalike 1%', 'Retargeting | 30d engaged']
    for k, nm in enumerate(names[: 5 + (int(aid[-1]) % 3)]):
        adid = f"{aid[-3:]}{k:02d}00"
        spend7 = perday * 7 * random.uniform(0.05, 0.3)
        eff = 'ACTIVE'
        review = None
        if aid.endswith('3') and k == 2: eff, review = 'DISAPPROVED', 'Ad did not meet advertising policies (personal attributes)'
        if aid.endswith('2') and k == 4: eff = 'WITH_ISSUES'
        if k == 5: eff = 'PAUSED'
        ins('ad_ads', ad_id=adid, account_id=aid, name=nm, effective_status=eff, review=review, spend_7d=spend7, synced_at=TODAY.isoformat() + 'T14:00:00Z')
        for per, mult in (('7d', 1), ('30d', 4.2)):
            sp = spend7 * mult * random.uniform(0.9, 1.1)
            cpm = random.uniform(24, 50); im = int(sp / cpm * 1000); cl = int(im * random.uniform(0.01, 0.024))
            res = max(0, int(sp / unit * random.uniform(0.6, 1.5)))
            v3 = int(im * random.uniform(0.18, 0.38)); tp = int(v3 * random.uniform(0.10, 0.32))
            ins('ad_stats', ad_id=adid, period=per, account_id=aid, ad_name=nm, adset_name=f"AS{k+1} | {random.choice(['Women 25-54','Men 30-60','Broad 25+','Homeowners'])}",
                campaign_name=camps[k % 3], spend=sp, impressions=im, reach=int(im * 0.7), clicks=cl, actions=json.dumps({act: res}), video_3s=v3, thruplay=tp,
                synced_at=TODAY.isoformat() + 'T14:00:00Z')
# a couple of open alert cards
ins('ad_alerts', key='act_DEMO003:ad_rejected:0', account_id='act_DEMO003', rule='ad_rejected', severity='urgent',
    title='Top ad disapproved: Static_Offer_Blue', detail='This ad carried 24% of the last 7 days of spend. Ad did not meet advertising policies (personal attributes).',
    action='Edit the copy to remove the flagged phrase and resubmit, or duplicate the ad with new text.', status='open', opened_at=TODAY.isoformat() + ' 09:10:00', last_seen_at=TODAY.isoformat() + ' 14:30:00')
ins('ad_alerts', key='act_DEMO002:cost_up:0', account_id='act_DEMO002', rule='cost_up', severity='today',
    title='Cost per lead 1.7x its usual', detail='Last 3 days: $54 per lead vs $31 over the 30 days ending 4 days ago, at normal spend.',
    action='Check frequency and the newest ad; pause fatigued creative.', status='open', opened_at=TODAY.isoformat() + ' 07:40:00', last_seen_at=TODAY.isoformat() + ' 14:30:00')
ins('ad_runs', kind='status', ok=1, calls=1, note='demo')
ins('ad_runs', kind='daily', ok=1, calls=6, note='demo')
out.append("UPDATE ad_runs SET run_at = datetime('now', '-20 minutes');")
sys.stdout.write("\n".join(out) + "\n")
