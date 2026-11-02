// Shared types for the funnel engine. Raw counts in, everything else computed.

export type FunnelType =
  | 'one_call_close'
  | 'two_call_close'
  | 'webinar'
  | 'low_ticket_checkout'
  | 'dm_funnel';

// Raw counts for one window. Never store rates here.
export interface Counts {
  spend: number;
  impressions: number;
  unique_impressions?: number; // falls back to impressions
  unique_clicks: number;
  app_starts?: number;
  app_completes?: number;
  bookings?: number;          // qualified bookings (call funnels) / call 1 booked
  shows_1?: number;
  call2_booked?: number;      // two-call close
  shows_2?: number;           // two-call close
  registrants?: number;       // webinar
  peak_live?: number;         // webinar
  present_at_pitch?: number;  // webinar
  pitch_bookings?: number;    // webinar: calls booked from the pitch
  purchases?: number;         // low ticket front-end
  ascensions?: number;        // low ticket → high ticket
  conversations?: number;     // dm funnel
  qualified_dms?: number;     // dm funnel
  closes: number;
  cash_collected: number;     // 30-day cash from new buyers traced to the funnel, not contract value
  cash_repeat?: number;       // clients who already bought (renewals, repeat orders)
  cash_other?: number;        // unexplained: new buyers with no sales deal
  refunds?: number;           // dollars refunded / charged back
  email_sends?: number;       // pre-call / pre-webinar sequence
  email_opens?: number;
}

export interface FunnelConfig {
  funnel_type: FunnelType;
  traffic: 'cold' | 'warm';
  fixed_costs: number;          // per window
  team_costs: number;           // per window
  commission_rate?: number;     // share of cash, e.g. 0.1
  commission_per_sale?: number; // flat dollars per close
  optin_market?: 'narrow' | 'broad'; // webinar opt-in normal: 20% vs 50%
  lead_quality?: 'ok' | 'poor';      // sales team's read on who books
  pixel_learns_all_leads?: boolean;  // pixel fires on every lead, not just qualified
  closer_utilization?: number;       // 0–1, booked slots / available slots (set by hand, or from call_slots_30d)
  call_slots_30d?: number;           // booked-call slots one closer has per 30 days (no-shows still use a slot)
  closers?: number;                  // closers taking calls (default 1)
  target_revenue?: number;           // per window
}

export interface Window {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  counts: Counts;
  prev?: { spend: number; cash_collected: number }; // previous equal-length window
  weekly?: { spend: number; results: number }[];    // oldest → newest, for fatigue
}

export type Verdict = 'SCALE' | 'DIAGNOSE' | 'INSUFFICIENT_DATA' | 'DATA_PROBLEM';

export interface StatRow {
  stat: string;
  label: string;
  kind: 'rate' | 'cost';
  actual: number | null;
  normal: number | null;     // the number deviation is measured against
  normal_text: string;       // as written in the spec
  deviation: number | null;  // >1 = worse than normal
  in_range: boolean | null;
  ranked: boolean;           // composite stats are shown, not ranked
  feasible_to_double: boolean | null;
}

export interface ModelInputs {
  ad_spend: number;
  cost_per_qualified_call: number;
  show_rate_1: number;
  show_rate_2: number;
  close_rate: number;
  cash_collected_per_sale: number;
  fixed_costs: number;
  team_costs: number;
  commission_rate: number;
  commission_per_sale: number;
}

export interface ModelOutputs {
  bookings: number;
  shows_final: number;
  closes: number;
  gross_cash: number;
  gross_roas: number;
  commissions: number;
  total_costs: number;
  net_profit: number;
  net_roas: number;
  min_tolerable_roas: number | null;
  breakeven_cost_per_call: number | null;
}

export interface EngineOutput {
  money_check: { cash_roas_30d: number | null; prev_cash_roas: number | null; blended_roas: number | null; verdict: Verdict; reasons: string[] };
  funnel_type: FunnelType;
  calendar: { q4: boolean; note: string | null };
  stat_table: StatRow[];
  economics: { verdict: 'OK' | 'DEAL_STRUCTURE' | 'OFFER' | 'UNKNOWN'; cash_per_sale: number | null; cac_at_normal: number | null; profit_at_normal: number | null; note: string };
  bottleneck: { stat: string; deviation: number; why: string } | null;
  diagnosis: { pattern: string; first_action: string; done_when: string } | null;
  sub_stat_dig: string[];
  alerts: string[];
  capacity: { slots: number; booked: number; utilization: number; closers_needed: number } | null;
  model_snapshot: (ModelOutputs & { sensitivity: { stat: string; profit_delta: number }[] }) | null;
  client_message: string;
}
