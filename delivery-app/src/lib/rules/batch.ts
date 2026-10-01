// Pure rules over a Snapshot: shared by pages (display) and API routes (enforcement).
import { QA_CHECKS } from "../airtable/schema";
import type { Assignment, Batch, Client, Purchase, Snapshot } from "../types";
import { AMBER_DAYS, DAY, FALLBACK_TARGET_DAYS, TARGETS } from "./config";

export type Ctx = {
  snap: Snapshot;
  now: number;
  /** Batches created before this are "legacy": forcing rules skip the package check and Rule broken skips them. */
  cutoff: number;
  byId: {
    client: Map<string, Client>;
    batch: Map<string, Batch>;
    purchase: Map<string, Purchase>;
    assignment: Map<string, Assignment>;
  };
};

export function makeCtx(snap: Snapshot, cutoffIso: string, now = Date.now()): Ctx {
  const m = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  return {
    snap,
    now,
    cutoff: new Date(cutoffIso).getTime(),
    byId: { client: m(snap.clients), batch: m(snap.batches), purchase: m(snap.purchases), assignment: m(snap.assignments) },
  };
}

const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null);

export function isLegacy(ctx: Ctx, b: Batch) {
  return (t(b.createdAt) ?? 0) < ctx.cutoff;
}

export function isActiveBatch(b: Batch) {
  return !b.gates.approved && b.stage !== "Approved" && b.stage !== "Live";
}

export function batchClient(ctx: Ctx, b: Batch) {
  return b.clientIds.map((id) => ctx.byId.client.get(id)).find(Boolean) ?? null;
}

export function batchPurchase(ctx: Ctx, b: Batch) {
  return b.purchaseIds.map((id) => ctx.byId.purchase.get(id)).find(Boolean) ?? null;
}

export function batchAssignments(ctx: Ctx, b: Batch) {
  const linked = b.assignmentIds.map((id) => ctx.byId.assignment.get(id)).filter((x): x is Assignment => !!x);
  return {
    all: linked,
    filming: linked.filter((a) => a.role === "Filming"),
  };
}

export const isDone = (a: Assignment) => a.status === "Done";

export type Editing = "Yes" | "No" | "Unconfirmed";
export function editing(ctx: Ctx, b: Batch): Editing {
  const scope = batchPurchase(ctx, b)?.editingScope ?? b.editingScope;
  if (scope === "Included") return "Yes";
  if (scope === "Not included") return "No";
  return "Unconfirmed";
}

export function formSubmitted(ctx: Ctx, client: Client | null) {
  if (!client) return false;
  if (client.formSubmitted) return true;
  return ctx.snap.hubs.some((h) => h.clientIds.includes(client.id) && h.formSubmitted);
}

// ---------- clocks (§6b) ----------

export type Target =
  | { kind: "days"; days: number; hardMax?: number; source: string }
  | { kind: "date"; date: string; source: string }
  | { kind: "none"; source: string };

export function target(ctx: Ctx, b: Batch): Target {
  const pkg = batchPurchase(ctx, b)?.packageType ?? null;
  if (pkg && TARGETS[pkg]) return { kind: "days", ...TARGETS[pkg], source: pkg };
  if (pkg === "Custom") return b.dueDate ? { kind: "date", date: b.dueDate, source: "Custom: Due Date" } : { kind: "none", source: "Custom, no Due Date" };
  if (b.dueDate) return { kind: "date", date: b.dueDate, source: "Due Date" };
  return { kind: "days", days: FALLBACK_TARGET_DAYS, source: pkg ? `${pkg} (default)` : "No package (default)" };
}

/** Waiting-on-client intervals, clipped to [start, end]. */
function clientWaitMs(b: Batch, end: number) {
  const spans: [string | null, string | null][] = [
    [b.at.scriptsSent, b.at.scriptsApproved],
    [b.at.rawSent, b.at.rawApproved],
  ];
  let ms = 0;
  for (const [s, e] of spans) {
    const a = t(s);
    if (a == null || a > end) continue;
    ms += Math.max(0, Math.min(t(e) ?? end, end) - a);
  }
  return ms;
}

export type Rag = "green" | "amber" | "red" | "grey";

export type Clock = {
  teamDays: number;
  clientWaitDays: number;
  finalWaitDays: number;
  target: Target;
  /** Calendar date the batch should land, shifted by client wait. */
  targetDate: string | null;
  remainingDays: number | null;
  rag: Rag;
  hardMaxBreached: boolean;
};

export function clock(ctx: Ctx, b: Batch): Clock {
  const start = t(b.createdAt) ?? ctx.now;
  const deliveredAt = t(b.at.delivered);
  const end = deliveredAt ?? ctx.now;
  const wait = clientWaitMs(b, end);
  const teamDays = Math.max(0, (end - start - wait) / DAY);
  const finalWaitDays = deliveredAt ? ((t(b.at.approved) ?? ctx.now) - deliveredAt) / DAY : 0;
  const tg = target(ctx, b);

  let targetDate: string | null = null;
  let remainingDays: number | null = null;
  let hardMaxBreached = false;
  if (tg.kind === "days") {
    targetDate = new Date(start + wait + tg.days * DAY).toISOString();
    remainingDays = tg.days - teamDays;
    hardMaxBreached = tg.hardMax != null && teamDays > tg.hardMax;
  } else if (tg.kind === "date") {
    targetDate = new Date(`${tg.date}T23:59:59`).toISOString();
    remainingDays = ((t(targetDate) ?? end) - end) / DAY;
  }

  let rag: Rag = "grey";
  if (remainingDays != null) {
    if (deliveredAt) rag = remainingDays >= 0 ? "green" : "red";
    else rag = remainingDays < 0 ? "red" : remainingDays <= AMBER_DAYS ? "amber" : "green";
  }
  return { teamDays, clientWaitDays: wait / DAY, finalWaitDays, target: tg, targetDate, remainingDays, rag, hardMaxBreached };
}

