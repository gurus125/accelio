/**
 * Data check: finds messy history that would mislead the engine, so the
 * owner can fix it once. Pure (no Supabase).
 *
 *  - the same bill entered twice (same customer, service and amount within minutes)
 *  - an import that put one date on most visits (often "today" instead of the real date)
 *  - the same service under different names ("hair cut", "Haircut", "hair-cut")
 *  - service names Accelio doesn't recognise (it then can't guess their cycle)
 *  - customers whose history is too thin to trust
 */

import { businessDateKeyFast as businessDateKey, type DateKey } from "@/lib/dates";
import { getServiceKnowledge, matchService, normalizeServiceName, SERVICE_KNOWLEDGE } from "./knowledge";
import type { IntelVisit } from "./engine";

export interface DuplicateBill {
  customerId: string;
  service: string | null;
  amount: number | null;
  /** ISO times of the lines that look duplicated. */
  times: string[];
}

export interface SameDateImport {
  date: DateKey;
  /** Customers whose only/last visit is on that date. */
  customers: number;
  /** Share of all customers with visits. */
  share: number;
}

export interface NameVariantGroup {
  /** The name to keep (the most used one). */
  keep: string;
  /** Other spellings that look like the same service. */
  variants: { name: string; uses: number }[];
}

export interface UnknownService {
  name: string;
  uses: number;
  /** A known service it might be, if any looks close. */
  suggestion: string | null;
}

export type CustomerDataFlag = "one_visit" | "no_amounts" | "no_services" | "possible_duplicate" | "import_date";

export interface DataQualityReport {
  duplicates: DuplicateBill[];
  sameDateImport: SameDateImport | null;
  nameVariants: NameVariantGroup[];
  unknownServices: UnknownService[];
  /** Customer id -> flags. Customers with no flags are left out. */
  customerFlags: Map<string, CustomerDataFlag[]>;
  /** Customers whose history is too thin to trust a prediction (1 visit, or no dates spread). */
  thinCustomers: number;
  /** 0-100: how much of the history is clean enough to learn from. */
  score: number;
}

/** Lines closer than this, same customer/service/amount, look like a double entry. */
export const DUPLICATE_WINDOW_MINUTES = 10;

/** Applies the owner's "this name means that service" choices to visits. */
export function applyServiceAliases<T extends { service: string | null }>(visits: T[], aliases: Record<string, string>): T[] {
  if (Object.keys(aliases).length === 0) return visits;
  return visits.map((v) => {
    if (!v.service) return v;
    const target = aliases[normalizeServiceName(v.service)];
    return target ? { ...v, service: target } : v;
  });
}

/** "haircuts" -> "haircut", "hair-cut" -> "haircut": for spotting the same name spelled differently. */
export function nameFingerprint(name: string): string {
  return normalizeServiceName(name)
    .replace(/\s+/g, "")
    .replace(/(es|s)$/, "");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Groups names that are clearly the same service (same known service, same fingerprint, or a 1-2 letter typo). */
export function findNameVariants(uses: Map<string, number>): NameVariantGroup[] {
  const names = Array.from(uses.keys());
  const parent = new Map(names.map((n) => [n, n]));
  const find = (n: string): string => {
    let p = parent.get(n) as string;
    while (p !== parent.get(p)) p = parent.get(p) as string;
    parent.set(n, p);
    return p;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const fingerprints = names.map(nameFingerprint);
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const fa = fingerprints[i];
      const fb = fingerprints[j];
      const minLen = Math.min(fa.length, fb.length);
      const typo = minLen >= 6 ? editDistance(fa, fb) <= 2 : minLen >= 4 ? editDistance(fa, fb) <= 1 : false;
      if (fa === fb || typo) union(names[i], names[j]);
    }
  }
  const groups = new Map<string, string[]>();
  for (const n of names) {
    const root = find(n);
    const list = groups.get(root) ?? [];
    list.push(n);
    groups.set(root, list);
  }
  const result: NameVariantGroup[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || a.localeCompare(b));
    result.push({ keep: list[0], variants: list.slice(1).map((name) => ({ name, uses: uses.get(name) ?? 0 })) });
  }
  return result.sort((a, b) => b.variants.reduce((s, v) => s + v.uses, 0) - a.variants.reduce((s, v) => s + v.uses, 0));
}

/** A known service whose name or alias is close to an unknown name, if any. */
export function suggestKnownService(name: string): string | null {
  const fp = nameFingerprint(name);
  if (fp.length < 4) return null;
  let best: { label: string; d: number } | null = null;
  for (const s of SERVICE_KNOWLEDGE) {
    for (const alias of [s.label, ...s.aliases]) {
      const d = editDistance(fp, nameFingerprint(alias));
      if (d <= 2 && (!best || d < best.d)) best = { label: s.label, d };
    }
  }
  return best?.label ?? null;
}

export interface DataQualityInput {
  visits: (IntelVisit & { source?: string | null })[];
  timeZone: string;
}

