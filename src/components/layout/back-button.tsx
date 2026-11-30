"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, simpleStaffItems } from "./nav-items";

/** The bottom-bar tabs on a phone: these pages are "home" level, no back arrow. */
const TAB_HREFS = new Set<string>([...NAV_ITEMS.slice(0, 4).map((i) => i.href), ...simpleStaffItems().map((i) => i.href)]);
/** List pages a detail page goes back to (e.g. /customers/123 → /customers). */
const LIST_PAGES = new Set(["/customers", "/invoices", "/campaigns", "/leads", "/opportunities", "/insights", "/help", "/settings", "/automations", "/team", "/billing"]);

export function backTarget(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length > 1) {
    const list = `/${parts[0]}`;
    if (LIST_PAGES.has(list)) return list;
  }
  return "/dashboard";
}

/**
 * Back arrow at the top of every page that isn't a main tab (always for
 * detail pages like /customers/123; on phones also for pages opened from
 * "More"). Goes back in history when the previous page was ours, otherwise
 * to the list page or Home. Main tabs show the logo instead (phones only).
 */
export function BackButton() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const depth = pathname.split("/").filter(Boolean).length;
  const isTab = TAB_HREFS.has(pathname);
  const showAlways = depth > 1;
  const showOnPhone = !isTab;

  if (!showAlways && !showOnPhone) {
    return (
      <span className="flex h-11 w-9 shrink-0 items-center md:hidden" aria-hidden>
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-white">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
      </span>
    );
  }

  const goBack = () => {
    const sameSite = typeof document !== "undefined" && document.referrer.startsWith(window.location.origin);
    if (sameSite && window.history.length > 1) router.back();
    else router.push(backTarget(pathname));
  };

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Back"
      className={cn(
        "-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted active:bg-muted print:hidden",
        !showAlways && "md:hidden"
      )}
    >
      <ChevronLeft className="h-6 w-6" />
    </button>
  );
}
