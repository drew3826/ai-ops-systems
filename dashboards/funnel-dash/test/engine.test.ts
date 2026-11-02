// Hand-worked cases. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/engine/engine.ts';
import { runModel, planForTarget } from '../src/engine/model.ts';
import type { FunnelConfig, Window } from '../src/engine/types.ts';

const near = (a: number | null | undefined, b: number, tol = 0.01) =>
  assert.ok(a != null && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

const oneCall: FunnelConfig = { funnel_type: 'one_call_close', traffic: 'cold', fixed_costs: 5000, team_costs: 5000 };
const sept = (counts: Window['counts'], extra: Partial<Window> = {}): Window =>
  ({ start: '2026-09-01', end: '2026-09-30', counts, ...extra });

// spend 30K, CPM 50, CTR 1%, 4% book, 60% show, 25% close, $2K/sale → ROAS 2.4
const caseA = sept({ spend: 30000, impressions: 600000, unique_clicks: 6000, bookings: 240, shows_1: 144, closes: 36, cash_collected: 72000 });

test('one-call: CTR at half normal is the bottleneck', () => {
  const r = run(oneCall, caseA);
  assert.equal(r.money_check.verdict, 'DIAGNOSE');
  near(r.money_check.cash_roas_30d, 2.4);
  assert.equal(r.economics.verdict, 'OK');
  // normal, or today's rate where better: 600k × 2% × 4% (beats 3%) × 60% × 25% = 72 closes
  near(r.economics.profit_at_normal, 72 * 2000 - 40000);
  assert.equal(r.bottleneck?.stat, 'ctr');
  near(r.bottleneck?.deviation ?? null, 2);
  assert.equal(r.diagnosis?.pattern, 'HOOK & CREATIVE');
  assert.match(r.client_message, /\$72,000 more cash/);
  assert.ok(r.alerts.some(a => a.includes('CTR')));
});

test('one-call: model outputs', () => {
  const m = run(oneCall, caseA).model_snapshot!;
  near(m.net_profit, 72000 - 40000);
  near(m.min_tolerable_roas, 40000 / 30000);
  near(m.breakeven_cost_per_call, (30000 * 0.15 * 2000) / 40000); // $225
  assert.equal(m.sensitivity.length, 4);
});

test('two-call: close rate is closes ÷ SECOND-call shows', () => {
  const cfg: FunnelConfig = { ...oneCall, funnel_type: 'two_call_close', fixed_costs: 0, team_costs: 0 };
  const r = run(cfg, sept({ spend: 32000, impressions: 320000, unique_clicks: 8000, bookings: 200, shows_1: 120,
    call2_booked: 78, shows_2: 62, closes: 10, cash_collected: 40000 }));
  const close = r.stat_table.find(s => s.stat === 'close_rate')!;
  near(close.actual, 10 / 62);
  assert.equal(r.bottleneck?.stat, 'close_rate');
  assert.equal(r.diagnosis?.pattern, 'THE CLOSERS');
  // CPM $100 vs $80 is 1.25x off: near normal on cold traffic, not doubling-feasible
  assert.equal(r.stat_table.find(s => s.stat === 'cpm')!.feasible_to_double, false);
});

test('Q4 doubles the CPM normal', () => {
  const counts = { spend: 36000, impressions: 300000, unique_clicks: 6000, bookings: 240, shows_1: 144, closes: 36, cash_collected: 72000 };
  const cpmSept = run(oneCall, sept(counts)).stat_table.find(s => s.stat === 'cpm')!;
  const cpmNov = run(oneCall, { start: '2026-10-15', end: '2026-11-13', counts }).stat_table.find(s => s.stat === 'cpm')!;
  near(cpmSept.deviation, 120 / 80);
  // cost bottlenecks read in dollars, not percent
  const r = run(oneCall, sept({ ...counts, unique_clicks: 6000 * 2, bookings: 480, shows_1: 288, closes: 50, cash_collected: 100000 }));
  assert.equal(r.bottleneck?.stat, 'cpm');
  assert.match(r.bottleneck!.why, /CPM is \$120 vs/);
  assert.equal(cpmNov.in_range, true);
});

test('cash ROAS ≥ 3 with flat spend → SCALE, no bottleneck', () => {
  const r = run(oneCall, sept({ ...caseA.counts, cash_collected: 105000 }, { prev: { spend: 29000, cash_collected: 98000 } }));
  assert.equal(r.money_check.verdict, 'SCALE');
  assert.equal(r.bottleneck, null);
  assert.equal(r.diagnosis?.pattern, "OWNER'S PACE");
});

test('ROAS ≥ 3 but full calendars → closer capacity', () => {
  const r = run({ ...oneCall, closer_utilization: 0.95 }, sept({ ...caseA.counts, cash_collected: 105000 }));
  assert.equal(r.diagnosis?.pattern, 'CLOSER CAPACITY');
});

test('ROAS ≥ 3 but trending down → diagnose', () => {
  const r = run(oneCall, sept({ ...caseA.counts, cash_collected: 92000 }, { prev: { spend: 30000, cash_collected: 130000 } }));
  assert.equal(r.money_check.verdict, 'DIAGNOSE');
});

test('closes > shows → DATA PROBLEM before anything else', () => {
  const r = run(oneCall, sept({ ...caseA.counts, closes: 200, cash_collected: 900000 }));
  assert.equal(r.money_check.verdict, 'DATA_PROBLEM');
  assert.equal(r.diagnosis?.pattern, 'DATA PROBLEM');
});

test('missing show count → DATA PROBLEM', () => {
  const { shows_1, ...rest } = caseA.counts;
  assert.equal(run(oneCall, sept(rest)).money_check.verdict, 'DATA_PROBLEM');
});

test('10 days of data → INSUFFICIENT_DATA', () => {
  const r = run(oneCall, { start: '2026-09-21', end: '2026-09-30', counts: caseA.counts });
  assert.equal(r.money_check.verdict, 'INSUFFICIENT_DATA');
  assert.equal(r.diagnosis, null);
});

test('cash per sale below CAC at normal stats → DEAL STRUCTURE', () => {
  // $200 per sale; at normal stats 54 closes on $30K = $556 CAC
  const r = run(oneCall, sept({ ...caseA.counts, cash_collected: 36 * 200 }));
  assert.equal(r.economics.verdict, 'DEAL_STRUCTURE');
  assert.equal(r.diagnosis?.pattern, 'DEAL STRUCTURE');
});

test('profitable per unit but fixed costs eat it → OFFER', () => {
  // 72 closes at normal-or-better rates × $1,000 = $72K < $30K spend + $50K overhead
  const r = run({ ...oneCall, fixed_costs: 25000, team_costs: 25000 }, sept({ ...caseA.counts, cash_collected: 36000 }));
  assert.equal(r.economics.verdict, 'OFFER');
});

test('sales says wrong people booking → messaging / pixel', () => {
  assert.equal(run({ ...oneCall, lead_quality: 'poor' }, caseA).diagnosis?.pattern, 'MESSAGING');
  assert.equal(run({ ...oneCall, lead_quality: 'poor', pixel_learns_all_leads: true }, caseA).diagnosis?.pattern, 'PIXEL CONDITIONING');
});

test('fatigue: cost per result up 3 periods, volume down', () => {
  const ok = { ...caseA.counts, unique_clicks: 12000, bookings: 480, shows_1: 288, closes: 72, cash_collected: 72000 }; // CTR 2%
  const weekly = [{ spend: 7000, results: 70 }, { spend: 7000, results: 60 }, { spend: 7000, results: 55 }, { spend: 7000, results: 50 }];
  const r = run(oneCall, sept(ok, { weekly }));
  assert.equal(r.diagnosis?.pattern, 'AD FATIGUE');
  // same trend in Thanksgiving week is not fatigue
  const h = run(oneCall, { start: '2026-10-27', end: '2026-11-25', counts: ok, weekly });
  assert.notEqual(h.diagnosis?.pattern, 'AD FATIGUE');
});

test('webinar: retention under 80% → fix content before pitch', () => {
  const cfg: FunnelConfig = { funnel_type: 'webinar', traffic: 'cold', fixed_costs: 0, team_costs: 0 };
  const r = run(cfg, sept({ spend: 5000, impressions: 100000, unique_clicks: 2000, registrants: 500, peak_live: 125,
    present_at_pitch: 50, pitch_bookings: 15, shows_1: 11, closes: 4, cash_collected: 12000 }));
  // retention 40% (2x off) beats pitch→booking 30% (in range)
  assert.equal(r.bottleneck?.stat, 'retention_at_pitch');
  assert.equal(r.diagnosis?.pattern, 'THE CONTENT (before the pitch)');
});

test('commission lowers the minimum tolerable ROAS math', () => {
  const m = runModel({ ad_spend: 10000, cost_per_qualified_call: 100, show_rate_1: 0.6, show_rate_2: 1, close_rate: 0.25,
    cash_collected_per_sale: 3000, fixed_costs: 2000, team_costs: 0, commission_rate: 0.1, commission_per_sale: 0 });
  // 100 bookings → 60 shows → 15 closes → $45K; commission $4.5K; costs 2K + 4.5K + 10K
  near(m.net_profit, 45000 - 16500);
  near(m.min_tolerable_roas, 12000 / (0.9 * 10000));
});

test('plan for a $150K target', () => {
  const p = planForTarget({ ad_spend: 30000, cost_per_qualified_call: 125, show_rate_1: 0.6, show_rate_2: 1, close_rate: 0.25,
    cash_collected_per_sale: 2000, fixed_costs: 0, team_costs: 0, commission_rate: 0, commission_per_sale: 0 }, 150000, 172);
  near(p.closes, 75); near(p.shows, 300); near(p.bookings, 500); near(p.spend, 62500);
  assert.equal(p.closers, 3); // 500 booked calls ÷ 172 slots per closer
});

test('closer capacity: booked calls vs slots drives the alert and verdict', () => {
  // 240 booked in 30 days, one closer with 172 slots → 140% full
  const r = run({ ...oneCall, call_slots_30d: 172 }, caseA);
  near(r.capacity!.utilization, 240 / 172);
  assert.equal(r.capacity!.closers_needed, 2);
  assert.ok(r.alerts.some(a => a.includes('240 booked of 172 slots')));
  // a funnel at 3x+ with a full calendar is a capacity call, not "scale"
  assert.equal(run({ ...oneCall, call_slots_30d: 172 }, sept({ ...caseA.counts, cash_collected: 105000 })).diagnosis?.pattern, 'CLOSER CAPACITY');
});
