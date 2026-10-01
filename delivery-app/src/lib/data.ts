import "server-only";
import { getRecords, getSchema, listAll, type AirtableRecord } from "./airtable/client";
import { F, NEW_FIELDS, T, type TableKey } from "./airtable/schema";
import type { Assignment, Batch, Client, Creator, HubRecord, Purchase, Snapshot, Task } from "./types";

// ---------- §4b field resolution ----------

type NewFieldMap = { [K in keyof typeof NEW_FIELDS]: Partial<Record<(typeof NEW_FIELDS)[K][number], string>> };

export async function newFieldIds(): Promise<NewFieldMap> {
  const schema = await getSchema();
  const out = {} as NewFieldMap;
  for (const key of Object.keys(NEW_FIELDS) as (keyof typeof NEW_FIELDS)[]) {
    const table = schema.find((t) => t.id === T[key]);
    const map: Record<string, string> = {};
    for (const name of NEW_FIELDS[key]) {
      const f = table?.fields.find((x) => x.name === name);
      if (f) map[name] = f.id;
    }
    (out as Record<string, Record<string, string>>)[key] = map;
  }
  return out;
}

/** Every §4a field ID the app depends on, checked against the live schema. */
export async function schemaCheck() {
  const schema = await getSchema();
  const missingExisting: string[] = [];
  for (const [key, fields] of Object.entries(F)) {
    const tableKey = (key === "hub" ? "onboardingHub" : key) as TableKey;
    const table = schema.find((t) => t.id === T[tableKey]);
    for (const [label, id] of Object.entries(fields)) {
      if (!table?.fields.some((f) => f.id === id)) missingExisting.push(`${key}.${label} (${id})`);
    }
  }
  const nf = await newFieldIds();
  const missingNew: string[] = [];
  for (const key of Object.keys(NEW_FIELDS) as (keyof typeof NEW_FIELDS)[]) {
    for (const name of NEW_FIELDS[key]) {
      if (!(nf[key] as Record<string, string>)[name]) missingNew.push(`${key}: ${name}`);
    }
  }
  const pkg = schema
    .find((t) => t.id === T.purchases)
    ?.fields.find((f) => f.id === F.purchases.packageType)
    ?.options?.choices?.map((c) => c.name) ?? [];
  return { missingExisting, missingNew, packageTypeOptions: pkg };
}

// ---------- value helpers ----------

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" ? v : null);
const bool = (v: unknown): boolean => v === true;
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const collab = (v: unknown) =>
  v && typeof v === "object" && "id" in v
    ? { id: String((v as { id: string }).id), name: String((v as { name?: string }).name ?? ""), email: String((v as { email?: string }).email ?? "") }
    : null;
const attachments = (v: unknown) =>
  Array.isArray(v)
    ? v.map((a: { url: string; filename?: string; thumbnails?: { large?: { url: string } } }) => ({
        url: a.url,
        filename: a.filename ?? "file",
        thumb: a.thumbnails?.large?.url ?? null,
      }))
    : [];

const pick = (r: AirtableRecord, id: string | undefined) => (id ? r.fields[id] : undefined);

// ---------- snapshot ----------

