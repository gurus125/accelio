/**
 * Who sees what. One list drives both the menu (grouped into departments)
 * and the page guard, so a page hidden from the menu is also closed when
 * typed in. Pure (no Supabase / React imports).
 *
 *  - owner: everything.
 *  - manager: the counter and "bring them back" (customers, due customers,
 *    offers, feedback, leads), plus a read-only team page. Not the money
 *    side (insights, money back, monthly report, money leaks), automations,
 *    settings or the plan.
 *  - staff (counter staff / stylists): the counter only: bill, today's
 *    report, adding a visit, help. No customer list, no other reports.
 */

export type AppRole = "owner" | "manager" | "staff";

export type MenuSection = "counter" | "comeback" | "money" | "setup";

export const SECTION_LABELS: Record<MenuSection, string> = {
  counter: "Counter",
  comeback: "Bring them back",
  money: "Money & insights",
  setup: "Setup",
};

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: "Owner",
  manager: "Manager",
  staff: "Counter staff",
};

const ALL: AppRole[] = ["owner", "manager", "staff"];
const OWNER_MANAGER: AppRole[] = ["owner", "manager"];
const OWNER: AppRole[] = ["owner"];

export interface MenuEntry {
  href: string;
  label: string;
  section: MenuSection;
  roles: AppRole[];
  /** Shown only when the salon uses it (e.g. Leads: only with leads). */
  onlyWhen?: "has_leads";
}

/** The menu, in order. Labels are in the UI dictionary (Hindi / Bengali). */
export const MENU: MenuEntry[] = [
  { href: "/dashboard", label: "Home", section: "counter", roles: OWNER_MANAGER },
  { href: "/counter", label: "Bill", section: "counter", roles: ALL },
  { href: "/reports/day", label: "Day report", section: "counter", roles: ALL },
  { href: "/customers", label: "Customers", section: "counter", roles: OWNER_MANAGER },
  { href: "/invoices", label: "Invoices", section: "counter", roles: OWNER_MANAGER },

  { href: "/offers", label: "Smart offers", section: "comeback", roles: OWNER_MANAGER },
  { href: "/opportunities", label: "Due customers", section: "comeback", roles: OWNER_MANAGER },
  { href: "/campaigns", label: "Campaigns", section: "comeback", roles: OWNER_MANAGER },
  { href: "/fill-slow-day", label: "Fill my slow day", section: "comeback", roles: OWNER },
  { href: "/automations", label: "Automations", section: "comeback", roles: OWNER },
  { href: "/reports/feedback", label: "Feedback", section: "comeback", roles: OWNER_MANAGER },
  { href: "/leads", label: "Leads", section: "comeback", roles: OWNER_MANAGER, onlyWhen: "has_leads" },

  { href: "/insights", label: "Insights", section: "money", roles: OWNER },
  { href: "/reports/money-back", label: "Money back", section: "money", roles: OWNER },
  { href: "/reports/month", label: "Monthly report", section: "money", roles: OWNER },

  { href: "/team", label: "Team", section: "setup", roles: OWNER_MANAGER },
  { href: "/billing", label: "Plan & payments", section: "setup", roles: OWNER },
  { href: "/settings", label: "Settings", section: "setup", roles: OWNER },
  { href: "/help", label: "Help", section: "setup", roles: ALL },
];

/**
 * Pages that aren't in the menu but still have an owner. Longest prefix
 * wins; a page in neither list is open to every member. A prefix ending in
 * "/*" matches the pages under it but not the page itself.
 */
const EXTRA_PAGES: { prefix: string; roles: AppRole[] }[] = [
  { prefix: "/analytics", roles: OWNER },
  { prefix: "/activity", roles: OWNER },
  { prefix: "/reports/gst", roles: OWNER },
  { prefix: "/insights/data-check", roles: OWNER },
  { prefix: "/visits", roles: ALL },
  // One invoice: the counter links to it after a bill so staff can print or
  // share it. The list of all invoices stays with the owner and manager.
  { prefix: "/invoices/*", roles: ALL },
];

const RULES: { prefix: string; roles: AppRole[] }[] = [...MENU.map((m) => ({ prefix: m.href, roles: m.roles })), ...EXTRA_PAGES].sort(
  (a, b) => b.prefix.length - a.prefix.length
);

export function isAppRole(value: unknown): value is AppRole {
  return value === "owner" || value === "manager" || value === "staff";
}

/** Whether `role` may open `path` (a pathname, query ignored). */
export function canOpen(role: AppRole, path: string): boolean {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  const rule = RULES.find((r) =>
    r.prefix.endsWith("/*") ? p.startsWith(r.prefix.slice(0, -1)) && p.length > r.prefix.length - 1 : p === r.prefix || p.startsWith(`${r.prefix}/`)
  );
  return rule ? rule.roles.includes(role) : true;
}

/** Where each role lands after sign-in, and when a page isn't theirs. */
export function homeFor(role: AppRole): string {
  return role === "staff" ? "/counter" : "/dashboard";
}

export interface MenuContext {
  role: AppRole;
  hasLeads?: boolean;
}

/** The menu for this person, grouped by section in order. */
export function menuFor(ctx: MenuContext): { section: MenuSection; label: string; items: MenuEntry[] }[] {
  const visible = MENU.filter((m) => m.roles.includes(ctx.role) && (m.onlyWhen !== "has_leads" || ctx.hasLeads));
  const order: MenuSection[] = ["counter", "comeback", "money", "setup"];
  return order
    .map((section) => ({ section, label: SECTION_LABELS[section], items: visible.filter((m) => m.section === section) }))
    .filter((g) => g.items.length > 0);
}

/** The phone's bottom tabs (the rest goes under "More"). */
export function phoneTabs(role: AppRole): string[] {
  if (role === "staff") return ["/counter", "/reports/day", "/help"];
  if (role === "manager") return ["/dashboard", "/counter", "/customers", "/opportunities"];
  return ["/dashboard", "/counter", "/customers", "/insights"];
}

/** Staff don't see each other's sales on the day report. */
export function seesStaffSales(role: AppRole): boolean {
  return role !== "staff";
}
