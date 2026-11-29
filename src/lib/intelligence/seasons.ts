/**
 * Accelio Intelligence: Kolkata's festival and wedding calendar for salons
 * and parlours. Each moment says when to start the campaign (customers
 * book 1–3 weeks ahead), which services to push and a suggested offer.
 *
 * DATES: fixed-date festivals are exact. Lunar festivals (Durga Puja, Kali
 * Puja, Eid, Holi, Saraswati Puja, Jamai Sasthi…) are best estimates and
 * marked `confirmed: false`: check them against a Bengali panjika / the
 * West Bengal holiday list each year and update this file. The UI shows
 * "date to confirm" for unconfirmed dates. Pure (no Supabase).
 */

import type { CustomerInsight } from "./engine";
import { COMING_ANYWAY_CHANCE } from "./learning";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";

export type SalonKind = "salon" | "parlour" | "unisex";

export interface Moment {
  key: string;
  name: string;
  nameBn: string;
  /** First day of the festival (business date key). */
  date: string;
  /** Last day, for multi-day festivals or seasons. */
  endDate?: string;
  confirmed: boolean;
  /** Days before `date` to start sending offers. */
  leadDays: number;
  kind: "festival" | "wedding_season";
  /** Who it matters to most. */
  audience: "all" | "women" | "men";
  /** Shop types it's relevant for. */
  shops: SalonKind[];
  /** Service keys (knowledge.ts) to push. */
  services: string[];
  /** A ready-to-edit offer line for the offer template's {{3}}. */
  offer: string;
  tip: string;
}

const ALL: SalonKind[] = ["salon", "parlour", "unisex"];
const WOMEN_SHOPS: SalonKind[] = ["parlour", "unisex"];
const MEN_SHOPS: SalonKind[] = ["salon", "unisex"];

function puja(year: number, date: string, endDate: string, confirmed = false): Moment {
  return {
    key: `durga_puja_${year}`,
    name: `Durga Puja ${year}`,
    nameBn: "দুর্গাপূজা",
    date,
    endDate,
    confirmed,
    leadDays: 21,
    kind: "festival",
    audience: "all",
    shops: ALL,
    services: ["facial", "hair_spa", "hair_colour", "haircut_men", "haircut_women", "threading_eyebrows", "waxing", "manicure", "pedicure"],
    offer: "Puja special: facial + hair spa combo at a festive price, book your slot early",
    tip: "The busiest weeks of the year. Start 3 weeks ahead, take bookings for Shashthi–Navami, and keep slots for regulars.",
  };
}

/**
 * The calendar. Keep at least the next 12 months filled; add a year at a
 * time. Dates are Kolkata local dates.
 */
