// Chase flags (§6c). Computed from the snapshot; whoever caused the state.
import { QA_CHECKS } from "../airtable/schema";
import {
  batchAssignments,
  batchClient,
  batchPurchase,
  editing,
  formSubmitted,
  isActiveBatch,
  isDone,
  isLegacy,
  type Ctx,
} from "./batch";
import { CHASE, DAY } from "./config";

export type FlagKind =
  | "ruleBroken"
  | "filmingOverdue"
  | "editOverdue"
  | "chaseOnboarding"
  | "chaseScripts"
  | "chaseRaw"
  | "chaseFinal"
  | "tooManyRounds"
  | "packageNotConfirmed";

export type Flag = {
  kind: FlagKind;
  label: string;
  detail: string;
  owner: "Sam" | "Jordan" | "Alex" | "Anyone";
  clientId: string | null;
  batchId?: string;
  purchaseId?: string;
  since?: string;
};

// Lower = more urgent.
export const FLAG_RANK: Record<FlagKind, number> = {
  ruleBroken: 0,
  filmingOverdue: 1,
  editOverdue: 2,
  chaseOnboarding: 3,
  chaseScripts: 4,
  chaseRaw: 5,
  chaseFinal: 6,
  tooManyRounds: 7,
  packageNotConfirmed: 8,
};

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null);
const endOfDay = (date: string) => new Date(`${date}T23:59:59`).getTime();

export function allFlags(ctx: Ctx): Flag[] {
  const out: Flag[] = [];
  const now = ctx.now;
  const hrs = (iso: string | null) => (ms(iso) == null ? 0 : (now - ms(iso)!) / 3_600_000);

  // Chase onboarding: per Onboarding Hub record.
  for (const h of ctx.snap.hubs) {
    if (h.formSubmitted) continue;
    const client = h.clientIds.map((id) => ctx.byId.client.get(id)).find(Boolean) ?? null;
    if (client?.status === "Offboarded") continue;
    if (client && formSubmitted(ctx, client)) continue;
    if (hrs(h.createdTime) > CHASE.onboardingHours)
      out.push({
        kind: "chaseOnboarding",
        label: "Chase onboarding",
        detail: `Closed ${Math.floor(hrs(h.createdTime) / 24)}d ago, no form`,
        owner: "Sam",
        clientId: client?.id ?? null,
        since: h.createdTime,
      });
  }

  for (const b of ctx.snap.batches) {
    const client = batchClient(ctx, b);
    const base = { clientId: client?.id ?? null, batchId: b.id };
    const g = b.gates;
    const active = isActiveBatch(b);

    if (active) {
      if (g.scriptsSent && !g.scriptsApproved && hrs(b.at.scriptsSent) > CHASE.scriptApprovalHours)
        out.push({ ...base, kind: "chaseScripts", label: "Chase script approval", detail: `Sent ${Math.floor(hrs(b.at.scriptsSent))}h ago`, owner: "Sam", since: b.at.scriptsSent! });
      if (g.rawSent && !g.rawApproved && hrs(b.at.rawSent) > CHASE.rawApprovalHours)
        out.push({ ...base, kind: "chaseRaw", label: "Chase raw approval", detail: `Sent ${Math.floor(hrs(b.at.rawSent))}h ago`, owner: "Sam", since: b.at.rawSent! });
      if (b.scriptRevisionRounds >= CHASE.maxScriptRounds)
        out.push({ ...base, kind: "tooManyRounds", label: "Too many script rounds", detail: `${b.scriptRevisionRounds} rounds`, owner: "Sam" });
      for (const a of batchAssignments(ctx, b).filming) {
        if (!isDone(a) && a.dueDate && now > endOfDay(a.dueDate))
          out.push({ ...base, kind: "filmingOverdue", label: "Filming overdue", detail: `${a.name || "Assignment"} was due ${a.dueDate}`, owner: "Jordan", since: a.dueDate });
      }
      if (b.editDueDate && !g.delivered && now > endOfDay(b.editDueDate))
        out.push({ ...base, kind: "editOverdue", label: "Edit overdue", detail: `Edit was due ${b.editDueDate}`, owner: "Alex", since: b.editDueDate });
    }
    if (g.delivered && !g.approved && b.at.delivered && (now - ms(b.at.delivered)!) / DAY > CHASE.finalApprovalDays)
      out.push({ ...base, kind: "chaseFinal", label: "Chase final approval", detail: `Delivered ${Math.floor((now - ms(b.at.delivered)!) / DAY)}d ago`, owner: "Sam", since: b.at.delivered });

    const broken = ruleBroken(ctx, b);
    if (broken.length) out.push({ ...base, kind: "ruleBroken", label: "Rule broken", detail: broken.join("; "), owner: "Alex" });
  }

  // Package not confirmed (only once the field exists; legacy purchases skipped).
  if (ctx.snap.newFields.purchases?.["Package Confirmed"]) {
    for (const p of ctx.snap.purchases) {
      if (p.packageConfirmed) continue;
      const linkedNew = p.batchIds.some((id) => {
        const b = ctx.byId.batch.get(id);
        return b && !isLegacy(ctx, b);
      });
      if ((ms(p.createdTime) ?? 0) < ctx.cutoff && !linkedNew) continue;
      out.push({
        kind: "packageNotConfirmed",
        label: "Package not confirmed",
        detail: p.name,
        owner: "Anyone",
        clientId: p.clientIds[0] ?? null,
        purchaseId: p.id,
      });
    }
  }
  return out.sort((a, b) => FLAG_RANK[a.kind] - FLAG_RANK[b.kind]);
}

