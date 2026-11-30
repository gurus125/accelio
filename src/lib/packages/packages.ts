/**
 * Packages / prepaid membership: "5 facials for ₹2,500, valid 6 months".
 * Sold and used at the counter; sessions left shown on the customer card;
 * a reminder before they expire. Pure.
 */

export interface PackageItemDef {
  service_id?: string | null;
  service_name: string;
  sessions: number;
}

export interface PackageInput {
  id?: string | null;
  name: string;
  price: number;
  validityDays: number;
  items: PackageItemDef[];
}

/** Why a package can't be saved, or null. */
export function packageProblem(p: PackageInput): string | null {
  if (!p.name.trim()) return "Give the package a name, e.g. \"5 facials\".";
  if (p.name.trim().length > 60) return "Keep the name under 60 letters.";
  if (!Number.isFinite(p.price) || p.price < 0 || p.price > 1_000_000) return "Check the price.";
  if (!Number.isInteger(p.validityDays) || p.validityDays < 1 || p.validityDays > 1095) return "Valid for 1 day to 3 years.";
  const items = p.items.filter((i) => i.service_name.trim());
  if (items.length === 0) return "Add at least one service.";
  if (items.length > 10) return "At most 10 services in a package.";
  if (items.some((i) => !Number.isInteger(i.sessions) || i.sessions < 1 || i.sessions > 100)) return "Sessions must be 1 to 100.";
  const names = items.map((i) => i.service_name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return "Each service only once (add more sessions instead).";
  return null;
}

/** "5 facials" / "3 Haircut + 3 Beard trim" */
export function packageContents(items: PackageItemDef[]): string {
  return items.map((i) => `${i.sessions} × ${i.service_name}`).join(" + ");
}

/** Price per session vs the normal price list, for the owner ("saves ₹500"). */
export function packageSaving(price: number, items: PackageItemDef[], priceOf: (serviceName: string) => number | null): number | null {
  let normal = 0;
  for (const i of items) {
    const p = priceOf(i.service_name);
    if (p == null) return null;
    normal += p * i.sessions;
  }
  const saving = Math.round((normal - price) * 100) / 100;
  return saving > 0 ? saving : null;
}

export const PACKAGE_REMIND_DAYS = 7;

export interface HeldPackage {
  id: string;
  name: string;
  expiresAt: string;
  items: { serviceName: string; remaining: number; total: number }[];
}

export function sessionsLeft(p: HeldPackage): number {
  return p.items.reduce((a, i) => a + i.remaining, 0);
}

/** "2 Facial left" summary for the card. */
export function leftText(p: HeldPackage): string {
  return p.items
    .filter((i) => i.remaining > 0)
    .map((i) => `${i.remaining} ${i.serviceName}`)
    .join(", ");
}

export function daysLeft(expiresAt: string, now: Date = new Date()): number {
  return Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86_400_000);
}

/** The free-text slot of the approved "offer" template, for the expiry reminder. */
export function expiryOfferText(packageName: string, left: number, expiresOn: string): string {
  return `your ${packageName} package still has ${left} session${left === 1 ? "" : "s"} left. Use ${left === 1 ? "it" : "them"} before ${expiresOn}`;
}

/** Has this package's service already been put on this bill as many times as there are sessions? */
export function canUseMore(item: { remaining: number }, alreadyOnBill: number): boolean {
  return item.remaining - alreadyOnBill > 0;
}
