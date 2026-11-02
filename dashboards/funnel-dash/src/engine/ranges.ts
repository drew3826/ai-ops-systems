// Stat definitions and normal ranges per funnel type (spec Part 2 + Appendix A).
// `normal` is the number deviation is measured against: the bottom of the range
// for rates, the top of the range for costs.

import type { Counts, FunnelConfig, FunnelType } from './types.ts';

export type Stage = 'traffic' | 'page' | 'booking' | 'show' | 'pitch' | 'close' | 'money';

export interface StatDef {
  key: string;
  label: string;
  kind: 'rate' | 'cost';
  stage: Stage;
  compute: (c: Counts) => number | null;
  normal: ((cfg: FunnelConfig, q4: boolean) => number) | null;
  normal_text: string;
  ranked: boolean;       // false = composite or no spec range, shown only
  chain?: boolean;       // rate that multiplies down the funnel (used by the model)
}

const div = (a: number | undefined, b: number | undefined): number | null =>
  a == null || b == null || b === 0 ? null : a / b;

const uniqImpr = (c: Counts) => c.unique_impressions ?? c.impressions;

const CPM: StatDef = {
  key: 'cpm', label: 'CPM', kind: 'cost', stage: 'traffic',
  compute: c => div(c.spend, c.impressions / 1000),
  normal: (_cfg, q4) => (q4 ? 160 : 80), normal_text: '$30–80 (Q4 ≈ 2x)', ranked: true,
};
const CTR: StatDef = {
  key: 'ctr', label: 'Unique link CTR', kind: 'rate', stage: 'traffic',
  compute: c => div(c.unique_clicks, uniqImpr(c)),
  normal: () => 0.02, normal_text: '≥2% (1.5% floor)', ranked: true, chain: true,
};
const CLICK_TO_BOOK: StatDef = {
  key: 'click_to_booking', label: 'Clicks → qualified booking', kind: 'rate', stage: 'page',
  compute: c => div(c.bookings, c.unique_clicks),
  normal: () => 0.03, normal_text: '3–5%', ranked: true, chain: true,
};
const COST_PER_CALL: StatDef = {
  key: 'cost_per_call', label: 'Cost per qualified call', kind: 'cost', stage: 'money',
  compute: c => div(c.spend, c.bookings),
  normal: null, normal_text: 'model-derived ($100–200 reference)', ranked: false,
};
const SHOW_1: StatDef = {
  key: 'show_rate_1', label: 'First-call show rate', kind: 'rate', stage: 'show',
  compute: c => div(c.shows_1, c.bookings),
  normal: () => 0.6, normal_text: '~60% (70%+ good)', ranked: true, chain: true,
};
const CASH_PER_SALE: StatDef = {
  key: 'cash_per_sale', label: 'Cash collected per sale', kind: 'rate', stage: 'money',
  compute: c => div(c.cash_collected, c.closes),
  normal: null, normal_text: "client's own price", ranked: false,
};
const CDPBC: StatDef = {
  key: 'cash_per_booked_call', label: 'Cash per booked call (CDPBC)', kind: 'rate', stage: 'money',
  compute: c => div(c.cash_collected, c.bookings),
  normal: null, normal_text: 'keystone, no fixed range', ranked: false,
};
const EMAIL_OPEN: StatDef = {
  key: 'email_open_rate', label: 'Pre-call email opens', kind: 'rate', stage: 'show',
  compute: c => div(c.email_opens, c.email_sends),
  normal: () => 0.4, normal_text: '40–60%', ranked: false,
};

const close = (normal: number, text: string, showsKey: 'shows_1' | 'shows_2' = 'shows_1'): StatDef => ({
  key: 'close_rate', label: 'Close rate', kind: 'rate', stage: 'close',
  compute: c => div(c.closes, c[showsKey]),
  normal: () => normal, normal_text: text, ranked: true, chain: true,
});

