import { revalidatePath } from "next/cache";
import { createRecords, updateRecords } from "@/lib/airtable/client";
import { F, STAGES, T, type Stage } from "@/lib/airtable/schema";
import { fail, writeRoute } from "@/lib/api";
import { batchClient } from "@/lib/rules/batch";
import { CHECKIN_DAYS, CHECKIN_TASK_PREFIX } from "@/lib/rules/config";
import { getFreshCtx } from "@/lib/server";

const DONE: Stage[] = ["Approved", "Live"];

// Sets a batch's Stage directly (Drew's call: a stage picker instead of gate buttons).
export const POST = writeRoute(async (req, { params }: RouteContext<"/api/batches/[id]/stage">, actor) => {
  const { id } = await params;
  const { stage } = (await req.json().catch(() => ({}))) as { stage?: Stage };
  if (!stage || !STAGES.includes(stage)) return fail(400, "Unknown stage");

  const ctx = await getFreshCtx();
  const batch = ctx.byId.batch.get(id);
  if (!batch) return fail(404, "Batch not found");
  if (batch.stage === stage) return Response.json({ ok: true });

  await updateRecords(T.batches, [{ id, fields: { [F.batches.stage]: stage } }], actor);

  // §6d: first time a batch reaches Approved/Live, create the check-in task for Alex.
  const client = batchClient(ctx, batch);
  if (client && DONE.includes(stage) && !DONE.includes(batch.stage as Stage)) {
    const due = new Date(Date.now() + CHECKIN_DAYS * 86_400_000).toISOString().slice(0, 10);
    await createRecords(
      T.tasks,
      [
        {
          fields: {
            [F.tasks.name]: `${CHECKIN_TASK_PREFIX} ${client.name}`,
            [F.tasks.owner]: "Alex",
            [F.tasks.status]: "To-Do",
            [F.tasks.dueDate]: due,
            [F.tasks.client]: [client.id],
            [F.tasks.batch]: [id],
          },
        },
      ],
      actor,
    );
  }

  if (client) revalidatePath(`/clients/${client.id}`);
  return Response.json({ ok: true });
});
