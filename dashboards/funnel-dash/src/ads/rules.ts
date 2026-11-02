// Ads Control Room: pure logic, no I/O. Numbers come from code only; nothing here calls an LLM.
// Rules and thresholds: research/ads-control-room-plan.html (urgent table) + decisions.md.

// Meta reports the same conversion under several action types; take the first one present
// (never sum them, that double counts).
export const RESULT_ALIASES: Record<string, string[]> = {
  purchase: ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase'],
  schedule: ['schedule_total', 'schedule_website', 'offsite_conversion.fb_pixel_schedule'],
  lead: ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead'],
  complete_registration: ['omni_complete_registration', 'complete_registration', 'offsite_conversion.fb_pixel_complete_registration'],
  custom: ['offsite_conversion.fb_pixel_custom'],
  app_install: ['omni_app_install', 'mobile_app_install'],
};
export const RESULT_LABELS: Record<string, string> = {
  purchase: 'Purchase', schedule: 'Booked call', lead: 'Lead', complete_registration: 'Sign-up', custom: 'Custom conversion', app_install: 'App install',
};
const KEEP = new Set(Object.values(RESULT_ALIASES).flat());

export type Actions = Record<string, number>;

// Meta's actions array → only the action types we can use as results.
export function keepActions(list: { action_type: string; value: string }[] | undefined): Actions {
  const out: Actions = {};
  for (const a of list ?? []) if (KEEP.has(a.action_type)) out[a.action_type] = Number(a.value) || 0;
  return out;
}

export function resultCount(actions: Actions, type: string): number {
  for (const k of RESULT_ALIASES[type] ?? []) if (actions[k] != null) return actions[k];
  return 0;
}

// Watch-only accounts have no chosen result: the first type, in this order, with 5+ in the window.
export function autoResult(total: Actions): string | null {
  for (const t of ['purchase', 'schedule', 'lead', 'complete_registration', 'custom', 'app_install'])
    if (resultCount(total, t) >= 5) return t;
  return null;
}

export interface Day { day: string; spend: number; impressions: number; clicks: number; actions: Actions }

export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

export function sumDays(days: Day[], from: string, to: string, type: string | null) {
  let spend = 0, clicks = 0, results = 0, n = 0;
  for (const d of days) if (d.day >= from && d.day <= to) {
    spend += d.spend; clicks += d.clicks; n++;
    if (type) results += resultCount(d.actions, type);
  }
  return { spend, clicks, results, cpr: results > 0 ? spend / results : null, days: n };
}

// The account's own baseline (no targets): the 30 days ending 3 days before `today`,
// so the last few days (still settling attribution) never drag the average they're judged against.
export function baseline(days: Day[], today: string, type: string | null) {
  return sumDays(days, addDays(today, -33), addDays(today, -4), type);
}

