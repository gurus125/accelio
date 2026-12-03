/**
 * Family on one number (migration 0045): several people share one phone.
 * The number's owner is the "main" customer; family members point to them
 * and always share their phone and WhatsApp consent. Pure.
 */

export interface FamilyPerson {
  id: string;
  name: string;
  family_of?: string | null;
}

/** Tidies a typed name ("  tia   sen " → "Tia Sen"); null if empty. */
export function cleanMemberName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, " ");
  if (!name) return null;
  if (name.length > 80) return name.slice(0, 80);
  return name
    .split(" ")
    .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Everyone else on the same number, main customer first. */
export function familyOf(customer: FamilyPerson, sameNumber: FamilyPerson[]): (FamilyPerson & { isMain: boolean })[] {
  return sameNumber
    .filter((p) => p.id !== customer.id)
    .map((p) => ({ ...p, isMain: !p.family_of }))
    .sort((a, b) => (a.isMain === b.isMain ? a.name.localeCompare(b.name) : a.isMain ? -1 : 1));
}

/** Whether a name is already used in this family (case-insensitive). */
export function nameTakenInFamily(name: string, family: FamilyPerson[]): boolean {
  const n = name.trim().toLowerCase();
  return family.some((p) => p.name.trim().toLowerCase() === n);
}

/**
 * Reminders: at most one message per phone a day, best first. Family
 * members share a phone, so two of them due the same day would otherwise
 * mean two messages to one person.
 */
export function onePerPhone<T extends { phone: string; gain: number }>(picks: T[], phoneKey: (phone: string) => string | null): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of [...picks].sort((a, b) => b.gain - a.gain)) {
    const key = phoneKey(p.phone) ?? p.phone;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}
