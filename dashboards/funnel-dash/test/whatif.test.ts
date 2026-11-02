import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/engine/engine.ts';
import { actualLevers, whatIf } from '../src/engine/whatif.ts';
import type { FunnelConfig, Window } from '../src/engine/types.ts';

const cfg: FunnelConfig = { funnel_type: 'one_call_close', traffic: 'cold', fixed_costs: 0, team_costs: 6000 };
const w: Window = { start: '2026-09-01', end: '2026-09-30', counts: { spend: 30000, impressions: 300000, unique_impressions: 240000,
  unique_clicks: 4800, bookings: 240, shows_1: 110, closes: 28, cash_collected: 84000 } };

test('actual levers reproduce the actual engine output', () => {
  const a = run(cfg, w), b = whatIf(cfg, w, actualLevers(cfg, w)).out;
  assert.ok(Math.abs(a.money_check.cash_roas_30d! - b.money_check.cash_roas_30d!) < 1e-9);
  assert.equal(a.bottleneck?.stat, b.bottleneck?.stat);
  assert.ok(Math.abs(a.model_snapshot!.net_profit - b.model_snapshot!.net_profit) < 1e-6);
});

test('fixing show rate moves cash, ROAS and the bottleneck together', () => {
  const l = actualLevers(cfg, w);
  assert.equal(run(cfg, w).bottleneck?.stat, 'show_rate_1');            // 46% vs 60%
  const r = whatIf(cfg, w, { ...l, show_rate: 0.6 });
  assert.ok(r.counts.closes > w.counts.closes);
  assert.ok(r.out.money_check.cash_roas_30d! > 2.8);
  assert.notEqual(r.out.bottleneck?.stat, 'show_rate_1');
});

test('doubling spend at the same rates keeps ROAS, doubles cash', () => {
  const l = actualLevers(cfg, w);
  const r = whatIf(cfg, w, { ...l, spend: 60000 });
  assert.ok(Math.abs(r.counts.cash_collected - 168000) < 1e-6);
  assert.ok(Math.abs(r.out.money_check.cash_roas_30d! - 2.8) < 1e-9);
});
