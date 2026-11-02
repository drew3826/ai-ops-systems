// Bottleneck engine (spec Parts 4, 5, 7.2, Appendix B). Pure function: run(config, window) → EngineOutput.
// Order: DATA CHECK → THIN DATA → MONEY CHECK → ECONOMICS → STAT TABLE → BOTTLENECK → PATTERN.
// The spec's Step 1 puts money first, but 5.1 puts data first; data wins so bad
// counts can never produce a SCALE verdict.

import { MIN_DATA, NEAR_NORMAL, SCALE_ROAS, FLAT_SPEND_BAND, ROAS_DROP_BAND, STATS, type StatDef } from './ranges.ts';
import { inputsFromCounts, runModel, sensitivity } from './model.ts';
import type { Counts, EngineOutput, FunnelConfig, FunnelType, StatRow, Window } from './types.ts';

const REQUIRED: Record<FunnelType, (keyof Counts)[]> = {
  one_call_close: ['bookings', 'shows_1'],
  two_call_close: ['bookings', 'shows_1', 'call2_booked', 'shows_2'],
  webinar: ['registrants', 'peak_live', 'present_at_pitch', 'pitch_bookings', 'shows_1'],
  low_ticket_checkout: ['purchases'],
  dm_funnel: ['qualified_dms', 'bookings', 'shows_1'],
};

const pct = (x: number | null) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
const usd = (x: number | null) => (x == null ? '—' : `$${Math.round(x).toLocaleString('en-US')}`);
const days = (w: Window) => Math.round((Date.parse(w.end) - Date.parse(w.start)) / 86_400_000) + 1;

export function dataProblems(type: FunnelType, c: Counts): string[] {
  const out: string[] = [];
  for (const k of REQUIRED[type]) if (c[k] == null) out.push(`missing count: ${k}`);
  const le = (a: keyof Counts, b: keyof Counts) => {
    const x = c[a], y = c[b];
    if (x != null && y != null && x > y) out.push(`${a} (${x}) > ${b} (${y})`);
  };
  le('unique_clicks', 'impressions');
  if (type === 'webinar') {
    le('peak_live', 'registrants'); le('present_at_pitch', 'peak_live');
    le('pitch_bookings', 'present_at_pitch'); le('shows_1', 'pitch_bookings'); le('closes', 'shows_1');
  } else if (type === 'two_call_close') {
    le('shows_1', 'bookings'); le('call2_booked', 'shows_1'); le('shows_2', 'call2_booked'); le('closes', 'shows_2');
  } else if (type === 'low_ticket_checkout') {
    le('purchases', 'unique_clicks'); le('ascensions', 'purchases');
  } else {
    le('shows_1', 'bookings'); le('closes', 'shows_1');
    if (type === 'dm_funnel') le('bookings', 'qualified_dms');
  }
  le('email_opens', 'email_sends');
  if (c.closes > 0 && c.cash_collected <= 0) out.push(`${c.closes} closes but no cash collected`);
  if (c.closes === 0 && c.cash_collected > 0 && type !== 'low_ticket_checkout') out.push('cash collected with 0 closes');
  return out;
}

function thinData(type: FunnelType, w: Window): string[] {
  const c = w.counts, out: string[] = [];
  if (!c.spend) out.push('no spend in window');
  if (type !== 'webinar' && days(w) < MIN_DATA.days) out.push(`${days(w)} days of data (need ${MIN_DATA.days})`);
  if (c.unique_clicks < MIN_DATA.clicks) out.push(`${c.unique_clicks} clicks (need ${MIN_DATA.clicks})`);
  if (type === 'webinar' && (c.registrants ?? 0) < MIN_DATA.registrants) out.push(`${c.registrants ?? 0} registrants (need ${MIN_DATA.registrants})`);
  if (type === 'low_ticket_checkout' && (c.purchases ?? 0) < MIN_DATA.purchases) out.push(`${c.purchases ?? 0} purchases (need ${MIN_DATA.purchases})`);
  if (['one_call_close', 'two_call_close', 'dm_funnel'].includes(type) && (c.bookings ?? 0) < MIN_DATA.bookings)
    out.push(`${c.bookings ?? 0} bookings (need ${MIN_DATA.bookings})`);
  return out;
}

