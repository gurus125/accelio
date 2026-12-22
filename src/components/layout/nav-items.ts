import {
  WandSparkles,
  IndianRupee,
  CalendarCheck,
  Sparkles,
  Receipt,
  Home,
  Target,
  Users,
  Megaphone,
  Settings,
  Globe,
  Zap,
  UserCog,
  CreditCard,
  LifeBuoy,
  FileText,
  Star,
  CalendarRange,
  FileBarChart,
  type LucideIcon,
} from "lucide-react";
import { menuFor, phoneTabs, type AppRole, type MenuEntry, type MenuSection } from "@/lib/auth/page-access";

/** One icon per menu page (the pages and who sees them: src/lib/auth/page-access.ts). */
export const MENU_ICONS: Record<string, LucideIcon> = {
  "/dashboard": Home,
  "/counter": Receipt,
  "/reports/day": CalendarCheck,
  "/customers": Users,
  "/invoices": FileText,
  "/opportunities": Target,
  "/offers": WandSparkles,
  "/campaigns": Megaphone,
  "/fill-slow-day": CalendarRange,
  "/automations": Zap,
  "/reports/feedback": Star,
  "/leads": Globe,
  "/insights": Sparkles,
  "/reports/money-back": IndianRupee,
  "/reports/month": FileBarChart,
  "/team": UserCog,
  "/billing": CreditCard,
  "/settings": Settings,
  "/help": LifeBuoy,
};

export interface NavItem extends MenuEntry {
  icon: LucideIcon;
}

export interface NavGroup {
  section: MenuSection;
  label: string;
  items: NavItem[];
}

const withIcon = (m: MenuEntry): NavItem => ({ ...m, icon: MENU_ICONS[m.href] ?? Home });

/** The grouped menu for this person. Before the role is known (no Supabase yet), the owner's menu. */
export function navGroups(role: AppRole | undefined, hasLeads = false): NavGroup[] {
  return menuFor({ role: role ?? "owner", hasLeads }).map((g) => ({ ...g, items: g.items.map(withIcon) }));
}

/** Phone bottom tabs (in order) and the rest for the "More" sheet. */
export function phoneNav(role: AppRole | undefined, hasLeads = false): { tabs: NavItem[]; more: NavGroup[] } {
  const groups = navGroups(role, hasLeads);
  const all = groups.flatMap((g) => g.items);
  const tabHrefs = phoneTabs(role ?? "owner");
  const tabs = tabHrefs.map((h) => all.find((i) => i.href === h)).filter((i): i is NavItem => Boolean(i));
  const more = groups.map((g) => ({ ...g, items: g.items.filter((i) => !tabHrefs.includes(i.href)) })).filter((g) => g.items.length > 0);
  return { tabs, more };
}

/** Every page that is a bottom tab for some role (no back arrow on those). */
export const ALL_TAB_HREFS: string[] = Array.from(new Set([...phoneTabs("owner"), ...phoneTabs("manager"), ...phoneTabs("staff")]));
