/**
 * Smarter predictions on top of each customer's rhythm. Pure.
 *
 *  - next visit as a date range, adjusted for festival/wedding season,
 *    monsoon, salary week and the customer's usual weekday;
 *  - early warning signs before someone is lost;
 *  - customer groups in salon words;
 *  - when to nudge a first-timer for their second visit;
 *  - staff loyalty risk ("18 customers always go to Rahul").
 */

import {
  addDaysToDateKey,
  businessDateKeyFast as businessDateKey,
  daysBetweenDateKeys,
  getZonedPartsFast as getZonedParts,
  type DateKey,
} from "@/lib/dates";
import { MOMENTS, type Moment } from "./seasons";
import type { Cycle } from "./models";
import type { SalonHistory, Tenure } from "./history";

/* ------------------------------- Context -------------------------------- */

/** Salon-wide numbers the per-customer signals need (computed once per business). */
export interface SalonSignals {
  /** Visits on days 1-7 of the month vs an even spread (1 = no salary-week effect). */
  salaryLift: number;
  /** New customers: median days from first to second visit, and how many come back at all. */
  firstReturn: { days: number; returnRate: number; measured: number } | null;
  /** Expected-year-value cut-off for the top 20% of repeat customers. */
  goldValue: number | null;
  /** Average-bill cut-off for the top 20% of tickets. */
  bigTicket: number | null;
  /** Staff the owner marked inactive. */
  inactiveStaff: string[];
  /** Last business day each staff member served anyone. */
  staffLastSeen: Record<string, DateKey>;
  /** Last business day the salon had any visit. */
  lastOpenDay: DateKey | null;
  /** Where the salon's real data starts (stored so a single customer can be re-analysed after a bill). */
  history?: SalonHistory;
  /** What visits are worth here, from the salon's own bills (same reason). */
  tickets?: { salon: number | null; byService: Record<string, number> };
}

export const EMPTY_SALON_SIGNALS: SalonSignals = {
  salaryLift: 1,
  firstReturn: null,
  goldValue: null,
  bigTicket: null,
  inactiveStaff: [],
  staffLastSeen: {},
  lastOpenDay: null,
};

/** What signals need about one visit day. */
export interface SignalOccasion {
  date: DateKey;
  at: string;
  amount: number;
  staff: string[];
  discounted?: boolean;
  /** From the register import: a real visit, but not a day Accelio saw. */
  imported?: boolean;
}