export async function loadSnapshot(): Promise<Snapshot> {
  const nf = await newFieldIds();
  const extra = <K extends keyof NewFieldMap>(k: K) => Object.values(nf[k]) as string[];

  const [clients, hubs, batches, purchases, assignments, creators, tasks] = await Promise.all([
    listAll(T.clients, { fields: [...Object.values(F.clients), ...extra("clients")] }),
    listAll(T.onboardingHub, { fields: Object.values(F.hub) }),
    listAll(T.batches, { fields: [...Object.values(F.batches), ...extra("batches")] }),
    listAll(T.purchases, { fields: [...Object.values(F.purchases), ...extra("purchases")] }),
    listAll(T.assignments, { fields: [...Object.values(F.assignments), ...extra("assignments")] }),
    listAll(T.creators, { fields: [...Object.values(F.creators), ...extra("creators")] }),
    listAll(T.tasks, { fields: Object.values(F.tasks) }),
  ]);

  const c = F.clients, b = F.batches, p = F.purchases, a = F.assignments, cr = F.creators, t = F.tasks, h = F.hub;
  const nb = nf.batches, np = nf.purchases, nc = nf.clients, na = nf.assignments, ncr = nf.creators;

  return {
    fetchedAt: new Date().toISOString(),
    newFields: nf,
    clients: clients.map<Client>((r) => ({
      id: r.id,
      name: str(r.fields[c.name]) ?? "(unnamed)",
      status: (str(r.fields[c.status]) as Client["status"]) ?? null,
      owner: collab(r.fields[c.owner]),
      driveLink: str(r.fields[c.driveLink]),
      slackLink: str(first(r.fields[c.slackLink])),
      copyBrief: str(r.fields[c.copyBrief]),
      salesCall: str(r.fields[c.salesCall]),
      onboardingDoc: str(r.fields[c.onboardingDoc]),
      website: str(r.fields[c.website]),
      lpAudit: str(r.fields[c.lpAudit]),
      lpAuditDate: str(r.fields[c.lpAuditDate]),
      adAccount: str(r.fields[c.adAccount]),
      contract: str(r.fields[c.contract]),
      notes: str(r.fields[c.notes]),
      formSubmitted: str(r.fields[c.formSubmitted]),
      batchIds: ids(r.fields[c.batches]),
      purchaseIds: ids(r.fields[c.purchases]),
      onboardingIds: ids(r.fields[c.onboarding]),
      taskIds: ids(r.fields[c.tasks]),
      creditRemaining: num(r.fields[c.creditRemaining]),
      adsLeft: num(r.fields[c.adsLeft]),
      lastDelivery: str(r.fields[c.lastDelivery]),
      learnings: str(pick(r, nc["Learnings"])),
      learningsFiles: attachments(pick(r, nc["Learnings Files"])),
    })),
    hubs: hubs.map<HubRecord>((r) => ({
      id: r.id,
      createdTime: str(r.fields[h.createdTime]) ?? r.createdTime,
      formSubmitted: str(r.fields[h.formSubmitted]),
      clientIds: ids(r.fields[h.client]),
      intakeIds: ids(r.fields[h.intake]),
    })),
    batches: batches.map<Batch>((r) => ({
      id: r.id,
      name: str(r.fields[b.name])?.trim() ?? "(unnamed batch)",
      clientIds: ids(r.fields[b.client]),
      purchaseIds: ids(r.fields[b.purchase]),
      stage: (str(r.fields[b.stage]) as Batch["stage"]) ?? null,
      numAds: num(r.fields[b.numAds]),
      dueDate: str(r.fields[b.dueDate]),
      scripts: str(r.fields[b.scripts]),
      finishedLink: str(r.fields[b.finishedLink]),
      editingScope: strs(r.fields[b.editingScope])[0] ?? null,
      createdAt: str(r.fields[b.createdAt]) ?? r.createdTime,
      filmedCount: num(r.fields[b.filmedCount]),
      editedCount: num(r.fields[b.editedCount]),
      payout: num(r.fields[b.payout]),
      notes: str(r.fields[b.notes]),
      assignmentIds: ids(r.fields[b.assignments]),
      gates: {
        scriptsSent: bool(r.fields[b.scriptsSent]),
        scriptsApproved: bool(r.fields[b.scriptsApproved]),
        rawSent: bool(r.fields[b.rawSent]),
        rawApproved: bool(r.fields[b.rawApproved]),
        delivered: bool(r.fields[b.delivered]),
        approved: bool(r.fields[b.approved]),
      },
      at: {
        scriptsSent: str(r.fields[b.scriptsSentAt]),
        scriptsApproved: str(r.fields[b.scriptsApprovedAt]),
        rawSent: str(r.fields[b.rawSentAt]),
        rawApproved: str(r.fields[b.rawApprovedAt]),
        delivered: str(r.fields[b.deliveredAt]),
        approved: str(r.fields[b.approvedAt]),
        filmingStarted: str(r.fields[b.filmingStartedAt]),
        filmingDone: str(r.fields[b.filmingDoneAt]),
        editingStarted: str(r.fields[b.editingStartedAt]),
        editingDone: str(r.fields[b.editingDoneAt]),
      },
      batchBrief: str(pick(r, nb["Batch Brief"])),
      creatorRequirements: str(pick(r, nb["Creator Requirements"])),
      rawFootageLink: str(pick(r, nb["Raw Footage Link"])),
      productNeeded: bool(pick(r, nb["Product Needed"])),
      shipsTo: str(pick(r, nb["Ships To"])),
      trackingLink: str(pick(r, nb["Tracking Link"])),
      shippedAt: str(pick(r, nb["Shipped At"])),
      productReceived: bool(pick(r, nb["Product Received"])),
      scriptRevisionRounds: num(pick(r, nb["Script Revision Rounds"])) ?? 0,
      editDueDate: str(pick(r, nb["Edit Due Date"])),
      qaChecks: strs(pick(r, nb["QA Checks"])),
      qaPassedBy: str(pick(r, nb["QA Passed By"])),
      revisionRequested: bool(pick(r, nb["Revision Requested"])),
      revisionNotes: str(pick(r, nb["Revision Notes"])),
    })),
    purchases: purchases.map<Purchase>((r) => ({
      id: r.id,
      name: str(r.fields[p.name]) ?? "(unnamed purchase)",
      clientIds: ids(r.fields[p.client]),
      date: str(r.fields[p.date]),
      adsPurchased: num(r.fields[p.adsPurchased]),
      amount: num(r.fields[p.amount]),
      orderStatus: str(r.fields[p.orderStatus]),
      packageType: str(r.fields[p.packageType]),
      editingScope: str(r.fields[p.editingScope]),
      notes: str(r.fields[p.notes]),
      batchIds: ids(r.fields[p.batches]),
      createdTime: r.createdTime,
      structure: str(pick(r, np["Structure"])),
      hooks: num(pick(r, np["Hooks"])),
      bodies: num(pick(r, np["Bodies"])),
      ctas: num(pick(r, np["CTAs"])),
      customDealNotes: str(pick(r, np["Custom Deal Notes"])),
      packageConfirmed: bool(pick(r, np["Package Confirmed"])),
      confirmedBy: str(pick(r, np["Confirmed By"])),
      confirmedAt: str(pick(r, np["Confirmed At"])),
      agentDraft: str(pick(r, np["Agent Draft"])),
    })),
    assignments: assignments.map<Assignment>((r) => ({
      id: r.id,
      name: str(r.fields[a.name]) ?? "",
      personIds: ids(r.fields[a.person]),
      batchIds: ids(r.fields[a.batch]),
      role: str(r.fields[a.role]),
      numAds: num(r.fields[a.numAds]),
      payout: num(r.fields[a.payout]),
      paid: str(r.fields[a.paid]),
      status: str(r.fields[a.status]),
      dueDate: str(r.fields[a.dueDate]),
      doneAt: str(r.fields[a.doneAt]),
      assignedAt: str(r.fields[a.assignedAt]) ?? r.createdTime,
      scriptsAssigned: str(r.fields[a.scriptsAssigned]),
      sendToCreator: bool(r.fields[a.sendToCreator]),
      sentToCreator: str(r.fields[a.sentToCreator]),
      paymentStatus: str(pick(r, na["Payment Status"])),
    })),
    creators: creators.map<Creator>((r) => ({
      id: r.id,
      name: str(r.fields[cr.name]) ?? "",
      role: str(r.fields[cr.role]),
      active: bool(r.fields[cr.active]),
      openAssignments: num(r.fields[cr.openAssignments]) ?? 0,
      notes: str(r.fields[cr.notes]),
      gender: str(pick(r, ncr["Gender"])),
      ageRange: str(pick(r, ncr["Age Range"])),
      location: str(pick(r, ncr["Location"])),
      photo: attachments(pick(r, ncr["Photo"]))[0]?.thumb ?? attachments(pick(r, ncr["Photo"]))[0]?.url ?? null,
    })),
    tasks: tasks.map<Task>((r) => ({
      id: r.id,
      name: str(r.fields[t.name]) ?? "",
      clientIds: ids(r.fields[t.client]),
      batchIds: ids(r.fields[t.batch]),
      dueDate: str(r.fields[t.dueDate]),
      status: str(r.fields[t.status]),
      owner: str(r.fields[t.owner]),
      notes: str(r.fields[t.notes]),
      url: str(r.fields[t.url]),
    })),
  };
}

