/**
 * Accelio Intelligence: per-customer analysis.
 *
 * Input is plain data (no Supabase): visits (one row per service line,
 * like customer_events), customers, and context. Output explains every
 * number in words an owner understands.
 */

import { businessDateKeyFast as businessDateKey, daysBetweenDateKeys, getZonedPartsFast as getZonedParts, type DateKey } from "@/lib/dates";
import { getServiceKnowledge, matchService, normalizeServiceName, type ServiceKnowledge } from "./knowledge";
import {
  EMPTY_SALON_SIGNALS,
  customerSegment,
  earlyWarnings,
  favouriteStaffOf,
  inSecondVisitWindow,
  nextVisitWindow,
  secondVisitPlan,
  type CustomerSegment,
  type EarlyWarning,
  type NextVisit,
  type SalonSignals,
  type SecondVisitPlan,
} from "./signals";
import {
  REMINDER_TIMING_FACTOR,
  effectiveUplift,
  estimateCycle,
  median,
  returnStatus,
  returnWithin,
  stillWithUs,
  type Cycle,
  type CyclePrior,
  type ReturnStatus,
} from "./models";
import { tenureOf, type SalonHistory, type Tenure } from "./history";
import { PRESET_SERVICES } from "@/lib/counter/presets";

export interface IntelVisit {
  customerId: string;
  /** ISO timestamp. */
  at: string;
  service: string | null;
  amount: number | null;
  billId: string | null;
  staff: string | null;
  /** The bill had a discount (offer, coupon, manual). */
  discounted?: boolean;
  /** From the register import ("last visit" before Accelio): a real visit, but not a bill and not a day's sales. */
  imported?: boolean;
}

export interface CustomerOverride {
  kind: "moved_away" | "do_not_remind" | "pause" | "comes_less_often";
  /** For "pause": reminders start again after this day. */
  until: DateKey | null;
}

export interface IntelCustomer {
  id: string;
  name: string;
  phone: string;
  gender: "female" | "male" | "other" | null;
  /** Consented and not opted out. */
  canMessage: boolean;
  /** Last WhatsApp message actually sent to them, if any. */
  lastMessagedAt: string | null;
  /** What the imported register says about them (visits on record, lifetime spend), if anything. */
  register?: { visits: number | null; spend: number | null } | null;
}

export interface IntelContext {
  now: Date;
  timeZone: string;
  salonType: "salon" | "parlour" | "unisex" | null;
  /** Measured reminder uplift from the hold-back group (0..1), if known. */
  measuredUplift?: number | null;
  /** Owner-set return days by normalized service name (Settings -> Services). */
  ownerReturnDays?: Record<string, number>;
  /** Don't suggest reminding someone messaged within this many days. Default 7. */
  cooldownDays?: number;
  /** Salon-wide numbers for the smarter signals (computed in analyzeBusiness, or stored). */
  salon?: SalonSignals;
  /** Adjust next-visit ranges for season, salary week and weekday (default true; the nightly accuracy test can turn it off). */
  adjustRanges?: boolean;
  /** Staff the owner marked inactive (Settings -> Staff). */
  inactiveStaff?: string[];
  /** Owner corrections (migration 0034), by customer. */
  overrides?: Map<string, CustomerOverride>;
  /** Latest 1-5 rating reply per customer. */
  ratings?: Map<string, { rating: number; date: DateKey }>;
  /**
   * Where this salon's real data starts (worked out in analyzeBusiness, or
   * stored). Without it a customer's first bill counts as their first visit.
   */
  history?: SalonHistory;
  /** What visits are worth in this salon, from its own bills (worked out in analyzeBusiness, or stored). */
  tickets?: TicketGuide;
  /** The owner's price list by normalized service name (Settings -> Services). */
  prices?: Record<string, number>;
}

/** A visit = everything a customer had on one day (or one bill). */
export interface Occasion {
  date: DateKey;
  at: string;
  /** Service keys done in this visit ("haircut_men", "custom:nose wax", "general"). */
  services: string[];
  amount: number;
  staff: string[];
  /** Any line that day was on a discounted bill. */
  discounted?: boolean;
  /** The whole day came from the register import (no bill, no amount). */
  imported?: boolean;
  /** The register's last-visit date is this day (it may also have a real bill: then `imported` is not set). */
  registered?: boolean;
}

export interface ServiceInsight {
  key: string;
  label: string;
  discreet: boolean;
  occasions: number;
  lastDate: DateKey;
  daysSince: number;
  cycle: Cycle | null;
  status: ReturnStatus | null;
  /** Average spent on this service per visit that included it. */
  averageAmount: number | null;
  /** Visits known for it including the register's count, when that is more than Accelio has seen. */
  knownVisits?: number;
}

/** How Accelio knows what a customer's visit is worth. */
export type TicketBasis = "own" | "register" | "salon_service" | "price_list" | "salon" | "standard";

