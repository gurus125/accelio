"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";
import { NAV_ITEMS, SETTINGS_ITEM, TEAM_ITEM, BILLING_ITEM, simpleStaffItems } from "./nav-items";
import type { BusinessMemberRole } from "@/types/database";

interface MobileNavProps {
  /** Phase 15 — hides owner-only items (e.g. Automations, Settings) for staff. */
  role?: BusinessMemberRole;
  /** Staff with the simple menu on: Bill, Customers, Day report, Help as four big tabs, no "More". */
  simpleMenu?: boolean;
}

/**
 * Phase 20 UX audit finding: the bottom nav only ever showed its first 4-5
 * items, with no way to reach the rest — on a phone there was previously no
 * path at all to Campaigns, Automations, Activity, Analytics, Team, or
 * Billing short of typing the URL. Fixed by keeping the same first 4
 * primary tabs and adding a "More" tab that opens a simple menu with
 * everything else, filtered by role the same way the desktop sidebar
 * already does.
 */
export function MobileNav({ role, simpleMenu = false }: MobileNavProps) {
  const pathname = usePathname();
  const isOwner = role !== "staff";
  const [moreOpen, setMoreOpen] = React.useState(false);

  // The "More" sheet closes when a page opens, on Escape, and doesn't let the page scroll behind it.
  React.useEffect(() => setMoreOpen(false), [pathname]);
  React.useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [moreOpen]);

  const base = simpleMenu ? simpleStaffItems() : NAV_ITEMS.filter((item) => !("ownerOnly" in item && item.ownerOnly) || isOwner);
  const primaryTabs = simpleMenu ? base : base.slice(0, 4);
  const overflowNavItems = simpleMenu ? [] : base.slice(4);

  const overflowItems = simpleMenu
    ? []
    : [...overflowNavItems, ...(role ? [TEAM_ITEM] : []), ...(isOwner ? [BILLING_ITEM, SETTINGS_ITEM] : [])];
  const overflowHasActiveItem = overflowItems.some((item) => pathname.startsWith(item.href));

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-white/95 backdrop-blur md:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {primaryTabs.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-tour={`nav-${item.href.slice(1)}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500",
                active ? "text-brand-600" : "text-muted-foreground"
              )}
            >
              <Icon className={cn("h-5 w-5 transition-transform duration-200", active && "scale-110")} />
              {item.label}
            </Link>
          );
        })}
        {!simpleMenu && (
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          data-tour="nav-more"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className={cn(
            "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium transition-colors duration-150 active:scale-95",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500",
            moreOpen || overflowHasActiveItem ? "text-brand-600" : "text-muted-foreground"
          )}
        >
          {moreOpen ? <X className="h-5 w-5" /> : <MoreHorizontal className={cn("h-5 w-5 transition-transform duration-200", overflowHasActiveItem && "scale-110")} />}
          {moreOpen ? "Close" : "More"}
        </button>
        )}
      </nav>

      {moreOpen && (
        <>
          {/* Dims the page but not the bottom bar, so More/Close and the tabs stay tappable. */}
          <div
            className="fixed inset-x-0 top-0 z-[41] bg-slate-900/40 animate-fade-in md:hidden"
            style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom, 0px))" }}
            onClick={() => setMoreOpen(false)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            className="fixed inset-x-0 z-[42] max-h-[70vh] overflow-y-auto rounded-t-2xl border-t border-border bg-white p-4 shadow-2xl md:hidden"
            style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom, 0px))" }}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-base font-semibold">More</p>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {overflowItems.map((item) => {
                const active = pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center text-xs font-medium transition-all duration-150 active:scale-95",
                      active ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>
                      <T>{item.label}</T>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
