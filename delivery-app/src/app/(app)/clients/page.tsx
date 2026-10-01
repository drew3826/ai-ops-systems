import { getCtx } from "@/lib/server";
import { batchAssignments, isActiveBatch } from "@/lib/rules/batch";
import { allFlags, FLAG_RANK } from "@/lib/rules/flags";
import { ClientsTable, type ClientRow } from "./table";

export default async function ClientsPage() {
  const ctx = await getCtx();
  const flags = allFlags(ctx);

  const rows: ClientRow[] = ctx.snap.clients.map((c) => {
    const batches = c.batchIds.map((id) => ctx.byId.batch.get(id)).filter((b) => !!b);
    const stamps: string[] = [c.lastDelivery ?? ""];
    for (const b of batches) {
      stamps.push(b.createdAt, ...Object.values(b.at).map((x) => x ?? ""));
      for (const a of batchAssignments(ctx, b).all) stamps.push(a.assignedAt, a.doneAt ?? "");
    }
    const last = stamps.filter(Boolean).sort().at(-1) ?? null;
    const top = flags.find((f) => f.clientId === c.id);
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      owner: c.owner?.name ?? null,
      active: batches.filter(isActiveBatch).length,
      lastActivity: last,
      flag: top ? { label: top.label, owner: top.owner, rank: FLAG_RANK[top.kind] } : null,
      flagCount: flags.filter((f) => f.clientId === c.id).length,
    };
  });

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clients</h1>
          <p className="text-sm text-muted">{rows.length} clients · live from Airtable</p>
        </div>
      </div>
      <ClientsTable rows={rows} />
    </div>
  );
}
