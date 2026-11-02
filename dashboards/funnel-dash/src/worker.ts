// Cloudflare Worker: ingest raw counts into D1, run the engine, serve JSON.
// Dashboard pages come in phase 2; login is Cloudflare Access in front of the whole host.

import { run } from './engine/engine.ts';
import type { Counts, FunnelConfig, Window } from './engine/types.ts';
import { pullGhl, fetchDeals, type GhlSource, type Issue } from './sources/ghl.ts';
import { explainBuyer, fetchPayments, firstBuyers, toDaily as whopDaily, traceBuyer, type Bucket } from './sources/whop.ts';
import { fetchClientContext } from './sources/airtable.ts';
import { accessEmail } from './auth.ts';
import { whatIf, type Levers } from './engine/whatif.ts';
import { funnelPage, indexPage, type IngestRow, type MonthRow } from './pages.ts';
import { dailyCsv, dailyPage, loadDaily, resolveDaily } from './daily.ts';
import { fixPage, healthBar, loadHealth, type IssueRow } from './health.ts';
import { pullMeta, type MetaSource } from './sources/meta.ts';
import { runDaily, runFrequent, loadAccounts, loadDays, pullAdStats, adStatsFor, backfillDaily } from './ads/sync.ts';
import { localNow } from './ads/rules.ts';
import { accountPage, adsPage, adTableFor, allAdsTable, resolveRange, type AdRow, type AdStatRow, type AlertRow, type RunRow } from './ads/page.ts';

interface D1Result<T> { results: T[] }
interface D1Stmt { bind(...v: unknown[]): D1Stmt; all<T = Record<string, unknown>>(): Promise<D1Result<T>>; first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown> }
interface D1Database { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown[]> }
interface Env { DB: D1Database; INGEST_TOKEN: string; GHL_TOKEN: string; GHL_LOCATION_ID: string; WHOP_API_KEY: string; META_TOKEN: string; AIRTABLE_TOKEN: string; AIRTABLE_BASE: string;
  ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; DEV_NO_AUTH?: string; FINANCE_EMAILS?: string;
  SLACK_BOT_TOKEN?: string; SLACK_ALERT_CHANNEL?: string }

const COUNT_COLS = ['spend', 'impressions', 'unique_impressions', 'unique_clicks', 'app_starts', 'app_completes',
  'bookings', 'shows_1', 'call2_booked', 'shows_2', 'registrants', 'peak_live', 'present_at_pitch', 'pitch_bookings',
  'purchases', 'ascensions', 'conversations', 'qualified_dms', 'closes', 'cash_collected', 'cash_repeat', 'cash_other', 'refunds',
  'email_sends', 'email_opens', 'bookings_made', 'link_clicks'] as const;
// Which job a 30-minute cron tick runs (see scheduled()).
export function cronJob(t: Date): 'ads' | 'ads_daily' | 'funnel' | 'whop' | 'weekly' {
  const h = t.getUTCHours(), m = t.getUTCMinutes() < 15 ? 0 : 30;
  if (h === 10 && m === 30) return 'ads_daily';
  if (h === 11 && m === 0) return 'funnel';
  if (h === 11 && m === 30) return 'whop';
  if (h === 13 && m === 0 && t.getUTCDay() === 2) return 'weekly';
  return 'ads';
}
const SOURCES = new Set(['meta', 'ghl', 'whop', 'bank', 'form', 'manual']);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { 'content-type': 'application/json' } });

// Key check. Pulls never call an outside API without the key; they answer "not configured" instead.
// This is what keeps the offline demo (no keys) from making any remote call.
const NOT_SET = (name: string) => ({ error: `${name} is not set: this pull is disabled (offline demo, or secret not added yet)` });
const PULL_KEYS: Record<string, (e: Env) => string | null> = {
  meta: e => (e.META_TOKEN ? null : 'META_TOKEN'),
  ghl: e => (e.GHL_TOKEN && e.GHL_LOCATION_ID ? null : 'GHL_TOKEN'),
  whop: e => (e.WHOP_API_KEY ? null : 'WHOP_API_KEY'),
};

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

async function sumCounts(db: D1Database, funnel: string, start: string, end: string): Promise<Counts> {
  const sql = `SELECT ${COUNT_COLS.map(c => `SUM(${c}) AS ${c}`).join(', ')} FROM daily_counts WHERE funnel_id = ? AND day BETWEEN ? AND ?`;
  const row = (await db.prepare(sql).bind(funnel, start, end).first<Record<string, number | null>>()) ?? {};
  const out: Record<string, number> = {};
  for (const c of COUNT_COLS) if (row[c] != null) out[c] = row[c]!;
  // Engine needs these present; zero when nothing was recorded.
  for (const c of ['spend', 'impressions', 'unique_clicks', 'closes', 'cash_collected']) out[c] ??= 0;
  return out as unknown as Counts;
}