/** Start of the current stage: the latest gate/stage timestamp. */
export function stageSince(b: Batch) {
  const stamps = [
    b.createdAt,
    b.at.scriptsSent,
    b.at.scriptsApproved,
    b.at.filmingStarted,
    b.at.rawSent,
    b.at.rawApproved,
    b.at.editingStarted,
    b.at.delivered,
    b.at.approved,
  ].filter((x): x is string => !!x);
  return stamps.reduce((a, c) => ((t(c) ?? 0) > (t(a) ?? 0) ? c : a));
}

// ---------- forcing rules (§6a) ----------

export type GateKey = keyof Batch["gates"];

/** Reasons a gate can't be checked right now. Empty = allowed. Used by API routes before any write. */
export function gateBlockers(ctx: Ctx, b: Batch, gate: GateKey): string[] {
  const r: string[] = [];
  const client = batchClient(ctx, b);
  const purchase = batchPurchase(ctx, b);
  const { filming } = batchAssignments(ctx, b);
  const ed = editing(ctx, b);
  const hasField = (table: string, name: string) => !!ctx.snap.newFields[table]?.[name];

  switch (gate) {
    case "scriptsSent":
      if (!formSubmitted(ctx, client)) r.push("Onboarding form not submitted");
      if (!isLegacy(ctx, b)) {
        if (!purchase) r.push("No purchase linked");
        else if (!hasField("purchases", "Package Confirmed")) r.push("Package Confirmed field isn't in Airtable yet");
        else if (!purchase.packageConfirmed) r.push("Package not confirmed");
      }
      break;
    case "scriptsApproved":
      if (!b.gates.scriptsSent) r.push("Scripts not sent yet");
      break;
    case "rawSent":
      if (!filming.length) r.push("No filming assignments");
      else if (!filming.every(isDone)) r.push(`Filming not done (${filming.filter(isDone).length}/${filming.length})`);
      break;
    case "rawApproved":
      if (!b.gates.rawSent) r.push("Raw not sent yet");
      break;
    case "delivered":
      if (!b.finishedLink) r.push("No Finished Delivery Link");
      if (ed === "Yes" && QA_CHECKS.some((q) => !b.qaChecks.includes(q))) {
        r.push(`QA not complete (${QA_CHECKS.filter((q) => b.qaChecks.includes(q)).length}/7)`);
      }
      if (ed === "Unconfirmed") r.push("Editing scope needs confirmation");
      break;
    case "approved":
      if (!b.gates.delivered) r.push("Not delivered yet");
      break;
  }
  return r;
}

export function filmingBlockers(ctx: Ctx, b: Batch, dueDate: string | null): string[] {
  const r: string[] = [];
  if (!b.gates.scriptsApproved) r.push("Scripts not approved");
  if (!dueDate) r.push("Assignment needs a due date");
  if (b.productNeeded && !b.productReceived) r.push("Product not received");
  return r;
}

export function startEditingBlockers(ctx: Ctx, b: Batch): string[] {
  const r: string[] = [];
  const ed = editing(ctx, b);
  if (ed === "No") r.push("Editing not included (skip editing)");
  if (ed === "Unconfirmed") r.push("Editing scope needs confirmation");
  if (!b.gates.rawApproved) r.push("Raw footage not approved");
  if (!ctx.snap.newFields.batches?.["Edit Due Date"]) r.push("Edit Due Date field isn't in Airtable yet");
  return r;
}

// ---------- next action ----------

export type NextAction = {
  key: GateKey | "assignFilming" | "filming" | "startEditing" | "done";
  label: string;
  blockers: string[];
};

export function nextAction(ctx: Ctx, b: Batch): NextAction {
  const g = b.gates;
  const { filming } = batchAssignments(ctx, b);
  const ed = editing(ctx, b);
  const gate = (key: GateKey, label: string): NextAction => ({ key, label, blockers: gateBlockers(ctx, b, key) });

  if (!g.scriptsSent) return gate("scriptsSent", "Mark scripts sent");
  if (!g.scriptsApproved) return gate("scriptsApproved", "Mark scripts approved");
  if (!filming.length) return { key: "assignFilming", label: "Assign filming", blockers: filmingBlockers(ctx, b, "set-in-form") };
  if (!filming.every(isDone) && !g.rawSent)
    return { key: "filming", label: `Filming: ${filming.filter(isDone).length} of ${filming.length} done`, blockers: [] };
  if (!g.rawSent) return gate("rawSent", "Mark raw sent");
  if (!g.rawApproved) return gate("rawApproved", "Mark raw approved");
  if (ed !== "No" && !b.editDueDate && !g.delivered)
    return { key: "startEditing", label: "Start editing", blockers: startEditingBlockers(ctx, b) };
  if (!g.delivered) return gate("delivered", "Mark delivered");
  if (!g.approved) return gate("approved", "Mark approved");
  return { key: "done", label: "Approved", blockers: [] };
}
