"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { STAGES } from "@/lib/airtable/schema";

export function StageSelect({ batchId, stage }: { batchId: string; stage: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(stage ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function change(next: string) {
    const prev = value;
    setValue(next);
    setErr(null);
    start(async () => {
      const res = await fetch(`/api/batches/${batchId}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: next }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: "Something went wrong" }));
      if (!json.ok) {
        setValue(prev);
        setErr(json.error);
      }
      router.refresh();
    });
  }

  return (
    <div>
      <label className="flex items-center gap-3 rounded-xl bg-cream/70 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Stage</span>
        <select
          value={value}
          disabled={pending}
          onChange={(e) => change(e.target.value)}
          className="flex-1 rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {!value && <option value="">No stage</option>}
          {STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {pending && <span className="text-xs text-muted">Saving…</span>}
      </label>
      {err && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-bad">{err}</p>}
    </div>
  );
}
