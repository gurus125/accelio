/**
 * Who may do what in Accelio's admin panel. Pure: tested in
 * scripts/admin-tests.ts.
 *
 *  - owner:   everything, including adding admins and the platform switches.
 *  - support: look at everything, and help salons: change a plan, extend
 *             the free month, give free messages, suspend, add notes,
 *             block a login.
 *  - viewer:  look only.
 */

export const ADMIN_ROLES = ["owner", "support", "viewer"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AdminAction =
  | "view"
  | "salon.note"
  | "salon.plan"
  | "salon.free_month"
  | "salon.credit"
  | "salon.suspend"
  | "salon.refresh"
  | "salon.automations"
  | "user.ban"
  | "platform.announcement"
  | "platform.whatsapp_pause"
  | "admins.manage";

const RANK: Record<AdminRole, number> = { viewer: 0, support: 1, owner: 2 };
const NEEDS: Record<AdminAction, AdminRole> = {
  view: "viewer",
  "salon.note": "support",
  "salon.plan": "support",
  "salon.free_month": "support",
  "salon.credit": "support",
  "salon.suspend": "support",
  "salon.refresh": "support",
  "salon.automations": "support",
  "user.ban": "support",
  "platform.announcement": "owner",
  "platform.whatsapp_pause": "owner",
  "admins.manage": "owner",
};

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function can(role: AdminRole | null | undefined, action: AdminAction): boolean {
  if (!role) return false;
  return RANK[role] >= RANK[NEEDS[action]];
}

/** PLATFORM_ADMIN_EMAILS: comma- or space-separated emails that are always owners (to let the first admin in). */
export function bootstrapEmails(raw: string | undefined | null): string[] {
  return (raw ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
}

/** The role for a signed-in user: a bootstrap email is an owner; else whatever the admin table says; else none. */
export function resolveAdminRole(email: string | null | undefined, tableRole: string | null | undefined, bootstrap: string[]): AdminRole | null {
  const e = (email ?? "").trim().toLowerCase();
  if (e && bootstrap.includes(e)) return "owner";
  return isAdminRole(tableRole) ? tableRole : null;
}

export const ROLE_LABELS: Record<AdminRole, string> = { owner: "Owner", support: "Support", viewer: "Viewer" };

/* ------------------------------ Input checks ------------------------------ */

export const MAX_CREDIT_MESSAGES = 5000;
export const MAX_COMP_DAYS = 366;
export const MAX_FREE_MONTH_EXTENSION_DAYS = 60;

export function parseWholeNumber(raw: FormDataEntryValue | null, min: number, max: number): number | null {
  const n = Number(String(raw ?? "").trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function cleanText(raw: FormDataEntryValue | null, max: number): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}
