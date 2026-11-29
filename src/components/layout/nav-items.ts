import { IndianRupee, CalendarCheck, Sparkles, Receipt, Home, Target, Users, Megaphone, Activity, BarChart3, Settings, Globe, Zap, UserCog, CreditCard } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", hi: "होम", icon: Home },
  // Milestone 3 — the billing counter is the core daily screen.
  { href: "/counter", label: "Bill", hi: "बिल", icon: Receipt },
  // Accelio Intelligence — owner-only: who to remind, who is slipping.
  { href: "/insights", label: "Insights", hi: "समझ", icon: Sparkles, ownerOnly: true },
  { href: "/opportunities", label: "Opportunities", hi: "मौके", icon: Target },
  { href: "/customers", label: "Customers", hi: "ग्राहक", icon: Users },
  { href: "/leads", label: "Leads", hi: "लीड", icon: Globe },
  { href: "/campaigns", label: "Campaigns", hi: "ऑफ़र", icon: Megaphone },
  // Owner-only — filtered out for staff in Sidebar/MobileNav below.
  { href: "/automations", label: "Automations", hi: "ऑटोमेशन", icon: Zap, ownerOnly: true },
  { href: "/activity", label: "Activity", hi: "गतिविधि", icon: Activity },
  { href: "/reports/day", label: "Day report", hi: "हिसाब", icon: CalendarCheck },
  // Milestone 6 — owner-only proof of ₹ recovered.
  { href: "/reports/money-back", label: "Money back", hi: "वापसी", icon: IndianRupee, ownerOnly: true },
  { href: "/analytics", label: "Analytics", hi: "आंकड़े", icon: BarChart3 },
] as const;

export const SETTINGS_ITEM = { href: "/settings", label: "Settings", hi: "सेटिंग", icon: Settings, ownerOnly: true } as const;

/** Phase 15 — Team management, owner-only. Shown as its own sidebar entry
 * (not folded into Settings) since staff can still see a read-only version
 * of it ("You / Staff"), unlike Settings which is fully hidden from them. */
export const TEAM_ITEM = { href: "/team", label: "Team", hi: "टीम", icon: UserCog } as const;

/** Phase 16 — Billing, owner-only management (staff who navigate here
 * directly see a friendly "your business owner manages this" page instead
 * of a crash or a silent redirect — see `/billing`'s page component). Kept
 * out of the owner-only-filtered `NAV_ITEMS` array and placed next to
 * `SETTINGS_ITEM` in the sidebar instead, matching how rarely-touched,
 * owner-only administrative pages are already grouped there. */
export const BILLING_ITEM = { href: "/billing", label: "Billing", hi: "प्लान", icon: CreditCard, ownerOnly: true } as const;
