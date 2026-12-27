/**
 * Smart offers: studies a salon's own sales, prices, customers and past
 * results, then decides which offers to run, for whom, at what discount,
 * and what each is expected to earn after the discount it gives away.
 *
 * Pure (no Supabase): everything comes in through PlannerInput, so it can
 * be unit-tested and re-run on the server at launch time.
 *
 * The money rule behind every number: an offer earns only from visits it
 * CAUSES. Customers who would have come anyway still use the discount, so
 * that discount is counted as a cost. Plans that don't pay for themselves
 * are dropped, and every customer gets at most one offer at a time.
 */

import { addDaysToDateKey, daysBetweenDateKeys, parseDateKey, type DateKey } from "@/lib/dates";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { ticketOf as valueTicketOf, visitsKnown, type CustomerInsight } from "@/lib/intelligence/engine";
import type { ServicePair, WeekdayProfile } from "@/lib/intelligence/business";
import type { ServiceTrend } from "@/lib/intelligence/owner";
import type { QuietSlot } from "@/lib/intelligence/busy-hours";
import type { UpcomingMoment } from "@/lib/intelligence/seasons";
import type { StoredLearning } from "@/lib/intelligence/learning";
import type { CustomerSegment } from "@/lib/intelligence/signals";
import { DEFAULT_TEMPLATES } from "@/lib/templates/catalog";

/* ------------------------------- Types --------------------------------- */

export type OfferType =
  | "win_back"
  | "second_visit"
  | "slow_day"
  | "cross_sell"
  | "revive_service"
  | "festival"
  | "gold_thanks"
  | "prepaid_pack";

export type OfferLanguage = "en" | "hi" | "hinglish" | "bn";

export const OFFER_TYPE_LABELS: Record<OfferType, { en: string; hi: string; hint: string }> = {
  win_back: { en: "Win back regulars", hi: "पुराने customers वापस", hint: "Regulars who stopped coming, while a reminder still works." },
  second_visit: { en: "Second visit", hi: "दूसरी विज़िट", hint: "New customers: a second visit is what turns them into regulars." },
  slow_day: { en: "Fill a slow day", hi: "ख़ाली दिन भरें", hint: "Move visits to your quietest day and hours." },
  cross_sell: { en: "Add-on offer", hi: "साथ में एक और सर्विस", hint: "Customers coming anyway: add the service others buy with it." },
  revive_service: { en: "Bring back a service", hi: "सर्विस फिर से चलाएँ", hint: "A service that's selling less than before." },
  festival: { en: "Festival combo", hi: "त्योहार कॉम्बो", hint: "A combo priced from your own price list, ahead of the rush." },
  gold_thanks: { en: "Thank your best regulars", hi: "सबसे अच्छे customers को धन्यवाद", hint: "No discount: a small gift keeps your best customers." },
  prepaid_pack: { en: "Prepaid pack", hi: "प्रीपेड पैक", hint: "Cash now, and regulars locked in for months." },
};

export interface PlannerService {
  name: string;
  price: number;
  /** Knowledge key (engine serviceKeyFor), e.g. "haircut_men". */
  key: string;
  /** Never named in messages when the salon uses discreet reminders (waxing, threading…). */
  discreet?: boolean;
}

/** One launched smart offer, measured against its own hold-back group. */
export interface PastOfferResult {
  type: OfferType;
  discountPercent: number;
  offered: number;
  offeredReturned: number;
  heldBack: number;
  heldReturned: number;
}

export interface PlannerInput {
  today: DateKey;
  salonType: "salon" | "parlour" | "unisex" | null;
  salonName?: string;
  customers: CustomerInsight[];
  services: PlannerService[];
  pairs: ServicePair[];
  trends: ServiceTrend[];
  weekdays: WeekdayProfile[];
  quietSlots?: QuietSlot[];
  closedDays?: number[];
  moments: UpcomingMoment[];
  learning: StoredLearning | null;
  /** Reminder uplift measured from the salon's hold-back group (0..1), if known. */
  measuredUplift: number | null;
  pastResults: PastOfferResult[];
  /** Share of each offer's audience held back to measure it (0..50). */
  holdoutPercent: number;
  /** Discreet reminders: never name discreet services in a message. */
  discreet: boolean;
  language: OfferLanguage;
  /** ₹ per marketing WhatsApp message including GST. */
  messageCost?: number;
}

export interface OfferMechanic {
  /** percent_off: % off; addon_off: % off an extra service; combo: fixed price; gift: free add-on; pack: pay n−1 get n. */
  kind: "percent_off" | "addon_off" | "combo" | "gift" | "pack";
  percent: number;
  service?: string;
  addOn?: string;
  comboServices?: string[];
  comboPrice?: number;
  comboFullPrice?: number;
  packSize?: number;
  weekday?: number;
  hours?: { from: number; to: number } | null;
}

export interface OfferExpectation {
  /** People messaged (after the hold-back is taken out). */
  messaged: number;
  /** Visits (or add-ons) the offer itself is expected to cause. */
  extraVisits: number;
  /** Customers in the audience likely to come in the window anyway. */
  comingAnyway: number;
  /** ₹ from the extra visits, after their discount. */
  extraSales: number;
  /** ₹ of discount given to people who'd have come anyway (plus gifts). */
  discountCost: number;
  messageCost: number;
  /** extraSales − discountCost − messageCost. */
  net: number;
  low: number;
  high: number;
  /** For packs: cash collected up front. */
  cashUpfront?: number;
}

export interface OfferOption {
  percent: number;
  expected: OfferExpectation;
  recommended: boolean;
  /** The offer line at this discount, in the salon's WhatsApp language. */
  offerText?: string;
}

export interface OfferPlan {
  /** Stable for the day: type + what it's about (re-planned and matched at launch). */
  key: string;
  type: OfferType;
  title: string;
  titleHi: string;
  /** "14 regulars who stopped coming" */
  audience: string;
  customerIds: string[];
  /** Customer groups in the audience, biggest first. */
  segments: { segment: CustomerSegment | "other"; count: number }[];
  mechanic: OfferMechanic;
  /** The line that goes into the approved offer template ({{3}}), in the salon's WhatsApp language. */
  offerText: string;
  /** English version for the owner's screen. */
  offerTextEn: string;
  validFrom: DateKey;
  validTo: DateKey;
  /** Day and hour to send. */
  sendOn: DateKey;
  sendHour: number | null;
  expected: OfferExpectation;
  /** Other discounts the owner can pick (the recommended one first). */
  options: OfferOption[];
  confidence: "high" | "medium" | "low";
  /** Evidence from this salon's data, in plain words. */
  why: string[];
  /** Who was left out and why. */
  guardrails: string[];
  /** Customer names for the "who" list (first 30). */
  sampleNames: string[];
}

export interface PriceAdvice {
  service: string;
  kind: "visits_fell" | "accepted";
  text: string;
}

export interface OfferStudy {
  customers: number;
  reachable: number;
  visits120: number;
  sales120: number;
  averageTicket: number | null;
  slowDay: string | null;
  topServices: string[];
  learnedDiscount: string | null;
  measured: boolean;
}

export interface OfferPlanResult {
  enoughData: boolean;
  notEnoughReason: string | null;
  study: OfferStudy;
  plans: OfferPlan[];
  priceAdvice: PriceAdvice[];
  /** Offer ideas that were checked and dropped, with the reason. */
  skipped: { type: OfferType; reason: string }[];
}

/* ----------------------------- Constants ------------------------------- */

export const MIN_CUSTOMERS_FOR_OFFERS = 15;
export const MIN_AUDIENCE = 5;
export const MAX_AUDIENCE = 300;
/** Share of people coming anyway who actually use a discount they were sent. */
export const ANYWAY_REDEEM_SHARE = 0.8;
/** ₹0.86 Meta marketing rate + 18% GST. */
export const DEFAULT_MESSAGE_COST = 1.02;
export const COOLDOWN_DAYS = 7;

/** Expected extra return chance at a 15% offer, before this salon's own results adjust it. */
export const DEFAULT_TYPE_UPLIFT: Record<OfferType, number> = {
  win_back: 0.12,
  second_visit: 0.12,
  slow_day: 0.08,
  cross_sell: 0.2,
  revive_service: 0.08,
  festival: 0.1,
  gold_thanks: 0.06,
  prepaid_pack: 0.07,
};

/** Discount choices tried for each type (percent). */
const LADDER: Record<OfferType, number[]> = {
  win_back: [10, 15, 20, 25],
  second_visit: [10, 15, 20],
  slow_day: [10, 15, 20],
  cross_sell: [20, 30, 40],
  revive_service: [10, 15, 20],
  festival: [10, 12, 15],
  gold_thanks: [0],
  prepaid_pack: [0],
};

