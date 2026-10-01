// Local fake Airtable (all data invented). Serves listRecords + meta tables on :8801. No network.
import http from "node:http";
import { F, T, NEW_FIELDS, STAGES, BASE_ID, QA_CHECKS } from "../src/lib/airtable/schema.ts";

const NOW = new Date("2026-12-16T15:00:00Z").getTime();
const iso = (d: number) => new Date(NOW + d * 86400000).toISOString();
const day = (d: number) => iso(d).slice(0, 10);
let n = 0; const rid = (p: string) => `rec${p}${String(++n).padStart(6, "0")}DEMO`;
const recs: Record<string, any[]> = {};
const add = (table: string, fields: Record<string, unknown>) => { const id = rid(table.slice(3, 5)); (recs[table] ??= []).push({ id, createdTime: iso(-30), fields }); return id; };
// §4b field ids by name
const newId = (tbl: keyof typeof NEW_FIELDS, name: string) => `fldNEW_${tbl}_${name.replace(/\W+/g, "")}`;

const clientsDef = [
  ["Northwind Fitness", "Active"], ["Harbor Dental", "Active"], ["Summit Roofing Co", "Active"], ["Juniper Home Goods", "Active"],
  ["Bluebird Pet Supply", "Active"], ["Cedar & Stone Landscaping", "Active"], ["Lumen Skincare", "Active"], ["Ridgeline Outdoor Gear", "Paused"],
  ["Foxglove Florals", "Active"], ["Maple Street Bakery", "Offboarded"],
];
const creators = ["Casey Rivera", "Nina Okafor", "Tyler Brandt", "Maya Lindqvist", "Dev Patel", "Rosa Delgado"].map((name, i) =>
  add(T.creators, { [F.creators.name]: name, [F.creators.role]: i < 4 ? "Creator" : "Editor", [F.creators.active]: true, [F.creators.openAssignments]: 1 + (i % 3),
    [newId("creators", "Gender")]: i % 2 ? "Female" : "Male", [newId("creators", "Age Range")]: "25-34", [newId("creators", "Location")]: "Austin, TX" }));
