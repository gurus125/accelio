import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { requireAdmin } from "@/lib/admin/auth";
import { ROLE_LABELS, can } from "@/lib/admin/roles";

export const metadata: Metadata = { title: "Accelio admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/salons", label: "Salons" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/billing", label: "Plans & payments" },
  { href: "/admin/whatsapp", label: "WhatsApp" },
  { href: "/admin/system", label: "System health" },
  { href: "/admin/settings", label: "Platform settings", owner: true },
  { href: "/admin/admins", label: "Admins", owner: true },
  { href: "/admin/audit", label: "Audit log" },
];

/** Accelio's own admin panel. Only platform admins get past requireAdmin(); everyone else sees "not found". */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const nav = NAV.filter((n) => !n.owner || can(admin.role, "admins.manage"));
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <Link prefetch={false} href="/admin" className="flex items-center gap-2">
            <Wordmark className="h-6" />
            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-white">Admin</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-muted-foreground sm:inline">
              {admin.email} · {ROLE_LABELS[admin.role]}
            </span>
            <Link prefetch={false} href="/dashboard" className="font-medium text-brand-700 hover:underline">
              Back to app
            </Link>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2 text-sm" aria-label="Admin">
          {nav.map((n) => (
            <Link key={n.href} prefetch={false} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-1.5 font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