const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
const WEEKDAYS_BN = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ------------------------------ Helpers -------------------------------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (n: number) => Math.round(n);
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function shortDay(d: DateKey): string {
  const { month, day } = parseDateKey(d);
  return `${day} ${MONTHS[month - 1]}`;
}

function weekdayOfKey(d: DateKey): number {
  const { year, month, day } = parseDateKey(d);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function hourText(h: number): string {
  const hh = ((h + 11) % 12) + 1;
  return `${hh} ${h < 12 ? "am" : "pm"}`;
}

/** Chance they come within `days` without any message, from their 7-day chance. */
export function baselineWithin(c: Pick<CustomerInsight, "returnThisWeek">, days: number): number {
  const week = clamp(c.returnThisWeek ?? 0, 0, 0.99);
  return clamp(1 - Math.pow(1 - week, days / 7), 0, 0.95);
}

/** How much a discount size changes the response (15% = 1). */
export function discountResponse(percent: number): number {
  if (percent <= 0) return 0.6;
  return clamp(0.7 + 0.02 * percent, 0.75, 1.3);
}

/** Can we send this customer an offer right now? */
export function reachable(c: CustomerInsight, today: DateKey): boolean {
  if (!c.customer.canMessage) return false;
  if (!normalizePhoneForWhatsApp(c.customer.phone)) return false;
  const o = c.override;
  if (o && (o.kind === "do_not_remind" || o.kind === "moved_away")) return false;
  if (o && o.kind === "pause" && o.until && o.until >= today) return false;
  if (c.customer.lastMessagedAt) {
    const last = c.customer.lastMessagedAt.slice(0, 10) as DateKey;
    if (daysBetweenDateKeys(last, today) < COOLDOWN_DAYS) return false;
  }
  return true;
}

/** Likely back within a week anyway (and not overdue): don't spend a discount on them. */
export function comingAnyway(c: CustomerInsight): boolean {
  return c.returnThisWeek >= 0.5 && (c.status === "early" || c.status === "due_soon" || c.status === "due");
}

/** Their own average bill, else Accelio's estimate for them, else the salon's usual bill. */
function ticketOf(c: CustomerInsight, fallback: number): number {
  return valueTicketOf(c, fallback);
}

/**
 * How much a salon's own result counts against the default, as a number of
 * customers. A comparison is only as good as its smaller group: 100 offered
 * against 5 kept aside tells you little, so it is counted as about 24, not
 * 100. (For the usual 80/20 split this equals the number offered.)
 */
export function evidenceWeight(offered: number, heldBack: number): number {
  if (offered <= 0 || heldBack <= 0) return 0;
  return 5 / (1 / offered + 1 / heldBack);
}

/** This salon's measured effect for a type, blended with the default (20 customers of weight). */
export function typeFactor(type: OfferType, past: PastOfferResult[], measuredUplift: number | null): { factor: number; measured: boolean; evidence: string | null } {
  const runs = past.filter((p) => p.type === type && p.offered >= 1 && p.heldBack >= 1);
  const offered = sum(runs.map((r) => r.offered));
  const held = sum(runs.map((r) => r.heldBack));
  const def = DEFAULT_TYPE_UPLIFT[type];
  if (offered >= 20 && held >= 5) {
    const offeredReturned = sum(runs.map((r) => r.offeredReturned));
    const heldReturned = sum(runs.map((r) => r.heldReturned));
    const measured = offeredReturned / offered - heldReturned / held;
    const weight = evidenceWeight(offered, held);
    const blended = (weight * measured + 20 * def) / (weight + 20);
    // "Measured" (a tighter ₹ range, higher confidence) only when the groups are big enough to rule out chance, either way.
    const range = upliftRange(offeredReturned, offered, heldReturned, held);
    const settled = range.low > 0 || range.high - range.low <= 0.3;
    return {
      factor: clamp(blended / def, 0.3, 2.5),
      measured: settled,
      evidence:
        `Your last ${runs.length === 1 ? "offer" : `${runs.length} offers`} of this kind: ${Math.round((offeredReturned / offered) * 100)}% came back vs ${Math.round((heldReturned / held) * 100)}% of those held back` +
        (settled ? "." : ` (only ${held} kept aside, so Accelio gives this little weight).`),
    };
  }
  if (measuredUplift != null && (type === "win_back" || type === "second_visit" || type === "revive_service")) {
    return { factor: clamp(measuredUplift / 0.15, 0.6, 1.6), measured: true, evidence: `Your reminders bring back ${Math.round(measuredUplift * 100)} more in every 100 than no reminder (measured with your hold-back group).` };
  }
  return { factor: 1, measured: false, evidence: null };
}

/** Segment adjustment from what the salon's reminders did per group. */
function segmentFactor(segment: CustomerSegment | null | undefined, learning: StoredLearning | null): number {
  if (!segment || !learning) return 1;
  const all = learning.perSegment.find((s) => s.segment === "all");
  const seg = learning.perSegment.find((s) => s.segment === segment);
  if (!all?.uplift || seg?.uplift == null || all.uplift <= 0) return 1;
  return clamp(seg.uplift / all.uplift, 0.4, 1.8);
}

/* --------------------------- Offer wording ----------------------------- */

interface Wording {
  service?: string;
  addOn?: string;
  percent: number;
  until: DateKey;
  weekday?: number;
  hours?: { from: number; to: number } | null;
  combo?: string[];
  comboPrice?: number;
  save?: number;
  momentName?: string;
  packSize?: number;
}

/** The {{3}} line for each offer type, in each WhatsApp language. Kept short: it sits inside the approved template. */
export function offerLine(type: OfferType, w: Wording, lang: OfferLanguage): string {
  const p = w.percent;
  const until = shortDay(w.until);
  const svc = w.service ?? null;
  const day = w.weekday != null ? w.weekday : null;
  const hrs = w.hours ? `${hourText(w.hours.from)}–${hourText(w.hours.to)}` : null;
  switch (type) {
    case "win_back":
      if (lang === "hi") return `आपकी अगली विज़िट पर ${p}% छूट, ${until} तक`;
      if (lang === "hinglish") return `aapke agle visit par ${p}% off, ${until} tak`;
      if (lang === "bn") return `আপনার পরের ভিজিটে ${p}% ছাড়, ${until} পর্যন্ত`;
      return `${p}% off your next visit, till ${until}`;
    case "second_visit":
      if (lang === "hi") return `${until} तक दोबारा आएँ तो ${p}% छूट`;
      if (lang === "hinglish") return `${until} tak dobara aayein to ${p}% off`;
      if (lang === "bn") return `${until} এর মধ্যে আবার এলে ${p}% ছাড়`;
      return `${p}% off your second visit if you come by ${until}`;
    case "slow_day": {
      const d = day ?? 2;
      if (lang === "hi") return `इस ${WEEKDAYS_HI[d]}${hrs ? ` (${hrs})` : ""} सभी सर्विस पर ${p}% छूट`;
      if (lang === "hinglish") return `is ${WEEKDAYS_EN[d]}${hrs ? ` (${hrs})` : ""} har service par ${p}% off`;
      if (lang === "bn") return `এই ${WEEKDAYS_BN[d]}${hrs ? ` (${hrs})` : ""} সব সার্ভিসে ${p}% ছাড়`;
      return `${p}% off every service this ${WEEKDAYS_EN[d]}${hrs ? `, ${hrs}` : ""}`;
    }
    case "cross_sell":
      if (lang === "hi") return `अगली ${svc ?? "विज़िट"} के साथ ${w.addOn} पर ${p}% छूट, ${until} तक`;
      if (lang === "hinglish") return `agli ${svc ?? "visit"} ke saath ${w.addOn} par ${p}% off, ${until} tak`;
      if (lang === "bn") return `পরের ${svc ?? "ভিজিটের"} সাথে ${w.addOn} এ ${p}% ছাড়, ${until} পর্যন্ত`;
      return `${w.addOn} at ${p}% off with your next ${svc ?? "visit"}, till ${until}`;
    case "revive_service":
      if (lang === "hi") return `${svc ?? "आपकी पसंदीदा सर्विस"} पर ${p}% छूट, ${until} तक`;
      if (lang === "hinglish") return `${svc ?? "aapki favourite service"} par ${p}% off, ${until} tak`;
      if (lang === "bn") return `${svc ?? "আপনার প্রিয় সার্ভিসে"} ${p}% ছাড়, ${until} পর্যন্ত`;
      return `${p}% off ${svc ?? "your favourite service"}, till ${until}`;
    case "festival": {
      const combo = (w.combo ?? []).join(" + ");
      const price = `₹${(w.comboPrice ?? 0).toLocaleString("en-IN")}`;
      const save = w.save ? `₹${w.save.toLocaleString("en-IN")}` : null;
      if (lang === "hi") return `${w.momentName} स्पेशल: ${combo} सिर्फ़ ${price}${save ? ` (${save} की बचत)` : ""}`;
      if (lang === "hinglish") return `${w.momentName} special: ${combo} sirf ${price}${save ? ` (${save} bachat)` : ""}`;
      if (lang === "bn") return `${w.momentName} স্পেশাল: ${combo} মাত্র ${price}${save ? ` (${save} সাশ্রয়)` : ""}`;
      return `${w.momentName} special: ${combo} for just ${price}${save ? ` (save ${save})` : ""}`;
    }
    case "gold_thanks":
      if (lang === "hi") return `आपकी अगली विज़िट पर ${w.addOn} हमारी तरफ़ से मुफ़्त। हमेशा साथ रहने के लिए धन्यवाद!`;
      if (lang === "hinglish") return `aapke agle visit par ${w.addOn} free, humari taraf se. Thank you!`;
      if (lang === "bn") return `আপনার পরের ভিজিটে ${w.addOn} ফ্রি, আমাদের তরফ থেকে। ধন্যবাদ!`;
      return `a free ${w.addOn} on us with your next visit. Thank you for being a regular!`;
    case "prepaid_pack": {
      const n = w.packSize ?? 5;
      if (lang === "hi") return `${n - 1} ${svc ?? "विज़िट"} का पैसा दें, ${n} पाएँ। काउंटर पर पूछें`;
      if (lang === "hinglish") return `${n - 1} ${svc ?? "visit"} ka pay karein, ${n} paayein. Counter par poochhein`;
      if (lang === "bn") return `${n - 1}টি ${svc ?? "ভিজিটের"} দাম দিন, ${n}টি পান। কাউন্টারে জিজ্ঞেস করুন`;
      return `pay for ${n - 1} ${svc ?? "visits"}, get ${n}. Ask at the counter`;
    }
  }
}

/* --------------------------- Expectation math -------------------------- */

interface Candidate {
  c: CustomerInsight;
  /** Chance they'd come in the window anyway. */
  baseline: number;
  /** Extra chance the offer adds, at a 15% offer. */
  uplift: number;
  /** ₹ the offer's discount applies to for this person. */
  ticket: number;
}

type Model = "visit" | "addon" | "gift" | "combo" | "pack" | "shift";

interface ExpectParams {
  model: Model;
  percent: number;
  holdout: number;
  messageCost: number;
  measured: boolean;
  /** gift: cost of the free add-on; combo: full price and combo price; pack: one session price. */
  giftCost?: number;
  comboPrice?: number;
  comboFull?: number;
  packSize?: number;
}

export function expect(cands: Candidate[], p: ExpectParams): OfferExpectation {
  const keep = 1 - clamp(p.holdout, 0, 50) / 100;
  const n = cands.length * keep;
  const r = discountResponse(p.percent);
  const d = p.percent / 100;
  let extraVisits = 0;
  let anyway = 0;
  let extraSales = 0;
  let discountCost = 0;
  let cashUpfront: number | undefined;
  for (const x of cands) {
    const up = clamp(x.uplift * r, 0, 0.9 - x.baseline);
    anyway += x.baseline;
    extraVisits += up;
    if (p.model === "visit" || p.model === "shift") {
      extraSales += up * x.ticket * (1 - d);
      discountCost += x.baseline * ANYWAY_REDEEM_SHARE * x.ticket * d;
    } else if (p.model === "addon") {
      // They never bought the add-on, so every take is new money; no one "anyway".
      extraSales += up * x.ticket * (1 - d);
    } else if (p.model === "gift") {
      extraSales += up * x.ticket;
      discountCost += (x.baseline + up) * ANYWAY_REDEEM_SHARE * (p.giftCost ?? 0);
    } else if (p.model === "combo") {
      const full = p.comboFull ?? x.ticket;
      const price = p.comboPrice ?? full;
      // An extra visit is their usual bill, with 4 in 10 taking the combo; a quarter of those coming anyway upgrade to it.
      extraSales += up * (0.4 * price + 0.6 * x.ticket) + x.baseline * 0.25 * Math.max(0, price - x.ticket);
      discountCost += x.baseline * 0.25 * Math.max(0, full - price);
    } else if (p.model === "pack") {
      const size = p.packSize ?? 5;
      // Takers pay for size−1 now and get one session free; locked in, they come about 1.5 more times a year than they would.
      extraSales += up * x.ticket * 1.5;
      discountCost += up * x.ticket;
      cashUpfront = (cashUpfront ?? 0) + up * x.ticket * (size - 1);
    }
  }
  extraVisits *= keep;
  anyway *= keep;
  extraSales *= keep;
  discountCost *= keep;
  if (cashUpfront != null) cashUpfront *= keep;
  const messageCost = n * p.messageCost;
  const net = extraSales - discountCost - messageCost;
  const spread = p.measured ? 0.25 : 0.45;
  return {
    messaged: round(n),
    extraVisits: Math.round(extraVisits * 10) / 10,
    comingAnyway: round(anyway),
    extraSales: round(extraSales),
    discountCost: round(discountCost),
    messageCost: round(messageCost),
    net: round(net),
    low: round(extraSales * (1 - spread) - discountCost - messageCost),
    high: round(extraSales * (1 + spread) - discountCost - messageCost),
    ...(cashUpfront != null ? { cashUpfront: round(cashUpfront) } : {}),
  };
}

/** Tries each discount; picks the smallest one within 5% of the best net (the "smallest discount that works"). */
function chooseDiscount(
  type: OfferType,
  cands: Candidate[],
  base: Omit<ExpectParams, "percent">,
  learning: StoredLearning | null
): { percent: number; options: OfferOption[] } {
  let ladder = LADDER[type];
  // The salon's own offer results: never go much above the discount that already works.
  const learned = learning?.offer?.recommended ? learning.offer.suggestedPercent : null;
  if (learned != null && type !== "cross_sell" && ladder.length > 1) {
    const capped = ladder.filter((x) => x <= learned + 5);
    if (capped.length) ladder = capped;
  }
  const evaluated = ladder.map((percent) => ({ percent, expected: expect(cands, { ...base, percent }) }));
  const bestNet = Math.max(...evaluated.map((e) => e.expected.net));
  const chosen = evaluated.find((e) => e.expected.net >= bestNet - Math.abs(bestNet) * 0.05) ?? evaluated[0];
  return {
    percent: chosen.percent,
    options: evaluated.map((e) => ({ ...e, recommended: e.percent === chosen.percent })),
  };
}

/* ------------------------------ Planning ------------------------------- */

interface Draft {
  type: OfferType;
  key: string;
  title: string;
  titleHi: string;
  /** Worded from the final list, after customers move to their best offer. */
  audience: (cands: Candidate[]) => string;
  cands: Candidate[];
  model: Model;
  extra: Partial<ExpectParams>;
  validDays: number;
  wording: Omit<Wording, "percent" | "until">;
  mechanic: Omit<OfferMechanic, "percent">;
  why: string[];
  guardrails: string[];
  /** Fixed discount (gift / pack / combo), skipping the ladder. */
  fixedPercent?: number;
  sendOn?: DateKey;
}

function segmentCounts(cands: Candidate[]): OfferPlan["segments"] {
  const m = new Map<CustomerSegment | "other", number>();
  for (const x of cands) {
    const s = x.c.segment ?? "other";
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return Array.from(m.entries())
    .map(([segment, count]) => ({ segment, count }))
    .sort((a, b) => b.count - a.count);
}

function bestSendHour(cands: Candidate[], learning: StoredLearning | null): number | null {
  const hours = cands.map((x) => x.c.sendHour).filter((h): h is number => typeof h === "number");
  if (hours.length >= 3) {
    const counts = new Map<number, number>();
    for (const h of hours) counts.set(h, (counts.get(h) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  const band = learning?.salonBestBand;
  return band === "morning" ? 10 : band === "afternoon" ? 13 : band === "evening" ? 18 : 11;
}

function serviceLabel(key: string, services: PlannerService[], fallback: string): string {
  const s = services.find((x) => x.key === key);
  return s?.name ?? fallback;
}

function priceOf(key: string, services: PlannerService[]): number | null {
  const s = services.filter((x) => x.key === key && x.price > 0);
  if (!s.length) return null;
  return Math.min(...s.map((x) => x.price));
}

function isDiscreet(key: string, services: PlannerService[], insights: CustomerInsight[]): boolean {
  if (services.some((s) => s.key === key && s.discreet)) return true;
  for (const c of insights) {
    const s = c.services.find((x) => x.key === key);
    if (s) return s.discreet;
  }
  return false;
}

/** Drafts every offer idea from the salon's data. Exported for tests. */
export function draftOffers(input: PlannerInput): { drafts: Draft[]; skipped: OfferPlanResult["skipped"] } {
  const { today, customers, services, learning } = input;
  const skipped: OfferPlanResult["skipped"] = [];
  const reach = customers.filter((c) => c.occasions > 0 && reachable(c, today));
  const tickets = customers.map((c) => c.averageTicket).filter((t): t is number => t != null && t > 0).sort((a, b) => a - b);
  const medianTicket = tickets.length ? tickets[Math.floor(tickets.length / 2)] : 300;
  const drafts: Draft[] = [];
  const name = (s: string, key: string) => (input.discreet && isDiscreet(key, services, customers) ? null : s);

  /* 1. Win back slipping and lost regulars. */
  {
    const tf = typeFactor("win_back", input.pastResults, input.measuredUplift);
    // Past their own rhythm: slipping or lost, or overdue by 1.6× their usual gap or more.
    const stopped = (c: CustomerInsight) =>
      c.status === "slipping" || c.status === "lost" || (c.status === "overdue" && c.cycle != null && (c.daysSince ?? 0) >= c.cycle.days * 1.6);
    const pool = reach.filter((c) => visitsKnown(c) >= 2 && stopped(c) && (c.daysSince ?? 0) <= 365);
    const dealSeekers = pool.filter((c) => c.segment === "deal_seeker").length;
    const goldLeft = pool.filter((c) => c.segment === "gold").length;
    const cands = pool
      .filter((c) => c.segment !== "deal_seeker" && c.segment !== "gold")
      .map((c) => ({
        c,
        baseline: baselineWithin(c, 14),
        uplift: DEFAULT_TYPE_UPLIFT.win_back * (c.status === "lost" ? 0.55 : c.status === "overdue" ? 1.3 : 1.15) * tf.factor * segmentFactor(c.segment, learning) * clamp(c.stillWithUs + 0.4, 0.4, 1.2),
        ticket: ticketOf(c, medianTicket),
      }));
    const monthly = sum(cands.map((x) => x.c.monthlyAtRisk));
    drafts.push({
      type: "win_back",
      key: "win_back",
      title: "Win back regulars who stopped coming",
      titleHi: "जो regulars आना बंद कर गए, उन्हें वापस लाएँ",
      audience: (list) => {
        const lost = list.filter((x) => x.c.status === "lost").length;
        return `${list.length} regulars past their usual return time (${list.length - lost} slipping, ${lost} probably lost)`;
      },
      cands,
      model: "visit",
      extra: { measured: tf.measured },
      validDays: 14,
      wording: {},
      mechanic: { kind: "percent_off" },
      why: [
        `${cands.length} customers who came 2+ times are now past their own rhythm. Together they used to bring about ₹${round(monthly).toLocaleString("en-IN")} a month.`,
        "Slipping customers still answer a reminder; the longer you wait, the bigger the discount it takes.",
        ...(tf.evidence ? [tf.evidence] : []),
      ],
      guardrails: [
        ...(dealSeekers ? [`${dealSeekers} "comes for offers" customers left out: more discounts only train them to wait for offers.`] : []),
        ...(goldLeft ? [`${goldLeft} gold regular${goldLeft === 1 ? "" : "s"} left out: your best customers get a thank-you, not a discount.`] : []),
      ],
    });
  }

  /* 2. Second visit for new customers. */
  {
    const tf = typeFactor("second_visit", input.pastResults, input.measuredUplift);
    const pool = reach.filter((c) => c.occasions === 1 && c.segment === "new" && (c.daysSince ?? 0) >= 7);
    const cands = pool.filter((c) => !comingAnyway(c)).map((c) => ({
      c,
      baseline: baselineWithin(c, 14),
      uplift: DEFAULT_TYPE_UPLIFT.second_visit * tf.factor,
      ticket: ticketOf(c, medianTicket),
    }));
    const regularValue = (() => {
      const regs = customers.filter((c) => c.segment === "regular" || c.segment === "gold").map((c) => c.expectedYearValue).filter((v) => v > 0).sort((a, b) => a - b);
      return regs.length ? regs[Math.floor(regs.length / 2)] : null;
    })();
    drafts.push({
      type: "second_visit",
      key: "second_visit",
      title: "Turn new customers into regulars",
      titleHi: "नए customers को regular बनाएँ",
      audience: (list) => `${list.length} new customers who came once in the last few weeks`,
      cands,
      model: "visit",
      extra: { measured: tf.measured },
      validDays: 14,
      wording: {},
      mechanic: { kind: "percent_off" },
      why: [
        "A customer's second visit is the one that makes them a regular.",
        ...(regularValue ? [`A regular here is worth about ₹${round(regularValue).toLocaleString("en-IN")} a year, so one more regular pays for many offers.`] : []),
        ...(tf.evidence ? [tf.evidence] : []),
      ],
      guardrails: pool.length > cands.length ? [`${pool.length - cands.length} likely to come back this week anyway: no discount needed.`] : [],
    });
  }

  /* 3. Fill the slow day. */
  {
    const open = input.weekdays.filter((w) => w.averageVisits > 0 && !(input.closedDays ?? []).includes(w.weekday));
    if (open.length >= 4) {
      const avg = sum(open.map((w) => w.averageVisits)) / open.length;
      const slowest = [...open].sort((a, b) => a.averageVisits - b.averageVisits)[0];
      const busiest = [...open].sort((a, b) => b.averageVisits - a.averageVisits)[0];
      const emptier = avg > 0 ? 1 - slowest.averageVisits / avg : 0;
      if (emptier >= 0.15) {
        // Next such weekday at least 2 days away, so the message has time.
        let target = addDaysToDateKey(today, 2);
        for (let i = 0; i < 7 && weekdayOfKey(target) !== slowest.weekday; i++) target = addDaysToDateKey(target, 1);
        const slot = (input.quietSlots ?? []).find((s) => s.weekday === slowest.weekday) ?? null;
        const tf = typeFactor("slow_day", input.pastResults, null);
        const daysToTarget = daysBetweenDateKeys(today, target);
        const pool = reach.filter(
          (c) => c.segment !== "gold" && (c.status === "due_soon" || c.status === "due" || c.status === "overdue" || (c.nextVisit && c.nextVisit.from <= addDaysToDateKey(target, 5)))
        );
        const cands = pool.map((c) => ({
          c,
          // Their visit would happen anyway in the window; the offer moves part of it and adds a little.
          baseline: baselineWithin(c, daysToTarget + 5) * 0.35,
          uplift: DEFAULT_TYPE_UPLIFT.slow_day * tf.factor * (c.segment === "deal_seeker" ? 1.6 : 1),
          ticket: ticketOf(c, medianTicket),
        }));
        drafts.push({
          type: "slow_day",
          key: `slow_day:${target}`,
          title: `Fill your quiet ${WEEKDAYS_EN[slowest.weekday]}`,
          titleHi: `ख़ाली ${WEEKDAYS_HI[slowest.weekday]} भरें`,
          audience: (list) => `${list.length} customers due in the next 10 days`,
          cands,
          model: "shift",
          extra: { measured: tf.measured },
          validDays: 0,
          sendOn: addDaysToDateKey(target, -2),
          wording: { weekday: slowest.weekday, hours: slot ? { from: slot.fromHour, to: slot.toHour } : null },
          mechanic: { kind: "percent_off", weekday: slowest.weekday, hours: slot ? { from: slot.fromHour, to: slot.toHour } : null },
          why: [
            `${WEEKDAYS_EN[slowest.weekday]} gets ${Math.round(emptier * 100)}% fewer visits than your average day (${slowest.averageVisits.toFixed(1)} vs ${avg.toFixed(1)}); ${WEEKDAYS_EN[busiest.weekday]} is your busiest.`,
            ...(slot ? [slot.text] : []),
            "Moving a few due customers here frees chairs on busy days and fills empty ones on this day.",
            ...(tf.evidence ? [tf.evidence] : []),
          ],
          guardrails: ["Deal-seekers are included here on purpose: they happily move to a quiet day for an offer."],
        });
      } else skipped.push({ type: "slow_day", reason: "No clearly quiet day: your weekdays are within 15% of each other." });
    } else skipped.push({ type: "slow_day", reason: "Needs a few weeks of bills on most weekdays first." });
  }

  /* 4. Add-on (bought together) offers: the top two pairs. */
  {
    // Visits per service across the salon, to read each pair in both directions.
    const occ = new Map<string, number>();
    for (const c of customers) for (const s of c.services) occ.set(s.key, (occ.get(s.key) ?? 0) + s.occasions);
    type Dir = { base: string; baseLabel: string; addOn: string; addOnLabel: string; share: number; together: number };
    const dirs: Dir[] = [];
    for (const p of input.pairs) {
      if (p.together < 5) continue;
      dirs.push({ base: p.from, baseLabel: p.fromLabel, addOn: p.to, addOnLabel: p.toLabel, share: p.share, together: p.together });
      const toOcc = occ.get(p.to) ?? 0;
      if (toOcc > 0) dirs.push({ base: p.to, baseLabel: p.toLabel, addOn: p.from, addOnLabel: p.fromLabel, share: p.together / toOcc, together: p.together });
    }
    // The add-on is the cheaper of the two (a beard trim with a haircut, not the other way round).
    const usable = dirs
      .filter((d) => d.share >= 0.12)
      .filter((d) => {
        const a = priceOf(d.addOn, services);
        const b = priceOf(d.base, services);
        return a != null && (b == null || a <= b);
      })
      .sort((a, b) => b.share * b.together - a.share * a.together);
    let made = 0;
    const soon = addDaysToDateKey(today, 21);
    for (const pair of usable) {
      if (made >= 2) break;
      const addPrice = priceOf(pair.addOn, services)!;
      const tf = typeFactor("cross_sell", input.pastResults, null);
      const pool = reach.filter((c) => {
        const from = c.services.find((s) => s.key === pair.base);
        if (!from || from.occasions < 2) return false;
        if (c.services.some((s) => s.key === pair.addOn)) return false;
        if (c.status === "slipping" || c.status === "lost") return false;
        return from.status === "due_soon" || from.status === "due" || from.status === "overdue" || (c.nextVisit != null && c.nextVisit.from <= soon);
      });
      if (pool.length < MIN_AUDIENCE) continue;
      const cands = pool.map((c) => ({ c, baseline: 0, uplift: clamp(pair.share * 0.6, 0.05, 0.3) * tf.factor * (DEFAULT_TYPE_UPLIFT.cross_sell / 0.2), ticket: addPrice }));
      const fromLabel = serviceLabel(pair.base, services, pair.baseLabel);
      const toLabel = serviceLabel(pair.addOn, services, pair.addOnLabel);
      drafts.push({
        type: "cross_sell",
        key: `cross_sell:${pair.base}>${pair.addOn}`,
        title: `Add ${toLabel} to ${fromLabel}`,
        titleHi: `${fromLabel} के साथ ${toLabel}`,
        audience: (list) => `${list.length} ${fromLabel} regulars coming in soon who have never had ${toLabel}`,
        cands,
        model: "addon",
        extra: { measured: tf.measured },
        validDays: 21,
        wording: { service: name(fromLabel, pair.base) ?? undefined, addOn: name(toLabel, pair.addOn) ?? "a matching service" },
        mechanic: { kind: "addon_off", service: fromLabel, addOn: toLabel },
        why: [
          `${Math.round(pair.share * 100)}% of your ${fromLabel} visits also include ${toLabel} (${pair.together} times). These customers have never tried it.`,
          `Their next ${fromLabel} is due in the next 3 weeks anyway, so the add-on is extra money on a visit that's already coming (₹${addPrice} on your price list).`,
          ...(tf.evidence ? [tf.evidence] : []),
        ],
        guardrails: [],
      });
      made++;
    }
    if (!made) skipped.push({ type: "cross_sell", reason: "No strong \"bought together\" services with enough customers yet (needs 5+ visits with both)." });
  }

  /* 5. Bring back a fading service. */
  {
    const fading = input.trends.filter((t) => t.trend === "fading" && (t.change ?? 0) <= -0.2 && t.prior90 >= 10).sort((a, b) => (a.change ?? 0) - (b.change ?? 0))[0];
    if (fading) {
      const tf = typeFactor("revive_service", input.pastResults, input.measuredUplift);
      const pool = reach.filter((c) => {
        const s = c.services.find((x) => x.key === fading.key);
        return s && (s.status === "overdue" || s.status === "slipping") && c.status !== "lost" && !comingAnyway(c);
      });
      const cands = pool.filter((c) => c.segment !== "deal_seeker" && c.segment !== "gold").map((c) => {
        const s = c.services.find((x) => x.key === fading.key)!;
        return { c, baseline: baselineWithin(c, 21) * 0.5, uplift: DEFAULT_TYPE_UPLIFT.revive_service * tf.factor, ticket: s.averageAmount ?? ticketOf(c, medianTicket) };
      });
      const label = serviceLabel(fading.key, services, fading.label);
      const priceFell = fading.priceChange && fading.priceChange.to > fading.priceChange.from && fading.priceChange.visitsPerWeekAfter < fading.priceChange.visitsPerWeekBefore;
      drafts.push({
        type: "revive_service",
        key: `revive_service:${fading.key}`,
        title: `Bring back ${label}`,
        titleHi: `${label} फिर से चलाएँ`,
        audience: (list) => `${list.length} past ${label} customers who are overdue for it`,
        cands,
        model: "visit",
        extra: { measured: tf.measured },
        validDays: 21,
        wording: { service: name(label, fading.key) ?? undefined },
        mechanic: { kind: "percent_off", service: label },
        why: [
          `${label}: ${fading.last90} visits in the last 90 days vs ${fading.prior90} the 90 before (${Math.round((fading.change ?? 0) * 100)}%).`,
          ...(priceFell && fading.priceChange ? [`It started after the price went from ₹${fading.priceChange.from} to ₹${fading.priceChange.to}.`] : []),
          ...(tf.evidence ? [tf.evidence] : []),
        ],
        guardrails: [],
      });
    } else skipped.push({ type: "revive_service", reason: "No service is selling clearly less than before." });
  }

  /* 6. Festival combo from the salon's own price list. */
  {
    const moment = input.moments.find((m) => m.phase === "send" || (m.phase === "plan" && daysBetweenDateKeys(today, m.startBy) <= 7));
    if (moment) {
      const inList = moment.services
        .map((k) => ({ key: k, price: priceOf(k, services), label: serviceLabel(k, services, k) }))
        .filter((x): x is { key: string; price: number; label: string } => x.price != null);
      // Pick the two of the moment's services this salon sells most.
      const sold = new Map<string, number>();
      for (const c of customers) for (const s of c.services) sold.set(s.key, (sold.get(s.key) ?? 0) + s.occasions);
      inList.sort((a, b) => (sold.get(b.key) ?? 0) - (sold.get(a.key) ?? 0));
      const combo = inList.slice(0, 2);
      if (combo.length === 2) {
        const full = combo[0].price + combo[1].price;
        const tf = typeFactor("festival", input.pastResults, null);
        const audienceOk = (c: CustomerInsight) =>
          moment.audience === "all" ? true : moment.audience === "women" ? c.customer.gender !== "male" : c.customer.gender !== "female";
        // Active customers: lapsed ones are win-back's job, first-timers second-visit's.
        const active = (c: CustomerInsight) =>
          c.status === "early" || c.status === "due_soon" || c.status === "due" || (c.status === "overdue" && !(c.cycle && (c.daysSince ?? 0) >= c.cycle.days * 1.6));
        const pool = reach.filter((c) => c.segment !== "gold" && c.stillWithUs >= 0.3 && c.occasions >= 2 && active(c) && audienceOk(c) && !comingAnyway(c));
        const until = moment.endDate ?? moment.date;
        const days = Math.max(7, daysBetweenDateKeys(today, until));
        const cands = pool.map((c) => ({ c, baseline: baselineWithin(c, days), uplift: DEFAULT_TYPE_UPLIFT.festival * tf.factor, ticket: ticketOf(c, medianTicket) }));
        drafts.push({
          type: "festival",
          key: `festival:${moment.key}`,
          title: `${moment.name} combo`,
          titleHi: `${moment.name} कॉम्बो`,
          audience: (list) => `${list.length} customers ahead of ${moment.name} (${moment.daysUntil > 0 ? `in ${moment.daysUntil} days` : "on now"})`,
          cands,
          model: "combo",
          extra: { measured: tf.measured, comboFull: full },
          validDays: Math.max(7, daysBetweenDateKeys(today, until)),
          wording: { combo: combo.map((x) => name(x.label, x.key) ?? "your favourite service"), momentName: moment.name },
          mechanic: { kind: "combo", comboServices: combo.map((x) => x.label), comboFullPrice: full },
          why: [
            `${moment.name}: ${moment.tip}`,
            `${combo[0].label} (₹${combo[0].price}) and ${combo[1].label} (₹${combo[1].price}) are the festival services you sell most. A combo sells two services per visit instead of one.`,
            ...(tf.evidence ? [tf.evidence] : []),
          ],
          guardrails: ["Customers already coming this week are left out: they'll be in for the festival anyway."],
        });
      } else skipped.push({ type: "festival", reason: `${moment.name} is coming, but the price list doesn't have two of its services yet.` });
    } else skipped.push({ type: "festival", reason: "No festival in its offer window right now." });
  }

  /* 7. Thank your best regulars (no discount). */
  {
    const gold = reach.filter((c) => c.segment === "gold");
    const giftOptions = services.filter((s) => s.price > 0).sort((a, b) => a.price - b.price);
    // A small service anyone can enjoy (not threading/waxing, which aren't for everyone).
    const personal = /thread|wax|bleach|eyebrow|upper lip/i;
    const gift = giftOptions.find((s) => s.price >= 80 && !personal.test(s.name) && !(input.discreet && s.discreet)) ?? giftOptions.find((s) => !personal.test(s.name)) ?? giftOptions[0];
    const atRisk = gold.filter((c) => (c.warnings ?? []).length > 0 || c.status === "overdue");
    if (gift && atRisk.length >= 3) {
      const tf = typeFactor("gold_thanks", input.pastResults, null);
      const cands = atRisk.map((c) => ({ c, baseline: baselineWithin(c, 30), uplift: DEFAULT_TYPE_UPLIFT.gold_thanks * tf.factor * 1.6, ticket: ticketOf(c, medianTicket) }));
      drafts.push({
        type: "gold_thanks",
        key: `gold_thanks:${gift.key}`,
        title: "Thank your best regulars (no discount)",
        titleHi: "सबसे अच्छे customers को धन्यवाद (बिना छूट)",
        audience: (list) => `${list.length} gold regulars showing early signs of drifting`,
        cands,
        model: "gift",
        extra: { measured: tf.measured, giftCost: Math.round(gift.price * 0.4) },
        fixedPercent: 0,
        validDays: 30,
        wording: { addOn: gift.name },
        mechanic: { kind: "gift", addOn: gift.name },
        why: [
          `${atRisk.length} of your top customers show warning signs (longer gaps, smaller bills or a low rating).`,
          "Never discount your best regulars: they'd come anyway. A small free add-on says thank you without cutting your price.",
          `The gift costs you about ₹${Math.round(gift.price * 0.4)} each in time and product (${gift.name}, ₹${gift.price} on your list).`,
        ],
        guardrails: [],
      });
    } else skipped.push({ type: "gold_thanks", reason: atRisk.length < 3 ? "Your gold regulars look steady: nothing to do." : "Add a small service to your price list to use as a gift." });
  }

  /* 8. Prepaid pack for frequent customers of one service. */
  {
    const keyCounts = new Map<string, CustomerInsight[]>();
    for (const c of reach) {
      if (c.segment !== "gold" && c.segment !== "regular") continue;
      const top = [...c.services].sort((a, b) => b.occasions - a.occasions)[0];
      if (top && top.occasions >= 4 && top.cycle && top.cycle.days <= 45) {
        keyCounts.set(top.key, [...(keyCounts.get(top.key) ?? []), c]);
      }
    }
    const best = Array.from(keyCounts.entries()).sort((a, b) => b[1].length - a[1].length)[0];
    if (best && best[1].length >= MIN_AUDIENCE) {
      const [key, list] = best;
      const price = priceOf(key, services);
      if (price) {
        const label = serviceLabel(key, services, key);
        const tf = typeFactor("prepaid_pack", input.pastResults, null);
        const cands = list.map((c) => ({ c, baseline: 0, uplift: DEFAULT_TYPE_UPLIFT.prepaid_pack * tf.factor, ticket: price }));
        drafts.push({
          type: "prepaid_pack",
          key: `prepaid_pack:${key}`,
          title: `${label} pack: pay for 4, get 5`,
          titleHi: `${label} पैक: 4 का पैसा, 5 पाएँ`,
          audience: (list) => `${list.length} regulars who come for ${label} at least monthly`,
          cands,
          model: "pack",
          extra: { measured: tf.measured, packSize: 5 },
          fixedPercent: 20,
          validDays: 30,
          wording: { service: name(label, key) ?? undefined, packSize: 5 },
          mechanic: { kind: "pack", service: label, packSize: 5 },
          why: [
            `${cands.length} customers have had ${label} 4+ times, about every ${Math.round(list[0].services.find((s) => s.key === key)?.cycle?.days ?? 30)} days.`,
            "A pack brings cash in now and keeps these customers from trying another salon for months.",
            "Set the pack up in Settings → Packages so the counter can sell it.",
          ],
          guardrails: [],
        });
      }
    } else skipped.push({ type: "prepaid_pack", reason: "Not enough customers who come for the same service every month yet." });
  }

  return { drafts, skipped };
}

/** Turns a draft (with its candidates) into a priced plan. */
function priceDraft(d: Draft, input: PlannerInput): OfferPlan | null {
  if (d.cands.length < MIN_AUDIENCE) return null;
  const cands = [...d.cands].sort((a, b) => b.uplift * b.ticket - a.uplift * a.ticket).slice(0, MAX_AUDIENCE);
  const messageCost = input.messageCost ?? DEFAULT_MESSAGE_COST;
  const base: Omit<ExpectParams, "percent"> = { model: d.model, holdout: input.holdoutPercent, messageCost, measured: Boolean(d.extra.measured), ...d.extra };
  let percent: number;
  let options: OfferOption[];
  if (d.type === "festival") {
    // Combo discount: the ladder sets the combo price.
    const tries = LADDER.festival.map((p) => {
      const comboPrice = roundTo((d.extra.comboFull ?? 0) * (1 - p / 100), 10);
      return { p, comboPrice, expected: expect(cands, { ...base, percent: p, comboPrice }) };
    });
    const best = Math.max(...tries.map((t) => t.expected.net));
    const pick = tries.find((t) => t.expected.net >= best - Math.abs(best) * 0.05) ?? tries[0];
    percent = pick.p;
    options = tries.map((t) => ({ percent: t.p, expected: t.expected, recommended: t.p === pick.p }));
    d.extra.comboPrice = pick.comboPrice;
  } else if (d.fixedPercent != null) {
    percent = d.fixedPercent;
    options = [{ percent, expected: expect(cands, { ...base, percent: d.model === "pack" ? 0 : percent }), recommended: true }];
  } else {
    ({ percent, options } = chooseDiscount(d.type, cands, base, input.learning));
  }
  const chosen = options.find((o) => o.recommended)!.expected;
  if (chosen.net <= 0) return null;
  const sendOn = d.sendOn ?? input.today;
  const validFrom = sendOn;
  const validTo = d.type === "slow_day" ? addDaysToDateKey(sendOn, 2) : addDaysToDateKey(sendOn, d.validDays);
  const wording: Wording = { ...d.wording, percent, until: validTo, comboPrice: d.extra.comboPrice, save: d.extra.comboFull && d.extra.comboPrice ? d.extra.comboFull - d.extra.comboPrice : undefined };
  const confidence: OfferPlan["confidence"] = d.extra.measured && cands.length >= 30 ? "high" : cands.length >= 20 ? "medium" : "low";
  const hold = clamp(input.holdoutPercent, 0, 50);
  const plan: OfferPlan = {
    key: d.key,
    type: d.type,
    title: d.title,
    titleHi: d.titleHi,
    audience: d.audience(cands),
    customerIds: cands.map((x) => x.c.customer.id),
    segments: segmentCounts(cands),
    mechanic: { ...d.mechanic, percent, ...(d.extra.comboPrice ? { comboPrice: d.extra.comboPrice } : {}) },
    offerText: offerLine(d.type, wording, input.language),
    offerTextEn: offerLine(d.type, wording, "en"),
    validFrom,
    validTo,
    sendOn,
    sendHour: bestSendHour(cands, input.learning),
    expected: chosen,
    options,
    confidence,
    why: d.why,
    guardrails: [
      ...d.guardrails,
      ...(hold > 0 ? [`${hold}% of them are kept aside on purpose (not messaged), so you see what this offer really earned.`] : []),
    ],
    sampleNames: cands.slice(0, 30).map((x) => x.c.customer.name),
  };
  plan.options = plan.options.map((o) => ({ ...o, offerText: o.percent === percent ? plan.offerText : withPercent(plan, o.percent, input.language).offerText }));
  return plan;
}

/** Expectation settings for valuing one customer inside a priced plan (no hold-back, no message cost). */
function personParams(d: Draft, plan: OfferPlan, input: PlannerInput): ExpectParams {
  return {
    model: d.model,
    holdout: 0,
    messageCost: input.messageCost ?? DEFAULT_MESSAGE_COST,
    measured: Boolean(d.extra.measured),
    ...d.extra,
    percent: d.model === "pack" ? 0 : plan.mechanic.percent,
    ...(plan.mechanic.comboPrice ? { comboPrice: plan.mechanic.comboPrice } : {}),
  };
}

/** Price changes: did customers accept them? */
export function priceAdvice(trends: ServiceTrend[]): PriceAdvice[] {
  const out: PriceAdvice[] = [];
  for (const t of trends) {
    const pc = t.priceChange;
    if (!pc || pc.to <= pc.from || pc.visitsPerWeekBefore <= 0) continue;
    const change = pc.visitsPerWeekAfter / pc.visitsPerWeekBefore - 1;
    if (change <= -0.15) {
      out.push({
        service: t.label,
        kind: "visits_fell",
        text: `${t.label}: visits fell ${Math.round(-change * 100)}% after the price went from ₹${pc.from} to ₹${pc.to}. Instead of cutting the price for everyone, give regulars a stamp-card reward or a small add-on.`,
      });
    } else {
      out.push({
        service: t.label,
        kind: "accepted",
        text: `${t.label}: customers accepted the new price (₹${pc.from} → ₹${pc.to}); visits held up. No discount needed here.`,
      });
    }
  }
  return out;
}

/**
 * The whole planner: drafts every idea, gives each customer to the single
 * offer that earns most from them, prices every plan at its smallest
 * discount that works, and drops what wouldn't pay for itself.
 */
export function planOffers(input: PlannerInput): OfferPlanResult {
  const today = input.today;
  const withVisits = input.customers.filter((c) => c.occasions > 0);
  const reach = withVisits.filter((c) => reachable(c, today));
  const tickets = withVisits.map((c) => c.averageTicket).filter((t): t is number => t != null && t > 0);
  const open = input.weekdays.filter((w) => w.averageVisits > 0);
  const slow = open.length >= 4 ? [...open].sort((a, b) => a.averageVisits - b.averageVisits)[0] : null;
  const sold = new Map<string, { label: string; n: number }>();
  for (const c of withVisits) for (const s of c.services) sold.set(s.key, { label: s.label, n: (sold.get(s.key)?.n ?? 0) + s.occasions });
  const learned = input.learning?.offer?.recommended ? `${input.learning.offer.suggestedPercent}%` : null;
  const study: OfferStudy = {
    customers: withVisits.length,
    reachable: reach.length,
    visits120: sum(withVisits.map((c) => c.occasions)),
    sales120: round(sum(withVisits.map((c) => c.totalSpent))),
    averageTicket: tickets.length ? round(sum(tickets) / tickets.length) : null,
    slowDay: slow ? WEEKDAYS_EN[slow.weekday] : null,
    topServices: Array.from(sold.values()).sort((a, b) => b.n - a.n).slice(0, 4).map((s) => s.label),
    learnedDiscount: learned,
    measured: input.measuredUplift != null || input.pastResults.some((p) => p.offered >= 20),
  };

  if (withVisits.length < MIN_CUSTOMERS_FOR_OFFERS) {
    return {
      enoughData: false,
      notEnoughReason: `Smart offers start once ${MIN_CUSTOMERS_FOR_OFFERS} customers have bills in Accelio (you have ${withVisits.length}). Keep billing at the counter: every bill teaches it.`,
      study,
      plans: [],
      priceAdvice: priceAdvice(input.trends),
      skipped: [],
    };
  }

  const { drafts, skipped } = draftOffers(input);

  // Price every draft once, then give each customer to the offer that earns most from THEM.
  const priced = drafts
    .map((d) => ({ d, plan: priceDraft({ ...d, extra: { ...d.extra } }, input) }))
    .filter((x): x is { d: Draft; plan: OfferPlan } => x.plan != null);
  const owner = new Map<string, { key: string; value: number }>();
  for (const { d, plan } of priced) {
    const params = personParams(d, plan, input);
    for (const x of d.cands) {
      const value = expect([x], params).net;
      const cur = owner.get(x.c.customer.id);
      if (!cur || value > cur.value) owner.set(x.c.customer.id, { key: d.key, value });
    }
  }
  const plans: OfferPlan[] = [];
  for (const { d } of priced) {
    const cands = d.cands.filter((x) => owner.get(x.c.customer.id)?.key === d.key);
    const plan = priceDraft({ ...d, cands, extra: { ...d.extra } }, input);
    if (!plan) {
      skipped.push({ type: d.type, reason: "Its customers are better served by another offer right now." });
      continue;
    }
    plans.push(plan);
  }
  const firstPass = priced;
  for (const d of drafts) {
    if (!firstPass.some((x) => x.d.key === d.key) && !skipped.some((s) => s.type === d.type)) {
      skipped.push({
        type: d.type,
        reason: d.cands.length < MIN_AUDIENCE ? `Only ${d.cands.length} customers fit right now (needs ${MIN_AUDIENCE}).` : "Wouldn't pay for itself: the discount to people coming anyway costs more than it brings.",
      });
    }
  }
  plans.sort((a, b) => b.expected.net - a.expected.net);
  return { enoughData: true, notEnoughReason: null, study, plans, priceAdvice: priceAdvice(input.trends), skipped };
}

/** Re-prices one plan at a discount the owner picked from its options. */
export function withPercent(plan: OfferPlan, percent: number, language: OfferLanguage): OfferPlan {
  const opt = plan.options.find((o) => o.percent === percent);
  if (!opt || opt.percent === plan.mechanic.percent) return plan;
  const comboPrice = plan.mechanic.comboFullPrice ? roundTo(plan.mechanic.comboFullPrice * (1 - percent / 100), 10) : undefined;
  const wording: Wording = {
    service: plan.mechanic.service,
    addOn: plan.mechanic.addOn,
    percent,
    until: plan.validTo,
    weekday: plan.mechanic.weekday,
    hours: plan.mechanic.hours,
    combo: plan.mechanic.comboServices,
    comboPrice,
    save: comboPrice && plan.mechanic.comboFullPrice ? plan.mechanic.comboFullPrice - comboPrice : undefined,
    momentName: plan.type === "festival" ? plan.title.replace(/ combo$/, "") : undefined,
    packSize: plan.mechanic.packSize,
  };
  return {
    ...plan,
    mechanic: { ...plan.mechanic, percent, ...(comboPrice ? { comboPrice } : {}) },
    expected: opt.expected,
    offerText: offerLine(plan.type, wording, language),
    offerTextEn: offerLine(plan.type, wording, "en"),
    options: plan.options.map((o) => ({ ...o, recommended: o.percent === percent })),
  };
}

/** The whole WhatsApp message a customer gets (the approved offer template with this line in it). */
export function offerMessagePreview(offerText: string, language: OfferLanguage, salonName: string, customerFirstName = "Amit"): string {
  const t = DEFAULT_TEMPLATES.find((x) => x.key === "offer" && x.language === language) ?? DEFAULT_TEMPLATES.find((x) => x.key === "offer" && x.language === "en");
  if (!t) return offerText;
  return t.body.replace("{{1}}", customerFirstName).replace("{{2}}", salonName || "our salon").replace("{{3}}", offerText);
}

/* ------------------------------ Results -------------------------------- */

export interface OfferResultSummary {
  offered: number;
  offeredReturned: number;
  heldBack: number;
  heldReturned: number;
  offeredRate: number | null;
  heldRate: number | null;
  /** offeredRate − heldRate, once both sides are big enough. */
  uplift: number | null;
  /** The lowest the uplift is likely to be (80% range). Above 0: the offer itself brought people. */
  upliftLow: number | null;
  /** The groups are big enough to rule out chance. */
  sure: boolean;
  extraVisits: number | null;
  /** ₹ from the extra visits (what those customers paid). */
  extraSales: number | null;
  /**
   * What the offer gave away for nothing (estimated), counted the way the
   * plan counted it for this kind of offer: a discount to customers who'd
   * have come anyway, gifts, or free sessions. An add-on offer has none.
   */
  discountToAnyway: number | null;
  /** ₹ spent on the messages. */
  messageCost: number | null;
  /** What the offer left the salon: extra sales − that discount − messages. */
  net: number | null;
  /**
   * worked: brought people and left money · cost_more: brought people but
   * the discount and messages cost more · unclear: looks good, could be
   * chance · no_effect · too_early: still running · too_few: can't measure.
   */
  verdict: "worked" | "cost_more" | "unclear" | "no_effect" | "too_early" | "too_few";
  text: string;
}

/**
 * The range the true difference between two return rates is likely in
 * (80%: 9 in 10 that it is above `low`). Each group gets one extra
 * "came back" and one extra "didn't" first, which keeps tiny groups from
 * looking certain: 0 of 3 kept aside is not proof of 0%.
 */
export function upliftRange(offeredReturned: number, offered: number, heldReturned: number, heldBack: number): { low: number; high: number } {
  const p1 = (offeredReturned + 1) / (offered + 2);
  const p2 = (heldReturned + 1) / (heldBack + 2);
  const se = Math.sqrt((p1 * (1 - p1)) / (offered + 2) + (p2 * (1 - p2)) / (heldBack + 2));
  const z = 1.2816;
  return { low: p1 - p2 - z * se, high: p1 - p2 + z * se };
}

const inr0 = (n: number) => `₹${round(Math.max(0, n)).toLocaleString("en-IN")}`;

/**
 * What "the discount cost" of a finished offer is, per kind of offer, the
 * same way expect() models it when planning:
 *  - a % off the bill: the discount used by customers who'd have come anyway;
 *  - an add-on offer: nothing (nobody was buying the add-on anyway);
 *  - a combo: the plan's cost per customer coming anyway (some switch to the combo);
 *  - a gift: the plan's cost per customer who came;
 *  - a pack: the plan's cost per extra taker (their free session).
 */
const RESULT_COST: Record<OfferType, { kind: "bill_percent" | "none" | "per_anyway" | "per_returned" | "per_extra"; label: string }> = {
  win_back: { kind: "bill_percent", label: "discount to customers who'd have come anyway" },
  second_visit: { kind: "bill_percent", label: "discount to customers who'd have come anyway" },
  slow_day: { kind: "bill_percent", label: "discount to customers who'd have come anyway" },
  revive_service: { kind: "bill_percent", label: "discount to customers who'd have come anyway" },
  cross_sell: { kind: "none", label: "discount" },
  festival: { kind: "per_anyway", label: "combo discount to customers who'd have come anyway" },
  gold_thanks: { kind: "per_returned", label: "gifts" },
  prepaid_pack: { kind: "per_extra", label: "free sessions" },
};

/**
 * Offered vs held back, for one launched offer. Counted the same way the
 * plan was: extra visits × what they paid, minus the discount that went to
 * customers who would have come anyway, minus the messages. A result is
 * only called "worked" when the two groups are big enough to rule out
 * chance and it left money.
 */
export function summarizeOfferResult(r: {
  offered: number;
  offeredReturned: number;
  heldBack: number;
  heldReturned: number;
  /** What the offered customers who came back paid in total (after the discount). */
  offeredSales: number;
  ended: boolean;
  /** The offer's discount, 0-90. Without it the discount cost isn't counted. */
  discountPercent?: number;
  /** ₹ per message. Default: the marketing rate with GST. */
  messageCost?: number;
  /** The kind of offer: decides what "the discount cost" means. Default: a % off the whole bill. */
  offerType?: OfferType;
  /** What the plan expected when the offer was prepared (its own cost model, reused for the result). */
  planned?: Partial<Pick<OfferExpectation, "comingAnyway" | "extraVisits" | "discountCost">> | null;
}): OfferResultSummary {
  const offeredRate = r.offered ? r.offeredReturned / r.offered : null;
  const heldRate = r.heldBack ? r.heldReturned / r.heldBack : null;
  const base = { offered: r.offered, offeredReturned: r.offeredReturned, heldBack: r.heldBack, heldReturned: r.heldReturned, offeredRate, heldRate };
  const none = { uplift: null, upliftLow: null, sure: false, extraVisits: null, extraSales: null, discountToAnyway: null, messageCost: null, net: null };
  if (r.offered < 10 || r.heldBack < 3) {
    return { ...base, ...none, verdict: "too_few", text: `${r.offeredReturned} of ${r.offered} came back. Too few kept aside to measure the offer itself.` };
  }
  const uplift = (offeredRate ?? 0) - (heldRate ?? 0);
  const range = upliftRange(r.offeredReturned, r.offered, r.heldReturned, r.heldBack);
  const sure = range.low > 0;
  const extraVisits = Math.max(0, uplift * r.offered);
  const perVisit = r.offeredReturned ? r.offeredSales / r.offeredReturned : 0;
  const extraSales = round(extraVisits * perVisit);
  // What the offer gave away for nothing, counted the way the plan counted it for this kind of offer.
  const pct = clamp(r.discountPercent ?? 0, 0, 90) / 100;
  const anywayVisits = Math.min(r.offeredReturned, (heldRate ?? 0) * r.offered);
  const cost = RESULT_COST[r.offerType ?? "win_back"];
  const plan = r.planned ?? null;
  const share = (part: number | undefined, of: number | undefined) => (part != null && of != null && of > 0 && part > 0 ? part / of : 0);
  let given = 0;
  if (cost.kind === "bill_percent") {
    // Customers who'd have come anyway and used the discount: what they paid is after it, so the discount was paid × % ÷ (1 − %).
    given = pct > 0 ? anywayVisits * ANYWAY_REDEEM_SHARE * perVisit * (pct / (1 - pct)) : 0;
  } else if (cost.kind === "per_anyway") {
    given = anywayVisits * share(plan?.discountCost, plan?.comingAnyway);
  } else if (cost.kind === "per_returned") {
    given = r.offeredReturned * share(plan?.discountCost, (plan?.comingAnyway ?? 0) + (plan?.extraVisits ?? 0));
  } else if (cost.kind === "per_extra") {
    given = extraVisits * share(plan?.discountCost, plan?.extraVisits);
  }
  const discountToAnyway = round(given);
  const messageCost = round(r.offered * (r.messageCost ?? DEFAULT_MESSAGE_COST));
  const net = extraSales - discountToAnyway - messageCost;
  const rates = `${Math.round((offeredRate ?? 0) * 100)}% came back vs ${Math.round((heldRate ?? 0) * 100)}% kept aside`;
  const costs = `${discountToAnyway > 0 ? `${inr0(discountToAnyway)} of ${cost.label} and ` : ""}${inr0(messageCost)} of messages`;
  const numbers = { uplift, upliftLow: range.low, sure, extraVisits, extraSales, discountToAnyway, messageCost, net };
  if (!r.ended) {
    return { ...base, ...numbers, verdict: "too_early", text: `So far ${rates}. Still running.` };
  }
  if (uplift >= 0.03 && sure) {
    if (net > 0) {
      return {
        ...base,
        ...numbers,
        verdict: "worked",
        text: `Worked: ${rates}, about ${Math.round(extraVisits)} extra visits and ₹${extraSales.toLocaleString("en-IN")} (estimated). After ${costs}, about ${inr0(net)} kept.`,
      };
    }
    return {
      ...base,
      ...numbers,
      verdict: "cost_more",
      text: `Brought people, but cost more than it earned: ${rates}, about ${Math.round(extraVisits)} extra visits and ₹${extraSales.toLocaleString("en-IN")}, against ${costs}. ${cost.kind === "bill_percent" ? "A smaller discount next time." : "Accelio will plan this kind of offer more carefully."}`,
    };
  }
  if (uplift >= 0.03) {
    return {
      ...base,
      ...numbers,
      verdict: "unclear",
      text: `Promising, not proven: ${rates} (${r.heldReturned} of ${r.heldBack}). The groups are too small to rule out chance, so it counts for little when Accelio plans the next offer.`,
    };
  }
  return {
    ...base,
    ...numbers,
    extraVisits: 0,
    extraSales: 0,
    net: -discountToAnyway - messageCost,
    verdict: "no_effect",
    text: `No clear effect: ${rates}. Accelio will suggest this kind of offer less.`,
  };
}

/** Deterministic hold-back pick for one offer (same answer every time). */
export function isHeldBackForOffer(offerKey: string, customerId: string, percent: number): boolean {
  const p = clamp(Math.round(percent), 0, 50);
  if (p <= 0) return false;
  let h = 2166136261;
  const s = `${offerKey}|${customerId}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100 < p;
}