// A reporting period and the one before it (same length; the previous calendar month for months).
// All time has no previous period.
interface Period { start: string; end: string; prevStart?: string; prevEnd?: string; label: string; prevLabel?: string; key: string; qs: string }
const lastDay = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
const prevMonth = (m: string) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)); return d.toISOString().slice(0, 7); };
const monthLabel = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const daysIn = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
const isDay = (x: string | null): x is string => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x);

function monthPeriod(m: string, key = `month:${m}`): Period {
  const p = prevMonth(m), thisMonth = today().slice(0, 7);
  const end = m === thisMonth ? addDays(today(), -1) : lastDay(m); // current month: through yesterday
  return { start: `${m}-01`, end, prevStart: `${p}-01`, prevEnd: lastDay(p), label: monthLabel(m) + (m === thisMonth ? ' (so far)' : ''),
    prevLabel: monthLabel(p), key, qs: `month=${m}` };
}
function spanPeriod(start: string, end: string, label: string, key: string, qs: string): Period {
  const n = daysIn(start, end);
  return { start, end, prevStart: addDays(start, -n), prevEnd: addDays(start, -1), label, prevLabel: `previous ${n} days`, key, qs };
}
function rollingPeriod(end: string): Period {
  return spanPeriod(addDays(end, -29), end, `30 days to ${end}`, 'roll', `end=${end}`);
}

// ?range=all|last_month|month_before|this_month|30d|90d · ?month=YYYY-MM · ?from=&to= (custom). Default: all time.
async function parsePeriod(env: Env, id: string | null, q: URLSearchParams): Promise<Period> {
  const yesterday = addDays(today(), -1), thisMonth = today().slice(0, 7);
  const from = q.get('from'), to = q.get('to');
  if (isDay(from) && isDay(to) && from <= to) return spanPeriod(from, to, `${dayLabel(from)} – ${dayLabel(to)}`, 'custom', `from=${from}&to=${to}`);
  const m = q.get('month');
  if (m && /^\d{4}-\d{2}$/.test(m)) return monthPeriod(m);
  switch (q.get('range') ?? 'all') {
    case 'all': {
      const first = (await env.DB.prepare(`SELECT MIN(day) AS d FROM daily_counts WHERE ${id ? 'funnel_id = ? AND ' : ''}spend > 0`)
        .bind(...(id ? [id] : [])).first<{ d: string | null }>())?.d ?? yesterday;
      return { start: first, end: yesterday, label: `All time (${dayLabel(first)} – ${dayLabel(yesterday)})`, key: 'all', qs: 'range=all' };
    }
    case 'this_month': return monthPeriod(thisMonth, 'this_month');
    case 'month_before': return monthPeriod(prevMonth(prevMonth(thisMonth)), 'month_before');
    case '30d': return spanPeriod(addDays(yesterday, -29), yesterday, 'Last 30 days', '30d', 'range=30d');
    case '90d': return spanPeriod(addDays(yesterday, -89), yesterday, 'Last 90 days', '90d', 'range=90d');
    case 'last_month': return monthPeriod(prevMonth(thisMonth), 'last_month');
    default: return parsePeriod(env, id, new URLSearchParams('range=all'));
  }
}

// Counts for the period, the period before it, and 4 weekly buckets for fatigue.
export async function buildWindow(db: D1Database, funnel: string, p: Period): Promise<Window> {
  const counts = await sumCounts(db, funnel, p.start, p.end);
  const prev = p.prevStart && p.prevEnd ? await sumCounts(db, funnel, p.prevStart, p.prevEnd) : null;
  const weekly = [];
  for (let i = 3; i >= 0; i--) {
    const we = addDays(p.end, -7 * i);
    const wk = await sumCounts(db, funnel, addDays(we, -6), we);
    weekly.push({ spend: wk.spend, results: wk.bookings ?? wk.registrants ?? wk.purchases ?? 0 });
  }
  return { start: p.start, end: p.end, counts, prev: prev?.spend ? { spend: prev.spend, cash_collected: prev.cash_collected } : undefined, weekly };
}

interface FunnelRow { id: string; client: string; name: string; config: string }