function statRows(type: FunnelType, cfg: FunnelConfig, c: Counts, q4: boolean): StatRow[] {
  return STATS[type].map((d: StatDef) => {
    const actual = d.compute(c);
    const normal = d.normal ? d.normal(cfg, q4) : null;
    let deviation: number | null = null;
    if (actual != null && normal != null) {
      deviation = d.kind === 'rate' ? (actual === 0 ? 99 : normal / actual) : actual / normal;
      deviation = Math.min(99, deviation);
    }
    const in_range = deviation == null ? null : deviation <= 1;
    let feasible: boolean | null = null;
    if (deviation != null && actual != null) {
      const physical = d.kind === 'rate' ? actual * 2 <= 1 : true;
      feasible = physical && (cfg.traffic === 'warm' || deviation >= NEAR_NORMAL);
    }
    return { stat: d.key, label: d.label, kind: d.kind, actual, normal, normal_text: d.normal_text,
      deviation, in_range, ranked: d.ranked, feasible_to_double: feasible };
  });
}

// Decision tree Q1/Q2: rerun the funnel with every chain rate at normal (or better where we
// already are), keeping today's CPM and cash per sale.
function economics(type: FunnelType, cfg: FunnelConfig, c: Counts, q4: boolean): EngineOutput['economics'] {
  const unknown = (note: string) => ({ verdict: 'UNKNOWN' as const, cash_per_sale: null, cac_at_normal: null, profit_at_normal: null, note });
  if (type === 'low_ticket_checkout' || type === 'dm_funnel') return unknown('no normal ranges for the full chain on this funnel type');
  if (!c.closes || !c.impressions) return unknown('no closes yet');
  const cps = c.cash_collected / c.closes;
  let volume = c.impressions;
  // Each chain rate at normal, or at today's rate where today already beats normal: the test is
  // whether the offer pays at rates we can actually hit, not at textbook rates below our own.
  for (const d of STATS[type]) if (d.chain && d.normal) volume *= Math.max(d.normal(cfg, q4), d.compute(c) ?? 0);
  const closes = volume; // impressions × every normal rate down to close
  if (closes <= 0) return unknown('normal chain gives 0 closes');
  const commissionPerSale = cps * (cfg.commission_rate ?? 0) + (cfg.commission_per_sale ?? 0);
  const cac = c.spend / closes + commissionPerSale;
  const profit = closes * (cps - commissionPerSale) - c.spend - cfg.fixed_costs - cfg.team_costs;
  if (cps < cac)
    return { verdict: 'DEAL_STRUCTURE', cash_per_sale: cps, cac_at_normal: cac, profit_at_normal: profit,
      note: `Even at normal stats each sale costs ${usd(cac)} to acquire and collects ${usd(cps)}.` };
  if (profit <= 0)
    return { verdict: 'OFFER', cash_per_sale: cps, cac_at_normal: cac, profit_at_normal: profit,
      note: `At normal stats the funnel nets ${usd(profit)} after fixed and team costs.` };
  return { verdict: 'OK', cash_per_sale: cps, cac_at_normal: cac, profit_at_normal: profit,
    note: `At normal stats the funnel would net ${usd(profit)}, so the offer works on paper.` };
}

function fatigue(w: Window): boolean {
  const wk = w.weekly ?? [];
  if (wk.length < 4) return false;
  const last = wk.slice(-4);
  const cpr = last.map(p => (p.results ? p.spend / p.results : Infinity));
  const rising = cpr[1] > cpr[0] && cpr[2] > cpr[1] && cpr[3] > cpr[2];
  return rising && last[3].results < last[0].results;
}

// Thanksgiving week to New Year: CPMs spike, cost trends aren't fatigue.
const isHoliday = (end: string) => {
  const [, m, d] = end.split('-').map(Number);
  return (m === 11 && d >= 20) || m === 12;
};

