import { IndianRupee, CalendarCheck, Sparkles, Receipt, Home, Target, Users, Megaphone, Activity, BarChart3, Settings, Globe, Zap, UserCog, CreditCard, LifeBuoy, FileText, Star } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: Home },
  // Milestone 3 — the billing counter is the core daily screen.
  { href: "/counter", label: "Bill", icon: Receipt },
  // Accelio Intelligence — owner-only: who to remind, who is slipping.
  { href: "/insights", label: "Insights", icon: Sparkles, ownerOnly: true },
  { href: "/opportunities", label: "Opportunities", icon: Target },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/leads", label: "Leads", icon: Globe },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  // Owner-only — filtered out for staff in Sidebar/MobileNav below.
  { href: "/automations", label: "Automations", icon: Zap, ownerOnly: true },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/reports/day", label: "Day report", icon: CalendarCheck },
  // GST invoices (paid plans).
  { href: "/invoices", label: "Invoices", icon: FileText },
  // Milestone 6 — owner-only proof of ₹ recovered.
  { href: "/reports/money-back", label: "Money back", icon: IndianRupee, ownerOnly: true },
  // Ratings after each visit, and Google review links sent.
  { href: "/reports/feedback", label: "Feedback", icon: Star, ownerOnly: true },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/help", label: "Help", icon: LifeBuoy },
] as const;

export const SETTINGS_ITEM = { href: "/settings", label: "Settings", icon: Settings, ownerOnly: true } as const;

/** Phase 15 — Team management, owner-only. Shown as its own sidebar entry
 * (not folded into Settings) since staff can still see a read-only version
 * of it ("You / Staff"), unlike Settings which is fully hidden from them. */
export const TEAM_ITEM = { href: "/team", label: "Team", icon: UserCog } as const;

/** Phase 16 — Billing, owner-only management (staff who navigate here
 * directly see a friendly "your business owner manages this" page instead
 * of a crash or a silent redirect — see `/billing`'s page component). Kept
 * out of the owner-only-filtered `NAV_ITEMS` array and placed next to
 * `SETTINGS_ITEM` in the sidebar instead, matching how rarely-touched,
 * owner-only administrative pages are already grouped there. */
export const BILLING_ITEM = { href: "/billing", label: "Billing", icon: CreditCard, ownerOnly: true } as const;

/** Simple staff menu (Settings -> Screen language): just what the counter needs. */
export const SIMPLE_STAFF_HREFS = ["/counter", "/customers", "/reports/day", "/help"] as const;

export function simpleStaffItems() {
  return SIMPLE_STAFF_HREFS.map((href) => NAV_ITEMS.find((i) => i.href === href)).filter((i): i is (typeof NAV_ITEMS)[number] => Boolean(i));
}