export function checkDataQuality({ visits, timeZone }: DataQualityInput): DataQualityReport {
  const customerFlags = new Map<string, CustomerDataFlag[]>();
  const flag = (id: string, f: CustomerDataFlag) => {
    const list = customerFlags.get(id) ?? [];
    if (!list.includes(f)) list.push(f);
    customerFlags.set(id, list);
  };

  // 1. Duplicate entries.
  const byCustomer = new Map<string, IntelVisit[]>();
  for (const v of visits) {
    const list = byCustomer.get(v.customerId) ?? [];
    list.push(v);
    byCustomer.set(v.customerId, list);
  }
  const duplicates: DuplicateBill[] = [];
  for (const [customerId, list] of byCustomer) {
    const sorted = [...list].sort((a, b) => (a.at < b.at ? -1 : 1));
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      if ((a.billId && b.billId && a.billId === b.billId) || (a.service ?? "") !== (b.service ?? "") || (a.amount ?? 0) !== (b.amount ?? 0)) continue;
      const minutes = (new Date(b.at).getTime() - new Date(a.at).getTime()) / 60000;
      if (minutes >= 0 && minutes <= DUPLICATE_WINDOW_MINUTES) {
        duplicates.push({ customerId, service: b.service, amount: b.amount, times: [a.at, b.at] });
        flag(customerId, "possible_duplicate");
      }
    }
  }

  // 2. One date on most visits (a bulk import that used the wrong date).
  const lastDateByCustomer = new Map<string, DateKey>();
  const datesByCustomer = new Map<string, Set<DateKey>>();
  for (const v of visits) {
    const t = new Date(v.at);
    if (!Number.isFinite(t.getTime())) continue;
    const d = businessDateKey(t, timeZone);
    const prev = lastDateByCustomer.get(v.customerId);
    if (!prev || d > prev) lastDateByCustomer.set(v.customerId, d);
    const set = datesByCustomer.get(v.customerId) ?? new Set<DateKey>();
    set.add(d);
    datesByCustomer.set(v.customerId, set);
  }
  const lastDateCounts = new Map<DateKey, number>();
  for (const d of lastDateByCustomer.values()) lastDateCounts.set(d, (lastDateCounts.get(d) ?? 0) + 1);
  let sameDateImport: SameDateImport | null = null;
  const totalCustomers = lastDateByCustomer.size;
  for (const [date, count] of lastDateCounts) {
    const share = totalCustomers ? count / totalCustomers : 0;
    // A busy salon sees maybe 5% of its customers on its busiest day; 30%+ of
    // everyone (and at least 20 people) on one date is an import artefact.
    if (count >= 20 && share >= 0.3 && (!sameDateImport || count > sameDateImport.customers)) {
      sameDateImport = { date, customers: count, share };
    }
  }
  if (sameDateImport) {
    for (const [id, d] of lastDateByCustomer) {
      if (d === sameDateImport.date && (datesByCustomer.get(id)?.size ?? 0) <= 1) flag(id, "import_date");
    }
  }

  // 3 & 4. Names.
  const uses = new Map<string, number>();
  for (const v of visits) {
    const name = v.service?.trim();
    if (name) uses.set(name, (uses.get(name) ?? 0) + 1);
  }
  const nameVariants = findNameVariants(uses);
  const unknownServices: UnknownService[] = [];
  for (const [name, count] of uses) {
    if (matchService(name)) continue;
    unknownServices.push({ name, uses: count, suggestion: suggestKnownService(name) });
  }
  unknownServices.sort((a, b) => b.uses - a.uses);

  // 5. Thin customers.
  let thinCustomers = 0;
  for (const [id, list] of byCustomer) {
    const days = datesByCustomer.get(id)?.size ?? 0;
    if (days <= 1) {
      flag(id, "one_visit");
      thinCustomers++;
    }
    if (list.every((v) => !v.amount || v.amount <= 0)) flag(id, "no_amounts");
    if (list.every((v) => !v.service || !v.service.trim())) flag(id, "no_services");
  }

  // Score: start at 100, lose points for each kind of problem, weighted by how much it touches.
  const lines = visits.length || 1;
  const unknownLines = unknownServices.reduce((a, u) => a + u.uses, 0);
  const variantLines = nameVariants.reduce((a, g) => a + g.variants.reduce((s, v) => s + v.uses, 0), 0);
  let score = 100;
  score -= Math.min(20, (duplicates.length / lines) * 400);
  score -= sameDateImport ? Math.min(30, sameDateImport.share * 40) : 0;
  score -= Math.min(15, (variantLines / lines) * 60);
  score -= Math.min(20, (unknownLines / lines) * 40);
  score -= totalCustomers ? Math.min(15, (thinCustomers / totalCustomers) * 20) : 0;

  return {
    duplicates,
    sameDateImport,
    nameVariants,
    unknownServices,
    customerFlags,
    thinCustomers,
    score: Math.max(0, Math.round(score)),
  };
}

/** Known services an unknown name can be mapped to, for the owner's dropdown. */
export function knownServiceChoices(): { key: string; label: string }[] {
  return SERVICE_KNOWLEDGE.map((s) => ({ key: s.key, label: s.label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** True when a service key is a recognised one (not custom/general). */
export function isKnownServiceKey(key: string): boolean {
  return getServiceKnowledge(key) != null;
}