export const MOMENTS: Moment[] = [
  // ---- 2026 (late) ----
  puja(2026, "2026-10-17", "2026-10-21"),
  {
    key: "kali_puja_diwali_2026", name: "Kali Puja & Diwali 2026", nameBn: "কালীপূজা ও দীপাবলি", date: "2026-11-08", confirmed: false,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["facial", "cleanup", "hair_spa", "haircut_men", "beard_trim", "manicure"],
    offer: "Diwali glow: clean-up + threading at a special price this week", tip: "Right after Puja: remind customers who came for Puja and are due again.",
  },
  {
    key: "bhai_phonta_2026", name: "Bhai Phonta 2026", nameBn: "ভাইফোঁটা", date: "2026-11-11", confirmed: false,
    leadDays: 7, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "beard_trim", "facial", "threading_eyebrows"],
    offer: "Bhai Phonta special: haircut + beard styling for brothers, clean-up for sisters", tip: "Good for a men + women family offer.",
  },
  {
    key: "christmas_new_year_2026", name: "Christmas & New Year", nameBn: "বড়দিন ও নতুন বছর", date: "2026-12-25", endDate: "2026-12-31", confirmed: true,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "haircut_women", "hair_colour", "highlights", "facial", "nail_art"],
    offer: "Party-ready for New Year: haircut + styling, book before the 24th", tip: "Party season on Park Street: styling, colour and nails sell well.",
  },
  // ---- 2027 ----
  {
    key: "saraswati_puja_2027", name: "Saraswati Puja 2027", nameBn: "সরস্বতী পূজা", date: "2027-02-11", confirmed: false,
    leadDays: 10, kind: "festival", audience: "women", shops: WOMEN_SHOPS, services: ["facial", "cleanup", "threading_eyebrows", "hair_wash", "makeup"],
    offer: "Saraswati Puja: saree-day look, clean-up + hair styling", tip: "Students and young women dress up in sarees: quick looks and styling.",
  },
  {
    key: "valentines_2027", name: "Valentine's Day", nameBn: "ভ্যালেন্টাইন্স ডে", date: "2027-02-14", confirmed: true,
    leadDays: 10, kind: "festival", audience: "all", shops: ALL, services: ["facial", "haircut_men", "beard_trim", "hair_colour", "manicure"],
    offer: "Valentine's: couple grooming offer, haircut + facial", tip: "Couples' offers work well for unisex salons.",
  },
  {
    key: "eid_ul_fitr_2027", name: "Eid ul-Fitr 2027", nameBn: "ঈদ-উল-ফিতর", date: "2027-03-10", confirmed: false,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "beard_trim", "shave", "facial", "mehendi", "threading_eyebrows"],
    offer: "Eid special: haircut + beard styling, and mehendi bookings open", tip: "The last week of Ramzan is busiest; open early-morning and late-night slots.",
  },
  {
    key: "dol_holi_2027", name: "Dol Jatra & Holi 2027", nameBn: "দোলযাত্রা", date: "2027-03-22", confirmed: false,
    leadDays: 7, kind: "festival", audience: "all", shops: ALL, services: ["hair_spa", "facial", "detan", "cleanup"],
    offer: "After-Holi care: hair spa + de-tan to remove colour damage", tip: "Run it for the week AFTER Holi: colour damage brings people in.",
  },
  {
    key: "poila_baisakh_2027", name: "Poila Baisakh 2027", nameBn: "পয়লা বৈশাখ", date: "2027-04-15", confirmed: false,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "haircut_women", "facial", "hair_spa", "threading_eyebrows", "manicure"],
    offer: "শুভ নববর্ষ offer: new year look, facial + haircut at a special price", tip: "Bengali New Year: new clothes, new look. Start two weeks ahead.",
  },
  {
    key: "eid_ul_adha_2027", name: "Eid ul-Adha 2027", nameBn: "ঈদ-উল-আযহা", date: "2027-05-17", confirmed: false,
    leadDays: 10, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "beard_trim", "facial", "mehendi"],
    offer: "Eid special: haircut + beard styling, mehendi bookings open", tip: "Men's grooming and mehendi.",
  },
  {
    key: "jamai_sasthi_2027", name: "Jamai Sasthi 2027", nameBn: "জামাইষষ্ঠী", date: "2027-06-10", confirmed: false,
    leadDays: 10, kind: "festival", audience: "men", shops: MEN_SHOPS, services: ["haircut_men", "beard_trim", "facial", "head_massage", "hair_colour"],
    offer: "Jamai Sasthi special: haircut + facial for sons-in-law", tip: "A uniquely Bengali day when sons-in-law get pampered: a strong men's salon offer.",
  },
  puja(2027, "2027-10-07", "2027-10-11"),
  {
    key: "kali_puja_diwali_2027", name: "Kali Puja & Diwali 2027", nameBn: "কালীপূজা ও দীপাবলি", date: "2027-10-29", confirmed: false,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["facial", "cleanup", "hair_spa", "haircut_men", "beard_trim", "manicure"],
    offer: "Diwali glow: clean-up + threading at a special price this week", tip: "Right after Puja: remind customers who came for Puja and are due again.",
  },
  {
    key: "bhai_phonta_2027", name: "Bhai Phonta 2027", nameBn: "ভাইফোঁটা", date: "2027-10-31", confirmed: false,
    leadDays: 7, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "beard_trim", "facial", "threading_eyebrows"],
    offer: "Bhai Phonta special: haircut + beard styling for brothers, clean-up for sisters", tip: "Good for a men + women family offer.",
  },
  {
    key: "christmas_new_year_2027", name: "Christmas & New Year", nameBn: "বড়দিন ও নতুন বছর", date: "2027-12-25", endDate: "2027-12-31", confirmed: true,
    leadDays: 14, kind: "festival", audience: "all", shops: ALL, services: ["haircut_men", "haircut_women", "hair_colour", "highlights", "facial", "nail_art"],
    offer: "Party-ready for New Year: haircut + styling, book before the 24th", tip: "Party season: styling, colour and nails sell well.",
  },
  // ---- Bengali wedding seasons (approximate: Agrahayan–Phalgun, Baisakh–Asharh) ----
  ...[2026, 2027].flatMap((y): Moment[] => [
    {
      key: `wedding_winter_${y}`, name: `Wedding season (winter ${y}–${String(y + 1).slice(2)})`, nameBn: "বিয়ের মরসুম", date: `${y}-11-15`, endDate: `${y + 1}-03-10`, confirmed: false,
      leadDays: 30, kind: "wedding_season", audience: "women", shops: WOMEN_SHOPS, services: ["makeup", "facial", "cleanup", "waxing", "threading_eyebrows", "manicure", "pedicure", "mehendi", "hair_spa"],
      offer: "Bridal & family package: bride's make-up + pre-bridal facials, and special prices for the bride's family",
      tip: "Book trials 4–6 weeks before the wedding; sell a pre-bridal series (facial every 10–15 days) and family packages.",
    },
    {
      key: `wedding_summer_${y + 1}`, name: `Wedding season (summer ${y + 1})`, nameBn: "বিয়ের মরসুম", date: `${y + 1}-04-15`, endDate: `${y + 1}-07-15`, confirmed: false,
      leadDays: 30, kind: "wedding_season", audience: "women", shops: WOMEN_SHOPS, services: ["makeup", "facial", "cleanup", "waxing", "threading_eyebrows", "manicure", "pedicure", "mehendi", "hair_spa"],
      offer: "Bridal & family package: bride's make-up + pre-bridal facials, and special prices for the bride's family",
      tip: "Summer weddings: add de-tan and hydrating facials to the pre-bridal series.",
    },
  ]),
];

