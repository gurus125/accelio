/**
 * Milestone 6 — the free "₹ you're losing" check. From a customer list
 * (last visit, service, spend), estimate how much money a month is walking
 * away because regulars stopped coming back. Runs entirely in the browser
 * on the public /check page and after an import. Pure (no Supabase import).
 *
 * Method (deliberately simple and explained on the page):
 *   - each customer's cycle = the preset return days for their service
 *     (haircut 28, beard 10, facial 30, …), else 30 days;
 *   - value of a visit = their total spent ÷ visits, else the service's
 *     preset price, else the list's typical visit value, else ₹300;
 *   - "due"   = not back for 1–2 cycles; "lapsed" = 2 cycles to 1 year;
 *     "lost"  = over a year (not counted in the monthly number);
 *   - ₹/month losing = Σ over due + lapsed of visit value × (30 ÷ cycle).
 */

import { daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import { PRESET_SERVICES, type PresetService } from "@/lib/counter/presets";

export const DEFAULT_CYCLE_DAYS = 30;
export const DEFAULT_VISIT_VALUE = 300;
export const LOST_AFTER_DAYS = 365;

export interface LosingInputRow {
  lastVisit: DateKey | null;
  service: string | null;
  totalSpent: number | null;
  visitCount: number | null;
}

export interface LosingEstimate {
  customers: number;
  withDate: number;
  active: number;
  due: number;
  lapsed: number;
  lost: number;
  monthlyLoss: number;
  yearlyLoss: number;
  typicalVisitValue: number;
  usedDefaultValue: boolean;
}

const ALL_PRESETS: PresetService[] = PRESET_SERVICES.unisex;

/** Word stems for loose matching ("Waxing" ~ "wax", "colour" ~ "color"). */
function stems(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/colou?r/g, "color")
    .replace(/hair ?cut/g, "haircut")
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3)
    .map((w) => w.slice(0, 4));
}

/** Preset for a free-text service name ("Hair Cut", "eyebrow threading",
 * "Wax full legs"): the preset sharing the most words wins. */
export function matchPreset(service: string | null): PresetService | null {
  const wanted = new Set(stems(service ?? ""));
  if (wanted.size === 0) return null;
  let best: { preset: PresetService; score: number } | null = null;
  for (const preset of ALL_PRESETS) {
    const score = stems(preset.name).filter((w) => wanted.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { preset, score };
  }
  return best?.preset ?? null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function estimateLosing(rows: LosingInputRow[], today: DateKey): LosingEstimate {
  const knownValues = rows
    .filter((r) => (r.totalSpent ?? 0) > 0)
    .map((r) => (r.visitCount && r.visitCount > 0 ? Number(r.totalSpent) / r.visitCount : Number(r.totalSpent)));
  const typical = median(knownValues);
  const typicalVisitValue = Math.round(typical ?? DEFAULT_VISIT_VALUE);

  const result: LosingEstimate = {
    customers: rows.length,
    withDate: 0,
    active: 0,
    due: 0,
    lapsed: 0,
    lost: 0,
    monthlyLoss: 0,
    yearlyLoss: 0,
    typicalVisitValue,
    usedDefaultValue: typical === null,
  };

  let monthly = 0;
  for (const row of rows) {
    if (!row.lastVisit) continue;
    const days = daysBetweenDateKeys(row.lastVisit, today);
    if (days < 0) continue; // future date = typo
    result.withDate++;
    const preset = matchPreset(row.service);
    const cycle = preset?.returnDays ?? DEFAULT_CYCLE_DAYS;
    const value =
      row.totalSpent && row.totalSpent > 0
        ? row.visitCount && row.visitCount > 0
          ? row.totalSpent / row.visitCount
          : typicalVisitValue
        : preset?.price ?? typicalVisitValue;

    if (days <= cycle) result.active++;
    else if (days > LOST_AFTER_DAYS) result.lost++;
    else {
      if (days <= 2 * cycle) result.due++;
      else result.lapsed++;
      monthly += value * (30 / cycle);
    }
  }
  result.monthlyLoss = Math.round(monthly / 10) * 10;
  result.yearlyLoss = result.monthlyLoss * 12;
  return result;
}
