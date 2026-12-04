"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";
import { phoneNav } from "./nav-items";
import type { BusinessMemberRole } from "@/types/database";

interface MobileNavProps {
  /** owner / manager / staff: decides the tabs and the "More" sheet. */
  role?: BusinessMemberRole;
  /** Leads only show once the salon has some. */
  hasLeads?: boolean;
}

/**
 * Phone menu: the person's main pages as bottom tabs (counter staff get
 * three: Bill, Day report, Help, and no "More"), everything else in a
 * "More" sheet grouped by department. Same pages as the desktop menu
 * (src/lib/auth/page-access.ts).
 */
export function MobileNav({ role, hasLeads = false }: MobileNavProps) {
  const pathname = usePathname();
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

  const { tabs: primaryTabs, more } = phoneNav(role, hasLeads);
  const hasMore = more.length > 0;
  const overflowHasActiveItem = more.some((g) => g.items.some((item) => pathname.startsWith(item.href)));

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
              <T>{item.label}</T>
            </Link>
          );
        })}
        {hasMore && (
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
            <div className="space-y-4">
              {more.map((group) => (
                <div key={group.section}>
                  <p className="pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <T>{group.label}</T>
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    {group.items.map((item) => {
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
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
