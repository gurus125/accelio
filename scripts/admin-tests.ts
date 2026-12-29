/**
 * Accelio's admin panel: who may do what, how the first admin gets in,
 * and the input limits on actions. Run with `npm test`.
 */
import fs from "fs";
import path from "path";
import { ADMIN_ROLES, MAX_COMP_DAYS, MAX_CREDIT_MESSAGES, bootstrapEmails, can, cleanText, isAdminRole, parseWholeNumber, resolveAdminRole, type AdminAction } from "@/lib/admin/roles";
import { PRIVATE_PATHS } from "@/lib/marketing/site";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
const ok = (c: boolean, label: string) => eq(c, true, label);

/* Roles */
{
  const changes: AdminAction[] = ["salon.note", "salon.plan", "salon.free_month", "salon.credit", "salon.suspend", "salon.refresh", "salon.automations", "user.ban"];
  const ownerOnly: AdminAction[] = ["platform.announcement", "platform.whatsapp_pause", "admins.manage"];
  for (const role of ADMIN_ROLES) ok(can(role, "view"), `${role} can look`);
  for (const a of changes) {
    eq([can("viewer", a), can("support", a), can("owner", a)], [false, true, true], `${a}: support and owner, not viewer`);
  }
  for (const a of ownerOnly) {
    eq([can("viewer", a), can("support", a), can("owner", a)], [false, false, true], `${a}: owner only`);
  }
  eq([can(null, "view"), can(undefined, "view")], [false, false], "no role: nothing, not even looking");
  eq([isAdminRole("owner"), isAdminRole("admin"), isAdminRole(""), isAdminRole(null)], [true, false, false, false], "only the three roles exist");
}

/* Getting the first admin in */
{
  eq(bootstrapEmails(" Founder@Accelio.in, ops@accelio.in;bad-email , "), ["founder@accelio.in", "ops@accelio.in"], "PLATFORM_ADMIN_EMAILS: commas or spaces, lower case, bad entries dropped");
  eq(bootstrapEmails(undefined), [], "not set: nobody");
  const boot = ["founder@accelio.in"];
  eq(resolveAdminRole("FOUNDER@accelio.in", null, boot), "owner", "a bootstrap email is an owner, whatever its case");
  eq(resolveAdminRole("founder@accelio.in", "viewer", boot), "owner", "and stays owner even if the table says less");
  eq(resolveAdminRole("help@accelio.in", "support", boot), "support", "others: what the admin table says");
  eq(resolveAdminRole("salon@owner.in", null, boot), null, "a salon owner is not an admin");
  eq(resolveAdminRole("x@y.in", "superuser", boot), null, "an unknown role in the table counts for nothing");
  eq(resolveAdminRole("", null, [""]), null, "no email: never an admin");
}

/* Input limits */
{
  eq([parseWholeNumber("30", 1, MAX_COMP_DAYS), parseWholeNumber("0", 1, 10), parseWholeNumber("400", 1, MAX_COMP_DAYS), parseWholeNumber("2.5", 1, 10), parseWholeNumber("abc", 1, 10), parseWholeNumber(null, 1, 10)], [30, null, null, null, null, null], "whole numbers in range only");
  eq(parseWholeNumber(String(MAX_CREDIT_MESSAGES + 1), 1, MAX_CREDIT_MESSAGES), null, `no more than ${MAX_CREDIT_MESSAGES} free messages at once`);
  eq(cleanText("  pilot \n  salon   ", 100), "pilot salon", "reasons are tidied");
  eq(cleanText("x".repeat(500), 300).length, 300, "and cut to length");
}

/* The panel is private */
{
  ok(PRIVATE_PATHS.includes("/admin"), "search engines are told to stay out of /admin");
  const mw = fs.readFileSync(path.join(process.cwd(), "src/lib/supabase/middleware.ts"), "utf8");
  ok(!/"\/admin/.test(mw.match(/PUBLIC_EXACT[\s\S]*?PUBLIC_PREFIXES[^\n]*/)?.[0] ?? ""), "/admin is not a public page: signing in is required");
  const layout = fs.readFileSync(path.join(process.cwd(), "src/app/admin/layout.tsx"), "utf8");
  ok(layout.includes("await requireAdmin()"), "every admin page goes through the admin check (in the layout)");
  const pages = ["page.tsx", "salons/page.tsx", "salons/[id]/page.tsx", "users/page.tsx", "billing/page.tsx", "whatsapp/page.tsx", "system/page.tsx", "settings/page.tsx", "admins/page.tsx", "audit/page.tsx"];
  for (const p of pages) ok(fs.existsSync(path.join(process.cwd(), "src/app/admin", p)), `admin page ${p} exists`);
  for (const p of pages.filter((x) => x !== "page.tsx" && x !== "salons/page.tsx")) {
    ok(fs.readFileSync(path.join(process.cwd(), "src/app/admin", p), "utf8").includes("requireAdmin("), `${p} checks the admin itself too`);
  }
  const actions = fs.readFileSync(path.join(process.cwd(), "src/lib/admin/actions.ts"), "utf8");
  const exported = Array.from(actions.matchAll(/export async function (\w+)/g)).map((m) => m[1]);
  ok(exported.length >= 11, `${exported.length} admin actions`);
  for (const name of exported) {
    const body = actions.slice(actions.indexOf(`export async function ${name}`)).split(/\nexport async function /)[0];
    ok(body.includes("await adminFor("), `${name} checks the admin's role first`);
    ok(body.includes("logAdminAction("), `${name} writes to the audit log`);
  }
  const csv = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/salons-csv/route.ts"), "utf8");
  ok(csv.includes("getPlatformAdmin()") && csv.includes("404"), "the salon download is for admins only");
  const mig = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/0049_platform_admin.sql"), "utf8");
  for (const t of ["platform_admins", "admin_audit_log", "admin_notes", "platform_settings"]) ok(mig.includes(`alter table public.${t} enable row level security;`), `${t}: row level security on, so no salon can read it`);
  for (const f of ["admin_platform_overview", "admin_salon_list", "admin_salon_stats", "whatsapp_send_allowed"]) ok(new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon, authenticated;`).test(mig), `${f} can't be called by salons or visitors`);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
