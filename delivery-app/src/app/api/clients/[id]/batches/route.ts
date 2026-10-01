import { revalidatePath } from "next/cache";
import { createRecords } from "@/lib/airtable/client";
import { F, T } from "@/lib/airtable/schema";
import { fail, writeRoute } from "@/lib/api";
import { selectOptions } from "@/lib/data";
import { purchaseProblems } from "@/lib/rules/flags";
import { unscoped } from "@/lib/rules/purchase";
import { getFreshCtx } from "@/lib/server";

type NewPurchase = {
  mode: "new";
  packageType?: string;
  adsPurchased?: string;
  editingScope?: string;
  amount?: string;
  structure?: string;
  hooks?: string;
  bodies?: string;
  ctas?: string;
  customDealNotes?: string;
};
type Body = {
  purchase?: { mode: "existing"; id?: string } | NewPurchase;
  batch?: { numAds?: string; dueDate?: string; creatorRequirements?: string; productNeeded?: boolean; clientSaid?: string };
};

const n = (v: string | undefined) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const s = (v: string | undefined) => (v?.trim() ? v.trim() : null);

// §5e: + New Batch. Creates the Ad Purchase (if new) and the Ad Batch, both linked to the client.
export const POST = writeRoute(async (req, { params }: RouteContext<"/api/clients/[id]/batches">, actor) => {
  const { id: clientId } = await params;
  const body = (await req.json().catch(() => ({}))) as Body;
  const ctx = await getFreshCtx();
  const client = ctx.byId.client.get(clientId);
  if (!client) return fail(404, "Client not found");
  const nf = ctx.snap.newFields;
  const problems: string[] = [];

  const numAds = n(body.batch?.numAds);
  if (!numAds || numAds < 1) problems.push("# of Ads must be at least 1");
  const dueDate = s(body.batch?.dueDate);
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) problems.push("Due date is invalid");

  // ---- purchase ----
  let purchaseId: string | null = null;
  let purchaseFields: Record<string, unknown> | null = null;
  const bp = body.purchase;
  if (bp?.mode === "existing") {
    const p = bp.id ? ctx.byId.purchase.get(bp.id) : undefined;
    if (!p || !p.clientIds.includes(clientId)) problems.push("Pick one of this client's purchases");
    else {
      const left = unscoped(ctx, p.id);
      if (numAds && numAds > left) problems.push(`Only ${left} ads left on that purchase`);
      purchaseId = p.id;
    }
  } else if (bp?.mode === "new") {
    const packageTypes = await selectOptions(T.purchases, F.purchases.packageType);
    const adsPurchased = n(bp.adsPurchased);
    const draft = {
      packageType: s(bp.packageType),
      structure: nf.purchases?.["Structure"] ? s(bp.structure) : null,
      hooks: n(bp.hooks),
      bodies: n(bp.bodies),
      ctas: n(bp.ctas),
      customDealNotes: s(bp.customDealNotes),
    };
    if (draft.packageType && !packageTypes.includes(draft.packageType)) problems.push("Package Type isn't an option in Airtable");
    if (bp.editingScope !== "Included" && bp.editingScope !== "Not included") problems.push("Pick whether editing is included");
    if (!adsPurchased || adsPurchased < 1) problems.push("Ads purchased must be at least 1");
    if (numAds && adsPurchased && numAds > adsPurchased) problems.push("# of Ads is more than the ads purchased");
    // §6a purchase rules; checks for fields that don't exist yet are skipped.
    problems.push(
      ...purchaseProblems(draft).filter(
        (m) => (!m.startsWith("Modular") || nf.purchases?.["Hooks"]) && (!m.startsWith("Custom") || nf.purchases?.["Custom Deal Notes"]),
      ),
    );

    const month = new Date().toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "America/Chicago" });
    const f: Record<string, unknown> = {
      [F.purchases.name]: `${client.name} – ${adsPurchased} ads – ${month}`,
      [F.purchases.client]: [clientId],
      [F.purchases.date]: new Date().toISOString().slice(0, 10),
      [F.purchases.adsPurchased]: adsPurchased,
      [F.purchases.packageType]: draft.packageType,
      [F.purchases.editingScope]: bp.editingScope,
    };
    if (n(bp.amount) != null) f[F.purchases.amount] = n(bp.amount);
    const opt = (name: string, v: unknown) => {
      const fid = nf.purchases?.[name];
      if (fid && v != null) f[fid] = v;
    };
    opt("Structure", draft.structure);
    if (draft.structure === "Modular" || draft.packageType === "20-Ad Modular") {
      opt("Hooks", draft.hooks);
      opt("Bodies", draft.bodies);
      opt("CTAs", draft.ctas);
    }
    if (draft.packageType === "Custom") opt("Custom Deal Notes", draft.customDealNotes);
    // §5e: a purchase made in the app is confirmed on save.
    opt("Package Confirmed", true);
    opt("Confirmed By", actor);
    opt("Confirmed At", new Date().toISOString());
    purchaseFields = f;
  } else problems.push("Choose a purchase");

  if (problems.length) return fail(409, "Can't create batch", problems);

  if (purchaseFields) {
    const [created] = await createRecords(T.purchases, [{ fields: purchaseFields }], actor);
    purchaseId = created.id;
  }

  // ---- batch ----
  const bf: Record<string, unknown> = {
    [F.batches.name]: `${client.name} – Batch ${client.batchIds.length + 1}`,
    [F.batches.client]: [clientId],
    [F.batches.purchase]: [purchaseId],
    [F.batches.numAds]: numAds,
    [F.batches.stage]: "Queued",
  };
  if (dueDate) bf[F.batches.dueDate] = dueDate;
  if (s(body.batch?.clientSaid)) bf[F.batches.notes] = s(body.batch?.clientSaid);
  const reqId = nf.batches?.["Creator Requirements"];
  if (reqId && s(body.batch?.creatorRequirements)) bf[reqId] = s(body.batch?.creatorRequirements);
  const prodId = nf.batches?.["Product Needed"];
  if (prodId && body.batch?.productNeeded) bf[prodId] = true;

  const [batch] = await createRecords(T.batches, [{ fields: bf }], actor);
  revalidatePath(`/clients/${clientId}`);
  return Response.json({ ok: true, batchId: batch.id, purchaseId });
});