export interface CustomerInsight {
  customer: IntelCustomer;
  occasions: number;
  firstDate: DateKey | null;
  lastDate: DateKey | null;
  /** ISO time of their latest visit (for hold-back episode keys). */
  lastVisitAt: string | null;
  daysSince: number | null;
  /** Rhythm across all services. */
  cycle: Cycle | null;
  status: ReturnStatus | null;
  /** P(still a customer). */
  stillWithUs: number;
  /** P(they come back in the next 7 days). */
  returnThisWeek: number;
  averageTicket: number | null;
  totalSpent: number;
  visitsPerYear: number | null;
  /** Expected ₹ over the next year, given they may already be gone. */
  expectedYearValue: number;
  /** ₹ a month they used to bring in, if they're overdue or slipping. */
  monthlyAtRisk: number;
  services: ServiceInsight[];
  /** The service most worth reminding about, if any. */
  focus: ServiceInsight | null;
  usualWeekday: number | null;
  usualTime: "morning" | "afternoon" | "evening" | null;
  /** Expected extra ₹ from reminding them now (0 = don't). */
  reminderGain: number;
  /** The same, ignoring consent and cooldown (so a cached insight can be re-checked later). */
  reminderPotential: number;
  canRemindNow: boolean;
  /** Why not, when canRemindNow is false. */
  blockedReason: string | null;
  /** Plain-language reasons behind the numbers. */
  reasons: string[];
  /** Next visit as a date range ("Likely 24–30 Nov"), or null if not expected. */
  nextVisit?: NextVisit | null;
  /** Signs they may be drifting away. */
  warnings?: EarlyWarning[];
  /** Customer group in salon words. */
  segment?: CustomerSegment | null;
  /** The staff member who serves them 60%+ of the time. */
  favouriteStaff?: string | null;
  /** First-timers only: when to nudge for the second visit. */
  secondVisit?: SecondVisitPlan | null;
  /** The owner's correction, if any. */
  override?: CustomerOverride | null;
  /** Local hour to send them a message from, and why. */
  sendHour?: number | null;
  sendReason?: string | null;
  /**
   * ₹ a visit behind every money figure: their own average bill, or the
   * best estimate when they have no bill yet (register import, quick visit).
   */
  valueTicket?: number;
  ticketBasis?: TicketBasis;
  /** existing = in the register before Accelio · new = first visit seen by Accelio · unknown = first billed in the salon's first weeks. */
  tenure?: Tenure;
  /** Visits known in total: seen by Accelio plus the count in the register. */
  knownVisits?: number;
  /** Lifetime spend in the register that Accelio's own bills don't already cover (so it adds to totalSpent without counting anything twice). */
  registerSpend?: number;
}

/** ₹ a visit to use for money figures (their own bills, else Accelio's estimate). */
export function ticketOf(c: Pick<CustomerInsight, "averageTicket" | "valueTicket">, fallback = 0): number {
  if (c.valueTicket != null && c.valueTicket > 0) return c.valueTicket;
  if (c.averageTicket != null && c.averageTicket > 0) return c.averageTicket;
  return fallback;
}

/** Everything they are known to have spent: Accelio's bills plus the register's lifetime figure. */
export function lifetimeSpent(c: Pick<CustomerInsight, "totalSpent" | "registerSpend">): number {
  return c.totalSpent + (c.registerSpend ?? 0);
}

/** Visits to judge loyalty by: what Accelio saw, or the register's count if larger. */
export function visitsKnown(c: Pick<CustomerInsight, "occasions" | "knownVisits">): number {
  return Math.max(c.occasions, c.knownVisits ?? 0);
}

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/* --------------------------- Building blocks -------------------------- */

const keyCache = new Map<string, string>();

export function serviceKeyFor(service: string | null, ctx: { gender?: IntelCustomer["gender"]; salonType?: IntelContext["salonType"] }): string {
  if (!service || !service.trim()) return "general";
  const cacheKey = `${service}\u0000${ctx.gender ?? ""}\u0000${ctx.salonType ?? ""}`;
  const cached = keyCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const known = matchService(service, { gender: ctx.gender, salonType: ctx.salonType });
  const key = known ? known.key : `custom:${normalizeServiceName(service)}`;
  if (keyCache.size > 20000) keyCache.clear();
  keyCache.set(cacheKey, key);
  return key;
}

