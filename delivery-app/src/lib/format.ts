const TZ = "America/Chicago";

export function fmtDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}) {
  if (!iso) return "—";
  // Date-only values ("2026-10-06") are calendar dates: don't shift them by timezone.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ, ...opts });
}

export function fmtDays(days: number) {
  const d = Math.abs(days);
  if (d < 1) return `${Math.round(d * 24)}h`;
  return `${d < 10 ? d.toFixed(1).replace(/\.0$/, "") : Math.round(d)}d`;
}

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "—";
  return fmtDays((now - new Date(iso).getTime()) / 86_400_000);
}

export function money(n: number | null | undefined) {
  if (n == null) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