type Pattern = { pattern: string; first_action: string; done_when: string; dig: string[] };

const PATTERNS: Record<string, Pattern> = {
  DATA: { pattern: 'DATA PROBLEM', first_action: 'Get real counts for every step and recompute all rates.', done_when: 'Every step has a verified number.', dig: [] },
  MESSAGING: { pattern: 'MESSAGING', first_action: 'Rewrite ad + page opening for ONE buyer and ONE outcome. Drop beginner/income hooks.', done_when: 'The right people come through.', dig: [] },
  PIXEL: { pattern: 'PIXEL CONDITIONING', first_action: 'New ad set optimised for the QUALIFIED scheduled call event; send unqualified leads to a page with no standard event.', done_when: 'Event fires only on qualified leads, ~50/week per ad set.', dig: [] },
  cpm: { pattern: 'AUCTION COST (not in spec table)', first_action: 'Check calendar and audience first; if CPM keeps climbing with CTR fine, run the fatigue protocol with genuinely new creative.', done_when: 'CPM back inside $30–80 ($160 in Q4).', dig: ['audience size and overlap', 'frequency', 'creative quality ranking'] },
  ctr: { pattern: 'HOOK & CREATIVE', first_action: 'Launch 25–30 genuinely different creatives (15 minimum) as individual ads sharing 5 headlines × 5 bodies.', done_when: 'Unique CTR reaches 2%.', dig: ['thumb-stop rate', 'video watch time and drop-off', 'the hook itself'] },
  click_to_booking: { pattern: 'PAGE / AD-TO-PAGE MATCH', first_action: 'Rebuild headline, subhead and video. Leave the ads alone.', done_when: '3–5% of clicks book qualified calls.', dig: ['drop-off by application question', 'page load time', 'application → calendar step'] },
  optin_rate: { pattern: 'PAGE / AD-TO-PAGE MATCH', first_action: 'Rebuild headline, subhead and video. Leave the ads alone.', done_when: '20–50% opt-in.', dig: ['VSL play and engagement rate', 'the headline', 'ad-to-page match'] },
  show_rate_1: { pattern: 'BOOKING→CALL GAP', first_action: 'Confirmation page with urgency video first, value-dense emails, one human touch before the call.', done_when: 'Show ~60% (70% webinar-booked), email opens 40–60%.', dig: ['email deliverability (primary inbox?)', 'the actual emails/texts', 'confirmation page', 'how far out calls are booked', 'unaddressed negative content online', 'setter intro videos'] },
  show_rate_2: { pattern: 'BOOKING→CALL GAP', first_action: 'Same back-end fixes for the second call: confirmation, reminders, human touch.', done_when: 'Second-call show ~80%.', dig: ['how far out call 2 is booked', 'reminder sequence', 'what call 1 promises'] },
  live_show_rate: { pattern: 'BOOKING→CALL GAP (webinar attendance)', first_action: 'Confirmation page with urgency video, value-dense reminder emails/texts, one human touch.', done_when: 'Live show 20–30% of registrants.', dig: ['email deliverability', 'reminder cadence', 'days between registration and show', 'confirmation page'] },
  call2_booked_rate: { pattern: 'CALL 1 → CALL 2 HANDOFF (not in spec table)', first_action: 'Review recorded first calls; tighten what call 1 must achieve and book call 2 live on the call.', done_when: '≥65% of call-1 shows book call 2.', dig: ['call 1 recordings', 'qualification on call 1', 'time to call 2'] },
  retention_at_pitch: { pattern: 'THE CONTENT (before the pitch)', first_action: 'Fix the webinar content before touching the pitch.', done_when: '80% of peak still present at the pitch.', dig: ['drop-off minute by minute', 'promise vs delivery in the opening'] },
  pitch_to_booking: { pattern: 'THE PITCH', first_action: 'Rework the pitch and the pre-pitch framing.', done_when: '30% of people present at the pitch book.', dig: ['pre-pitch framing', 'offer clarity', 'booking friction'] },
  close_rate: { pattern: 'THE CLOSERS', first_action: 'Owner takes and records PAID calls. Compare best vs worst closer.', done_when: '~25% (one-call), ~40% of 2nd-call shows (two-call), ~35% (webinar calls).', dig: ['lead qualification first', 'closer skill: recorded paid calls, best vs worst'] },
  FATIGUE: { pattern: 'AD FATIGUE', first_action: 'Fatigue protocol: duplicate, swap in genuinely new creative, turn old off once new is approved. Change nothing else.', done_when: 'Cost per result back near its earlier level.', dig: ['frequency', 'creative age'] },
  SCALE: { pattern: "OWNER'S PACE", first_action: 'Scale. Raise budget 10–30%/day while cost per call and cash ROAS hold. Change nothing else.', done_when: 'Spend up, ROAS holds near 3.', dig: [] },
  CAPACITY: { pattern: 'CLOSER CAPACITY', first_action: 'Hire more than one closer NOW, 3–4 weeks ahead of spend.', done_when: 'New closers on calendars.', dig: [] },
  UNDERSPEND: { pattern: 'UNDERSPENDING', first_action: 'Raise budget 10–30%/day.', done_when: 'Calendars full at target cost.', dig: [] },
  DEAL_STRUCTURE: { pattern: 'DEAL STRUCTURE', first_action: 'Price from the model: setup fee or upfront collection that covers acquisition cost.', done_when: 'Front end breaks even.', dig: [] },
  IN_RANGE: { pattern: 'ALL STATS IN RANGE', first_action: 'No broken step. Raise cash per sale (price, upfront collection, upsells) or add new angles if cost per call rises with spend.', done_when: 'Cash ROAS reaches 3x.', dig: [] },
  OFFER: { pattern: 'OFFER PROBLEM', first_action: 'Reposition, reprice or restructure the offer — or pick a different vehicle.', done_when: 'Model clears profit at normal stats.', dig: [] },
};