function quantile(values: number[], q: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function median(values: number[]): number | null {
  return quantile(values, 0.5);
}

/** Days 1-7 of the month get how many times their fair share of visits (needs 200+ visits). */
export function salaryWeekLift(dates: DateKey[]): number {
  if (dates.length < 200) return 1;
  const early = dates.filter((d) => Number(d.slice(8, 10)) <= 7).length;
  const lift = early / dates.length / (7 / 30.44);
  return Math.round(lift * 100) / 100;
}

/**
 * New customers: median gap from first to second visit, and the share of
 * customers who came at least 60 days ago that ever came back.
 */
export function firstReturnStats(firstTwo: { first: DateKey; second: DateKey | null }[], today: DateKey): SalonSignals["firstReturn"] {
  const gaps = firstTwo.filter((f) => f.second).map((f) => daysBetweenDateKeys(f.first, f.second as DateKey)).filter((g) => g > 0 && g <= 180);
  const old = firstTwo.filter((f) => daysBetweenDateKeys(f.first, today) >= 60);
  if (gaps.length < 5 || old.length < 10) return null;
  return {
    days: Math.round(median(gaps) as number),
    returnRate: old.filter((f) => f.second).length / old.length,
    measured: gaps.length,
  };
}

export function topCutoffs(repeatValues: number[], tickets: number[]): Pick<SalonSignals, "goldValue" | "bigTicket"> {
  return {
    goldValue: repeatValues.length >= 10 ? quantile(repeatValues, 0.8) : null,
    bigTicket: tickets.length >= 10 ? quantile(tickets, 0.8) : null,
  };
}

/* ------------------------------ Next visit ------------------------------ */

export interface NextVisit {
  from: DateKey;
  to: DateKey;
  /** Single most likely day. */
  likely: DateKey;
  /** "Likely 24–30 Nov", "Any day now". */
  label: string;
  /** Why the range moved, in owner words. */
  adjustments: string[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function shortDate(d: DateKey): string {
  return `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
}

export function rangeLabel(from: DateKey, to: DateKey): string {
  if (from === to) return shortDate(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8, 10))}–${shortDate(to)}`;
  return `${shortDate(from)} – ${shortDate(to)}`;
}

function weekdayOfKey(d: DateKey): number {
  return new Date(`${d}T12:00:00Z`).getUTCDay();
}

export interface NextVisitInput {
  lastDate: DateKey;
  cycle: Pick<Cycle, "low" | "days" | "high">;
  status: string | null;
  usualWeekday: number | null;
  today: DateKey;
  salaryLift?: number;
  salonType?: "salon" | "parlour" | "unisex" | null;
  moments?: Moment[];
  /** Skip season / salary-week / weekday adjustments (the salon's accuracy test showed they don't help). */
  plain?: boolean;
}

export const SEASON_FACTOR = 0.9;
export const MONSOON_FACTOR = 1.06;

export function nextVisitWindow(input: NextVisitInput): NextVisit | null {
  const { lastDate, cycle, status, usualWeekday, today } = input;
  if (status === "lost") return null;
  const adjustments: string[] = [];
  let factor = 1;

  const baseFrom = addDaysToDateKey(lastDate, Math.round(cycle.low));
  const baseTo = addDaysToDateKey(lastDate, Math.round(cycle.high));
  const baseMid = addDaysToDateKey(lastDate, Math.round(cycle.days));

  // Festival / wedding season inside the window: people come sooner.
  const moments = input.plain ? [] : (input.moments ?? MOMENTS);
  const season = moments.find((m) => {
    if (input.salonType && !m.shops.includes(input.salonType)) return false;
    const start = addDaysToDateKey(m.date, -Math.min(m.leadDays, 14));
    const end = m.endDate ?? m.date;
    return start <= baseTo && end >= baseFrom;
  });
  if (season) {
    factor *= SEASON_FACTOR;
    adjustments.push(`${season.name.replace(/ \d{4}$/, "")} is coming: people come a little sooner`);
  }
  // Monsoon (June–September in Kolkata): visits run a little slower.
  const midMonth = Number(baseMid.slice(5, 7));
  if (!input.plain && !season && midMonth >= 6 && midMonth <= 9) {
    factor *= MONSOON_FACTOR;
    adjustments.push("Monsoon months run a little slower");
  }

  let from = addDaysToDateKey(lastDate, Math.max(1, Math.round(cycle.low * factor)));
  let to = addDaysToDateKey(lastDate, Math.max(1, Math.round(cycle.high * factor)));
  let likely = addDaysToDateKey(lastDate, Math.max(1, Math.round(cycle.days * factor)));

  // Salary week: a likely day at the very end of the month slides to the 1st.
  const lift = input.salaryLift ?? 1;
  const dom = Number(likely.slice(8, 10));
  if (!input.plain && lift >= 1.15 && dom >= 26) {
    const nextFirst = `${addDaysToDateKey(likely, 10).slice(0, 7)}-01`;
    if (daysBetweenDateKeys(likely, nextFirst) <= 6) {
      likely = nextFirst;
      if (to < likely) to = likely;
      adjustments.push("Salary week: your customers come more in the first week of the month");
    }
  }

  // Their usual weekday, if it's within 3 days.
  if (!input.plain && usualWeekday != null) {
    const wd = weekdayOfKey(likely);
    let shift = (usualWeekday - wd + 7) % 7;
    if (shift > 3) shift -= 7;
    if (shift !== 0) {
      likely = addDaysToDateKey(likely, shift);
      if (likely < from) from = likely;
      if (likely > to) to = likely;
    }
    adjustments.push(`Usually comes on ${WEEKDAYS[usualWeekday]}s`);
  }

  // Already past: "any day now" for the next week.
  if (to < today) {
    const nextWeekEnd = addDaysToDateKey(today, 6);
    let soon = today;
    if (usualWeekday != null) soon = addDaysToDateKey(today, (usualWeekday - weekdayOfKey(today) + 7) % 7);
    return { from: today, to: nextWeekEnd, likely: soon, label: status === "slipping" ? "Might come back, if reminded" : "Any day now", adjustments };
  }
  if (from < today) from = today;
  if (likely < from) likely = from;
  return { from, to, likely, label: `Likely ${rangeLabel(from, to)}`, adjustments };
}

/* ---------------------------- Early warnings ---------------------------- */

export type WarningKind = "gaps_longer" | "smaller_bills" | "low_rating" | "staff_gone";

export interface EarlyWarning {
  kind: WarningKind;
  text: string;
  /** 1 = worth watching, 2 = act soon, 3 = act now. */
  severity: 1 | 2 | 3;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export interface WarningInput {
  occasions: SignalOccasion[];
  status: string | null;
  today: DateKey;
  favouriteStaff: string | null;
  latestRating?: { rating: number; date: DateKey } | null;
  salon: Pick<SalonSignals, "inactiveStaff" | "staffLastSeen" | "lastOpenDay">;
}

/** Signs a customer may be drifting away, before the status says so. */
export function earlyWarnings({ occasions, status, today, favouriteStaff, latestRating, salon }: WarningInput): EarlyWarning[] {
  const out: EarlyWarning[] = [];
  if (status === "lost") return out;

  if (occasions.length >= 5) {
    const gaps: number[] = [];
    for (let i = 1; i < occasions.length; i++) gaps.push(daysBetweenDateKeys(occasions[i - 1].date, occasions[i].date));
    const recent = gaps.slice(-2);
    const earlier = median(gaps.slice(0, -2));
    if (earlier && recent.every((g) => g >= earlier * 1.35) && recent[1] - earlier >= 5) {
      out.push({ kind: "gaps_longer", text: `Gaps are getting longer: ${Math.round(earlier)} → ${recent[1]} days`, severity: 2 });
    }
  }

  const paid = occasions.filter((o) => o.amount > 0);
  if (paid.length >= 5) {
    const recent = paid.slice(-2).reduce((a, o) => a + o.amount, 0) / 2;
    const earlierList = paid.slice(0, -2);
    const earlier = earlierList.reduce((a, o) => a + o.amount, 0) / earlierList.length;
    if (earlier >= 150 && recent <= earlier * 0.6) {
      out.push({ kind: "smaller_bills", text: `Spending less: ${rupees(earlier)} → ${rupees(recent)} a visit`, severity: 1 });
    }
  }

  if (latestRating && latestRating.rating <= 2 && daysBetweenDateKeys(latestRating.date, today) <= 120) {
    out.push({ kind: "low_rating", text: `Rated their last visit ${latestRating.rating}/5`, severity: 3 });
  }

  if (favouriteStaff) {
    const inactive = salon.inactiveStaff.includes(favouriteStaff);
    const last = salon.staffLastSeen[favouriteStaff];
    const away = last && salon.lastOpenDay ? daysBetweenDateKeys(last, salon.lastOpenDay) : 0;
    if (inactive) out.push({ kind: "staff_gone", text: `Always sees ${favouriteStaff}, who no longer works here`, severity: 3 });
    else if (away >= 14) out.push({ kind: "staff_gone", text: `Always sees ${favouriteStaff}, who hasn't worked in ${away} days`, severity: 2 });
  }
  return out.sort((a, b) => b.severity - a.severity);
}

/* ---------------------------- Favourite staff ---------------------------- */

/** The staff member who served 60%+ of their staffed visits (3+), if any. */
export function favouriteStaffOf(occasions: SignalOccasion[]): { staff: string; share: number } | null {
  const counts = new Map<string, number>();
  let staffed = 0;
  for (const o of occasions) {
    if (!o.staff.length) continue;
    staffed++;
    for (const s of o.staff) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  if (staffed < 3) return null;
  const [staff, n] = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (!staff) return null;
  const share = n / staffed;
  return share >= 0.6 ? { staff, share } : null;
}

/* -------------------------------- Groups -------------------------------- */

export type CustomerSegment = "gold" | "regular" | "new" | "one_time" | "big_occasional" | "deal_seeker" | "slipping" | "lost" | "from_register" | "first_bill";

/** The groups from before day-one awareness (the ones every database accepts on reminder_assignments). */
export const LEGACY_SEGMENTS: readonly CustomerSegment[] = ["gold", "regular", "new", "one_time", "big_occasional", "deal_seeker", "slipping", "lost"];

export function isLegacySegment(segment: string): boolean {
  return (LEGACY_SEGMENTS as readonly string[]).includes(segment);
}

export const SEGMENT_LABELS: Record<CustomerSegment, { label: string; hint: string }> = {
  gold: { label: "Gold regular", hint: "Comes often and brings the most. Look after them." },
  regular: { label: "Regular", hint: "Comes on their own rhythm." },
  new: { label: "New: second visit matters", hint: "Came once recently. A second visit makes a regular." },
  one_time: { label: "Came once", hint: "One visit, a while ago." },
  big_occasional: { label: "Big spender, comes rarely", hint: "Large bills a few times a year: remind before occasions." },
  deal_seeker: { label: "Comes for offers", hint: "Most visits had a discount. Don't add more discounts; remind instead." },
  slipping: { label: "Slipping away", hint: "Later than their rhythm. A reminder now still works." },
  lost: { label: "Probably lost", hint: "Long gone. A strong offer is the only chance." },
  from_register: { label: "From your register", hint: "Accelio knows only their last visit, from your register. Their next bill shows their rhythm." },
  first_bill: { label: "First bill on Accelio", hint: "Billed here once so far. May be an old customer of yours: their next visit will tell." },
};

export interface SegmentInput {
  occasions: SignalOccasion[];
  status: string | null;
  daysSince: number | null;
  stillWithUs: number;
  expectedYearValue: number;
  averageTicket: number | null;
  visitsPerYear: number | null;
  salon: Pick<SalonSignals, "goldValue" | "bigTicket" | "firstReturn">;
  /** existing = in the register · new = first visit seen by Accelio · unknown = first billed in the salon's first weeks. Default: new. */
  tenure?: Tenure;
  /** Visits known in total, with the register's count. */
  knownVisits?: number;
}

export function customerSegment(s: SegmentInput): CustomerSegment | null {
  const n = s.occasions.length;
  if (n === 0) return null;
  if (s.status === "lost") return "lost";
  if (s.status === "slipping") return "slipping";
  if (n === 1) {
    const tenure = s.tenure ?? "new";
    // In the register before Accelio: not new, whatever Accelio has seen. Three visits on record make a
    // regular; so does a bill on top of an earlier register visit (they came back).
    if (tenure === "existing") {
      const known = s.knownVisits ?? 1;
      return known >= 3 || (known >= 2 && !s.occasions[0].imported) ? "regular" : "from_register";
    }
    const window = Math.max(30, Math.round((s.salon.firstReturn?.days ?? 30) * 1.5));
    if ((s.daysSince ?? 0) > window) return "one_time";
    // First billed in the salon's first weeks on Accelio: could be a regular of ten years.
    return tenure === "unknown" ? "first_bill" : "new";
  }
  // Four visits make a proven regular: the register's count stands in for visits from before Accelio.
  if (Math.max(n, s.knownVisits ?? 0) >= 4 && s.stillWithUs >= 0.6 && s.salon.goldValue != null && s.expectedYearValue >= s.salon.goldValue) return "gold";
  const discounted = s.occasions.filter((o) => o.discounted).length;
  if (n >= 3 && discounted / n >= 0.6) return "deal_seeker";
  if (s.salon.bigTicket != null && (s.averageTicket ?? 0) >= s.salon.bigTicket && (s.visitsPerYear ?? 99) <= 6) return "big_occasional";
  return "regular";
}

/* ------------------------------ Second visit ----------------------------- */

export interface SecondVisitPlan {
  /** Day to send the first-timer nudge. */
  nudgeOn: DateKey;
  /** Typical days from first to second visit in this salon. */
  typicalGap: number;
  /** Share of new customers who ever come back (if measured). */
  returnRate: number | null;
}

/** Nudge a little before most of this salon's new customers return (or before their service is due). */
export function secondVisitPlan(firstDate: DateKey, serviceCycleDays: number | null, salon: Pick<SalonSignals, "firstReturn">): SecondVisitPlan {
  const typical = salon.firstReturn?.days ?? serviceCycleDays ?? 30;
  const anchor = Math.min(typical, serviceCycleDays ?? typical);
  const nudgeAfter = Math.max(7, Math.round(anchor * 0.85));
  return { nudgeOn: addDaysToDateKey(firstDate, nudgeAfter), typicalGap: typical, returnRate: salon.firstReturn?.returnRate ?? null };
}

/** True when a one-visit customer is inside their nudge window (from nudgeOn, for 14 days). */
export function inSecondVisitWindow(plan: SecondVisitPlan, today: DateKey): boolean {
  return today >= plan.nudgeOn && daysBetweenDateKeys(plan.nudgeOn, today) <= 14;
}

/* ------------------------------ Staff risk ------------------------------- */

export interface StaffLoyalty {
  staff: string;
  /** Customers who almost always see this staff member and are still coming. */
  loyalCustomers: { id: string; name: string; monthlyValue: number }[];
  /** ₹ a month those customers bring. */
  monthlyValue: number;
  inactive: boolean;
  /** Days since they last served anyone (while the salon was open). */
  awayDays: number;
  /** True when their customers need looking after now. */
  atRisk: boolean;
}

export function staffLoyalty(
  customers: { id: string; name: string; favouriteStaff: string | null; stillWithUs: number; averageTicket: number | null; visitsPerYear: number | null }[],
  salon: Pick<SalonSignals, "inactiveStaff" | "staffLastSeen" | "lastOpenDay">
): StaffLoyalty[] {
  const byStaff = new Map<string, StaffLoyalty>();
  for (const c of customers) {
    if (!c.favouriteStaff || c.stillWithUs < 0.5) continue;
    const monthly = ((c.averageTicket ?? 0) * (c.visitsPerYear ?? 0)) / 12;
    let entry = byStaff.get(c.favouriteStaff);
    if (!entry) {
      const last = salon.staffLastSeen[c.favouriteStaff];
      const awayDays = last && salon.lastOpenDay ? Math.max(0, daysBetweenDateKeys(last, salon.lastOpenDay)) : 0;
      const inactive = salon.inactiveStaff.includes(c.favouriteStaff);
      entry = { staff: c.favouriteStaff, loyalCustomers: [], monthlyValue: 0, inactive, awayDays, atRisk: inactive || awayDays >= 14 };
      byStaff.set(c.favouriteStaff, entry);
    }
    entry.loyalCustomers.push({ id: c.id, name: c.name, monthlyValue: monthly });
    entry.monthlyValue += monthly;
  }
  for (const e of byStaff.values()) e.loyalCustomers.sort((a, b) => b.monthlyValue - a.monthlyValue);
  return Array.from(byStaff.values())
    .filter((e) => e.loyalCustomers.length >= 3)
    .sort((a, b) => Number(b.atRisk) - Number(a.atRisk) || b.monthlyValue - a.monthlyValue);
}

/* ----------------------------- Salon numbers ----------------------------- */

/** Builds the salon-wide signals from every customer's visit days. */
export function computeSalonSignals(
  occasionsByCustomer: Map<string, SignalOccasion[]>,
  perCustomer: { expectedYearValue: number; averageTicket: number | null; occasions: number }[],
  today: DateKey,
  inactiveStaff: string[] = [],
  /** Who is known to be new (by customer id). Without it everyone's first recorded visit counts as a first visit. */
  tenures?: Map<string, Tenure>
): SalonSignals {
  const allDates: DateKey[] = [];
  const firstTwo: { first: DateKey; second: DateKey | null }[] = [];
  const staffLastSeen: Record<string, DateKey> = {};
  let lastOpenDay: DateKey | null = null;
  for (const [id, occs] of occasionsByCustomer) {
    if (!occs.length) continue;
    // "Do new customers come back?" can only be learned from customers Accelio knows were new.
    if (!tenures || tenures.get(id) === "new") firstTwo.push({ first: occs[0].date, second: occs[1]?.date ?? null });
    for (const o of occs) {
      // Register dates are last visits only: they would bend the salary-week pattern and the last open day.
      if (o.imported) continue;
      allDates.push(o.date);
      if (!lastOpenDay || o.date > lastOpenDay) lastOpenDay = o.date;
      for (const s of o.staff) if (!staffLastSeen[s] || o.date > staffLastSeen[s]) staffLastSeen[s] = o.date;
    }
  }
  const repeatValues = perCustomer.filter((c) => c.occasions >= 2).map((c) => c.expectedYearValue);
  const tickets = perCustomer.map((c) => c.averageTicket).filter((t): t is number => t != null && t > 0);
  return {
    salaryLift: salaryWeekLift(allDates),
    firstReturn: firstReturnStats(firstTwo, today),
    ...topCutoffs(repeatValues, tickets),
    inactiveStaff,
    staffLastSeen,
    lastOpenDay,
  };
}

/** Business date of an ISO time (re-exported for callers that only import signals). */
export function dateOf(iso: string, timeZone: string): DateKey {
  return businessDateKey(new Date(iso), timeZone);
}

export function hourOf(iso: string, timeZone: string): number {
  return getZonedParts(new Date(iso), timeZone).hour;
}

/* -------------------------------- Ratings -------------------------------- */

/** Replies that count as a 1-5 rating ("5", "4/5", "3 star", "⭐⭐⭐⭐"). */
export const RATING_REPLIES = ["1", "2", "3", "4", "5", "1/5", "2/5", "3/5", "4/5", "5/5", "⭐", "⭐⭐", "⭐⭐⭐", "⭐⭐⭐⭐", "⭐⭐⭐⭐⭐"];

export function parseRating(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = text.trim();
  if (/^⭐{1,5}$/u.test(t)) return Array.from(t).length;
  const m = /^([1-5])(\s*\/\s*5|\s*stars?)?$/i.exec(t);
  return m ? Number(m[1]) : null;
}