export function labelForKey(key: string, original?: string | null): string {
  if (key === "general") return "Visit";
  const known = getServiceKnowledge(key);
  if (known) return known.label;
  const raw = original?.trim() || key.replace(/^custom:/, "");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** Groups a customer's service lines into visits: everything on the same business day is one visit. */
export function groupOccasions(visits: IntelVisit[], timeZone: string, keyFor: (v: IntelVisit) => string): Occasion[] {
  const byGroup = new Map<string, Occasion>();
  for (const v of visits) {
    const t = new Date(v.at);
    if (!Number.isFinite(t.getTime())) continue;
    const date = businessDateKey(t, timeZone);
    let occ = byGroup.get(date);
    if (!occ) {
      occ = { date, at: v.at, services: [], amount: 0, staff: [] };
      if (v.imported) occ.imported = true;
      byGroup.set(date, occ);
    } else if (!v.imported && occ.imported) {
      // A real bill on the same day: the day is real, and still the register's last-visit date.
      delete occ.imported;
      occ.registered = true;
    } else if (v.imported && !occ.imported) {
      occ.registered = true;
    }
    const key = keyFor(v);
    if (!occ.services.includes(key)) occ.services.push(key);
    occ.amount += v.amount && v.amount > 0 ? v.amount : 0;
    if (v.staff && !occ.staff.includes(v.staff)) occ.staff.push(v.staff);
    if (v.discounted) occ.discounted = true;
    if (v.at < occ.at) occ.at = v.at;
  }
  return Array.from(byGroup.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function gapsBetween(dates: DateKey[]): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < dates.length; i++) gaps.push(daysBetweenDateKeys(dates[i - 1], dates[i]));
  return gaps;
}

function scalePrior(knowledge: ServiceKnowledge | null, typical: number, source: CyclePrior["source"]): CyclePrior {
  if (knowledge?.cycle) {
    const ratio = typical / knowledge.cycle.typical;
    return { typical, min: Math.max(1, knowledge.cycle.min * ratio), max: knowledge.cycle.max * ratio, source };
  }
  return { typical, min: Math.max(1, typical * 0.6), max: typical * 1.7, source };
}

/** "Comes less often" stretches their expected cycle by this much. */
export const COMES_LESS_OFTEN_STRETCH = 1.5;

function stretchPrior(prior: CyclePrior | null, by: number): CyclePrior | null {
  if (!prior || by === 1) return prior;
  return { ...prior, typical: prior.typical * by, min: prior.min * by, max: prior.max * by };
}

/** Default rhythm for a visit with no named service. */
const GENERAL_PRIOR: CyclePrior = { typical: 30, min: 14, max: 60, source: "standard" };

/* ----------------------------- Priors ---------------------------------- */

export interface LearnedCycle {
  key: string;
  label: string;
  standardDays: number | null;
  ownerDays: number | null;
  /** This salon's measured median cycle, if at least MIN_CUSTOMERS_TO_LEARN customers have 2+ visits for it. */
  salonDays: number | null;
  customersMeasured: number;
}

export const MIN_CUSTOMERS_TO_LEARN = 5;

/**
 * Learns each service's real cycle in this salon: the median of each
 * customer's own median gap (so one very frequent customer can't skew it).
 */
export function learnSalonCycles(
  occasionsByCustomer: Map<string, Occasion[]>,
  ownerReturnDays: Record<string, number> = {},
  originalNames: Map<string, string> = new Map()
): Map<string, LearnedCycle> {
  const perService = new Map<string, number[]>();
  for (const occasions of occasionsByCustomer.values()) {
    const datesByService = new Map<string, DateKey[]>();
    for (const occ of occasions) {
      for (const key of occ.services) {
        const list = datesByService.get(key) ?? [];
        list.push(occ.date);
        datesByService.set(key, list);
      }
    }
    for (const [key, dates] of datesByService) {
      if (dates.length < 2) continue;
      const knowledge = getServiceKnowledge(key);
      if (knowledge && !knowledge.cycle) continue;
      const prior = knowledge?.cycle ? scalePrior(knowledge, knowledge.cycle.typical, "standard") : GENERAL_PRIOR;
      const gaps = gapsBetween(dates).filter((g) => g > 0 && g <= prior.max * 2.5);
      const m = median(gaps);
      if (m != null) {
        const list = perService.get(key) ?? [];
        list.push(m);
        perService.set(key, list);
      }
    }
  }

  const result = new Map<string, LearnedCycle>();
  const keys = new Set<string>([...perService.keys()]);
  for (const key of keys) {
    const knowledge = getServiceKnowledge(key);
    const medians = perService.get(key) ?? [];
    const original = originalNames.get(key) ?? null;
    const ownerDays = ownerDaysFor(key, original, ownerReturnDays);
    result.set(key, {
      key,
      label: labelForKey(key, original),
      standardDays: knowledge?.cycle?.typical ?? null,
      ownerDays,
      salonDays: medians.length >= MIN_CUSTOMERS_TO_LEARN ? Math.round(median(medians) as number) : null,
      customersMeasured: medians.length,
    });
  }
  return result;
}

function ownerDaysFor(key: string, original: string | null, ownerReturnDays: Record<string, number>): number | null {
  if (original) {
    const days = ownerReturnDays[normalizeServiceName(original)];
    if (days && days > 0) return days;
  }
  // An owner's "Haircut" setting applies to anything that maps to the same key.
  for (const [name, days] of Object.entries(ownerReturnDays)) {
    if (days > 0 && serviceKeyFor(name, {}) === key) return days;
  }
  return null;
}

/** The prior for a service: this salon's learned cycle, else the owner's setting, else standard knowledge. */
export function priorFor(key: string, learned: LearnedCycle | undefined, ownerDays: number | null): CyclePrior | null {
  const knowledge = getServiceKnowledge(key);
  if (knowledge && !knowledge.cycle) return null; // one-off services
  if (learned?.salonDays) return scalePrior(knowledge, learned.salonDays, "salon");
  if (ownerDays) return scalePrior(knowledge, ownerDays, "owner");
  if (knowledge?.cycle) return { ...knowledge.cycle, source: "standard" };
  if (key === "general") return GENERAL_PRIOR;
  return { ...GENERAL_PRIOR };
}

/* --------------------- What a visit is worth here ---------------------- */

/** What visits are worth in this salon, learned from its own paid bills. */
export interface TicketGuide {
  /** Median paid bill across the salon (10+ paid visits), else null. */
  salon: number | null;
  /** Median bill of paid visits that included a service (5+ of them), by service key. */
  byService: Record<string, number>;
}

export const EMPTY_TICKET_GUIDE: TicketGuide = { salon: null, byService: {} };
export const MIN_BILLS_FOR_SALON_TICKET = 10;
export const MIN_BILLS_FOR_SERVICE_TICKET = 5;

/** A typical bill by salon type: used only until the salon has bills or a price list of its own. */
export const STANDARD_TICKET: Record<"salon" | "parlour" | "unisex", number> = { salon: 200, parlour: 350, unisex: 300 };

export function learnTickets(occasionsByCustomer: Iterable<Occasion[]>): TicketGuide {
  const all: number[] = [];
  const perService = new Map<string, number[]>();
  for (const occs of occasionsByCustomer) {
    for (const o of occs) {
      if (!(o.amount > 0)) continue;
      all.push(o.amount);
      for (const key of o.services) {
        if (key === "general") continue;
        const list = perService.get(key) ?? [];
        list.push(o.amount);
        perService.set(key, list);
      }
    }
  }
  const byService: Record<string, number> = {};
  for (const [key, list] of perService) {
    if (list.length >= MIN_BILLS_FOR_SERVICE_TICKET) byService[key] = Math.round(median(list) as number);
  }
  return { salon: all.length >= MIN_BILLS_FOR_SALON_TICKET ? Math.round(median(all) as number) : null, byService };
}

const presetPriceCache = new Map<string, Map<string, number>>();

/** Preset price list of a salon type, by service key. */
function presetPrices(salonType: IntelContext["salonType"]): Map<string, number> {
  const type = salonType ?? "unisex";
  let map = presetPriceCache.get(type);
  if (!map) {
    map = new Map();
    for (const p of PRESET_SERVICES[type]) {
      const key = serviceKeyFor(p.name, { salonType: type });
      if (!map.has(key)) map.set(key, p.price);
    }
    presetPriceCache.set(type, map);
  }
  return map;
}

/** The owner's price for a service: the name as written first, then any price-list name that means the same service. */
export function priceFor(key: string, original: string | null, prices: Record<string, number> | undefined, salonType: IntelContext["salonType"]): number | null {
  if (!prices) return null;
  if (original) {
    const p = prices[normalizeServiceName(original)];
    if (p && p > 0) return p;
  }
  return pricesByKey(prices, salonType).get(key) ?? null;
}

const priceKeyCache = new WeakMap<object, Map<string, Map<string, number>>>();

/** The price list by service key (worked out once per list). Several lines for one service ("Haircut", "Haircut (senior stylist)"): the lowest is the usual one. */
function pricesByKey(prices: Record<string, number>, salonType: IntelContext["salonType"]): Map<string, number> {
  let perType = priceKeyCache.get(prices);
  if (!perType) {
    perType = new Map();
    priceKeyCache.set(prices, perType);
  }
  const type = salonType ?? "";
  let map = perType.get(type);
  if (!map) {
    map = new Map();
    for (const [name, price] of Object.entries(prices)) {
      if (!(price > 0)) continue;
      const k = serviceKeyFor(name, { salonType });
      const cur = map.get(k);
      if (cur == null || price < cur) map.set(k, price);
    }
    perType.set(type, map);
  }
  return map;
}

export interface TicketEstimate {
  ticket: number;
  basis: TicketBasis;
}

/**
 * What one visit by this customer is worth. Their own bills when they have
 * any; otherwise the best evidence available, in this order: their register
 * record, what this salon's bills for the same service come to, the owner's
 * price list, the salon's usual bill, a standard price for the salon type.
 * Never ₹0: a customer with no bill yet is still worth bringing back.
 */
export function estimateTicket(input: {
  averageTicket: number | null;
  register?: IntelCustomer["register"];
  /** Services of their latest visit (keys, with the name as written). */
  services: { key: string; original: string | null }[];
  tickets?: TicketGuide;
  prices?: Record<string, number>;
  salonType: IntelContext["salonType"];
}): TicketEstimate {
  if (input.averageTicket != null && input.averageTicket > 0) return { ticket: input.averageTicket, basis: "own" };
  const reg = input.register;
  if (reg?.spend && reg.spend > 0 && reg.visits && reg.visits > 0) {
    const perVisit = reg.spend / reg.visits;
    if (perVisit >= 20 && perVisit <= 50000) return { ticket: Math.round(perVisit), basis: "register" };
  }
  const named = input.services.filter((s) => s.key !== "general");
  const learned = named.map((s) => input.tickets?.byService[s.key]).filter((v): v is number => v != null && v > 0);
  if (learned.length) return { ticket: Math.round(learned.reduce((a, b) => a + b, 0) / learned.length), basis: "salon_service" };
  const listed = named.map((s) => priceFor(s.key, s.original, input.prices, input.salonType)).filter((v): v is number => v != null && v > 0);
  if (listed.length) return { ticket: Math.round(listed.reduce((a, b) => a + b, 0)), basis: "price_list" };
  if (input.tickets?.salon && input.tickets.salon > 0) return { ticket: input.tickets.salon, basis: "salon" };
  const presets = presetPrices(input.salonType);
  const standard = named.map((s) => presets.get(s.key)).filter((v): v is number => v != null && v > 0);
  if (standard.length) return { ticket: Math.round(standard.reduce((a, b) => a + b, 0)), basis: "standard" };
  return { ticket: STANDARD_TICKET[input.salonType ?? "unisex"], basis: "standard" };
}

/** "estimated from your price list" etc., for screens. Empty for a customer's own bills. */
export function ticketBasisText(basis: TicketBasis | null | undefined): string {
  switch (basis) {
    case "register":
      return "from your register";
    case "salon_service":
      return "what this service usually bills here";
    case "price_list":
      return "from your price list";
    case "salon":
      return "your usual bill";
    case "standard":
      return "a typical price, until you have bills";
    default:
      return "";
  }
}

/* ------------------------ Per-customer analysis ------------------------ */

function usualWeekday(occasions: Occasion[], timeZone: string): number | null {
  if (occasions.length < 3) return null;
  const counts = new Array(7).fill(0);
  for (const o of occasions) counts[getZonedParts(new Date(o.at), timeZone).weekday]++;
  const max = Math.max(...counts);
  return max / occasions.length >= 0.4 && max >= 2 ? counts.indexOf(max) : null;
}

function usualTime(occasions: Occasion[], timeZone: string): CustomerInsight["usualTime"] {
  if (occasions.length < 3) return null;
  const bands = { morning: 0, afternoon: 0, evening: 0 };
  for (const o of occasions) {
    const h = getZonedParts(new Date(o.at), timeZone).hour;
    if (h < 12) bands.morning++;
    else if (h < 17) bands.afternoon++;
    else bands.evening++;
  }
  const [band, count] = Object.entries(bands).sort((a, b) => b[1] - a[1])[0];
  return count / occasions.length >= 0.5 ? (band as CustomerInsight["usualTime"]) : null;
}

function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export interface AnalyzeCustomerInput {
  customer: IntelCustomer;
  visits: IntelVisit[];
  ctx: IntelContext;
  learned: Map<string, LearnedCycle>;
}

export function analyzeCustomer(input: AnalyzeCustomerInput): CustomerInsight {
  const { insight, occasions } = analyzeCustomerWithOccasions(input);
  return applyOverride(applySalonSignals(insight, occasions, input.ctx), input.ctx);
}

/** Why the owner's correction blocks reminders right now, or null. */
export function overrideBlock(override: CustomerOverride | null | undefined, today: DateKey): string | null {
  if (!override) return null;
  if (override.kind === "moved_away") return "You marked them as moved away";
  if (override.kind === "do_not_remind") return "You asked not to remind them";
  if (override.kind === "pause" && (!override.until || override.until >= today)) return override.until ? `Reminders paused until ${override.until}` : "Reminders paused";
  return null;
}

/** Applies the owner's correction ("moved away", "don't remind", "pause") to a customer's insight. */
export function applyOverride(insight: CustomerInsight, ctx: Pick<IntelContext, "now" | "timeZone" | "overrides">): CustomerInsight {
  const override = ctx.overrides?.get(insight.customer.id) ?? null;
  if (!override) return insight;
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const out: CustomerInsight = { ...insight, override };
  if (override.kind === "moved_away" && insight.occasions > 0) {
    Object.assign(out, {
      status: "lost",
      stillWithUs: 0,
      returnThisWeek: 0,
      expectedYearValue: 0,
      monthlyAtRisk: 0,
      nextVisit: null,
      segment: "lost",
      warnings: [],
      reasons: [...insight.reasons, "You marked them as moved away"],
    });
  }
  if (override.kind === "comes_less_often") out.reasons = [...insight.reasons, "You said they come less often, so Accelio expects longer gaps"];
  const block = overrideBlock(override, today);
  if (block) {
    out.blockedReason = block;
    out.reminderGain = 0;
    out.canRemindNow = false;
    if (override.kind === "moved_away") out.reminderPotential = 0;
  }
  return out;
}

/** The rhythm analysis plus the visit days it was built from (for the salon-wide signals pass). */
export function analyzeCustomerWithOccasions({ customer, visits, ctx, learned }: AnalyzeCustomerInput): { insight: CustomerInsight; occasions: Occasion[] } {
  // Owner said "comes less often than you think": stretch what's normal for them.
  const stretch = ctx.overrides?.get(customer.id)?.kind === "comes_less_often" ? COMES_LESS_OFTEN_STRETCH : 1;
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const originalByKey = new Map<string, string>();
  const keyFor = (v: IntelVisit) => {
    const key = serviceKeyFor(v.service, { gender: customer.gender, salonType: ctx.salonType });
    if (v.service && !originalByKey.has(key)) originalByKey.set(key, v.service);
    return key;
  };
  const occasions = groupOccasions(visits, ctx.timeZone, keyFor);
  const visitKeys = visits.map(keyFor);
  const totalSpent = occasions.reduce((a, o) => a + o.amount, 0);
  const paid = occasions.filter((o) => o.amount > 0);
  const averageTicket = paid.length ? paid.reduce((a, o) => a + o.amount, 0) / paid.length : null;
  // What the register knew before Accelio: its visit count stands in for the visits Accelio never saw.
  // The register covers everything up to its last-visit date. A visit Accelio holds on or before that
  // date (an upload of old bills, say) is one the register already counted, not an extra one.
  const register = customer.register ?? null;
  const importedCount = occasions.filter((o) => o.imported).length;
  let registerDate: DateKey | null = null;
  for (const o of occasions) if (o.imported || o.registered) registerDate = o.date;
  const seen = occasions.filter((o) => !o.imported);
  const seenBefore = registerDate ? seen.filter((o) => o.date <= (registerDate as DateKey)) : [];
  const seenAfter = seen.length - seenBefore.length;
  const registerVisits = register?.visits && register.visits > 0 ? Math.round(register.visits) : 0;
  const before = Math.max(importedCount + seenBefore.length, registerVisits);
  const knownVisits = seenAfter + before;
  /** Visits the register knows of that Accelio holds no day for. */
  const registerExtra = before - importedCount - seenBefore.length;
  /** The register's lifetime spend that isn't already in Accelio's own bills. */
  const registerSpendExtra = register?.spend && register.spend > 0 ? Math.max(0, register.spend - seenBefore.reduce((a, o) => a + o.amount, 0)) : 0;

  const empty: CustomerInsight = {
    customer,
    occasions: 0,
    firstDate: null,
    lastDate: null,
    lastVisitAt: null,
    daysSince: null,
    cycle: null,
    status: null,
    stillWithUs: 0,
    returnThisWeek: 0,
    averageTicket: null,
    totalSpent: 0,
    visitsPerYear: null,
    expectedYearValue: 0,
    monthlyAtRisk: 0,
    services: [],
    focus: null,
    usualWeekday: null,
    usualTime: null,
    reminderGain: 0,
    reminderPotential: 0,
    canRemindNow: false,
    blockedReason: "No visits yet",
    reasons: [],
  };
  if (occasions.length === 0) return { insight: empty, occasions };

  // Per-service rhythm.
  const services: ServiceInsight[] = [];
  const serviceKeys = new Set(occasions.flatMap((o) => o.services));
  for (const key of serviceKeys) {
    const withService = occasions.filter((o) => o.services.includes(key));
    const dates = withService.map((o) => o.date);
    const lastDate = dates[dates.length - 1];
    const daysSince = Math.max(0, daysBetweenDateKeys(lastDate, today));
    const original = originalByKey.get(key) ?? null;
    const prior = stretchPrior(priorFor(key, learned.get(key), ownerDaysFor(key, original, ctx.ownerReturnDays ?? {})), stretch);
    const cycle = prior ? estimateCycle(gapsBetween(dates), prior) : null;
    const amounts = visits
      .filter((v, i) => visitKeys[i] === key && v.amount && v.amount > 0)
      .map((v) => v.amount as number);
    const knowledge = getServiceKnowledge(key);
    // The register's count belongs to the service it named (their usual one).
    const known = withService.length + (registerExtra > 0 && withService.some((o) => o.imported || o.registered) ? registerExtra : 0);
    const alive = cycle ? stillWithUs(daysSince, cycle, known) : 0;
    const service: ServiceInsight = {
      key,
      label: labelForKey(key, original),
      discreet: knowledge?.discreet ?? false,
      occasions: withService.length,
      lastDate,
      daysSince,
      cycle,
      status: cycle ? returnStatus(daysSince, cycle, alive) : null,
      averageAmount: amounts.length ? amounts.reduce((a, b) => a + b, 0) / amounts.length : null,
    };
    if (known > withService.length) service.knownVisits = known;
    services.push(service);
  }

  // Overall rhythm: the most frequent of their cyclical services anchors the prior.
  const dates = occasions.map((o) => o.date);
  const lastDate = dates[dates.length - 1];
  const daysSince = Math.max(0, daysBetweenDateKeys(lastDate, today));
  const cyclical = services.filter((s) => s.cycle).sort((a, b) => (a.cycle as Cycle).days - (b.cycle as Cycle).days);
  const anchorCycle = cyclical.length
    ? (cyclical.find((s) => s.occasions >= 2) ?? cyclical[cyclical.length - 1]).cycle
    : null;
  const overallPrior: CyclePrior = anchorCycle
    ? { typical: anchorCycle.days, min: Math.max(1, anchorCycle.low * 0.8), max: anchorCycle.high * 1.3, source: anchorCycle.source === "salon" ? "salon" : anchorCycle.source === "owner" ? "owner" : "standard" }
    : GENERAL_PRIOR;
  const cycle = estimateCycle(gapsBetween(dates), stretchPrior(overallPrior, stretch) as CyclePrior);
  // A customer is still yours if ANY of their rhythms says so: someone who
  // trims their beard every 12 days but is only just due a haircut hasn't left.
  let alive = stillWithUs(daysSince, cycle, knownVisits);
  let status = returnStatus(daysSince, cycle, alive);
  for (const s of services) {
    if (!s.cycle) continue;
    const a = stillWithUs(s.daysSince, s.cycle, s.knownVisits ?? s.occasions);
    if (a > alive) {
      alive = a;
      status = returnStatus(s.daysSince, s.cycle, a);
    }
  }
  const visitsPerYear = Math.min(52, 365 / cycle.days);
  // A customer with no bill of their own (register import, quick visit) is still worth something.
  const latest = occasions[occasions.length - 1];
  const worth = estimateTicket({
    averageTicket,
    register,
    services: latest.services.map((key) => ({ key, original: originalByKey.get(key) ?? null })),
    tickets: ctx.tickets,
    prices: ctx.prices,
    salonType: ctx.salonType,
  });
  const ticket = worth.ticket;
  const tenure: Tenure = ctx.history
    ? tenureOf(occasions, ctx.history, register?.visits)
    : registerDate != null || (register?.visits ?? 0) > 0
      ? tenureOf(occasions, { warmupUntil: null }, register?.visits)
      : "new";

  // The service most worth a reminder: due/overdue first, then the shortest cycle.
  const statusRank: Record<ReturnStatus, number> = { overdue: 0, due: 1, slipping: 2, due_soon: 3, lost: 4, early: 5 };
  const focus =
    [...services]
      .filter((s) => s.status && s.status !== "early")
      .sort((a, b) => statusRank[a.status as ReturnStatus] - statusRank[b.status as ReturnStatus] || (a.cycle?.days ?? 999) - (b.cycle?.days ?? 999))[0] ?? null;

  const timingStatus = focus?.status ?? status;
  const timingAlive = focus?.cycle ? stillWithUs(focus.daysSince, focus.cycle, focus.knownVisits ?? focus.occasions) : alive;
  const uplift = effectiveUplift(ctx.measuredUplift);
  const gain = ticket * Math.max(alive, timingAlive) * uplift * REMINDER_TIMING_FACTOR[timingStatus];

  const blockedReason = outreachBlock(customer, timingStatus, ctx);

  const weekday = usualWeekday(occasions, ctx.timeZone);
  const time = usualTime(occasions, ctx.timeZone);

  const reasons: string[] = [];
  const anchor = focus ?? null;
  if (anchor?.cycle) {
    const name = anchor.key === "general" ? "visits" : anchor.label;
    reasons.push(
      `${anchor.occasions >= 2 ? `Comes about every ${anchor.cycle.days} days` : `${name} is usually needed every ${anchor.cycle.days} days`}${anchor.key === "general" ? "" : anchor.occasions >= 2 ? ` for ${name}` : ""}; last time ${anchor.daysSince} days ago`
    );
  } else {
    reasons.push(`${occasions.length >= 2 ? "Usually comes" : "Customers like them usually come"} every ${cycle.days} days; last visit ${daysSince} days ago`);
  }
  if (averageTicket) reasons.push(`Spends about ${rupees(averageTicket)} a visit`);
  else reasons.push(`A visit is worth about ${rupees(ticket)} (${ticketBasisText(worth.basis)})`);
  if (occasions.length >= 5) reasons.push(`Regular: ${occasions.length} visits`);
  else if (importedCount === occasions.length) reasons.push(before > 1 ? `${before} visits in your register; no bill in Accelio yet` : "From your register; no bill in Accelio yet");
  else if (registerExtra > 0) reasons.push(`${registerVisits} visits in your register before Accelio`);
  else if (occasions.length === 1) reasons.push(tenure === "unknown" ? "One bill in Accelio so far (may be an old customer)" : "Came once so far");
  if (weekday != null) reasons.push(`Usually comes on ${WEEKDAY_NAMES[weekday]}s`);

  const insight: CustomerInsight = {
    customer,
    occasions: occasions.length,
    firstDate: dates[0],
    lastDate,
    lastVisitAt: visits.reduce<string | null>((latest, v) => (latest === null || v.at > latest ? v.at : latest), null),
    daysSince,
    cycle,
    status,
    stillWithUs: alive,
    returnThisWeek: returnWithin(daysSince, 7, cycle, knownVisits),
    averageTicket,
    totalSpent,
    visitsPerYear,
    expectedYearValue: ticket * visitsPerYear * alive,
    monthlyAtRisk: status === "overdue" || status === "slipping" ? ticket * Math.min(30 / cycle.days, 4) : 0,
    services: services.sort((a, b) => b.occasions - a.occasions),
    focus,
    usualWeekday: weekday,
    usualTime: time,
    reminderGain: blockedReason ? 0 : gain,
    reminderPotential: gain,
    canRemindNow: blockedReason === null && gain > 0,
    blockedReason,
    reasons,
    valueTicket: ticket,
    ticketBasis: worth.basis,
    tenure,
  };
  if (knownVisits > occasions.length) insight.knownVisits = knownVisits;
  if (registerSpendExtra > 0) insight.registerSpend = registerSpendExtra;
  return { insight, occasions };
}

/**
 * Adds the salon-aware signals (next-visit range, warnings, group, favourite
 * staff, first-timer nudge) to a customer's insight. A first-timer inside
 * their nudge window becomes worth reminding even though they're not "due".
 */
export function applySalonSignals(insight: CustomerInsight, occasions: Occasion[], ctx: IntelContext): CustomerInsight {
  if (insight.occasions === 0) return { ...insight, nextVisit: null, warnings: [], segment: null, favouriteStaff: null, secondVisit: null };
  const salon = ctx.salon ?? EMPTY_SALON_SIGNALS;
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const anchor = insight.focus?.cycle ? insight.focus : null;
  const cycle = anchor?.cycle ?? insight.cycle;
  const lastDate = anchor?.lastDate ?? insight.lastDate;
  const fav = favouriteStaffOf(occasions);
  const nextVisit =
    cycle && lastDate
      ? nextVisitWindow({
          lastDate,
          cycle,
          status: insight.status,
          usualWeekday: insight.usualWeekday,
          today,
          salaryLift: salon.salaryLift,
          salonType: ctx.salonType,
          plain: ctx.adjustRanges === false,
        })
      : null;
  const warnings = earlyWarnings({
    occasions,
    status: insight.status,
    today,
    favouriteStaff: fav?.staff ?? null,
    latestRating: ctx.ratings?.get(insight.customer.id) ?? null,
    salon,
  });
  const segment = customerSegment({
    occasions,
    status: insight.status,
    daysSince: insight.daysSince,
    stillWithUs: insight.stillWithUs,
    expectedYearValue: insight.expectedYearValue,
    averageTicket: insight.averageTicket,
    visitsPerYear: insight.visitsPerYear,
    salon,
    tenure: insight.tenure,
    knownVisits: insight.knownVisits,
  });
  // The second-visit nudge is for customers Accelio knows are new. An old regular's first bill here is not a first visit.
  const trulyNew = (insight.tenure ?? "new") === "new" && visitsKnown(insight) === 1;
  const secondVisit = trulyNew && insight.firstDate ? secondVisitPlan(insight.firstDate, cycle?.days ?? null, salon) : null;

  const out: CustomerInsight = { ...insight, nextVisit, warnings, segment, favouriteStaff: fav?.staff ?? null, secondVisit };
  const reasons = [...insight.reasons];
  if (secondVisit && inSecondVisitWindow(secondVisit, today) && insight.status !== "lost") {
    const nudgeGain = ticketOf(insight) * insight.stillWithUs * effectiveUplift(ctx.measuredUplift) * 1.2;
    out.reminderPotential = Math.max(insight.reminderPotential, nudgeGain);
    reasons.push(`First visit ${insight.daysSince} days ago: new customers here usually come back within ${secondVisit.typicalGap} days`);
    const block = outreachBlock(insight.customer, "due", ctx);
    out.blockedReason = block;
    out.reminderGain = block ? 0 : out.reminderPotential;
    out.canRemindNow = block === null && out.reminderPotential > 0;
  }
  for (const w of warnings) if (w.severity >= 2) reasons.push(w.text);
  out.reasons = reasons;
  return out;
}

/**
 * Applies what Accelio learned from past sends: the customer's best send
 * hour, and the reminder effect measured for their group. A group that
 * comes back just as often without reminders stops getting them.
 */
export function applyLearning(
  insight: CustomerInsight,
  learning: { perSegment: { segment: string; uplift: number | null; comesAnyway: boolean }[] } | null | undefined,
  sendTime: { hour: number; reason: string } | null | undefined,
  ctx: Pick<IntelContext, "measuredUplift">
): CustomerInsight {
  const out: CustomerInsight = { ...insight, sendHour: sendTime?.hour ?? insight.sendHour ?? null, sendReason: sendTime?.reason ?? insight.sendReason ?? null };
  if (!learning || !insight.segment || insight.occasions === 0) return out;
  const seg = learning.perSegment.find((s) => s.segment === insight.segment);
  if (!seg || seg.uplift == null) return out;
  if (seg.comesAnyway) {
    return {
      ...out,
      reminderPotential: 0,
      reminderGain: 0,
      canRemindNow: false,
      blockedReason: "Comes back without reminders (measured)",
      reasons: [...insight.reasons, "Customers like them come back just as often without a reminder, so Accelio saves the message"],
    };
  }
  const base = effectiveUplift(ctx.measuredUplift);
  const factor = Math.max(0.2, Math.min(3, Math.max(0.01, seg.uplift) / base));
  const potential = insight.reminderPotential * factor;
  return {
    ...out,
    reminderPotential: potential,
    reminderGain: insight.blockedReason ? 0 : potential,
    canRemindNow: insight.blockedReason === null && potential > 0,
  };
}

/** Why a reminder can't go now (consent, recently messaged, not due), or null. */
export function outreachBlock(
  customer: Pick<IntelCustomer, "canMessage" | "lastMessagedAt">,
  timingStatus: ReturnStatus,
  ctx: Pick<IntelContext, "now" | "timeZone" | "cooldownDays">
): string | null {
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const cooldown = ctx.cooldownDays ?? 7;
  const messagedDaysAgo = customer.lastMessagedAt
    ? daysBetweenDateKeys(businessDateKey(new Date(customer.lastMessagedAt), ctx.timeZone), today)
    : null;
  if (!customer.canMessage) return "Hasn't agreed to WhatsApp messages";
  if (messagedDaysAgo != null && messagedDaysAgo < cooldown)
    return `Messaged ${messagedDaysAgo === 0 ? "today" : `${messagedDaysAgo} day${messagedDaysAgo === 1 ? "" : "s"} ago`}`;
  if (REMINDER_TIMING_FACTOR[timingStatus] === 0) return "Not due yet";
  return null;
}

/**
 * Re-checks a stored insight against the customer as they are now (consent
 * may have changed, a reminder may have gone out since it was computed).
 */
export function refreshOutreach(insight: CustomerInsight, customer: IntelCustomer, ctx: Pick<IntelContext, "now" | "timeZone" | "cooldownDays">): CustomerInsight {
  if (insight.occasions === 0) return { ...insight, customer };
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const nudging = insight.secondVisit && insight.status !== "lost" && inSecondVisitWindow(insight.secondVisit, today);
  const timingStatus = nudging ? "due" : (insight.focus?.status ?? insight.status ?? "early");
  const blockedReason = overrideBlock(insight.override, today) ?? outreachBlock(customer, timingStatus, ctx);
  const gain = insight.reminderPotential ?? 0;
  return {
    ...insight,
    customer,
    blockedReason,
    reminderGain: blockedReason ? 0 : gain,
    canRemindNow: blockedReason === null && gain > 0,
  };
}

/** The day before their usual weekday, as a weekday index, or null. */
export function bestReminderWeekday(insight: Pick<CustomerInsight, "usualWeekday">): number | null {
  return insight.usualWeekday == null ? null : (insight.usualWeekday + 6) % 7;
}
