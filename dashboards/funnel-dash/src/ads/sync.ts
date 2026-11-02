// Ads Control Room: Meta pulls → D1, rule runs, alert cards, Slack.
// Call budget (dev-mode app, ~250/hour shared with the funnel pull):
//   status: 1 call every 30 min (all accounts + today's spend via field expansion)
//   ads:    1 call per managed account, hourly
//   daily:  1 call per account, once a morning
import { adRules, addDays, autoResult, dailyRules, inUrgentHours, keepActions, localNow, looksLikeOutage, statusRules,
  type AccountState, type AdState, type Day, type Fired } from './rules.ts';
import { postSlack } from './slack.ts';

interface D1Stmt { bind(...v: unknown[]): D1Stmt; all<T = Record<string, unknown>>(): Promise<{ results: T[] }>; first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown> }
export interface DB { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown[]> }
export interface AdsEnv { DB: DB; META_TOKEN: string; SLACK_BOT_TOKEN?: string; SLACK_ALERT_CHANNEL?: string; DASH_URL?: string }

const VERSION = 'v26.0';
const G = 'https://graph.facebook.com/' + VERSION;

async function meta(url: string, ctr: { calls: number }): Promise<any> {
  ctr.calls++;
  const r = await fetch(url);
  const d: any = await r.json();
  if (!r.ok || d?.error) throw new Error(`Meta ${r.status}: ${d?.error?.message ?? 'error'}`);
  return d;
}
async function metaAll(url: string, ctr: { calls: number }, maxPages = 5): Promise<any[]> {
  const out: any[] = [];
  for (let next: string | null = url, p = 0; next && p < maxPages; p++) {
    const d = await meta(next, ctr);
    out.push(...(d.data ?? []));
    next = d.paging?.next ?? null;
  }
  return out;
}

const cents = (x: unknown) => (x == null || x === '' ? null : Number(x) / 100);
const isNumericName = (n: string | undefined, id: string) => !n || n === id.replace('act_', '');

// ---- pulls ----

// Every account on the token: status, billing, cap, today's spend. New accounts arrive watch-only.
export async function pullStatus(env: AdsEnv, ctr = { calls: 0 }) {
  const q = new URLSearchParams({
    fields: 'id,name,account_status,disable_reason,timezone_name,business{name},spend_cap,amount_spent,insights.date_preset(today){spend}',
    limit: '100', access_token: env.META_TOKEN,
  });
  const list = await metaAll(`${G}/me/adaccounts?${q}`, ctr);
  const now = new Date().toISOString();
  const stmts = list.map((a: any) => {
    const biz = a.business?.name ?? null;
    const name = isNumericName(a.name, a.id) ? `${biz ?? a.id} (unnamed)` : a.name;
    const cap = cents(a.spend_cap);
    return env.DB.prepare(`INSERT INTO ad_accounts (id, name, business, timezone, status, disable_reason, spend_cap, amount_spent, today_spend, today_day, synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        name = CASE WHEN ? = 1 AND ad_accounts.name IS NOT NULL THEN ad_accounts.name ELSE excluded.name END,
        business = excluded.business, timezone = excluded.timezone, status = excluded.status, disable_reason = excluded.disable_reason,
        spend_cap = excluded.spend_cap, amount_spent = excluded.amount_spent, today_spend = excluded.today_spend,
        today_day = excluded.today_day, synced_at = excluded.synced_at`)
      .bind(a.id, name, biz, a.timezone_name ?? null, a.account_status ?? null, a.disable_reason ?? null, cap && cap > 0 ? cap : null,
        cents(a.amount_spent), Number(a.insights?.data?.[0]?.spend ?? 0), localNow(a.timezone_name).day, now,
        isNumericName(a.name, a.id) ? 1 : 0);
  });
  if (stmts.length) await env.DB.batch(stmts);
  return list.length;
}

