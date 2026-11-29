/**
 * Milestone 3 — business types and their preset price lists.
 * Prices are sensible starting points for an independent Indian salon /
 * parlour; the owner edits them in Settings → Services & prices.
 * `returnDays` is how long until a customer typically needs the service
 * again — it feeds the opportunity engine (via service_baselines).
 * Pure (no Supabase import).
 */

export const SALON_TYPES = ["salon", "parlour", "unisex"] as const;
export type SalonType = (typeof SALON_TYPES)[number];

export const SALON_TYPE_LABELS: Record<SalonType, string> = {
  salon: "Men's salon / सैलून",
  parlour: "Beauty parlour / पार्लर",
  unisex: "Unisex salon / यूनिसेक्स",
};

export interface PresetService {
  name: string;
  price: number;
  returnDays: number;
}

const MENS: PresetService[] = [
  { name: "Haircut", price: 200, returnDays: 28 },
  { name: "Beard trim", price: 100, returnDays: 10 },
  { name: "Shave", price: 80, returnDays: 7 },
  { name: "Hair colour", price: 500, returnDays: 45 },
  { name: "Head massage", price: 150, returnDays: 21 },
  { name: "Hair spa", price: 600, returnDays: 30 },
  { name: "Facial", price: 700, returnDays: 30 },
  { name: "Kids haircut", price: 150, returnDays: 28 },
];

const WOMENS: PresetService[] = [
  { name: "Threading (eyebrows)", price: 50, returnDays: 18 },
  { name: "Upper lip", price: 30, returnDays: 18 },
  { name: "Waxing (full arms)", price: 300, returnDays: 25 },
  { name: "Waxing (full legs)", price: 450, returnDays: 25 },
  { name: "Facial", price: 800, returnDays: 30 },
  { name: "Clean-up", price: 500, returnDays: 21 },
  { name: "Haircut (women)", price: 400, returnDays: 45 },
  { name: "Hair colour", price: 1500, returnDays: 45 },
  { name: "Hair spa", price: 900, returnDays: 30 },
  { name: "Manicure", price: 500, returnDays: 21 },
  { name: "Pedicure", price: 600, returnDays: 21 },
  { name: "Bleach", price: 300, returnDays: 30 },
];

function mergeByName(...lists: PresetService[][]): PresetService[] {
  const seen = new Map<string, PresetService>();
  for (const list of lists) for (const s of list) if (!seen.has(s.name.toLowerCase())) seen.set(s.name.toLowerCase(), s);
  return Array.from(seen.values());
}

export const PRESET_SERVICES: Record<SalonType, PresetService[]> = {
  salon: MENS,
  parlour: WOMENS,
  unisex: mergeByName(MENS, WOMENS),
};

/** Parlours and unisex salons ask for a new customer's gender (it decides
 * which services to suggest and which reminders make sense). */
export function requiresGender(type: SalonType | null | undefined): boolean {
  return type === "parlour" || type === "unisex";
}

export function isSalonType(value: unknown): value is SalonType {
  return typeof value === "string" && (SALON_TYPES as readonly string[]).includes(value);
}
