import type { Ctx } from "./batch";

/** Ads bought on a purchase minus # of Ads already scoped into its batches. */
export function unscoped(ctx: Ctx, purchaseId: string) {
  const p = ctx.byId.purchase.get(purchaseId);
  if (!p) return 0;
  const used = ctx.snap.batches.filter((b) => b.purchaseIds.includes(purchaseId)).reduce((n, b) => n + (b.numAds ?? 0), 0);
  return (p.adsPurchased ?? 0) - used;
}
