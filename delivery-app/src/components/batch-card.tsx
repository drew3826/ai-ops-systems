import { StageSelect } from "@/components/stage-select";
import { Card, LinkChip, RagDot } from "@/components/ui";
import { fmtDate, fmtDays } from "@/lib/format";
import { batchPurchase, clock, editing, type Ctx } from "@/lib/rules/batch";
import type { Batch } from "@/lib/types";

export function BatchCard({ ctx, batch: b }: { ctx: Ctx; batch: Batch }) {
  const p = batchPurchase(ctx, b);
  const ed = editing(ctx, b);
  const ck = clock(ctx, b);
  const modular = p && (p.structure === "Modular" || p.packageType === "20-Ad Modular");

  const targetText =
    ck.target.kind === "none"
      ? "No target (set a Due Date)"
      : ck.remainingDays == null
        ? "—"
        : b.gates.delivered
          ? ck.remainingDays >= 0
            ? `Delivered on time`
            : `Delivered ${fmtDays(ck.remainingDays)} late`
          : ck.remainingDays >= 0
            ? `${fmtDays(ck.remainingDays)} left`
            : `${fmtDays(ck.remainingDays)} over`;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{b.name}</h3>
        </div>
        <div className="text-right">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Editing</div>
          <div className={`text-2xl font-bold leading-tight ${ed === "Yes" ? "text-ok" : ed === "No" ? "text-ink" : "text-warn"}`}>
            {ed === "Unconfirmed" ? "?" : ed}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted"># of Ads</dt>
          <dd className="font-semibold">{b.numAds ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Package</dt>
          <dd className="font-semibold">{p?.packageType ?? (p ? "Not set" : "No purchase")}</dd>
        </div>
        {modular && (
          <div>
            <dt className="text-xs text-muted">Modular</dt>
            <dd className="font-semibold">
              {p.hooks ?? "?"}H · {p.bodies ?? "?"}B · {p.ctas ?? "?"}C
            </dd>
          </div>
        )}
      </dl>

      <div className="flex items-center gap-2 rounded-xl bg-cream/70 px-3 py-2 text-sm">
        <RagDot rag={ck.rag} title={ck.target.source} />
        <span className="font-medium">Target {fmtDate(ck.targetDate)}</span>
        <span className="text-muted">· {targetText}</span>
        {ck.clientWaitDays >= 0.05 && <span className="ml-auto text-xs text-muted">+{fmtDays(ck.clientWaitDays)} waiting on client</span>}
      </div>
      {ck.hardMaxBreached && <p className="-mt-2 text-xs font-semibold text-bad">Past the 14-day hard max</p>}

      <div className="flex flex-wrap gap-2">
        <LinkChip href={b.scripts}>Scripts</LinkChip>
        <LinkChip href={b.rawFootageLink}>Raw footage</LinkChip>
        <LinkChip href={b.finishedLink}>Finished</LinkChip>
      </div>

      <StageSelect batchId={b.id} stage={b.stage} />
    </Card>
  );
}