export const STATS: Record<FunnelType, StatDef[]> = {
  one_call_close: [CPM, CTR, CLICK_TO_BOOK, COST_PER_CALL, SHOW_1, close(0.25, '~25% of shows'), CASH_PER_SALE, CDPBC, EMAIL_OPEN],

  two_call_close: [
    CPM, CTR, CLICK_TO_BOOK, COST_PER_CALL, SHOW_1,
    { key: 'call2_booked_rate', label: 'Call 1 shows → call 2 booked', kind: 'rate', stage: 'close',
      compute: c => div(c.call2_booked, c.shows_1), normal: () => 0.65, normal_text: '≥65%', ranked: true, chain: true },
    { key: 'show_rate_2', label: 'Second-call show rate', kind: 'rate', stage: 'show',
      compute: c => div(c.shows_2, c.call2_booked), normal: () => 0.8, normal_text: '~80%', ranked: true, chain: true },
    // Spec: two-call close rate is closes ÷ SECOND-call shows.
    close(0.4, '~40% of second-call shows', 'shows_2'),
    CASH_PER_SALE, CDPBC, EMAIL_OPEN,
  ],

  webinar: [
    CPM, CTR,
    { key: 'optin_rate', label: 'Opt-in rate', kind: 'rate', stage: 'page',
      compute: c => div(c.registrants, c.unique_clicks),
      normal: cfg => (cfg.optin_market === 'broad' ? 0.5 : 0.2), normal_text: '20% narrow – 50% broad', ranked: true, chain: true },
    { key: 'cost_per_registrant', label: 'Cost per registrant', kind: 'cost', stage: 'money',
      compute: c => div(c.spend, c.registrants), normal: () => 30, normal_text: '$10–30', ranked: false },
    // 20% is the spec's "average"; 30% is ideal, 10–15% bad.
    { key: 'live_show_rate', label: 'Live show rate (peak ÷ registrants)', kind: 'rate', stage: 'show',
      compute: c => div(c.peak_live, c.registrants), normal: () => 0.2, normal_text: '30% ideal, 20% avg, 10–15% bad', ranked: true, chain: true },
    { key: 'retention_at_pitch', label: 'Still present at pitch', kind: 'rate', stage: 'pitch',
      compute: c => div(c.present_at_pitch, c.peak_live), normal: () => 0.8, normal_text: '80% of peak', ranked: true, chain: true },
    { key: 'pitch_to_booking', label: 'Pitch → booked call', kind: 'rate', stage: 'pitch',
      compute: c => div(c.pitch_bookings, c.present_at_pitch), normal: () => 0.3, normal_text: '30% of present', ranked: true, chain: true },
    { key: 'show_rate_1', label: 'Call show rate (webinar-booked)', kind: 'rate', stage: 'show',
      compute: c => div(c.shows_1, c.pitch_bookings), normal: () => 0.7, normal_text: '~70%', ranked: true, chain: true },
    close(0.35, '≥35% of shows'),
    CASH_PER_SALE, EMAIL_OPEN,
  ],

  low_ticket_checkout: [
    CPM, CTR,
    { key: 'checkout_rate', label: 'Checkout conversion', kind: 'rate', stage: 'page',
      compute: c => div(c.purchases, c.unique_clicks), normal: null, normal_text: 'page-side, no spec range', ranked: false },
    { key: 'cost_per_purchase', label: 'Cost per purchase', kind: 'cost', stage: 'money',
      compute: c => div(c.spend, c.purchases), normal: null, normal_text: 'should self-liquidate', ranked: false },
    { key: 'aov', label: 'AOV (with upsells)', kind: 'rate', stage: 'money',
      compute: c => div(c.cash_collected, c.purchases), normal: null, normal_text: "client's own", ranked: false },
    { key: 'ascension_rate', label: 'Ascension rate', kind: 'rate', stage: 'close',
      compute: c => div(c.ascensions, c.purchases), normal: null, normal_text: 'where the profit lives', ranked: false },
  ],

  dm_funnel: [
    CPM, CTR,
    { key: 'cost_per_qualified_dm', label: 'Cost per qualified DM', kind: 'cost', stage: 'money',
      compute: c => div(c.spend, c.qualified_dms), normal: null, normal_text: 'watch low-intent commenters', ranked: false },
    { key: 'dm_to_booking', label: 'Qualified DM → call booked', kind: 'rate', stage: 'booking',
      compute: c => div(c.bookings, c.qualified_dms), normal: null, normal_text: 'no spec range', ranked: false },
    SHOW_1, close(0.25, '~25% of shows'), CASH_PER_SALE, CDPBC,
  ],
};

// Minimum volume before any verdict (spec: "no verdicts on thin data").
// These numbers are ours, not the spec's; tune once we see real data.
export const MIN_DATA = { days: 28, // a calendar month (Feb = 28)
  clicks: 300, bookings: 20, registrants: 100, purchases: 30 };

export const SCALE_ROAS = 3;
export const FLAT_SPEND_BAND = 0.15;   // ±15% vs previous window counts as flat
export const ROAS_DROP_BAND = 0.15;    // ROAS down >15% vs previous window = trending down
export const NEAR_NORMAL = 1.5;        // cold traffic: deviation under this won't double