const DAY_MS = 86400000;
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export interface UpcomingMoment extends Moment {
  daysUntil: number;
  /** Date to start sending offers. */
  startBy: string;
  /** plan = still early; send = inside the campaign window; on = happening now. */
  phase: "plan" | "send" | "on";
}

/** Festivals and seasons coming up within `horizonDays` (or happening now) for this shop type. */
export function upcomingMoments(today: string, salonType: SalonKind | null, horizonDays = 60, moments: Moment[] = MOMENTS): UpcomingMoment[] {
  const out: UpcomingMoment[] = [];
  for (const m of moments) {
    if (salonType && !m.shops.includes(salonType)) continue;
    const end = m.endDate ?? m.date;
    if (end < today) continue;
    const daysUntil = daysBetween(today, m.date);
    if (daysUntil > horizonDays) continue;
    const startBy = addDays(m.date, -m.leadDays);
    const phase: UpcomingMoment["phase"] = daysUntil <= 0 ? "on" : today >= startBy ? "send" : "plan";
    out.push({ ...m, daysUntil, startBy, phase });
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil);
}

export function findMoment(key: string, moments: Moment[] = MOMENTS): Moment | null {
  return moments.find((m) => m.key === key) ?? null;
}

/**
 * Who should get a festival offer: customers who agreed to WhatsApp, have a
 * usable number, are probably still customers (30%+), and fit the moment's
 * audience. Most valuable first.
 */
export function pickForMoment(insights: CustomerInsight[], moment: Moment, limit = 300): CustomerInsight[] {
  return insights
    .filter((i) => i.occasions > 0 && i.customer.canMessage && normalizePhoneForWhatsApp(i.customer.phone))
    .filter((i) => i.stillWithUs >= 0.3)
    // Don't spend an offer (and a discount) on someone coming back this week anyway.
    .filter((i) => !(i.returnThisWeek >= COMING_ANYWAY_CHANCE && (i.status === "due_soon" || i.status === "due" || i.status === "early")))
    .filter((i) =>
      moment.audience === "all" ? true : moment.audience === "women" ? i.customer.gender !== "male" : i.customer.gender !== "female"
    )
    .sort((a, b) => b.expectedYearValue - a.expectedYearValue)
    .slice(0, limit);
}
