/**
 * Customer search on the phone itself: the salon's customer list is kept on
 * the device (and topped up with changes), so results show as staff type,
 * even on slow internet. Same rules as the server search: phone after 4
 * digits, name after 2 letters. Pure.
 */

import { parseCounterQuery } from "./search";

/** Kept short: thousands of these live on the phone. */
export interface LocalCustomer {
  /** id */
  i: string;
  /** name */
  n: string;
  /** phone, +91XXXXXXXXXX */
  p: string;
  /** updated_at (ISO) */
  u: string;
}

export interface LocalIndex {
  customers: LocalCustomer[];
  /** Server time of the last sync (changes after this are fetched next time). */
  syncedAt: string | null;
  /** Last full download (deleted customers drop out then). */
  fullAt: string | null;
}

export const EMPTY_INDEX: LocalIndex = { customers: [], syncedAt: null, fullAt: null };
export const FULL_REFRESH_MS = 24 * 60 * 60 * 1000;

const last10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export function searchLocalCustomers(index: LocalCustomer[], raw: string, limit = 8): LocalCustomer[] {
  const q = parseCounterQuery(raw);
  if (!q) return [];
  const scored: { c: LocalCustomer; score: number }[] = [];
  if (q.kind === "phone") {
    for (const c of index) {
      const p = last10(c.p);
      const at = p.indexOf(q.digits);
      if (at < 0) continue;
      scored.push({ c, score: at === 0 ? 3 : p.endsWith(q.digits) ? 2 : 1 });
    }
  } else {
    const words = q.text.toLowerCase().split(" ").filter(Boolean);
    for (const c of index) {
      const name = c.n.toLowerCase();
      if (!words.every((w) => name.includes(w))) continue;
      const nameWords = name.split(/\s+/);
      const score = name.startsWith(words[0]) ? 3 : words.every((w) => nameWords.some((nw) => nw.startsWith(w))) ? 2 : 1;
      scored.push({ c, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || (a.c.u < b.c.u ? 1 : a.c.u > b.c.u ? -1 : 0));
  return scored.slice(0, limit).map((s) => s.c);
}

/** Adds new customers and updates changed ones (by id). */
export function mergeCustomers(current: LocalCustomer[], changes: LocalCustomer[]): LocalCustomer[] {
  if (changes.length === 0) return current;
  const byId = new Map(current.map((c) => [c.i, c]));
  for (const c of changes) byId.set(c.i, c);
  return Array.from(byId.values());
}

export function removeCustomer(current: LocalCustomer[], id: string): LocalCustomer[] {
  return current.filter((c) => c.i !== id);
}

/** Download everything again once a day (so deleted customers disappear). */
export function needsFullRefresh(index: LocalIndex, now: Date = new Date()): boolean {
  return !index.fullAt || now.getTime() - new Date(index.fullAt).getTime() > FULL_REFRESH_MS;
}

/** Reads a stored index, tolerating anything broken or from an old version. */
export function parseIndex(raw: string | null): LocalIndex {
  if (!raw) return EMPTY_INDEX;
  try {
    const v = JSON.parse(raw) as Partial<LocalIndex>;
    if (!v || !Array.isArray(v.customers)) return EMPTY_INDEX;
    const customers = v.customers.filter((c): c is LocalCustomer => Boolean(c && typeof c.i === "string" && typeof c.n === "string" && typeof c.p === "string"));
    return { customers, syncedAt: typeof v.syncedAt === "string" ? v.syncedAt : null, fullAt: typeof v.fullAt === "string" ? v.fullAt : null };
  } catch {
    return EMPTY_INDEX;
  }
}
