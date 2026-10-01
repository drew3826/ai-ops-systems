// Tunable constants (spec §6b, §10).

export const DAY = 86_400_000;

/** §10: 10 Ads target defaults to 7 days. Change here. */
export const TEN_ADS_TARGET_DAYS = 7;

/** Target for package types §6b doesn't list (legacy options, blank). */
export const FALLBACK_TARGET_DAYS = 10;

export const TARGETS: Record<string, { days: number; hardMax?: number }> = {
  "20-Ad Modular": { days: 7 },
  "20 Ads": { days: 10, hardMax: 14 },
  "UGC Retainer (20/mo)": { days: 10, hardMax: 14 },
  "10 Ads": { days: TEN_ADS_TARGET_DAYS },
};

/** Amber when this many team-days or fewer remain. */
export const AMBER_DAYS = 2;

export const CHASE = {
  onboardingHours: 24,
  scriptApprovalHours: 48,
  rawApprovalHours: 48,
  finalApprovalDays: 3,
  maxScriptRounds: 3,
};

export const CHECKIN_TASK_PREFIX = "Check-in and re-buy:";
export const CHECKIN_DAYS = 14;