const owners = [{ id: "usrDEMO1", name: "Alex", email: "alex@example.test" }, { id: "usrDEMO2", name: "Jordan", email: "jordan@example.test" }, { id: "usrDEMO3", name: "Sam", email: "sam@example.test" }];
const PKG = ["10 Ads", "20 Ads", "20-Ad Modular", "UGC Retainer (20/mo)"];
const plan: [number, string, number, string][] = [ // client idx, stage, due offset, package
  [0, "Editing", 2, "20 Ads"], [0, "Delivered", -4, "10 Ads"], [1, "Scripts With Client", 6, "20-Ad Modular"], [2, "Filming", -1, "20 Ads"], [2, "Approved", -12, "10 Ads"],
  [3, "Raw With Client", 3, "20 Ads"], [4, "Scripting", 8, "10 Ads"], [5, "Ready To Film", 4, "20-Ad Modular"], [5, "Live", -20, "10 Ads"],
  [6, "Editing", -2, "UGC Retainer (20/mo)"], [6, "Scripts With Client", 5, "10 Ads"], [7, "Queued", 12, "10 Ads"], [8, "Filming", 1, "20 Ads"],
  [8, "Delivered", -5, "10 Ads"], [9, "Live", -40, "10 Ads"], [1, "Live", -25, "10 Ads"], [3, "Queued", 14, "10 Ads"], [4, "Editing", 1, "20 Ads"],
];
const clientIds = clientsDef.map(([name, status], i) => add(T.clients, {
  [F.clients.name]: name, [F.clients.status]: status, [F.clients.owner]: owners[i % 3], [F.clients.website]: `https://${String(name).toLowerCase().replace(/\W+/g, "")}.example.test`,
  [F.clients.creditRemaining]: 0, [F.clients.adsLeft]: (i * 3) % 11, [F.clients.formSubmitted]: iso(-60), [F.clients.driveLink]: "https://drive.example.test/folder",
  [F.clients.notes]: i === 2 ? "Wants roofing-season angle; owner prefers on-site filming." : null,
}));
const hubFor: string[] = [];
clientIds.forEach((cid, i) => { if (i === 6 || i === 3) hubFor.push(add(T.onboardingHub, { [F.hub.name]: `Onboarding ${i}`, [F.hub.client]: [cid], [F.hub.formSubmitted]: null, [F.hub.createdTime]: iso(-3) })); else add(T.onboardingHub, { [F.hub.name]: `Onboarding ${i}`, [F.hub.client]: [cid], [F.hub.formSubmitted]: iso(-50) }); });
const byClient: Record<string, { batches: string[]; purchases: string[] }> = {};
plan.forEach(([ci, stage, due, pkg], k) => {
  const cid = clientIds[ci]; byClient[cid] ??= { batches: [], purchases: [] };
  const numAds = pkg.startsWith("20") ? 20 : 10;
  const pid = add(T.purchases, { [F.purchases.name]: `${clientsDef[ci][0]} · ${pkg}`, [F.purchases.client]: [cid], [F.purchases.date]: day(-30 - k), [F.purchases.adsPurchased]: numAds,
    [F.purchases.amount]: numAds * 300, [F.purchases.orderStatus]: "Paid", [F.purchases.packageType]: pkg, [F.purchases.editingScope]: "Included",
    [newId("purchases", "Package Confirmed")]: true, [newId("purchases", "Hooks")]: 4, [newId("purchases", "Bodies")]: 2, [newId("purchases", "CTAs")]: 2 });
  const si = STAGES.indexOf(stage as any);
  const g = (min: number) => si >= min;
  const bid = add(T.batches, {
    [F.batches.name]: `${clientsDef[ci][0]} · Batch ${k + 1}`, [F.batches.client]: [cid], [F.batches.purchase]: [pid], [F.batches.stage]: stage, [F.batches.numAds]: numAds,
    [F.batches.dueDate]: day(due), [F.batches.createdAt]: iso(-28 - k), [F.batches.filmedCount]: g(5) ? numAds : g(4) ? Math.floor(numAds / 2) : 0, [F.batches.editedCount]: g(7) ? numAds : g(6) ? Math.floor(numAds / 3) : 0,
    [F.batches.editingScope]: "Included", [F.batches.payout]: numAds * 120,
    [F.batches.scriptsSent]: g(2), [F.batches.scriptsApproved]: g(3), [F.batches.rawSent]: g(5), [F.batches.rawApproved]: g(6), [F.batches.delivered]: g(7), [F.batches.approved]: g(8),
    [F.batches.scriptsSentAt]: g(2) ? iso(-20 + (k % 5)) : null, [F.batches.scriptsApprovedAt]: g(3) ? iso(-17 + (k % 4)) : null, [F.batches.rawSentAt]: g(5) ? iso(-9 - (k % 2) * 3) : null,
    [F.batches.rawApprovedAt]: g(6) ? iso(-6) : null, [F.batches.deliveredAt]: g(7) ? iso(-4 - (k % 3)) : null, [F.batches.approvedAt]: g(8) ? iso(-2) : null,
    [newId("batches", "Edit Due Date")]: g(6) ? day(due) : null, [F.batches.finishedLink]: g(7) ? "https://drive.example.test/finished" : null, [newId("batches", "QA Checks")]: g(7) ? QA_CHECKS : [], [newId("batches", "Script Revision Rounds")]: k % 4 === 3 ? 4 : k % 3,
    [newId("batches", "Batch Brief")]: "Hook-led testimonial angle; lead with the problem, show the product in use, CTA to book.",
  });
  byClient[cid].batches.push(bid); byClient[cid].purchases.push(pid);
  const aids: string[] = [];
  [0, 1].forEach((j) => aids.push(add(T.assignments, { [F.assignments.name]: `${clientsDef[ci][0]} · ${j ? "Edit" : "Film"}`, [F.assignments.person]: [creators[(k + j * 4) % 6]], [F.assignments.batch]: [bid],
    [F.assignments.role]: j ? "Editing" : "Filming", [F.assignments.numAds]: numAds / 2, [F.assignments.payout]: numAds * 50, [F.assignments.status]: g(j ? 7 : 5) ? "Done" : "In Progress",
    [F.assignments.dueDate]: day(due - (j ? 0 : 5)), [F.assignments.assignedAt]: iso(-20), [F.assignments.doneAt]: g(j ? 7 : 5) ? iso(-5) : null })));
  recs[T.batches].find((r) => r.id === bid)!.fields[F.batches.assignments] = aids;
});
for (const c of recs[T.clients]) { const b = byClient[c.id]; if (b) { c.fields[F.clients.batches] = b.batches; c.fields[F.clients.purchases] = b.purchases; } }
add(T.tasks, { [F.tasks.name]: "Check-in and re-buy: Summit Roofing Co", [F.tasks.client]: [clientIds[2]], [F.tasks.status]: "Todo", [F.tasks.owner]: "Alex", [F.tasks.dueDate]: day(2) });

function schemaTables() {
  const tbls: any[] = [];
  for (const [key, id] of Object.entries(T)) {
    const fkey = key === "onboardingHub" ? "hub" : key; const fields: any[] = Object.entries((F as any)[fkey] ?? {}).map(([name, fid]) => ({ id: fid, name, type: "singleLineText" }));
    for (const nm of ((NEW_FIELDS as any)[key] ?? [])) fields.push({ id: newId(key as any, nm), name: nm, type: "singleLineText" });
    if (key === "purchases") { const f = fields.find((x) => x.id === F.purchases.packageType); f.options = { choices: PKG.map((p, i) => ({ id: "sel" + i, name: p })) }; }
    tbls.push({ id, name: key, fields });
  }
  return tbls;
}
const send = (res: http.ServerResponse, body: unknown, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
http.createServer((req, res) => {
  let buf = ""; req.on("data", (c) => (buf += c)); req.on("end", () => {
    const u = req.url ?? "";
    if (req.method === "GET" && u.startsWith(`/v0/meta/bases/${BASE_ID}/tables`)) return send(res, { tables: schemaTables() });
    const m = u.match(/^\/v0\/[^/]+\/([^/]+)\/listRecords/);
    if (req.method === "POST" && m) {
      const body = JSON.parse(buf || "{}"); let list = recs[m[1]] ?? [];
      const ids = [...(body.filterByFormula ?? "").matchAll(/RECORD_ID\(\)='([^']+)'/g)].map((x) => x[1]);
      if (ids.length) list = list.filter((r) => ids.includes(r.id));
      return send(res, { records: list });
    }
    console.log("blocked write", req.method, u); send(res, { error: { type: "READ_ONLY_DEMO" } }, 403);
  });
}).listen(8801, "127.0.0.1", () => console.log("stub on 8801"));