// Account local time. Meta uses names like "US/Central" and "EST"; fall back to Central.
export function localNow(tz: string | null | undefined, now = new Date()) {
  const fmt = (z: string) => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  let parts;
  try { parts = fmt(tz || 'America/Chicago'); } catch { parts = fmt('America/Chicago'); }
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

export interface AccountState {
  id: string; name: string; managed: boolean; status: number | null; disable_reason: number | null;
  timezone: string | null; spend_cap: number | null; amount_spent: number | null; today_spend: number | null;
  result_action: string | null;
}
export interface AdState { ad_id: string; name: string; effective_status: string; review: string | null; spend_7d: number }
export interface Fired { key: string; account_id: string; rule: string; severity: 'urgent' | 'today' | 'digest'; title: string; detail: string; action: string }

const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;
const STATUS: Record<number, string> = { 2: 'disabled', 7: 'pending risk review', 8: 'pending settlement', 100: 'pending closure', 101: 'closed', 201: 'any active', 202: 'any closed' };
const BILLING = new Set([3, 9]); // unsettled, in grace period

// Rules that use the live status pull (every 30 min): no spend, disabled, billing, spend cap, spike.
// `days` = stored daily rows; avg7 uses the 7 complete days before today.
export function statusRules(a: AccountState, days: Day[], hour: number, today: string): Fired[] {
  const out: Fired[] = [];
  const f = (rule: string, title: string, detail: string, action: string, ref = '') =>
    out.push({ key: `${a.id}:${rule}${ref ? ':' + ref : ''}`, account_id: a.id, rule, severity: 'urgent', title, detail, action });
  const week = sumDays(days, addDays(today, -7), addDays(today, -1), null);
  const avg7 = week.days ? week.spend / 7 : 0;
  const spent = a.today_spend ?? 0;

  if (a.status != null && a.status !== 1 && !BILLING.has(a.status))
    f('account_disabled', 'Account disabled or restricted', `Meta shows the account as ${STATUS[a.status] ?? `status ${a.status}`}${a.disable_reason ? ` (reason code ${a.disable_reason})` : ''}.`,
      'Appeal in Account Quality; tell the client the same day.');
  if (a.status != null && BILLING.has(a.status))
    f('payment_failed', 'Payment failed', a.status === 3 ? 'Billing is unsettled: Meta could not charge the payment method.' : 'Account is in its billing grace period.',
      'Message the client to update the card in Billing.');
  if (a.spend_cap && a.amount_spent != null && avg7 > 0) {
    const left = a.spend_cap - a.amount_spent;
    if (left < avg7 * 3)
      f('spend_cap', 'Spend cap almost reached', `${usd(Math.max(0, left))} left before the account spend cap; it spends about ${usd(avg7)} a day.`,
        'Raise or remove the spend cap (with the client\'s OK).');
  }
  if (a.status === 1 && avg7 > 50 && hour >= 12 && spent === 0)
    f('no_spend', 'No spend today', `Spent $0 so far today (it's past noon there). Normally ${usd(avg7)}/day.`, 'Check campaign status, billing and rejected ads.');
  if (avg7 >= 20 && spent > avg7 * 2)
    f('spend_spike', 'Spend spike', `Spent ${usd(spent)} so far today vs a ${usd(avg7)}/day average (${(spent / avg7).toFixed(1)}x).`, 'Check for budget edits or a runaway ad set.');
  return out;
}

const plural = (n: number, type: string) => { const w = (RESULT_LABELS[type] ?? type).toLowerCase(); return `${n} ${n === 1 ? w : w + 's'}`; };

// Rules that use yesterday's complete numbers (morning pull): tracking collapse, spending with no results.
export function dailyRules(a: AccountState, days: Day[], today: string): Fired[] {
  const type = a.result_action;
  if (!type) return [];
  const out: Fired[] = [];
  const y = addDays(today, -1);
  const yd = sumDays(days, y, y, type);
  const prior = sumDays(days, addDays(today, -8), addDays(today, -2), type);
  if (prior.days >= 5) {
    const avgSpend = prior.spend / prior.days, avgRes = prior.results / prior.days;
    // Minimum data: 5+ results a day on average. Below that a slow day is just noise (2.4 sales/day → a 1-sale day is common).
    const spendNormal = avgSpend > 0 && Math.abs(yd.spend - avgSpend) <= avgSpend * 0.2;
    if (avgRes >= 5 && spendNormal && yd.results < avgRes * 0.5)
      out.push({ key: `${a.id}:tracking_collapse`, account_id: a.id, rule: 'tracking_collapse', severity: 'urgent', title: 'Results dropped, spend normal',
        detail: `Yesterday: ${plural(yd.results, type)} on ${usd(yd.spend)}, vs ${avgRes.toFixed(1)}/day on ${usd(avgSpend)}/day the week before. Looks like tracking, not the ads.`,
        action: 'Check the pixel, CAPI and forms (and the CRM) before touching ads.' });
  }
  // Spending with no results: the run of zero-result days ending yesterday cost 2x+ the account's usual cost per result.
  const base = baseline(days, today, type);
  if (base.results >= 3 && base.cpr != null) {
    let spend = 0, n = 0, since = y;
    for (let d = y; ; d = addDays(d, -1)) {
      const row = days.find(x => x.day === d);
      if (!row || resultCount(row.actions, type) > 0 || n >= 60) break;
      spend += row.spend; n++; since = d;
    }
    if (n >= 2 && spend >= base.cpr * 2)
      out.push({ key: `${a.id}:no_results`, account_id: a.id, rule: 'no_results', severity: 'today', title: 'Spending with no results',
        detail: `No ${(RESULT_LABELS[type] ?? type).toLowerCase()}s for ${n} days (since ${since}) on ${usd(spend)} of spend. Its usual cost per result is ${usd(base.cpr)}.`,
        action: 'Check tracking first (form, pixel, CRM). If tracking is fine, find the ad sets eating spend and propose pauses.' });
  }
  return out;
}

// Ads pull: a rejected or limited ad that carries 20%+ of the account's 7-day spend.
export function adRules(a: AccountState, ads: AdState[]): Fired[] {
  const total = ads.reduce((s, x) => s + x.spend_7d, 0);
  if (total <= 0) return [];
  return ads.filter(x => (x.effective_status === 'DISAPPROVED' || x.effective_status === 'WITH_ISSUES') && x.spend_7d >= total * 0.2)
    .map(x => ({ key: `${a.id}:top_ad_rejected:${x.ad_id}`, account_id: a.id, rule: 'top_ad_rejected', severity: 'urgent' as const,
      title: x.effective_status === 'DISAPPROVED' ? 'Top ad rejected' : 'Top ad limited',
      detail: `"${x.name}" had ${Math.round((x.spend_7d / total) * 100)}% of the last 7 days' spend (${usd(x.spend_7d)}).${x.review ? ` Reason: ${x.review}` : ''}`,
      action: 'Read the reason, fix and resubmit, or request a review.' }));
}

// Meta outage guard: when most spending managed accounts show "no spend" at once, it's Meta, not us.
export function looksLikeOutage(fired: Fired[], spendingManaged: number): boolean {
  const n = new Set(fired.filter(f => f.rule === 'no_spend').map(f => f.account_id)).size;
  return spendingManaged >= 3 && n >= Math.ceil(spendingManaged * 0.6);
}

// Urgent alerts go out 7am–9pm Central, every day; overnight ones wait for 7am.
export const inUrgentHours = (now = new Date()) => { const h = localNow('America/Chicago', now).hour; return h >= 7 && h < 21; };
