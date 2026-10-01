"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FlagPill, StatusBadge } from "@/components/ui";
import { ago } from "@/lib/format";

export type ClientRow = {
  id: string;
  name: string;
  status: string | null;
  owner: string | null;
  active: number;
  lastActivity: string | null;
  flag: { label: string; owner: string; rank: number } | null;
  flagCount: number;
};

const select = "rounded-xl border border-line bg-card px-3 py-2 text-sm";

export function ClientsTable({ rows }: { rows: ClientRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("Active");
  const [owner, setOwner] = useState("");
  const [sort, setSort] = useState<"activity" | "name" | "urgent">("activity");

  const owners = useMemo(() => [...new Set(rows.map((r) => r.owner).filter((x): x is string => !!x))].sort(), [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (!needle || r.name.toLowerCase().includes(needle)) &&
        (!status || (status === "none" ? !r.status : r.status === status)) &&
        (!owner || (owner === "none" ? !r.owner : r.owner === owner)),
    );
    out.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "urgent") return (a.flag?.rank ?? 99) - (b.flag?.rank ?? 99) || b.flagCount - a.flagCount;
      return (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "");
    });
    return out;
  }, [rows, q, status, owner, sort]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" className={`${select} min-w-0 flex-1 sm:max-w-xs`} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={select} aria-label="Status">
          <option value="">All statuses</option>
          <option>Active</option>
          <option>Paused</option>
          <option>Offboarded</option>
          <option value="none">No status</option>
        </select>
        <select value={owner} onChange={(e) => setOwner(e.target.value)} className={select} aria-label="Owner">
          <option value="">All owners</option>
          {owners.map((o) => (
            <option key={o}>{o}</option>
          ))}
          <option value="none">No owner</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={select} aria-label="Sort">
          <option value="activity">Last activity</option>
          <option value="urgent">Most urgent</option>
          <option value="name">Name</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <div className="hidden grid-cols-[1fr_110px_120px_90px_1fr_90px] gap-4 border-b border-line px-5 py-3 text-xs font-semibold uppercase tracking-wide text-muted md:grid">
          <span>Client</span>
          <span>Status</span>
          <span>Owner</span>
          <span>Active</span>
          <span>Most urgent</span>
          <span className="text-right">Activity</span>
        </div>
        {shown.map((r) => (
          <Link
            key={r.id}
            href={`/clients/${r.id}`}
            className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-line px-5 py-4 last:border-0 hover:bg-cream/60 md:grid-cols-[1fr_110px_120px_90px_1fr_90px] md:items-center"
          >
            <span className="font-semibold">{r.name}</span>
            <span className="justify-self-end md:justify-self-start">
              <StatusBadge status={r.status} />
            </span>
            <span className="text-sm text-muted">{r.owner ?? "No owner"}</span>
            <span className="justify-self-end text-sm md:justify-self-start">
              {r.active} <span className="text-muted md:hidden">active</span>
            </span>
            <span className="col-span-2 md:col-span-1">
              {r.flag ? (
                <span className="flex items-center gap-2">
                  <FlagPill {...r.flag} />
                  {r.flagCount > 1 && <span className="text-xs text-muted">+{r.flagCount - 1}</span>}
                </span>
              ) : (
                <span className="text-sm text-muted">—</span>
              )}
            </span>
            <span className="hidden text-right text-sm text-muted md:block">{ago(r.lastActivity)} ago</span>
          </Link>
        ))}
        {!shown.length && <p className="px-5 py-10 text-center text-sm text-muted">No clients match.</p>}
      </div>
    </div>
  );
}