// Engine on the stored counts; `save` records the run (weekly cron), page views don't.
async function runFunnel(env: Env, id: string, period: Period, save = true) {
  const f = await env.DB.prepare('SELECT * FROM funnels WHERE id = ?').bind(id).first<FunnelRow>();
  if (!f) return null;
  const base = JSON.parse(f.config) as FunnelConfig;
  // Team and fixed costs are stored per 30 days; scale them to the period's length.
  const k = daysIn(period.start, period.end) / 30;
  const w = await buildWindow(env.DB, id, period);
  // Fixed costs are the funnel's configured figure, and only the funnel's share of it: new cash ÷ all cash,
  // since the team also serves repeat clients.
  const c = w.counts, allCash = c.cash_collected + (c.cash_repeat ?? 0) + (c.cash_other ?? 0);
  const share = allCash > 0 ? c.cash_collected / allCash : 1;
  const cfg = { ...base, team_costs: base.team_costs * k, fixed_costs: base.fixed_costs * k * share,
    commission_per_sale: base.commission_per_sale };
  const out = run(cfg, w);
  if (save) await env.DB.prepare('INSERT INTO engine_runs (funnel_id, window_start, window_end, verdict, bottleneck, output) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, w.start, w.end, out.money_check.verdict, out.bottleneck?.stat ?? null, JSON.stringify(out)).run();
  return { funnel: f, cfg, window: w, ...out };
}

async function months(env: Env, id: string, p: Period): Promise<MonthRow[]> {
  const r = await env.DB.prepare(`SELECT substr(day, 1, 7) AS m, IFNULL(SUM(spend), 0) AS spend, IFNULL(SUM(cash_collected), 0) AS cash_new,
      IFNULL(SUM(cash_repeat), 0) AS cash_repeat, IFNULL(SUM(cash_other), 0) AS cash_other
    FROM daily_counts WHERE funnel_id = ? AND day BETWEEN ? AND ? GROUP BY m ORDER BY m`).bind(id, p.start, p.end).all<MonthRow>();
  return r.results;
}

async function lastIngests(env: Env, id: string): Promise<IngestRow[]> {
  const r = await env.DB.prepare(`SELECT source, run_at, ok, rows, warnings FROM ingest_runs i WHERE funnel_id = ?
    AND id = (SELECT MAX(id) FROM ingest_runs WHERE funnel_id = i.funnel_id AND source = i.source) ORDER BY source`).bind(id).all<IngestRow>();
  return r.results;
}

const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

// POST /api/ingest/<source>  body: [{ funnel_id, day, ...counts }]
async function ingest(env: Env, source: string, rows: Record<string, unknown>[]) {
  const stmts = rows.map(r => {
    const cols = COUNT_COLS.filter(c => r[c] != null);
    const sql = `INSERT INTO daily_counts (funnel_id, day, source${cols.map(c => `, ${c}`).join('')}) VALUES (?, ?, ?${cols.map(() => ', ?').join('')})
      ON CONFLICT (funnel_id, day, source) DO UPDATE SET ${[...cols.map(c => `${c} = excluded.${c}`), 'updated_at = CURRENT_TIMESTAMP'].join(', ')}`;
    return env.DB.prepare(sql).bind(r.funnel_id, r.day, source, ...cols.map(c => r[c]));
  });
  if (stmts.length) await env.DB.batch(stmts);
  return stmts.length;
}

const PULLABLE = ['meta', 'ghl', 'whop'] as const;
type Pullable = typeof PULLABLE[number];

// Pull one source for one funnel over the last `days` days, replacing that source's rows in the range.
// Funnel `sources` JSON says which apply: {"meta": {"ad_account": "act_..."}, "ghl": {...GhlSource}, "whop": true}.
async function pullSource(env: Env, id: string, source: Pullable, days: number) {
  const f = await env.DB.prepare('SELECT sources FROM funnels WHERE id = ?').bind(id).first<{ sources: string }>();
  const all = f ? JSON.parse(f.sources) : {};
  const cfg = all[source];
  if (!cfg) return { error: `funnel ${id} has no ${source} source` };
  const missing = PULL_KEYS[source](env);
  if (missing) return NOT_SET(missing);
  const end = today(), start = addDays(end, -days);
  const log = (rows: number, ok: number, warnings: unknown) =>
    env.DB.prepare('INSERT INTO ingest_runs (funnel_id, source, window_start, window_end, rows, ok, warnings) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, source, start, end, rows, ok, JSON.stringify(warnings)).run();
  try {
    const res = source === 'meta' ? await pullMeta(env.META_TOKEN, cfg as MetaSource, start, end)
      : source === 'ghl' ? await pullGhl(env.GHL_TOKEN, env.GHL_LOCATION_ID, cfg as GhlSource, start, end)
      : await pullWhopTraced(env, all.ghl as GhlSource | undefined, start, end);
    // An empty pull never wipes stored days (an API hiccup returning nothing would erase history).
    if (!res.rows.length) {
      await log(0, 0, { kept_existing: 'source returned no rows' });
      return { source, start, end, rows: 0, warnings: { kept_existing: 'source returned no rows' } };
    }
    await env.DB.prepare('DELETE FROM daily_counts WHERE funnel_id = ? AND source = ? AND day >= ?').bind(id, source, start).run();
    await ingest(env, source, res.rows.map(r => ({ funnel_id: id, ...r })));
    const issues: Issue[] | undefined = (res as { issues?: Issue[] }).issues;
    if (issues) {
      const link = (cid?: string) => (cid ? `https://app.gohighlevel.com/v2/location/${env.GHL_LOCATION_ID}/contacts/detail/${cid}` : null);
      await env.DB.batch([env.DB.prepare('DELETE FROM issues WHERE funnel_id = ? AND source = ?').bind(id, source),
        ...issues.map(i => env.DB.prepare('INSERT OR REPLACE INTO issues (funnel_id, source, kind, ref, label, detail, day, link) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(id, source, i.kind, i.ref, i.label, i.detail, i.day, link(i.contact)))]);
    }
    await log(res.rows.length, 1, res.warnings);
    return { source, start, end, rows: res.rows.length, warnings: res.warnings };
  } catch (e) {
    await log(0, 0, String(e));
    return { source, error: String(e) };
  }
}


// Whop cash in three buckets: funnel (every new buyer), repeat (client who already bought:
// Airtable Billing Identities, company domain, earlier buyer) and other (marked not a funnel sale). Buyer emails are cached in D1 so a daily run only looks up new buyers.
// whop_buyers.override, a person's call, wins: 1 = funnel, 2 = repeat, 0 = other.
const OVERRIDE: Record<number, Bucket> = { 1: 'funnel', 2: 'repeat', 0: 'other' };

async function pullWhopTraced(env: Env, ghl: GhlSource | undefined, start: string, end: string) {
  const payments = await fetchPayments(env.WHOP_API_KEY);
  if (!ghl) return whopDaily(payments, start, end);
  const [deals, ctx] = await Promise.all([
    fetchDeals(env.GHL_TOKEN, env.GHL_LOCATION_ID, ghl.pipeline),
    fetchClientContext(env.AIRTABLE_TOKEN, env.AIRTABLE_BASE),
  ]);
  // Only buyers whose first 30 days touch the window can add new-buyer cash to it.
  // Newest first, so the lookup cap never leaves the current window unchecked.
  const buyers = firstBuyers(payments).filter(b => b.first_paid_day >= addDays(start, -31)).reverse();
  const cached = new Map<string, { email: string | null; override: number | null }>();
  const known = (await env.DB.prepare('SELECT user_id, email, name, override, first_paid_day FROM whop_buyers').all<{ user_id: string; email: string | null; name: string | null; override: number | null; first_paid_day: string }>()).results;
  for (const r of known) cached.set(r.user_id, r);
  const earlier = known.filter(r => r.email).map(r => ({ user: r.user_id, email: r.email!, name: r.name ?? '', first_paid_day: r.first_paid_day }));
  const bucket = new Map<string, Bucket>(), reason = new Map<string, string>();
  let unchecked = 0;
  for (const b of buyers) {
    // Whop v1 puts the customer's email on every payment, so no per-buyer lookup is needed any more.
    let email = cached.get(b.user)?.email ?? null;
    if (email == null && b.email) {
      email = b.email;
      earlier.push({ user: b.user, email, name: b.name, first_paid_day: b.first_paid_day });
    }
    if (email == null) { unchecked++; continue; } // counted as funnel cash until checked
    const auto = explainBuyer({ ...b, email }, { deals, earlier, closeStages: ghl.close_stages, ...ctx });
    const override = cached.get(b.user)?.override;
    bucket.set(b.user, override != null ? OVERRIDE[override] : auto.bucket);
    reason.set(b.user, override != null ? 'confirmed by a person' : auto.reason);
    await env.DB.prepare(`INSERT INTO whop_buyers (user_id, membership_id, email, name, first_paid_day, traced, bucket, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET email = excluded.email, name = excluded.name, traced = excluded.traced, bucket = excluded.bucket, reason = excluded.reason, checked_at = CURRENT_TIMESTAMP`)
      .bind(b.user, b.membership ?? null, email, b.name, b.first_paid_day, traceBuyer(email, b.name, deals) ? 1 : 0, bucket.get(b.user)!, reason.get(b.user)!).run();
  }
  const res = whopDaily(payments, start, end, u => bucket.get(u) ?? 'funnel');
  // New buyers in the window whose GHL deal isn't Closed (or who have no Sales deal): closes undercount until fixed.
  const norm = (x?: string) => (x ?? '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  const issues: Issue[] = [];
  for (const b of buyers) {
    if (b.first_paid_day < start || bucket.get(b.user) !== 'funnel') continue;
    const email = cached.get(b.user)?.email ?? earlier.find(e => e.user === b.user)?.email ?? '';
    const named = deals.filter(d => norm(d.name) === norm(b.name));
    const deal = deals.find(d => email && d.email === email) ?? (named.length === 1 ? named[0] : undefined);
    if (deal && ghl.close_stages.includes(deal.stage)) continue;
    issues.push({ kind: 'buyer_not_closed', ref: b.user, contact: deal?.contactId, label: b.name || email, day: b.first_paid_day,
      detail: deal ? `paid in Whop, GHL deal at ${deal.stage}` : `paid in Whop as ${email || 'unknown email'}, no Sales deal found in GHL` });
  }
  // Every buyer the system counted as NEW in the window, until a person confirms it (repeat clients
  // counted as new would inflate cash ROAS).
  for (const b of buyers) {
    if (b.first_paid_day < start || cached.get(b.user)?.override != null || !reason.has(b.user)) continue;
    const email = cached.get(b.user)?.email ?? earlier.find(e => e.user === b.user)?.email ?? '';
    issues.push({ kind: 'buyer_to_confirm', ref: b.user, label: `${b.name || email} (${email})`, day: b.first_paid_day,
      detail: `${bucket.get(b.user) === 'repeat' ? 'REPEAT' : 'NEW'} · ${reason.get(b.user)!.replace(/^new: /, '')}` });
  }
  return { ...res, issues, warnings: { ...res.warnings, buyers_unchecked: unchecked, buyers_not_closed: issues.filter(i => i.kind === 'buyer_not_closed').length,
    buyers_to_confirm: issues.filter(i => i.kind === 'buyer_to_confirm').length } };
}

// Every account with spend in the range: its per-ad numbers, as the "All ads" table.
async function allAdsHtml(env: Env, accounts: Awaited<ReturnType<typeof loadAccounts>>, days: Map<string, import('./ads/rules.ts').Day[]>, q: URLSearchParams, pull: boolean) {
  const list = [];
  for (const a of accounts) {
    const today = localNow(a.timezone).day, R = resolveRange(q, today), d = days.get(a.id) ?? [];
    if (!d.some(x => x.day >= R.from && x.day <= R.to && x.spend > 0) && !(R.to >= today && (a.today_spend ?? 0) > 0)) continue;
    const { stats } = await adStatsFor(env, a.id, R, today, pull);
    const ads = (await env.DB.prepare('SELECT ad_id, name, effective_status, review, spend_7d FROM ad_ads WHERE account_id = ?').bind(a.id).all<AdRow>()).results;
    list.push({ a, days: d, stats, ads });
  }
  return allAdsTable(list, resolveRange(q, localNow('America/Chicago').day));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);

    if (url.pathname === '/health') return json({ ok: true });

    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'ingest') {
      if (!env.INGEST_TOKEN || req.headers.get('authorization') !== `Bearer ${env.INGEST_TOKEN}`) return json({ error: 'unauthorized' }, 401);
      const source = parts[2];
      if (!SOURCES.has(source)) return json({ error: `unknown source ${source}` }, 400);
      const rows = await req.json();
      if (!Array.isArray(rows) || rows.some(r => !r?.funnel_id || !/^\d{4}-\d{2}-\d{2}$/.test(r?.day)))
        return json({ error: 'body must be [{ funnel_id, day: YYYY-MM-DD, ...counts }]' }, 400);
      const upserted = await ingest(env, source, rows);
      // Pushed sources (bank import, forms) show up under Data health like pulled ones.
      const days = rows.map((r: any) => r.day).sort();
      for (const f of new Set(rows.map((r: any) => r.funnel_id as string)))
        await env.DB.prepare('INSERT INTO ingest_runs (funnel_id, source, window_start, window_end, rows, ok, warnings) VALUES (?, ?, ?, ?, ?, 1, ?)')
          .bind(f, source, days[0], days[days.length - 1], upserted, JSON.stringify({ pushed: true })).run();
      return json({ upserted });
    }

    // POST /api/pull/<meta|ghl|whop>?funnel=<id>&days=<n>  manual backfill
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'pull' && PULLABLE.includes(parts[2] as Pullable)) {
      if (!env.INGEST_TOKEN || req.headers.get('authorization') !== `Bearer ${env.INGEST_TOKEN}`) return json({ error: 'unauthorized' }, 401);
      const days = Math.min(400, Number(url.searchParams.get('days') ?? 60));
      return json(await pullSource(env, url.searchParams.get('funnel') ?? '', parts[2] as Pullable, days));
    }

    // Everything below needs a Cloudflare Access login.
    const who = env.DEV_NO_AUTH === '1' ? 'local dev' : await accessEmail(req, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
    if (!who) return json({ error: 'sign in through Cloudflare Access' }, 403);

    // Every page gets the data-health bar at the top of <main>.
    const withBar = async (body: string, funnel = 'main') => body.replace('<main>', `<main>${healthBar(await loadHealth(env.DB, funnel), funnel)}`);

    // POST /api/refresh?funnel=&source=meta|ghl|whop · any signed-in user; same pull as the morning job.
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'refresh') {
      const src = url.searchParams.get('source') as Pullable;
      if (!PULLABLE.includes(src)) return json({ error: 'unknown source' }, 400);
      const r = await pullSource(env, url.searchParams.get('funnel') ?? 'main', src, 45);
      return json(r, 'error' in r && r.error ? 502 : 200);
    }

    // POST /api/buyer?funnel=&user=&bucket=funnel|repeat|other · a person's call on a Whop buyer; re-pulls Whop.
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'buyer') {
      const code = { funnel: 1, repeat: 2, other: 0 }[url.searchParams.get('bucket') ?? ''];
      const user = url.searchParams.get('user') ?? '', funnel = url.searchParams.get('funnel') ?? 'main';
      if (code == null || !user) return json({ error: 'need user and bucket' }, 400);
      await env.DB.prepare('UPDATE whop_buyers SET override = ? WHERE user_id = ?').bind(code, user).run();
      await env.DB.prepare("DELETE FROM issues WHERE funnel_id = ? AND kind = 'buyer_to_confirm' AND ref = ?").bind(funnel, user).run();
      const r = await pullSource(env, funnel, 'whop', 45);
      return json({ ok: true, by: who, pull: r }, 'error' in r && r.error ? 502 : 200);
    }

    // Daily sheet (Drew's template): /daily page, /daily.csv for the Google Sheet mirror.
    if (req.method === 'GET' && (url.pathname === '/daily' || url.pathname === '/daily.csv')) {
      const funnel = url.searchParams.get('funnel') ?? 'main', day = localNow('America/Chicago').day;
      const R = resolveDaily(url.searchParams, day), rows = await loadDaily(env.DB, funnel, R.from, R.to);
      if (url.pathname === '/daily.csv') return new Response(dailyCsv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store',
        'content-disposition': `attachment; filename="daily-${R.from}-to-${R.to}.csv"` } });
      return html(await withBar(dailyPage(rows, R, day, who), funnel));
    }

    if (req.method === 'GET' && url.pathname === '/fix') {
      const funnel = url.searchParams.get('funnel') ?? 'main';
      const rows = (await env.DB.prepare('SELECT kind, ref, label, detail, day, link FROM issues WHERE funnel_id = ?').bind(funnel).all<IssueRow>()).results;
      return html(await withBar(fixPage(rows, who, funnel), funnel));
    }

    // Admin-only actions (ads backfill, managed toggle, manual sync): emails in ADMIN_EMAILS (comma-separated).
    const isOwner = who === 'local dev' || (env.ADMIN_EMAILS ?? '').toLowerCase().split(',').map(e => e.trim()).includes(who.toLowerCase());

    // ---- Ads Control Room ----
    if (req.method === 'GET' && url.pathname === '/ads') {
      const today = localNow('America/Chicago').day, R = resolveRange(url.searchParams, today);
      const since = [R.from, addDays(today, -45)].sort()[0];
      const days = await loadDays(env.DB, addDays(since, -(Math.round((Date.parse(R.to) - Date.parse(R.from)) / 86_400_000) + 3)));
      const alerts = (await env.DB.prepare(`SELECT al.*, ac.name FROM ad_alerts al JOIN ad_accounts ac ON ac.id = al.account_id
        WHERE al.status IN ('open', 'snoozed') ORDER BY al.opened_at`).all<AlertRow>()).results;
      const runs = (await env.DB.prepare('SELECT kind, run_at, ok, calls, note FROM ad_runs ORDER BY id DESC LIMIT 20').all<RunRow>()).results;
      const accounts = await loadAccounts(env.DB);
      // 7- and 30-day ad numbers are stored, so "All ads" renders straight away; other ranges load on a click.
      const allAds = R.key === '7d' || R.key === '30d' ? await allAdsHtml(env, accounts, days, url.searchParams, false) : null;
      return html(adsPage({ accounts, days, alerts, runs, who, owner: isOwner, slackOn: !!env.SLACK_BOT_TOKEN, q: url.searchParams, today, allAds }));
    }
    // GET /ads/all?range=… · fragment: every ad across accounts (pulls ranges that aren't stored from Meta)
    if (req.method === 'GET' && url.pathname === '/ads/all') {
      const today = localNow('America/Chicago').day, R = resolveRange(url.searchParams, today);
      const n = Math.round((Date.parse(R.to) - Date.parse(R.from)) / 86_400_000) + 1;
      const days = await loadDays(env.DB, addDays([R.from, addDays(today, -45)].sort()[0], -n - 2));
      return html(await allAdsHtml(env, await loadAccounts(env.DB), days, url.searchParams, true));
    }
    // GET /ads/a/<act_id>/ads?range=… · fragment: one account's ad table (the ▸ rows on /ads)
    if (req.method === 'GET' && parts[0] === 'ads' && parts[1] === 'a' && parts[2] && parts[3] === 'ads') {
      const a = (await loadAccounts(env.DB)).find(x => x.id === parts[2]);
      if (!a) return html('Not found', 404);
      const today = localNow(a.timezone).day, R = resolveRange(url.searchParams, today);
      const days = (await loadDays(env.DB, addDays(today, -40))).get(a.id) ?? [];
      const ads = (await env.DB.prepare('SELECT ad_id, name, effective_status, review, spend_7d FROM ad_ads WHERE account_id = ?').bind(a.id).all<AdRow>()).results;
      const { stats, note } = await adStatsFor(env, a.id, R, today);
      return html(adTableFor(a, days, stats, ads, note) + `<div class="small" style="margin-top:6px"><a href="/ads/a/${a.id}?${R.qs}">Open the full page for this account →</a></div>`);
    }
    // /ads/a/<act_id>: one account's numbers, alerts, ads and days
    if (req.method === 'GET' && parts[0] === 'ads' && parts[1] === 'a' && parts[2] && !parts[3]) {
      const a = (await loadAccounts(env.DB)).find(x => x.id === parts[2]);
      if (!a) return html('Not found', 404);
      const today = localNow(a.timezone).day, R = resolveRange(url.searchParams, today);
      const n = Math.round((Date.parse(R.to) - Date.parse(R.from)) / 86_400_000) + 1;
      const days = (await loadDays(env.DB, addDays([R.from, addDays(today, -45)].sort()[0], -n - 2))).get(a.id) ?? [];
      const alerts = (await env.DB.prepare('SELECT al.*, ? AS name FROM ad_alerts al WHERE account_id = ? ORDER BY opened_at DESC LIMIT 50').bind(a.name, a.id).all<AlertRow>()).results;
      const ads = (await env.DB.prepare('SELECT ad_id, name, effective_status, review, spend_7d FROM ad_ads WHERE account_id = ?').bind(a.id).all<AdRow>()).results;
      const { stats, note: statsNote } = await adStatsFor(env, a.id, R, today);
      return html(accountPage({ a, days, alerts, ads, stats, statsNote, range: R, who, owner: isOwner }));
    }
    // POST /api/ads/backfill?id=act_... · admins only: ~13 months of daily numbers for one account now
    if (req.method === 'POST' && url.pathname === '/api/ads/backfill') {
      if (!isOwner) return json({ error: 'admins only' }, 403);
      if (!env.META_TOKEN) return json(NOT_SET('META_TOKEN'), 503);
      try { await backfillDaily(env, url.searchParams.get('id') ?? ''); } catch (e) { return json({ error: String(e) }, 502); }
      return json({ ok: true });
    }
    // POST /api/ads/refresh?id=act_... · any signed-in user: this account's ad numbers now (3 Meta calls)
    if (req.method === 'POST' && url.pathname === '/api/ads/refresh') {
      const id = url.searchParams.get('id') ?? '';
      if (!(await env.DB.prepare('SELECT 1 FROM ad_accounts WHERE id = ?').bind(id).first())) return json({ error: 'no such account' }, 404);
      if (!env.META_TOKEN) return json(NOT_SET('META_TOKEN'), 503);
      try { await pullAdStats(env, id); } catch (e) { return json({ error: String(e) }, 502); }
      return json({ ok: true });
    }
    // POST /api/ads/alert?id=&do=fixed|snooze · any signed-in user
    if (req.method === 'POST' && url.pathname === '/api/ads/alert') {
      const id = Number(url.searchParams.get('id')), act = url.searchParams.get('do');
      if (!id || (act !== 'fixed' && act !== 'snooze')) return json({ error: 'need id and do=fixed|snooze' }, 400);
      if (act === 'fixed') await env.DB.prepare("UPDATE ad_alerts SET status = 'fixed', closed_at = CURRENT_TIMESTAMP, closed_by = ? WHERE id = ?").bind(who, id).run();
      else await env.DB.prepare("UPDATE ad_alerts SET status = 'snoozed', snooze_until = ?, closed_by = ? WHERE id = ?")
        .bind(new Date(Date.now() + 86_400_000).toISOString(), who, id).run();
      return json({ ok: true });
    }
    // POST /api/ads/account?id=&managed=0|1 · admins only
    if (req.method === 'POST' && url.pathname === '/api/ads/account') {
      if (!isOwner) return json({ error: 'admins only' }, 403);
      const id = url.searchParams.get('id') ?? '', m = url.searchParams.get('managed');
      if (!id.startsWith('act_') || (m !== '0' && m !== '1')) return json({ error: 'need id and managed=0|1' }, 400);
      await env.DB.prepare('UPDATE ad_accounts SET managed = ?, owner = COALESCE(owner, ?) WHERE id = ?').bind(Number(m), 'U_ADMIN', id).run();
      return json({ ok: true });
    }
    // POST /api/ads/sync · admins only: the daily pull + a status/ads check now
    if (req.method === 'POST' && url.pathname === '/api/ads/sync') {
      if (!isOwner) return json({ error: 'admins only' }, 403);
      if (!env.META_TOKEN) return json(NOT_SET('META_TOKEN'), 503);
      const daily = await runDaily(env); // daily first: the status rules judge against these days
      const frequent = await runFrequent(env, true);
      return json({ frequent, daily });
    }

    if (req.method === 'GET' && url.pathname === '/') {
      const fs = (await env.DB.prepare('SELECT id, client, name FROM funnels WHERE active = 1 ORDER BY client, name').all<FunnelRow>()).results;
      const period = await parsePeriod(env, null, url.searchParams);
      const rows = [];
      for (const f of fs) {
        const r = await runFunnel(env, f.id, period, false);
        rows.push({ ...f, verdict: r?.diagnosis?.pattern ?? r?.money_check.verdict, roas: r?.money_check.cash_roas_30d });
      }
      return html(await withBar(indexPage(rows, who, period.label, isOwner)));
    }

    if (req.method === 'GET' && parts[0] === 'f' && parts[1]) {
      const period = await parsePeriod(env, parts[1], url.searchParams);
      const r = await runFunnel(env, parts[1], period, false);
      if (!r) return html('Not found', 404);
      const prev = period.prevStart && period.prevEnd
        ? await runFunnel(env, parts[1], { ...period, start: period.prevStart, end: period.prevEnd, prevStart: undefined, prevEnd: undefined }, false) : null;
      const target = Math.max(1000, Number(url.searchParams.get('target') ?? 150000) || 150000);
      return html(await withBar(funnelPage({ id: r.funnel.id, client: r.funnel.client, name: r.funnel.name, cfg: r.cfg, w: r.window, out: r,
        period: { key: period.key, qs: period.qs, label: period.label, prevLabel: period.prevLabel ?? '', start: period.start, end: period.end }, prev,
        months: await months(env, r.funnel.id, period), ingest: await lastIngests(env, r.funnel.id), target, who })));
    }

    if (req.method === 'GET' && parts[0] === 'api' && parts[1] === 'funnels') {
      if (!parts[2]) return json((await env.DB.prepare('SELECT id, client, name, active FROM funnels ORDER BY client, name').all()).results);
      if (parts[3] === 'run') {
        const e = url.searchParams.get('end');
        const out = await runFunnel(env, parts[2], isDay(e) ? rollingPeriod(e) : await parsePeriod(env, parts[2], url.searchParams));
        return out ? json(out) : json({ error: 'no such funnel' }, 404);
      }
      // GET /api/funnels/<id>/whatif?spend=&cpm=&ctr=&click_to_booking=&show_rate=&close_rate=&cash_per_sale=&team_costs= + the page's range params
      if (parts[3] === 'whatif') {
        const r = await runFunnel(env, parts[2], await parsePeriod(env, parts[2], url.searchParams), false);
        if (!r) return json({ error: 'no such funnel' }, 404);
        const keys: (keyof Levers)[] = ['spend', 'cpm', 'ctr', 'click_to_booking', 'show_rate', 'close_rate', 'cash_per_sale', 'team_costs'];
        const l = Object.fromEntries(keys.map(k => [k, Math.max(0, Number(url.searchParams.get(k)) || 0)])) as unknown as Levers;
        const { counts, out } = whatIf(r.cfg, r.window, l);
        const m = out.model_snapshot;
        return json({
          bookings: counts.bookings, shows: counts.shows_1, closes: counts.closes, cash: counts.cash_collected,
          cash_roas: out.money_check.cash_roas_30d, blended_roas: out.money_check.blended_roas, verdict: out.money_check.verdict,
          pattern: out.diagnosis?.pattern ?? null, bottleneck: out.bottleneck?.why ?? null,
          net_profit: m?.net_profit ?? null, breakeven_roas: m?.min_tolerable_roas ?? null, economics: out.economics.verdict,
          utilization: out.capacity?.utilization ?? null, closers_needed: out.capacity?.closers_needed ?? null,
        });
      }
      if (parts[3] === 'runs') {
        const r = await env.DB.prepare('SELECT id, run_at, window_start, window_end, verdict, bottleneck FROM engine_runs WHERE funnel_id = ? ORDER BY run_at DESC LIMIT 52').bind(parts[2]).all();
        return json(r.results);
      }
    }
    return json({ error: 'not found' }, 404);
  },

  // One 30-minute cron runs everything (the free plan allows 5 crons per account, shared with
  // other workers). Each half-hour slot runs exactly one job, so no run blows the subrequest cap:
  //   10:30 UTC  ads daily numbers (4:30am Central)
  //   11:00 UTC  Meta + GHL funnel pull, last 45 days (GHL stages and refunds keep moving)
  //   11:30 UTC  Whop pull (its own slot: it makes the most outbound calls)
  //   Tue 13:00  weekly engine run (spec Part 10)
  //   otherwise  ads status every 30 min (+ ads review check on the hour)
  async scheduled(evt: { cron: string; scheduledTime?: number }, env: Env): Promise<void> {
    const job = cronJob(new Date(evt.scheduledTime ?? Date.now()));
    if ((job === 'ads' || job === 'ads_daily') && !env.META_TOKEN) return; // nothing to pull without the key
    if (job === 'ads') { await runFrequent(env, new Date(evt.scheduledTime ?? Date.now()).getUTCMinutes() < 15); return; }
    if (job === 'ads_daily') { await runDaily(env); return; }
    const { results } = await env.DB.prepare('SELECT id, sources FROM funnels WHERE active = 1').all<{ id: string; sources: string }>();
    if (job === 'weekly') {
      for (const f of results) await runFunnel(env, f.id, rollingPeriod(addDays(today(), -1)));
      return;
    }
    const only: Pullable[] = job === 'whop' ? ['whop'] : ['meta', 'ghl'];
    for (const f of results) {
      const src = JSON.parse(f.sources);
      for (const s of only) if (src[s]) await pullSource(env, f.id, s, 45);
    }
  },
};
