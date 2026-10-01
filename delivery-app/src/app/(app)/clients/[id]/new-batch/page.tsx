import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Empty, Section } from "@/components/ui";
import { F, T } from "@/lib/airtable/schema";
import { loadIntake, selectOptions } from "@/lib/data";
import { unscoped } from "@/lib/rules/purchase";
import { getCtx } from "@/lib/server";
import { NewBatchForm } from "./form";

export default async function NewBatchPage({ params }: PageProps<"/clients/[id]/new-batch">) {
  const { id } = await params;
  const ctx = await getCtx();
  const c = ctx.byId.client.get(id);
  if (!c) notFound();

  const nf = ctx.snap.newFields;
  const purchases = c.purchaseIds
    .map((pid) => ctx.byId.purchase.get(pid))
    .filter((p) => !!p)
    .map((p) => ({ id: p.id, name: p.name, packageType: p.packageType, editingScope: p.editingScope, left: unscoped(ctx, p.id) }))
    .filter((p) => p.left > 0);

  const [packageTypes, structures] = await Promise.all([
    selectOptions(T.purchases, F.purchases.packageType),
    selectOptions(T.purchases, nf.purchases?.["Structure"]),
  ]);

  const hubs = ctx.snap.hubs.filter((h) => h.clientIds.includes(c.id) || c.onboardingIds.includes(h.id));
  const intake = await loadIntake([...new Set(hubs.flatMap((h) => h.intakeIds))]);

  return (
    <div>
      <Link href={`/clients/${c.id}`} className="text-sm text-muted hover:text-brick">
        ← {c.name}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold tracking-tight">New batch for {c.name}</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <NewBatchForm
          clientId={c.id}
          purchases={purchases}
          packageTypes={packageTypes}
          structures={structures}
          has={{
            structure: !!nf.purchases?.["Structure"],
            modular: !!(nf.purchases?.["Hooks"] && nf.purchases?.["Bodies"] && nf.purchases?.["CTAs"]),
            customNotes: !!nf.purchases?.["Custom Deal Notes"],
            creatorReqs: !!nf.batches?.["Creator Requirements"],
            productNeeded: !!nf.batches?.["Product Needed"],
          }}
        />
        <aside className="space-y-3">
          <Card>
            <h2 className="text-sm font-semibold">Learnings</h2>
            {c.learnings ? <p className="mt-2 whitespace-pre-wrap text-sm">{c.learnings}</p> : <Empty>Nothing yet.</Empty>}
          </Card>
          <Section title="Onboarding answers" count={intake.reduce((n, i) => n + i.answers.length, 0)}>
            {intake.length ? (
              <dl className="space-y-3">
                {intake.flatMap((i) =>
                  i.answers
                    .filter((qa) => qa.a)
                    .map((qa, k) => (
                      <div key={`${i.id}-${k}`}>
                        <dt className="text-xs font-semibold text-muted">{qa.q}</dt>
                        <dd className="mt-0.5 whitespace-pre-wrap">{qa.a}</dd>
                      </div>
                    )),
                )}
              </dl>
            ) : (
              <Empty>No onboarding form on file.</Empty>
            )}
          </Section>
        </aside>
      </div>
    </div>
  );
}
