// What-if: rebuild a window's raw counts from adjusted stats, then run the real engine on it,
// so the money, bottleneck and model all move together (spec Layer 4).
// Call funnels (one-call close, DM) only: spend → impressions → clicks → bookings → shows → closes → cash.

import { run } from './engine.ts';
import type { FunnelConfig, Window } from './types.ts';

export interface Levers {
  spend: number; cpm: number; ctr: number; click_to_booking: number;
  show_rate: number; close_rate: number; cash_per_sale: number; team_costs: number;
}

const ratio = (a?: number, b?: number) => (a != null && b ? a / b : 0);

// The window's actual levers: the starting point for the sliders.
export function actualLevers(cfg: FunnelConfig, w: Window): Levers {
  const c = w.counts;
  return {
    spend: c.spend,
    cpm: ratio(c.spend, c.impressions / 1000),
    ctr: ratio(c.unique_clicks, c.unique_impressions ?? c.impressions),
    click_to_booking: ratio(c.bookings, c.unique_clicks),
    show_rate: ratio(c.shows_1, c.bookings),
    close_rate: ratio(c.closes, c.shows_1),
    cash_per_sale: ratio(c.cash_collected, c.closes),
    team_costs: cfg.team_costs,
  };
}

export function whatIf(cfg: FunnelConfig, w: Window, l: Levers) {
  const c = w.counts;
  const reach = ratio(c.unique_impressions ?? c.impressions, c.impressions) || 1;
  const impressions = l.cpm > 0 ? (l.spend / l.cpm) * 1000 : 0;
  const unique_clicks = impressions * reach * l.ctr;
  const bookings = unique_clicks * l.click_to_booking;
  const shows_1 = bookings * Math.min(1, l.show_rate);
  const closes = shows_1 * Math.min(1, l.close_rate);
  const counts = {
    ...c, spend: l.spend, impressions, unique_impressions: impressions * reach, unique_clicks, bookings, shows_1, closes,
    cash_collected: closes * l.cash_per_sale,
  };
  // Keep the actual previous window and weekly trend so "trending down" and fatigue read the same.
  return { levers: l, counts, out: run({ ...cfg, team_costs: l.team_costs }, { ...w, counts }) };
}