// Last 35 days, one row per day, per account (all accounts, so the table has numbers for everyone).
export async function pullDaily(env: AdsEnv, ctr = { calls: 0 }) {
  const accts = (await env.DB.prepare('SELECT id, timezone FROM ad_accounts').all<{ id: string; timezone: string | null }>()).results;
  const errors: string[] = [];
  for (const a of accts) {
    const today = localNow(a.timezone).day;
    const q = new URLSearchParams({
      fields: 'spend,impressions,inline_link_clicks,actions', level: 'account', time_increment: '1',
      time_range: JSON.stringify({ since: addDays(today, -35), until: today }), limit: '100', access_token: env.META_TOKEN,
    });
    try {
      const rows = await metaAll(`${G}/${a.id}/insights?${q}`, ctr);
      const stmts = rows.map((d: any) => env.DB.prepare(`INSERT INTO ad_daily (account_id, day, spend, impressions, clicks, actions) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (account_id, day) DO UPDATE SET spend = excluded.spend, impressions = excluded.impressions, clicks = excluded.clicks, actions = excluded.actions`)
        .bind(a.id, d.date_start, Number(d.spend ?? 0), Number(d.impressions ?? 0), Number(d.inline_link_clicks ?? 0), JSON.stringify(keepActions(d.actions))));
      if (stmts.length) await env.DB.batch(stmts);
    } catch (e) { errors.push(`${a.id}: ${e}`); }
  }
  return { accounts: accts.length, errors };
}

// One account's ads with review status and 7-day spend (1 call).
async function pullAdList(env: AdsEnv, id: string, ctr: { calls: number }) {
  const q = new URLSearchParams({
    fields: 'id,name,effective_status,ad_review_feedback,insights.date_preset(last_7d){spend}',
    effective_status: JSON.stringify(['ACTIVE', 'DISAPPROVED', 'WITH_ISSUES', 'PENDING_REVIEW', 'ADSET_PAUSED', 'CAMPAIGN_PAUSED', 'PAUSED']),
    limit: '200', access_token: env.META_TOKEN,
  });
  const ads = await metaAll(`${G}/${id}/ads?${q}`, ctr, 3);
  const review = (x: any) => {
    const g = x.ad_review_feedback?.global;
    return g ? Object.entries(g).map(([k, v]) => `${k}: ${v}`).join('; ').slice(0, 400) : null;
  };
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM ad_ads WHERE account_id = ?').bind(id),
    ...ads.map((x: any) => env.DB.prepare('INSERT OR REPLACE INTO ad_ads (ad_id, account_id, name, effective_status, review, spend_7d, synced_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(x.id, id, x.name ?? '', x.effective_status ?? '', review(x), Number(x.insights?.data?.[0]?.spend ?? 0), now)),
  ]);
}

// Hourly: ads with review status, managed accounts only.
export async function pullAds(env: AdsEnv, ctr = { calls: 0 }) {
  const accts = (await env.DB.prepare('SELECT id FROM ad_accounts WHERE managed = 1').all<{ id: string }>()).results;
  const errors: string[] = [];
  for (const a of accts) {
    try { await pullAdList(env, a.id, ctr); } catch (e) { errors.push(`${a.id}: ${e}`); }
  }
  return { accounts: accts.length, errors };
}

const sumVal = (list: { value: string }[] | undefined) => (list ?? []).reduce((t, x) => t + (Number(x.value) || 0), 0);

