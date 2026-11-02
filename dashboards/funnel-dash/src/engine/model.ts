// Financial model (spec Part 3). Pure functions, no I/O.

import type { Counts, FunnelConfig, FunnelType, ModelInputs, ModelOutputs } from './types.ts';

// Model inputs from a window's raw counts. Null when the funnel has no call step
// (low ticket) or a count the chain needs is missing or zero.
export function inputsFromCounts(type: FunnelType, c: Counts, cfg: FunnelConfig): ModelInputs | null {
  if (type === 'low_ticket_checkout') return null;
  const booked = type === 'webinar' ? c.pitch_bookings : c.bookings;
  if (!booked || !c.shows_1 || !c.closes || !c.spend) return null;
  let show2 = 1;
  let finalShows = c.shows_1;
  if (type === 'two_call_close') {
    if (!c.shows_2) return null;
    show2 = c.shows_2 / c.shows_1; // call-2 booking and showing folded into one step
    finalShows = c.shows_2;
  }
  return {
    ad_spend: c.spend,
    cost_per_qualified_call: c.spend / booked,
    show_rate_1: c.shows_1 / booked,
    show_rate_2: show2,
    close_rate: c.closes / finalShows,
    cash_collected_per_sale: c.cash_collected / c.closes,
    fixed_costs: cfg.fixed_costs,
    team_costs: cfg.team_costs,
    commission_rate: cfg.commission_rate ?? 0,
    commission_per_sale: cfg.commission_per_sale ?? 0,
  };
}

export function runModel(m: ModelInputs): ModelOutputs {
  const bookings = m.ad_spend / m.cost_per_qualified_call;
  const shows_final = bookings * m.show_rate_1 * m.show_rate_2;
  const closes = shows_final * m.close_rate;
  const gross_cash = closes * m.cash_collected_per_sale;
  const commissions = gross_cash * m.commission_rate + closes * m.commission_per_sale;
  const overhead = m.fixed_costs + m.team_costs;
  const total_costs = overhead + commissions + m.ad_spend;
  const net_profit = gross_cash - total_costs;

  // Share of each cash dollar left after commissions.
  const keep = 1 - m.commission_rate - m.commission_per_sale / m.cash_collected_per_sale;
  // gross × keep = overhead + spend  →  ROAS where net profit is 0.
  const min_tolerable_roas = keep > 0 ? (overhead + m.ad_spend) / (keep * m.ad_spend) : null;
  // Same equation solved for cost per call at today's show/close/cash rates.
  const k = m.show_rate_1 * m.show_rate_2 * m.close_rate;
  const breakeven_cost_per_call =
    keep > 0 ? (m.ad_spend * k * m.cash_collected_per_sale * keep) / (overhead + m.ad_spend) : null;

  return {
    bookings, shows_final, closes, gross_cash,
    gross_roas: gross_cash / m.ad_spend,
    commissions, total_costs, net_profit,
    net_roas: gross_cash / total_costs,
    min_tolerable_roas, breakeven_cost_per_call,
  };
}

// Spec 3.3 Q3: what does a 10% improvement in each stat do to profit?
export function sensitivity(m: ModelInputs): { stat: string; profit_delta: number }[] {
  const base = runModel(m).net_profit;
  const cap = (x: number) => Math.min(1, x);
  const tweaks: [string, Partial<ModelInputs>][] = [
    ['cost_per_call', { cost_per_qualified_call: m.cost_per_qualified_call * 0.9 }],
    ['show_rate_1', { show_rate_1: cap(m.show_rate_1 * 1.1) }],
    ['close_rate', { close_rate: cap(m.close_rate * 1.1) }],
    ['cash_per_sale', { cash_collected_per_sale: m.cash_collected_per_sale * 1.1 }],
  ];
  if (m.show_rate_2 < 1) tweaks.splice(2, 0, ['show_rate_2', { show_rate_2: cap(m.show_rate_2 * 1.1) }]);
  return tweaks
    .map(([stat, t]) => ({ stat, profit_delta: runModel({ ...m, ...t }).net_profit - base }))
    .sort((a, b) => b.profit_delta - a.profit_delta);
}

// Spec 3.3 Q1: reverse-engineer a revenue target at today's rates.
// `slotsPerCloser` = booked-call slots one closer has in the window (no-shows still use a slot).
export function planForTarget(m: ModelInputs, target: number, slotsPerCloser?: number) {
  const closes = target / m.cash_collected_per_sale;
  const shows = closes / m.close_rate;
  const bookings = shows / (m.show_rate_1 * m.show_rate_2);
  const spend = bookings * m.cost_per_qualified_call;
  return {
    target, closes, shows, bookings, spend,
    closers: slotsPerCloser ? Math.ceil(bookings / slotsPerCloser) : null,
  };
}
