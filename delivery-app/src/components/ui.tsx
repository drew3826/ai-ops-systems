import type { ReactNode } from "react";
import type { Rag } from "@/lib/rules/batch";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(42,31,28,0.04)] ${className}`}>{children}</div>;
}

const STAGE_COLORS: Record<string, string> = {
  Queued: "bg-stone-100 text-stone-700",
  Scripting: "bg-sky-50 text-sky-800",
  "Scripts With Client": "bg-amber-50 text-amber-800",
  "Ready To Film": "bg-teal-50 text-teal-800",
  Filming: "bg-violet-50 text-violet-800",
  "Raw With Client": "bg-amber-50 text-amber-800",
  Editing: "bg-cyan-50 text-cyan-800",
  Delivered: "bg-orange-50 text-orange-800",
  Approved: "bg-emerald-50 text-emerald-800",
  Live: "bg-emerald-100 text-emerald-900",
};

export function StageBadge({ stage }: { stage: string | null }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STAGE_COLORS[stage ?? ""] ?? "bg-stone-100 text-stone-500"}`}>
      {stage ?? "No stage"}
    </span>
  );
}

export function StatusBadge({ status }: { status: string | null }) {
  const cls =
    status === "Active" ? "bg-emerald-50 text-emerald-800" : status === "Paused" ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{status ?? "No status"}</span>;
}

const RAG: Record<Rag, string> = { green: "bg-ok", amber: "bg-warn", red: "bg-bad", grey: "bg-stone-300" };
export function RagDot({ rag, title }: { rag: Rag; title?: string }) {
  return <span title={title} className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${RAG[rag]}`} />;
}

export function LinkChip({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href)
    return <span className="inline-flex items-center rounded-lg border border-dashed border-line px-2.5 py-1 text-xs text-muted">{children}: none</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-line bg-cream/60 px-2.5 py-1 text-xs font-medium text-brick hover:border-brick">
      {children} ↗
    </a>
  );
}

export function Section({ title, children, open = false, count }: { title: string; children: ReactNode; open?: boolean; count?: number }) {
  return (
    <details open={open} className="group rounded-2xl border border-line bg-card">
      <summary className="flex items-center gap-2 px-5 py-4 text-sm font-semibold">
        <span className="chev text-muted transition-transform">›</span>
        {title}
        {count != null && <span className="ml-1 rounded-full bg-cream px-2 text-xs text-muted">{count}</span>}
      </summary>
      <div className="border-t border-line px-5 py-4 text-sm">{children}</div>
    </details>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export function FlagPill({ label, owner, rank }: { label: string; owner?: string; rank?: number }) {
  const cls = rank === 0 ? "bg-bad text-white" : rank != null && rank <= 2 ? "bg-red-50 text-bad" : "bg-amber-50 text-amber-800";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
      {owner && <span className="font-normal opacity-75">· {owner}</span>}
    </span>
  );
}