const pick = (k: string) => { const { dig, ...rest } = PATTERNS[k]; return { diag: rest, dig }; };

// Closer capacity from the booked calls in the window, when slots per closer are known.
function capacity(cfg: FunnelConfig, w: Window): EngineOutput['capacity'] {
  const booked = (cfg.funnel_type === 'webinar' ? w.counts.pitch_bookings : w.counts.bookings) ?? 0;
  if (!cfg.call_slots_30d) return null;
  const perCloser = cfg.call_slots_30d * (days(w) / 30);
  const slots = perCloser * (cfg.closers ?? 1);
  return { slots, booked, utilization: slots ? booked / slots : 0, closers_needed: Math.max(1, Math.ceil(booked / perCloser)) };
}

export function run(cfgIn: FunnelConfig, w: Window): EngineOutput {
  const cap = capacity(cfgIn, w);
  const cfg = cap ? { ...cfgIn, closer_utilization: cap.utilization } : cfgIn;
  const type = cfg.funnel_type;
  const c = w.counts;
  const q4 = Number(w.end.slice(5, 7)) >= 10;
  const calendar = { q4, note: q4 ? 'Q4: CPM normal doubled to $160.' : null };
  const roas = c.spend ? c.cash_collected / c.spend : null;
  const prevRoas = w.prev?.spend ? w.prev.cash_collected / w.prev.spend : null;
  // All cash in the window (new + repeat clients + unexplained) over spend: the whole business, not the funnel.
  const blended = c.spend ? (c.cash_collected + (c.cash_repeat ?? 0) + (c.cash_other ?? 0)) / c.spend : null;
  const base = { funnel_type: type, calendar, stat_table: statRows(type, cfg, c, q4), capacity: cap };
  const empty = { bottleneck: null, sub_stat_dig: [], alerts: [], model_snapshot: null };

  const problems = dataProblems(type, c);
  if (problems.length) {
    const { diag } = pick('DATA');
    return { ...base, ...empty, money_check: { cash_roas_30d: roas, prev_cash_roas: prevRoas, blended_roas: blended, verdict: 'DATA_PROBLEM', reasons: problems },
      economics: { verdict: 'UNKNOWN', cash_per_sale: null, cac_at_normal: null, profit_at_normal: null, note: 'data must reconcile first' },
      diagnosis: diag,
      client_message: `We can't give a verdict yet: the numbers don't reconcile (${problems.join('; ')}). First job is getting a verified count for every step.` };
  }
  const thin = thinData(type, w);
  if (thin.length) {
    return { ...base, ...empty, money_check: { cash_roas_30d: roas, prev_cash_roas: prevRoas, blended_roas: blended, verdict: 'INSUFFICIENT_DATA', reasons: thin },
      economics: { verdict: 'UNKNOWN', cash_per_sale: null, cac_at_normal: null, profit_at_normal: null, note: 'not enough data' },
      diagnosis: null,
      client_message: `Not enough signal yet (${thin.join('; ')}). We'll read leading indicators — CTR, cost per lead, bookings — until there is.` };
  }

  // Model snapshot (call and webinar funnels).
  const inputs = inputsFromCounts(type, c, cfg);
  const model = inputs ? { ...runModel(inputs), sensitivity: sensitivity(inputs) } : null;
  const minRoas = model?.min_tolerable_roas ?? null;

  const rows = base.stat_table;
  const alerts: string[] = [];
  const row = (k: string) => rows.find(r => r.stat === k);
  const ctr = row('ctr')?.actual;
  if (ctr != null && ctr < 0.015) alerts.push(`Unique CTR ${pct(ctr)} < 1.5% → creative problem`);
  const show = row('show_rate_1')?.actual;
  if (type !== 'webinar' && type !== 'low_ticket_checkout' && show != null && show < 0.4) alerts.push(`Show rate ${pct(show)} < 40% → back-end system`);
  const opens = row('email_open_rate')?.actual;
  if (opens != null && opens < 0.25) alerts.push(`Email opens ${pct(opens)} < 25% → deliverability`);
  const fatigued = fatigue(w) && !isHoliday(w.end);
  if (fatigued) alerts.push('Cost per result rising 3 periods with falling volume → fatigue');
  if (roas != null && minRoas != null && roas < minRoas && prevRoas != null && prevRoas < minRoas)
    alerts.push(`Cash ROAS ${roas.toFixed(2)} below minimum tolerable ${minRoas.toFixed(2)} for 2 windows → economics`);
  if ((cfg.closer_utilization ?? 0) > 0.9)
    alerts.push(`Closer calendars ${pct(cfg.closer_utilization!)} full${cap ? ` (${Math.round(cap.booked)} booked of ${Math.round(cap.slots)} slots)` : ''} → hire 3–4 weeks ahead of spend`);
  if (type === 'dm_funnel' && (c.spend / days(w)) * 30 >= 150_000) alerts.push('Spend nearing the $200–300K/month DM funnel ceiling');

  const spendFlat = w.prev?.spend ? Math.abs(c.spend / w.prev.spend - 1) <= FLAT_SPEND_BAND : true;
  const trendingDown = prevRoas != null && roas != null && roas < prevRoas * (1 - ROAS_DROP_BAND);
  const reasons = [`cash ROAS ${roas?.toFixed(2)}`, spendFlat ? 'spend flat' : 'spend moving', trendingDown ? 'ROAS trending down' : 'ROAS holding'];

  const finish = (verdict: 'SCALE' | 'DIAGNOSE', key: string, bottleneck: EngineOutput['bottleneck'], econ: EngineOutput['economics'], extra = ''): EngineOutput => {
    const { diag, dig } = pick(key);
    const other = (c.cash_repeat ?? 0) + (c.cash_other ?? 0);
    const money = `You collected ${usd(c.cash_collected)} from new buyers on ${usd(c.spend)} spend (${roas?.toFixed(2)}x cash ROAS${prevRoas != null ? `, ${prevRoas.toFixed(2)}x last period` : ''})` +
      (other ? `, plus ${usd(other)} from repeat clients and other sources (${blended?.toFixed(2)}x blended).` : '.');
    const verdictLine = verdict === 'SCALE' ? 'The funnel works and we are scaling.' : `We found the bottleneck: ${diag.pattern}.`;
    const msg = [money, verdictLine, extra, `This week: ${diag.first_action}`, `Done when: ${diag.done_when}`].filter(Boolean).join(' ');
    return { ...base, money_check: { cash_roas_30d: roas, prev_cash_roas: prevRoas, blended_roas: blended, verdict, reasons }, economics: econ,
      bottleneck, diagnosis: diag, sub_stat_dig: bottleneck ? dig : [], alerts, model_snapshot: model, client_message: msg };
  };

  // STEP 1 — money check.
  if (roas != null && roas >= SCALE_ROAS && !trendingDown) {
    const econ = { verdict: 'OK' as const, cash_per_sale: c.closes ? c.cash_collected / c.closes : null, cac_at_normal: null, profit_at_normal: null, note: 'Cash ROAS ≥ 3: no bottleneck analysis.' };
    if ((cfg.closer_utilization ?? 0) > 0.9) return finish('SCALE', 'CAPACITY', null, econ, 'Calendars are full, so capacity is the ceiling, not the ads.');
    return finish('SCALE', 'SCALE', null, econ, spendFlat ? '' : 'Spend is already rising; keep going while cost per call holds.');
  }

  // Q1/Q2 — economics at normal stats.
  const econ = economics(type, cfg, c, q4);
  if (econ.verdict === 'DEAL_STRUCTURE' || econ.verdict === 'OFFER') return finish('DIAGNOSE', econ.verdict, null, econ, econ.note);

  // Wrong people booking overrides any single stat.
  if (cfg.lead_quality === 'poor') return finish('DIAGNOSE', cfg.pixel_learns_all_leads ? 'PIXEL' : 'MESSAGING', null, econ, 'Sales says the wrong people are booking.');

  // STEP 4–6 — rank deviations, one bottleneck.
  const out = rows.filter(r => r.ranked && r.deviation != null && r.deviation > 1).sort((a, b) => b.deviation! - a.deviation!);
  const feasible = out.filter(r => r.feasible_to_double);
  const top = feasible[0] ?? out[0];

  if (fatigued && (!top || top.stat === 'cpm' || top.stat === 'ctr'))
    return finish('DIAGNOSE', 'FATIGUE', top ? { stat: top.stat, deviation: top.deviation!, why: 'cost per result rising with falling volume' } : null, econ);

  if (!top) {
    const paying = roas != null && minRoas != null && roas >= minRoas;
    if (paying && cfg.closer_utilization != null && cfg.closer_utilization < 0.6)
      return finish('DIAGNOSE', 'UNDERSPEND', null, econ, `Every stat is in range and calendars are ${pct(cfg.closer_utilization)} full.`);
    if (paying && (cfg.closer_utilization ?? 0) > 0.9) return finish('DIAGNOSE', 'CAPACITY', null, econ);
    return finish('DIAGNOSE', 'IN_RANGE', null, econ, 'Every ranked stat is in range; the gap to 3x is price and cash per sale, not a broken step.');
  }

  const fmt = (x: number | null) => (top.kind === 'cost' ? usd(x) : pct(x));
  const why = `${top.label} is ${fmt(top.actual)} vs normal ${top.normal_text} — ${top.deviation!.toFixed(2)}x off, the furthest of any stat` +
    (top.feasible_to_double ? '' : ' (near normal on cold traffic, so expect a smaller lift)');
  const def = STATS[type].find(d => d.key === top.stat)!;
  let extra = '';
  if (def.chain && top.kind === 'rate' && top.actual) {
    const gain = c.cash_collected * (top.normal! / top.actual - 1);
    extra = `${top.label} is ${pct(top.actual)} instead of ${pct(top.normal)}. Back at normal that's roughly ${usd(gain)} more cash on the same spend.`;
  }
  return finish('DIAGNOSE', top.stat, { stat: top.stat, deviation: top.deviation!, why }, econ, extra);
}
