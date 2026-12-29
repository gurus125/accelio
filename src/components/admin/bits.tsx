import Link from "next/link";
import { cn, formatINR } from "@/lib/utils";

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "good" | "bad" | "warn" }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-soft">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "good" && "text-success-600", tone === "bad" && "text-danger-600", tone === "warn" && "text-warning-600")}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Panel({ title, children, actions, className }: { title: string; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-border bg-white p-4 shadow-soft sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Pill({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "good" | "bad" | "warn" | "brand" }) {
  const tones = {
    muted: "bg-muted text-muted-foreground",
    good: "bg-success-50 text-success-600",
    bad: "bg-danger-50 text-danger-600",
    warn: "bg-warning-50 text-warning-600",
    brand: "bg-brand-50 text-brand-700",
  } as const;
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

/** Bars for a 30-day series. */
export function MiniBars({ points, value }: { points: { day: string }[]; value: (p: never) => number }) {
  const values = points.map((p) => value(p as never));
  const max = Math.max(1, ...values);
  if (!points.length) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <div className="flex h-24 items-end gap-0.5" role="img" aria-label="Last 30 days">
      {points.map((p, i) => (
        <span key={p.day} title={`${p.day}: ${values[i]}`} className="flex-1 rounded-t bg-brand-500/80" style={{ height: `${Math.max(3, (values[i] / max) * 100)}%` }} />
      ))}
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "28 Dec 2026, 3:04 pm" in India time; "—" for nothing. */
export function when(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  const date = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (!withTime) return date;
  const h = d.getUTCHours();
  return `${date}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

export const rupees = (n: number | string | null | undefined) => formatINR(Number(n ?? 0));

export function SalonLink({ id, name }: { id: string | null; name: string | null | undefined }) {
  if (!id) return <span>{name ?? "—"}</span>;
  return (
    <Link prefetch={false} href={`/admin/salons/${id}`} className="font-medium text-brand-700 hover:underline">
      {name ?? id.slice(0, 8)}
    </Link>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            {head.map((h) => (
              <th key={h} className="px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">{children}</tbody>
      </table>
      {empty && <p className="py-4 text-center text-sm text-muted-foreground">Nothing here.</p>}
    </div>
  );
}

export const td = "px-2 py-2 align-top";

export function MigrationNotice({ error }: { error: string }) {
  return (
    <div className="rounded-2xl border border-warning-600/30 bg-warning-50 p-5 text-sm text-warning-600">
      <p className="font-semibold">The admin panel needs migration 0049.</p>
      <p className="mt-1">Apply supabase/migrations/0049_platform_admin.sql in the Supabase SQL editor, then reload. ({error})</p>
    </div>
  );
}