// Every ad's own numbers for one account, last 7 and 30 days (3 calls: ad list + 2 insights).
export async function pullAdStats(env: AdsEnv, id: string, ctr = { calls: 0 }) {
  await pullAdList(env, id, ctr);
  const now = new Date().toISOString();
  const stmts: D1Stmt[] = [env.DB.prepare('DELETE FROM ad_stats WHERE account_id = ?').bind(id)];
  for (const [period, preset] of [['7d', 'last_7d'], ['30d', 'last_30d']]) {
    const q = new URLSearchParams({
      level: 'ad', date_preset: preset, limit: '500', access_token: env.META_TOKEN,
      fields: 'ad_id,ad_name,adset_name,campaign_name,spend,impressions,reach,inline_link_clicks,actions,video_thruplay_watched_actions',
    });
    const rows = await metaAll(`${G}/${id}/insights?${q}`, ctr, 4);
    for (const r of rows) {
      const v3 = (r.actions ?? []).find((x: any) => x.action_type === 'video_view');
      stmts.push(env.DB.prepare(`INSERT OR REPLACE INTO ad_stats (ad_id, period, account_id, ad_name, adset_name, campaign_name, spend, impressions, reach, clicks, actions, video_3s, thruplay, synced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(r.ad_id, period, id, r.ad_name ?? '', r.adset_name ?? '', r.campaign_name ?? '',
        Number(r.spend ?? 0), Number(r.impressions ?? 0), Number(r.reach ?? 0), Number(r.inline_link_clicks ?? 0), JSON.stringify(keepActions(r.actions)),
        Number(v3?.value ?? 0), sumVal(r.video_thruplay_watched_actions), now));
    }
  }
  stmts.push(env.DB.prepare('UPDATE ad_accounts SET ads_synced_at = ? WHERE id = ?').bind(now, id));
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
}

// One account's numbers for any date range, per ad (1 call). Cached in ad_stats under period "from..to".
export async function pullAdStatsRange(env: AdsEnv, id: string, from: string, to: string, ctr = { calls: 0 }) {
  const key = `${from}..${to}`, now = new Date().toISOString();
  const q = new URLSearchParams({
    level: 'ad', time_range: JSON.stringify({ since: from, until: to }), limit: '500', access_token: env.META_TOKEN,
    fields: 'ad_id,ad_name,adset_name,campaign_name,spend,impressions,reach,inline_link_clicks,actions,video_thruplay_watched_actions',
  });
  const rows = await metaAll(`${G}/${id}/insights?${q}`, ctr, 4);
  const stmts: D1Stmt[] = [env.DB.prepare('DELETE FROM ad_stats WHERE account_id = ? AND period = ?').bind(id, key)];
  for (const r of rows) {
    const v3 = (r.actions ?? []).find((x: any) => x.action_type === 'video_view');
    stmts.push(env.DB.prepare(`INSERT OR REPLACE INTO ad_stats (ad_id, period, account_id, ad_name, adset_name, campaign_name, spend, impressions, reach, clicks, actions, video_3s, thruplay, synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(r.ad_id, key, id, r.ad_name ?? '', r.adset_name ?? '', r.campaign_name ?? '',
      Number(r.spend ?? 0), Number(r.impressions ?? 0), Number(r.reach ?? 0), Number(r.inline_link_clicks ?? 0), JSON.stringify(keepActions(r.actions)),
      Number(v3?.value ?? 0), sumVal(r.video_thruplay_watched_actions), now));
  }
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
  return key;
}

// About 13 months of daily account numbers (90-day chunks, ~5 calls), so the date picker can show any range.
// The morning pull keeps the last 35 days current; older days don't change.
export async function backfillDaily(env: AdsEnv, id: string, ctr = { calls: 0 }) {
  const a = await env.DB.prepare('SELECT timezone FROM ad_accounts WHERE id = ?').bind(id).first<{ timezone: string | null }>();
  const today = localNow(a?.timezone).day, start = addDays(today, -400), end = addDays(today, -30);
  for (let from = start; from <= end; from = addDays(from, 90)) {
    const to = addDays(from, 89) < end ? addDays(from, 89) : end;
    const q = new URLSearchParams({
      fields: 'spend,impressions,inline_link_clicks,actions', level: 'account', time_increment: '1',
      time_range: JSON.stringify({ since: from, until: to }), limit: '100', access_token: env.META_TOKEN,
    });
    const rows = await metaAll(`${G}/${id}/insights?${q}`, ctr);
    const stmts = rows.map((d: any) => env.DB.prepare(`INSERT INTO ad_daily (account_id, day, spend, impressions, clicks, actions) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, day) DO UPDATE SET spend = excluded.spend, impressions = excluded.impressions, clicks = excluded.clicks, actions = excluded.actions`)
      .bind(id, d.date_start, Number(d.spend ?? 0), Number(d.impressions ?? 0), Number(d.inline_link_clicks ?? 0), JSON.stringify(keepActions(d.actions))));
    for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
  }
  await env.DB.prepare('UPDATE ad_accounts SET backfilled_at = ? WHERE id = ?').bind(new Date().toISOString(), id).run();
}

// A few accounts per 30-minute run (oldest first), so every account's ad numbers are under a day old
// without one run making many Meta calls. Accounts with no spend in 35 days are skipped.
export async function refreshSomeAdStats(env: AdsEnv, ctr: { calls: number }, max = 3) {
  const due = (await env.DB.prepare(`SELECT id FROM ad_accounts a WHERE (ads_synced_at IS NULL OR ads_synced_at < ?)
      AND EXISTS (SELECT 1 FROM ad_daily d WHERE d.account_id = a.id AND d.spend > 0)
    ORDER BY ads_synced_at IS NOT NULL, ads_synced_at LIMIT ?`).bind(new Date(Date.now() - 20 * 3_600_000).toISOString(), max).all<{ id: string }>()).results;
  const errors: string[] = [];
  for (const a of due) {
    try { await pullAdStats(env, a.id, ctr); } catch (e) { errors.push(`${a.id}: ${e}`); }
  }
  return { refreshed: due.length, errors };
}

// ---- reading back ----

export interface AdStat { ad_id: string; account_id: string; ad_name: string; adset_name: string; campaign_name: string; spend: number; impressions: number; reach: number; clicks: number; actions: string | null; video_3s: number; thruplay: number }

// One account's per-ad numbers for a range: the stored 7/30-day sets, else that exact range
// (cached 6 hours; pulled from Meta when `pull` is true and the cache is missing or stale).
export async function adStatsFor(env: AdsEnv, id: string, r: { key: string; from: string; to: string }, today: string, pull = true) {
  const period = r.key === '7d' || r.key === '30d' ? r.key : `${r.from}..${r.to}`;
  const fresh = await env.DB.prepare('SELECT MAX(synced_at) AS t FROM ad_stats WHERE account_id = ? AND period = ?').bind(id, period).first<{ t: string | null }>();
  let note = fresh?.t ? `Ad numbers from ${fresh.t.slice(0, 16).replace('T', ' ')} UTC` : 'Ad numbers not pulled yet: click Refresh';
  const stale = !fresh?.t || Date.parse(fresh.t) < Date.now() - 6 * 3_600_000 || r.to >= today;
  if (period.includes('..') && stale && pull) {
    try { await pullAdStatsRange(env, id, r.from, r.to); note = 'Ad numbers pulled from Meta just now'; }
    catch (e) { note = `Couldn't pull ad numbers for this range: ${String(e).slice(0, 120)}`; }
  }
  const stats = (await env.DB.prepare('SELECT * FROM ad_stats WHERE account_id = ? AND period = ?').bind(id, period).all<AdStat>()).results;
  return { stats, note };
}


export interface AccountRow extends AccountState { business: string | null; owner: string | null; result_label: string | null; lead_gen: number; monthly_budget: number | null; today_day: string | null; synced_at: string | null }

export async function loadAccounts(db: DB) {
  const rows = (await db.prepare('SELECT * FROM ad_accounts').all<any>()).results;
  return rows.map(r => ({ ...r, managed: r.managed === 1 })) as AccountRow[];
}
export async function loadDays(db: DB, since: string) {
  const rows = (await db.prepare('SELECT * FROM ad_daily WHERE day >= ? ORDER BY day').bind(since).all<any>()).results;
  const by = new Map<string, Day[]>();
  for (const r of rows) {
    const list = by.get(r.account_id) ?? [];
    list.push({ day: r.day, spend: r.spend, impressions: r.impressions, clicks: r.clicks, actions: r.actions ? JSON.parse(r.actions) : {} });
    by.set(r.account_id, list);
  }
  return by;
}

// Result type: the one set on the account, else auto from the last 30 days.
export function resultType(a: { result_action: string | null }, days: Day[]) {
  if (a.result_action) return a.result_action;
  const total: Record<string, number> = {};
  for (const d of days) for (const [k, v] of Object.entries(d.actions)) total[k] = (total[k] ?? 0) + v;
  return autoResult(total);
}

// ---- alerts ----

// One live card per key. A card that stops firing closes itself; one a person marked fixed
// stays quiet for 24 hours; a snoozed card comes back (and re-sends) when the snooze ends.
export async function applyAlerts(db: DB, fired: Fired[], rules: string[], accounts: string[]) {
  const live = (await db.prepare(`SELECT id, key, rule, account_id, status, snooze_until FROM ad_alerts
    WHERE status IN ('open', 'snoozed') OR (status = 'fixed' AND closed_at > datetime('now', '-1 day'))`).all<any>()).results;
  const byKey = new Map(live.map(r => [r.key, r]));
  const now = new Date().toISOString();
  const stmts: D1Stmt[] = [];
  const seen = new Set<string>();
  for (const f of fired) {
    seen.add(f.key);
    const ex = byKey.get(f.key);
    if (!ex) {
      stmts.push(db.prepare('INSERT INTO ad_alerts (key, account_id, rule, severity, title, detail, action) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(f.key, f.account_id, f.rule, f.severity, f.title, f.detail, f.action));
    } else if (ex.status === 'snoozed' && ex.snooze_until && ex.snooze_until < now) {
      stmts.push(db.prepare("UPDATE ad_alerts SET status = 'open', sent_at = NULL, snooze_until = NULL, detail = ?, last_seen_at = CURRENT_TIMESTAMP WHERE id = ?").bind(f.detail, ex.id));
    } else {
      stmts.push(db.prepare('UPDATE ad_alerts SET detail = ?, last_seen_at = CURRENT_TIMESTAMP WHERE id = ?').bind(f.detail, ex.id));
    }
  }
  for (const ex of live) {
    if (seen.has(ex.key) || ex.status === 'fixed' || !rules.includes(ex.rule) || !accounts.includes(ex.account_id)) continue;
    stmts.push(db.prepare("UPDATE ad_alerts SET status = 'closed', closed_at = CURRENT_TIMESTAMP, closed_by = 'cleared' WHERE id = ?").bind(ex.id));
  }
  if (stmts.length) await db.batch(stmts);
}

// Unsent urgent cards → one post in the alert channel + one DM per owner. Inside 7am–9pm Central only;
// overnight cards wait for the first run after 7am. No Slack token: cards still show on /ads.
export async function sendUrgent(env: AdsEnv, now = new Date()) {
  if (!env.SLACK_BOT_TOKEN || !inUrgentHours(now)) return { sent: 0, held: true };
  const rows = (await env.DB.prepare(`SELECT al.id, al.title, al.detail, al.action, ac.name, ac.owner FROM ad_alerts al
    JOIN ad_accounts ac ON ac.id = al.account_id WHERE al.status = 'open' AND al.severity = 'urgent' AND al.sent_at IS NULL AND ac.managed = 1
    ORDER BY al.opened_at`).all<any>()).results;
  if (!rows.length) return { sent: 0, held: false };
  const link = `${env.DASH_URL ?? 'https://dash.example.test'}/ads`;
  const line = (r: any) => `:red_circle: *${r.name}: ${r.title}*\n${r.detail}\n_Do this:_ ${r.action}`;
  const text = (list: any[]) => `${list.map(line).join('\n\n')}\n\n<${link}|Open the Ads dashboard>`;
  try {
    if (env.SLACK_ALERT_CHANNEL) await postSlack(env.SLACK_BOT_TOKEN, env.SLACK_ALERT_CHANNEL, text(rows));
    const owners = new Map<string, any[]>();
    for (const r of rows) if (r.owner) owners.set(r.owner, [...(owners.get(r.owner) ?? []), r]);
    for (const [owner, list] of owners) await postSlack(env.SLACK_BOT_TOKEN, owner, text(list));
  } catch (e) {
    return { sent: 0, held: false, error: String(e) }; // left unsent; the next run tries again
  }
  await env.DB.batch(rows.map(r => env.DB.prepare('UPDATE ad_alerts SET sent_at = CURRENT_TIMESTAMP WHERE id = ?').bind(r.id)));
  return { sent: rows.length, held: false };
}

// ---- runs ----

const STATUS_RULES = ['account_disabled', 'payment_failed', 'spend_cap', 'no_spend', 'spend_spike'];

async function log(db: DB, kind: string, ok: boolean, calls: number, note: unknown) {
  await db.prepare('INSERT INTO ad_runs (kind, ok, calls, note) VALUES (?, ?, ?, ?)').bind(kind, ok ? 1 : 0, calls, JSON.stringify(note)).run();
}

// Every 30 min: status pull + status rules; on the hour also the ads pull + ad rules. Then Slack.
export async function runFrequent(env: AdsEnv, withAds: boolean) {
  const ctr = { calls: 0 };
  try {
    await pullStatus(env, ctr);
  } catch (e) {
    // Meta down or token broken: no alerts from stale numbers.
    await log(env.DB, 'status', false, ctr.calls, String(e));
    return { error: String(e) };
  }
  const accts = (await loadAccounts(env.DB)).filter(a => a.managed);
  const days = await loadDays(env.DB, addDays(new Date().toISOString().slice(0, 10), -40));
  let fired: Fired[] = [];
  for (const a of accts) {
    const { day, hour } = localNow(a.timezone);
    fired.push(...statusRules(a, days.get(a.id) ?? [], hour, day));
  }
  const spending = accts.filter(a => (days.get(a.id) ?? []).some(d => d.spend > 50)).length;
  const outage = looksLikeOutage(fired, spending);
  if (outage) fired = fired.filter(f => f.rule !== 'no_spend');
  await applyAlerts(env.DB, fired, STATUS_RULES, accts.map(a => a.id));

  let adNote: unknown = null;
  if (withAds) {
    const r = await pullAds(env, ctr);
    const ads = (await env.DB.prepare('SELECT * FROM ad_ads').all<AdState & { account_id: string }>()).results;
    const adFired = accts.flatMap(a => adRules(a, ads.filter(x => x.account_id === a.id)));
    const okAccts = accts.filter(a => !r.errors.some(e => e.startsWith(a.id))).map(a => a.id);
    await applyAlerts(env.DB, adFired, ['top_ad_rejected'], okAccts);
    adNote = { ads_errors: r.errors, ad_alerts: adFired.length };
  }
  const adStats = await refreshSomeAdStats(env, ctr);
  // History for the date picker: one account per run until all are done.
  const todo = await env.DB.prepare('SELECT id FROM ad_accounts WHERE backfilled_at IS NULL ORDER BY managed DESC LIMIT 1').first<{ id: string }>();
  let backfill: unknown = null;
  if (todo) { try { await backfillDaily(env, todo.id, ctr); backfill = todo.id; } catch (e) { backfill = `${todo.id}: ${e}`; } }
  const slack = await sendUrgent(env);
  await log(env.DB, withAds ? 'status+ads' : 'status', true, ctr.calls, { fired: fired.length, outage_hold: outage, ...(adNote ?? {}), ad_stats: adStats, backfill, slack });
  return { calls: ctr.calls, fired: fired.length, outage_hold: outage, slack };
}

// Every morning: 35 days of daily numbers for every account, then the yesterday-based rules.
export async function runDaily(env: AdsEnv) {
  const ctr = { calls: 0 };
  const r = await pullDaily(env, ctr);
  const accts = (await loadAccounts(env.DB)).filter(a => a.managed);
  const days = await loadDays(env.DB, addDays(new Date().toISOString().slice(0, 10), -40));
  const fired = accts.flatMap(a => {
    const d = days.get(a.id) ?? [];
    return dailyRules({ ...a, result_action: resultType(a, d) }, d, localNow(a.timezone).day);
  });
  const okAccts = accts.filter(a => !r.errors.some(e => e.startsWith(a.id))).map(a => a.id);
  await applyAlerts(env.DB, fired, ['tracking_collapse', 'no_results'], okAccts);
  const slack = await sendUrgent(env);
  await log(env.DB, 'daily', r.errors.length === 0, ctr.calls, { errors: r.errors, fired: fired.length, slack });
  return { calls: ctr.calls, accounts: r.accounts, errors: r.errors, fired: fired.length, slack };
}
