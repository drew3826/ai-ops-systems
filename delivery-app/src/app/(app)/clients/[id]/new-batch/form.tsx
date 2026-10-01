"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Card } from "@/components/ui";

type PurchaseOpt = { id: string; name: string; packageType: string | null; editingScope: string | null; left: number };

const input = "w-full rounded-xl border border-line bg-card px-3 py-2 text-sm";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function NewBatchForm({
  clientId,
  purchases,
  packageTypes,
  structures,
  has,
}: {
  clientId: string;
  purchases: PurchaseOpt[];
  packageTypes: string[];
  structures: string[];
  has: { structure: boolean; modular: boolean; customNotes: boolean; creatorReqs: boolean; productNeeded: boolean };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"existing" | "new">(purchases.length ? "existing" : "new");
  const [purchaseId, setPurchaseId] = useState(purchases[0]?.id ?? "");
  const [p, setP] = useState({ packageType: "", adsPurchased: "", editingScope: "", amount: "", structure: "", hooks: "", bodies: "", ctas: "", customDealNotes: "" });
  const picked = purchases.find((x) => x.id === purchaseId);
  const defaultAds = mode === "existing" ? String(picked?.left ?? "") : p.adsPurchased;
  const [b, setB] = useState({ numAds: "", dueDate: "", creatorRequirements: "", productNeeded: false, clientSaid: "" });
  const [err, setErr] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  const modular = p.structure === "Modular" || p.packageType === "20-Ad Modular";
  const setPf = (k: keyof typeof p) => (e: { target: { value: string } }) => setP({ ...p, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    start(async () => {
      const res = await fetch(`/api/clients/${clientId}/batches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchase: mode === "existing" ? { mode, id: purchaseId } : { mode, ...p },
          batch: { ...b, numAds: b.numAds || defaultAds },
        }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: "Something went wrong", blockers: [] }));
      if (!json.ok) return setErr(json.blockers?.length ? json.blockers : [json.error]);
      router.push(`/clients/${clientId}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card className="space-y-4">
        <h2 className="font-semibold">Purchase</h2>
        <div className="flex gap-2 text-sm">
          {(["existing", "new"] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={m === "existing" && !purchases.length}
              onClick={() => setMode(m)}
              className={`rounded-xl px-4 py-2 font-medium disabled:opacity-40 ${mode === m ? "bg-brick text-cream" : "border border-line"}`}
            >
              {m === "existing" ? "Use existing credit" : "New purchase"}
            </button>
          ))}
        </div>

        {mode === "existing" ? (
          <Field label="Purchase with credit left">
            <select value={purchaseId} onChange={(e) => setPurchaseId(e.target.value)} className={input}>
              {purchases.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.left} ads left · Editing: {x.editingScope ?? "?"}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Package Type *">
              <select required value={p.packageType} onChange={setPf("packageType")} className={input}>
                <option value="">Pick one</option>
                {packageTypes.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </Field>
            <Field label="Editing *">
              <select required value={p.editingScope} onChange={setPf("editingScope")} className={input}>
                <option value="">Pick one</option>
                <option>Included</option>
                <option>Not included</option>
              </select>
            </Field>
            <Field label="Ads purchased *">
              <input required type="number" min={1} value={p.adsPurchased} onChange={setPf("adsPurchased")} className={input} />
            </Field>
            <Field label="Amount ($)">
              <input type="number" min={0} step="0.01" value={p.amount} onChange={setPf("amount")} className={input} />
            </Field>
            {has.structure && (
              <Field label="Structure">
                <select value={p.structure} onChange={setPf("structure")} className={input}>
                  <option value="">—</option>
                  {structures.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </Field>
            )}
            {has.modular && modular && (
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                {(["hooks", "bodies", "ctas"] as const).map((k) => (
                  <Field key={k} label={`${k === "ctas" ? "CTAs" : k[0].toUpperCase() + k.slice(1)} *`}>
                    <input required type="number" min={0} value={p[k]} onChange={setPf(k)} className={input} />
                  </Field>
                ))}
              </div>
            )}
            {has.customNotes && p.packageType === "Custom" && (
              <div className="sm:col-span-2">
                <Field label="Custom deal notes *">
                  <textarea required rows={3} value={p.customDealNotes} onChange={setPf("customDealNotes")} className={input} />
                </Field>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Batch</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="# of Ads *" hint={defaultAds ? `Defaults to ${defaultAds}` : undefined}>
            <input type="number" min={1} placeholder={defaultAds} value={b.numAds} onChange={(e) => setB({ ...b, numAds: e.target.value })} className={input} />
          </Field>
          <Field label="Due date">
            <input type="date" value={b.dueDate} onChange={(e) => setB({ ...b, dueDate: e.target.value })} className={input} />
          </Field>
          {has.creatorReqs && (
            <div className="sm:col-span-2">
              <Field label="Creator requirements" hint="Gender, age, look">
                <input value={b.creatorRequirements} onChange={(e) => setB({ ...b, creatorRequirements: e.target.value })} className={input} />
              </Field>
            </div>
          )}
          {has.productNeeded && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={b.productNeeded} onChange={(e) => setB({ ...b, productNeeded: e.target.checked })} />
              Product needs to be shipped to the creator
            </label>
          )}
          <div className="sm:col-span-2">
            <Field label="What the client said" hint="Saved to the batch's Notes. The copywriter uses this and Learnings for the brief.">
              <textarea rows={5} value={b.clientSaid} onChange={(e) => setB({ ...b, clientSaid: e.target.value })} className={input} />
            </Field>
          </div>
        </div>
      </Card>

      {err && (
        <ul className="rounded-xl bg-red-50 px-4 py-3 text-sm text-bad">
          {err.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <button disabled={pending} className="w-full rounded-xl bg-brick px-4 py-3 font-semibold text-cream hover:bg-brick-dk disabled:opacity-60">
        {pending ? "Creating…" : "Create batch"}
      </button>
    </form>
  );
}