// ---------- Onboarding Intake (read-only answers, loaded per client) ----------

const INTAKE_SKIP = new Set([
  "Research Output",
  "Hooks and Headlines Output",
  "Ad Scripts Output",
  "Search Phase Output",
  "Fetch Phase Output",
  "Onboarding Hub",
  "Status",
]);

type IntakeAnswer = { q: string; a?: string; files?: ReturnType<typeof attachments> };

export async function loadIntake(intakeIds: string[]) {
  if (!intakeIds.length) return [];
  const [schema, recs] = await Promise.all([getSchema(), getRecords(T.intake, intakeIds)]);
  const fields = schema.find((s) => s.id === T.intake)?.fields ?? [];
  return recs.map((r) => ({
    id: r.id,
    answers: fields
      .filter((f) => !INTAKE_SKIP.has(f.name))
      .map((f): IntakeAnswer | null => {
        const v = r.fields[f.id];
        if (v == null || v === "") return null;
        if (f.type === "multipleAttachments") return { q: f.name.trim(), files: attachments(v) };
        return { q: f.name.trim(), a: String(v) };
      })
      .filter((x): x is IntakeAnswer => x !== null),
  }));
}

/** Live option names of a single/multiple select field (so forms never offer an option Airtable lacks). */
export async function selectOptions(tableId: string, fieldId: string | undefined): Promise<string[]> {
  if (!fieldId) return [];
  const schema = await getSchema();
  return schema.find((t) => t.id === tableId)?.fields.find((f) => f.id === fieldId)?.options?.choices?.map((c) => c.name) ?? [];
}
