import Link from "next/link";
import { notFound } from "next/navigation";
import { BatchCard } from "@/components/batch-card";
import { Card, Empty, FlagPill, LinkChip, Section, StageBadge, StatusBadge } from "@/components/ui";
import { loadIntake } from "@/lib/data";
import { fmtDate, money } from "@/lib/format";
import { isActiveBatch } from "@/lib/rules/batch";
import { allFlags, FLAG_RANK } from "@/lib/rules/flags";
import { getCtx } from "@/lib/server";

export default async function ClientPage({ params }: PageProps<"/clients/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  const c = ctx.byId.client.get(id);
  if (!c) notFound();

  const batches = c.batchIds
    .map((bid) => ctx.byId.batch.get(bid))
    .filter((b) => !!b)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = batches.filter(isActiveBatch);
  const past = batches.filter((b) => !isActiveBatch(b));
  const purchases = c.purchaseIds
    .map((pid) => ctx.byId.purchase.get(pid))
    .filter((p) => !!p)
    .sort((a, b) => (b.date ?? b.createdTime).localeCompare(a.date ?? a.createdTime));
  const flags = allFlags(ctx).filter((f) => f.clientId === c.id);
  const tasks = ctx.snap.tasks.filter((t) => t.clientIds.includes(c.id) && t.status !== "Done");
  const hubs = ctx.snap.hubs.filter((h) => h.clientIds.includes(c.id) || c.onboardingIds.includes(h.id));
  const intake = await loadIntake([...new Set(hubs.flatMap((h) => h.intakeIds))]);
  const confirmEnabled = !!ctx.snap.newFields.purchases?.["Package Confirmed"];
  const unconfirmed = confirmEnabled && purchases.some((p) => !p.packageConfirmed);

  const usedOn = (pid: string) =>
    ctx.snap.batches.filter((b) => b.purchaseIds.includes(pid)).reduce((n, b) => n + (b.numAds ?? 0), 0);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/clients" className="text-sm text-muted hover:text-brick">
          ← Clients
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{c.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <StatusBadge status={c.status} />
              <span className="text-muted">Owner: {c.owner?.name ?? "none"}</span>
              {c.adsLeft != null && <span className="text-muted">· {c.adsLeft} ads left to deliver</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkChip href={c.slackLink}>Slack</LinkChip>
              <LinkChip href={c.driveLink}>Drive</LinkChip>
              <LinkChip href={c.website}>Website</LinkChip>
              <LinkChip href={c.lpAudit}>{c.lpAuditDate ? `LP audit · ${c.lpAuditDate}` : "LP audit"}</LinkChip>
            </div>
          </div>
          <div className="flex gap-2">
            {unconfirmed && (
              <button disabled title="Build step 3" className="rounded-xl border border-brick px-4 py-2.5 text-sm font-semibold text-brick opacity-60">
                Confirm Package
              </button>
            )}
            <Link href={`/clients/${c.id}/new-batch`} className="rounded-xl bg-brick px-4 py-2.5 text-sm font-semibold text-cream hover:bg-brick-dk">
              + New Batch
            </Link>
          </div>
        </div>
        {flags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {flags.map((f, i) => (
              <span key={i} title={f.detail}>
                <FlagPill label={f.label} owner={f.owner} rank={FLAG_RANK[f.kind]} />
              </span>
            ))}
          </div>
        )}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Active batches</h2>
        {active.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {active.map((b) => (
              <BatchCard key={b.id} ctx={ctx} batch={b} />
            ))}
          </div>
        ) : (
          <Card>
            <Empty>No active batches.</Empty>
          </Card>
        )}
      </section>

      <div className="space-y-3">
        <Section title="Zoom call summary">
          <div className="flex flex-wrap gap-2">
            <LinkChip href={c.onboardingDoc}>Onboarding Doc</LinkChip>
            <LinkChip href={c.salesCall}>Sales Call Recording</LinkChip>
          </div>
        </Section>

        <Section title="Onboarding answers" count={intake.reduce((n, i) => n + i.answers.length, 0)}>
          {intake.length ? (
            <dl className="space-y-4">
              {intake.flatMap((i) =>
                i.answers.map((qa, k) => (
                  <div key={`${i.id}-${k}`}>
                    <dt className="text-xs font-semibold text-muted">{qa.q}</dt>
                    {qa.a != null ? (
                      <dd className="mt-0.5 whitespace-pre-wrap">{qa.a}</dd>
                    ) : (
                      <dd className="mt-1 flex flex-wrap gap-2">
                        {qa.files?.map((f) => (
                          <LinkChip key={f.url} href={f.url}>
                            {f.filename}
                          </LinkChip>
                        ))}
                      </dd>
                    )}
                  </div>
                )),
              )}
            </dl>
          ) : (
            <Empty>No onboarding form on file.</Empty>
          )}
        </Section>

        <Section title="Copy brief">
          <LinkChip href={c.copyBrief}>Copy Brief</LinkChip>
        </Section>

        <Section title="Learnings">
          {ctx.snap.newFields.clients?.["Learnings"] ? (
            <>
              {c.learnings ? <p className="whitespace-pre-wrap">{c.learnings}</p> : <Empty>Nothing yet.</Empty>}
              {c.learningsFiles.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.learningsFiles.map((f) => (
                    <LinkChip key={f.url} href={f.url}>
                      {f.filename}
                    </LinkChip>
                  ))}
                </div>
              )}
            </>
          ) : (
            <Empty>The Learnings field isn&apos;t in Airtable yet (§4b).</Empty>
          )}
        </Section>

        <Section title="Purchase history" count={purchases.length}>
          {purchases.length ? (
            <ul className="divide-y divide-line">
              {purchases.map((p) => {
                const left = (p.adsPurchased ?? 0) - usedOn(p.id);
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-muted">{fmtDate(p.date ?? p.createdTime, { year: "numeric" })}</span>
                    <span className="text-muted">{p.packageType ?? "No package type"}</span>
                    <span className="text-muted">Editing: {p.editingScope ?? "—"}</span>
                    <span className="text-muted">{money(p.amount)}</span>
                    <span className="ml-auto font-medium">
                      {p.adsPurchased ?? 0} bought · {left} unscoped
                    </span>
                    {confirmEnabled && !p.packageConfirmed && <FlagPill label="Not confirmed" />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No purchases linked.</Empty>
          )}
        </Section>

        <Section title="Past batches" count={past.length}>
          {past.length ? (
            <ul className="divide-y divide-line">
              {past.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="font-medium">{b.name}</span>
                  <StageBadge stage={b.stage} />
                  <span className="text-muted">{b.numAds ?? "?"} ads</span>
                  <span className="text-muted">created {fmtDate(b.createdAt)}</span>
                  {b.at.delivered && <span className="text-muted">delivered {fmtDate(b.at.delivered)}</span>}
                  <span className="ml-auto">
                    <LinkChip href={b.finishedLink}>Finished</LinkChip>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>None yet.</Empty>
          )}
        </Section>

        <Section title="Open tasks" count={tasks.length}>
          {tasks.length ? (
            <ul className="divide-y divide-line">
              {tasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="font-medium">{t.name}</span>
                  <span className="text-muted">{t.status ?? "—"}</span>
                  <span className="text-muted">{t.owner ?? "No owner"}</span>
                  <span className="text-muted">due {fmtDate(t.dueDate)}</span>
                  {t.url && <LinkChip href={t.url}>Link</LinkChip>}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No open tasks.</Empty>
          )}
        </Section>

        <Section title="Other links">
          <div className="flex flex-wrap gap-2">
            <LinkChip href={c.adAccount}>Ad Account</LinkChip>
            <LinkChip href={c.contract}>Contract</LinkChip>
          </div>
        </Section>

        <Section title="Notes">{c.notes ? <p className="whitespace-pre-wrap">{c.notes}</p> : <Empty>No notes.</Empty>}</Section>
      </div>
    </div>
  );
}
