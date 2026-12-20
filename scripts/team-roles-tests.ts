/**
 * Roles by department (0046): who sees which pages and menu sections.
 * Run with `npm test`.
 */
import fs from "node:fs";
import path from "node:path";
import { canOpen, homeFor, isAppRole, MENU, menuFor, phoneTabs, seesStaffSales, type AppRole } from "@/lib/auth/page-access";
import { UI_TRANSLATIONS } from "@/lib/i18n/ui-labels";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

const ROLES: AppRole[] = ["owner", "manager", "staff"];
const matrix: [string, boolean, boolean, boolean][] = [
  // path, owner, manager, staff
  ["/counter", true, true, true],
  ["/counter?practice=1", true, true, true],
  ["/reports/day", true, true, true],
  ["/visits/new", true, true, true],
  ["/help", true, true, true],
  ["/dashboard", true, true, false],
  ["/customers", true, true, false],
  ["/customers/abc-123", true, true, false],
  ["/customers/import", true, true, false],
  ["/invoices/xyz", true, true, true],
  ["/opportunities", true, true, false],
  ["/campaigns/new", true, true, false],
  ["/offers", true, true, false],
  ["/reports/feedback", true, true, false],
  ["/leads/1", true, true, false],
  ["/team", true, true, false],
  ["/insights", true, false, false],
  ["/insights/data-check", true, false, false],
  ["/reports/money-back", true, false, false],
  ["/reports/month", true, false, false],
  ["/reports/gst", true, false, false],
  ["/analytics", true, false, false],
  ["/activity", true, false, false],
  ["/automations/new", true, false, false],
  ["/fill-slow-day", true, false, false],
  ["/settings", true, false, false],
  ["/settings/qr", true, false, false],
  ["/billing", true, false, false],
];
for (const [p, o, m, s] of matrix) {
  eq(ROLES.map((r) => canOpen(r, p)), [o, m, s], `who can open ${p}`);
}
eq(canOpen("staff", "/reports/dayx"), true, "a prefix only matches whole path parts");
eq(canOpen("staff", "/invoices/abc-123"), true, "staff can open one invoice from the counter");
eq(canOpen("staff", "/invoices"), false, "staff can't open the invoice list");
eq(canOpen("staff", "/invoices/"), false, "a trailing slash is still the invoice list");
eq(canOpen("manager", "/invoices/abc-123"), true, "manager can open one invoice");
eq(canOpen("manager", "/insightsx"), true, "unknown page is open to members");

eq(homeFor("staff"), "/counter", "counter staff land on the counter");
eq(homeFor("manager"), "/dashboard", "manager home");
eq(homeFor("owner"), "/dashboard", "owner home");
eq(isAppRole("manager"), true, "manager is a role");
eq(isAppRole("admin"), false, "unknown role");

// Every menu page a role sees must be one they can open.
for (const r of ROLES) {
  for (const g of menuFor({ role: r, hasLeads: true })) for (const i of g.items) eq(canOpen(r, i.href), true, `${r} can open menu item ${i.href}`);
}

eq(
  menuFor({ role: "owner" }).map((g) => g.label),
  ["Counter", "Bring them back", "Money & insights", "Setup"],
  "owner sees four departments"
);
eq(
  menuFor({ role: "manager" }).map((g) => g.label),
  ["Counter", "Bring them back", "Setup"],
  "manager has no money section"
);
eq(
  menuFor({ role: "staff" }).map((g) => [g.label, g.items.map((i) => i.href)]),
  [
    ["Counter", ["/counter", "/reports/day"]],
    ["Setup", ["/help"]],
  ],
  "counter staff: bill, day report, help"
);
eq(menuFor({ role: "owner" }).some((g) => g.items.some((i) => i.href === "/leads")), false, "leads hidden without leads");
eq(menuFor({ role: "owner", hasLeads: true }).some((g) => g.items.some((i) => i.href === "/leads")), true, "leads shown once there are some");
eq(menuFor({ role: "manager" }).some((g) => g.items.some((i) => ["/settings", "/billing", "/insights", "/automations"].includes(i.href))), false, "manager menu has no owner pages");

for (const r of ROLES) {
  const visible = menuFor({ role: r, hasLeads: true }).flatMap((g) => g.items.map((i) => i.href));
  eq(phoneTabs(r).every((h) => visible.includes(h)), true, `${r}'s phone tabs are in their menu`);
}
eq(phoneTabs("staff"), ["/counter", "/reports/day", "/help"], "staff phone tabs");
eq(seesStaffSales("staff"), false, "staff don't see others' sales");
eq(seesStaffSales("manager"), true, "manager sees staff sales");

// Every menu page has an icon, and every label (and section) has Hindi and Bengali.
const navSource = fs.readFileSync(path.join(process.cwd(), "src/components/layout/nav-items.ts"), "utf8");
for (const m of MENU) {
  eq(navSource.includes(`"${m.href}":`), true, `icon for ${m.href}`);
  eq(Boolean(UI_TRANSLATIONS[m.label]), true, `translation for "${m.label}"`);
}
for (const g of menuFor({ role: "owner" })) eq(Boolean(UI_TRANSLATIONS[g.label]), true, `translation for section "${g.label}"`);

// Each restricted page calls the guard with the path the rules know.
const appDir = path.join(process.cwd(), "src/app/(app)");
const guarded: [string, string][] = [
  ["customers/page.tsx", "/customers"],
  ["customers/[id]/page.tsx", "/customers"],
  ["insights/page.tsx", "/insights"],
  ["analytics/page.tsx", "/analytics"],
  ["campaigns/[id]/page.tsx", "/campaigns"],
  ["dashboard/page.tsx", "/dashboard"],
  ["settings/page.tsx", "/settings"],
  ["offers/page.tsx", "/offers"],
];
for (const [file, p] of guarded) {
  eq(fs.readFileSync(path.join(appDir, file), "utf8").includes(`guardPage("${p}")`), true, `${file} is guarded`);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