/** States §6a would have blocked (usually from direct Airtable edits). Legacy batches are skipped. */
export function ruleBroken(ctx: Ctx, b: Parameters<typeof isLegacy>[1]): string[] {
  if (isLegacy(ctx, b)) return [];
  const r: string[] = [];
  const g = b.gates;
  const client = batchClient(ctx, b);
  const purchase = batchPurchase(ctx, b);
  const { filming } = batchAssignments(ctx, b);
  const ed = editing(ctx, b);
  const hasConfirmField = !!ctx.snap.newFields.purchases?.["Package Confirmed"];

  if (g.scriptsSent && !formSubmitted(ctx, client)) r.push("Scripts sent before onboarding form");
  if (g.scriptsSent && hasConfirmField && !purchase?.packageConfirmed) r.push("Scripts sent with no confirmed package");
  if (filming.length && !g.scriptsApproved) r.push("Filming assigned before scripts approved");
  if (filming.some((a) => !a.dueDate)) r.push("Filming assignment has no due date");
  if (b.productNeeded && !b.productReceived && filming.some((a) => a.sendToCreator || a.sentToCreator))
    r.push("Sent to creator before product received");
  if (g.rawSent && filming.some((a) => !isDone(a))) r.push("Raw sent before filming done");
  if (b.editDueDate && ed !== "Yes") r.push("Editing started but editing isn't included");
  if (b.editDueDate && !g.rawApproved) r.push("Editing started before raw approved");
  if (g.delivered && !b.finishedLink) r.push("Delivered with no Finished link");
  if (g.delivered && ed === "Yes" && QA_CHECKS.some((q) => !b.qaChecks.includes(q))) r.push("Delivered before QA complete");
  if (g.approved && !g.delivered) r.push("Approved but not delivered");
  if (purchase && (ms(purchase.createdTime) ?? 0) >= ctx.cutoff) r.push(...purchaseProblems(purchase));
  return r;
}

export function purchaseProblems(p: {
  packageType: string | null;
  structure: string | null;
  hooks: number | null;
  bodies: number | null;
  ctas: number | null;
  customDealNotes: string | null;
}): string[] {
  const r: string[] = [];
  if (!p.packageType) r.push("Purchase has no Package Type");
  const modular = p.structure === "Modular" || p.packageType === "20-Ad Modular";
  if (modular && (p.hooks == null || p.bodies == null || p.ctas == null)) r.push("Modular purchase missing Hooks/Bodies/CTAs");
  if (p.packageType === "Custom" && !p.customDealNotes?.trim()) r.push("Custom purchase missing Custom Deal Notes");
  return r;
}
