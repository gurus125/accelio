/**
 * Learning from what we send. Pure.
 *
 *  - What works: return rate after each kind of message, language, weekday,
 *    time of day and discount size (smoothed, so 3 lucky sends don't win).
 *  - Best send time per customer: when they read/reply and when they visit.
 *  - Results per group: the hold-back comparison split by customer group;
 *    groups who come back just as often without a reminder stop getting one.
 *  - Smart offers: the smallest discount that works about as well as the
 *    best one, and nobody gets an offer who is coming anyway.
 *  - Message allowance: spend this month's messages where they bring the most ₹.
 *
 * "Came back after" rates are observations, not proof: only the hold-back
 * comparison (results per group) measures what the reminder itself caused.
 */

import { addDaysToDateKey, businessDateKeyFast as businessDateKey, daysBetweenDateKeys, getZonedPartsFast as getZonedParts, type DateKey } from "@/lib/dates";
import type { CustomerSegment } from "./signals";

/* ------------------------------ What works ------------------------------- */

export type MessageKind = "reminder" | "offer" | "feedback" | "wallet" | "other";
export type MessageLanguage = "en" | "hi" | "bn" | "hinglish";
export type TimeBand = "morning" | "afternoon" | "evening";
export type DiscountBand = "none" | "up_to_10" | "11_to_20" | "over_20";

export interface SentMessage {
  customerId: string;
  sentAt: string;
  templateName: string | null;
  content: string | null;
  opportunityType: string | null;
}

export interface MessageFeatures {
  kind: MessageKind;
  language: MessageLanguage;
  weekday: number;
  band: TimeBand;
  discount: DiscountBand;
}

export const KIND_LABELS: Record<MessageKind, string> = {
  reminder: "Return reminder",
  offer: "Offer",
  feedback: "Feedback request",
  wallet: "Cashback expiry",
  other: "Other message",
};
export const LANGUAGE_LABELS: Record<MessageLanguage, string> = { en: "English", hi: "Hindi", bn: "Bengali", hinglish: "Hinglish" };
export const BAND_LABELS: Record<TimeBand, string> = { morning: "Morning (before 12)", afternoon: "Afternoon (12–5)", evening: "Evening (after 5)" };
export const DISCOUNT_LABELS: Record<DiscountBand, string> = { none: "No discount", up_to_10: "Up to 10% off", "11_to_20": "11–20% off", over_20: "More than 20% off" };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Bills and owner messages aren't outreach; everything else is. */
export function messageKind(templateName: string | null, opportunityType: string | null, content: string | null): MessageKind | null {
  const t = (templateName ?? "").toLowerCase();
  if (t.includes("whatsapp_bill") || t.includes("owner_")) return null;
  if (t.includes("return_reminder")) return "reminder";
  if (t.includes("offer")) return "offer";
  if (t.includes("review") || t.includes("feedback")) return "feedback";
  if (t.includes("wallet")) return "wallet";
  if (opportunityType === "due_to_return" || opportunityType === "service_reminder") return "reminder";
  if (opportunityType === "campaign" || /\b\d{1,2}\s*%|₹\s?\d+\s*off|\boff\b/i.test(content ?? "")) return "offer";
  return content ? "other" : null;
}

export function messageLanguage(templateName: string | null, content: string | null): MessageLanguage {
  if ((templateName ?? "").toLowerCase().includes("hinglish")) return "hinglish";
  const text = content ?? "";
  if (/[ঀ-৿]/.test(text)) return "bn";
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  if (/\b(aapka|aapke|karein|bhejein|kijiye|hai|nahi)\b/i.test(text)) return "hinglish";
  return "en";
}

/** "20% off" -> 20, "₹100 off" on a ₹500 ticket -> 20. Null when no discount is mentioned. */
export function parseDiscountPercent(content: string | null, averageTicket: number | null = null): number | null {
  if (!content) return null;
  const pct = /(\d{1,2})\s*%/.exec(content);
  if (pct) return Number(pct[1]);
  const flat = /(?:₹|rs\.?|inr)\s?(\d{2,5})\s*(?:off|discount|kam|ছাড়|छूट)/i.exec(content);
  if (flat && averageTicket && averageTicket > 0) return Math.min(90, Math.round((Number(flat[1]) / averageTicket) * 100));
  if (/(flat|extra)\s+\d+|free\b/i.test(content)) return 15;
  return null;
}

export function discountBand(percent: number | null): DiscountBand {
  if (percent == null || percent <= 0) return "none";
  if (percent <= 10) return "up_to_10";
  if (percent <= 20) return "11_to_20";
  return "over_20";
}

export function bandOfHour(hour: number): TimeBand {
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}

export function messageFeatures(m: SentMessage, timeZone: string, averageTicket: number | null = null): MessageFeatures | null {
  const kind = messageKind(m.templateName, m.opportunityType, m.content);
  if (!kind) return null;
  const parts = getZonedParts(new Date(m.sentAt), timeZone);
  return {
    kind,
    language: messageLanguage(m.templateName, m.content),
    weekday: parts.weekday,
    band: bandOfHour(parts.hour),
    discount: kind === "offer" ? discountBand(parseDiscountPercent(m.content, averageTicket)) : "none",
  };
}

export interface Outcome {
  customerId: string;
  features: MessageFeatures;
  returned: boolean;
  amount: number;
}

/** Days after a message within which a visit counts as "came back after". */
export const ATTRIBUTION_DAYS = 14;

/**
 * For each outreach message: did the customer visit within 14 days after it?
 * `visitsByCustomer` holds each customer's visit days (sorted, business dates) and amounts.
 */
export function messageOutcomes(
  messages: SentMessage[],
  visitsByCustomer: Map<string, { date: DateKey; amount: number }[]>,
  timeZone: string,
  ticketByCustomer: Map<string, number | null> = new Map(),
  attributionDays = ATTRIBUTION_DAYS,
  today?: DateKey
): Outcome[] {
  const out: Outcome[] = [];
  for (const m of messages) {
    const features = messageFeatures(m, timeZone, ticketByCustomer.get(m.customerId) ?? null);
    if (!features) continue;
    const sentDay = businessDateKey(new Date(m.sentAt), timeZone);
    // Too recent to judge yet.
    if (today && daysBetweenDateKeys(sentDay, today) < attributionDays) continue;
    const end = addDaysToDateKey(sentDay, attributionDays);
    const visit = (visitsByCustomer.get(m.customerId) ?? []).find((v) => v.date > sentDay && v.date <= end);
    out.push({ customerId: m.customerId, features, returned: Boolean(visit), amount: visit?.amount ?? 0 });
  }
  return out;
}

export interface RateRow {
  dimension: "kind" | "language" | "weekday" | "band" | "discount";
  value: string;
  label: string;
  sent: number;
  returned: number;
  /** Raw share who came back. */
  rate: number;
  /** Pulled toward the overall rate until there are enough sends (so small samples don't win). */
  smoothed: number;
  /** smoothed / overall: 1.2 = 20% better than usual. */
  lift: number;
}

export interface WhatWorks {
  overall: { sent: number; returned: number; rate: number };
  rows: RateRow[];
  /** The best value per dimension, only where it clearly beats the rest (20+ sends). */
  best: Partial<Record<RateRow["dimension"], RateRow>>;
}

/** Sends worth of evidence the overall rate counts for when smoothing. */
export const SMOOTHING_SENDS = 20;
export const MIN_SENDS_TO_RANK = 20;

export function whatWorks(outcomes: Outcome[]): WhatWorks {
  const sent = outcomes.length;
  const returned = outcomes.filter((o) => o.returned).length;
  const overallRate = sent ? returned / sent : 0;
  const groups = new Map<string, { dimension: RateRow["dimension"]; value: string; label: string; sent: number; returned: number }>();
  const add = (dimension: RateRow["dimension"], value: string, label: string, o: Outcome) => {
    const key = `${dimension}:${value}`;
    const g = groups.get(key) ?? { dimension, value, label, sent: 0, returned: 0 };
    g.sent++;
    if (o.returned) g.returned++;
    groups.set(key, g);
  };
  for (const o of outcomes) {
    const f = o.features;
    add("kind", f.kind, KIND_LABELS[f.kind], o);
    add("language", f.language, LANGUAGE_LABELS[f.language], o);
    add("weekday", String(f.weekday), WEEKDAYS[f.weekday], o);
    add("band", f.band, BAND_LABELS[f.band], o);
    if (f.kind === "offer") add("discount", f.discount, DISCOUNT_LABELS[f.discount], o);
  }
  const rows: RateRow[] = Array.from(groups.values()).map((g) => {
    const smoothed = (g.returned + overallRate * SMOOTHING_SENDS) / (g.sent + SMOOTHING_SENDS);
    return { ...g, rate: g.sent ? g.returned / g.sent : 0, smoothed, lift: overallRate > 0 ? smoothed / overallRate : 1 };
  });
  rows.sort((a, b) => a.dimension.localeCompare(b.dimension) || b.smoothed - a.smoothed);
  const best: WhatWorks["best"] = {};
  for (const dim of ["kind", "language", "weekday", "band", "discount"] as const) {
    const candidates = rows.filter((r) => r.dimension === dim && r.sent >= MIN_SENDS_TO_RANK);
    if (candidates.length < 2) continue;
    const top = candidates[0];
    if (top.lift >= 1.1) best[dim] = top;
  }
  return { overall: { sent, returned, rate: overallRate }, rows, best };
}

/* --------------------------- Best send time ----------------------------- */

export interface SendTime {
  /** Local hour to send from (9, 13 or 18). */
  hour: number;
  band: TimeBand;
  /** Why this time. */
  reason: string;
}

const BAND_HOUR: Record<TimeBand, number> = { morning: 9, afternoon: 13, evening: 18 };

/**
 * When to message one customer: when they've replied before (3+ replies),
 * else a little before they usually come in, else the time of day that
 * works best for this salon, else 10am.
 */
export function bestSendTime(input: {
  replyHours: number[];
  usualVisitTime: TimeBand | null;
  salonBestBand?: TimeBand | null;
}): SendTime {
  if (input.replyHours.length >= 3) {
    const counts: Record<TimeBand, number> = { morning: 0, afternoon: 0, evening: 0 };
    for (const h of input.replyHours) counts[bandOfHour(h)]++;
    const band = (Object.keys(counts) as TimeBand[]).sort((a, b) => counts[b] - counts[a])[0];
    return { hour: BAND_HOUR[band], band, reason: `Usually replies in the ${band}` };
  }
  if (input.usualVisitTime) {
    // Message the evening before a morning visitor, the morning of an afternoon/evening one.
    const band: TimeBand = input.usualVisitTime === "morning" ? "evening" : "morning";
    return { hour: BAND_HOUR[band], band, reason: `Usually visits in the ${input.usualVisitTime}` };
  }
  if (input.salonBestBand) return { hour: BAND_HOUR[input.salonBestBand], band: input.salonBestBand, reason: "The time your customers respond to best" };
  return { hour: 10, band: "morning", reason: "Default: mid-morning" };
}

/** Customers not yet at their send hour wait for a later tick today; past it, they go now. */
export function isSendHourReached(sendHour: number | null | undefined, now: Date, timeZone: string): boolean {
  if (sendHour == null) return true;
  return getZonedParts(now, timeZone).hour >= sendHour;
}

/* --------------------------- Results per group --------------------------- */

export interface AssignmentOutcome {
  segment: CustomerSegment | null;
  group: "messaged" | "held_back";
  returned: boolean;
}

export interface SegmentUplift {
  segment: CustomerSegment | "all";
  messaged: number;
  messagedReturned: number;
  heldBack: number;
  heldBackReturned: number;
  /** Messaged return rate − held-back return rate (null until both sides have 20+). */
  uplift: number | null;
  /** They come back just as often without a reminder. */
  comesAnyway: boolean;
}

export const MIN_PER_ARM = 20;

export function upliftBySegment(rows: AssignmentOutcome[]): SegmentUplift[] {
  const bySeg = new Map<string, SegmentUplift>();
  const bump = (seg: CustomerSegment | "all", r: AssignmentOutcome) => {
    const e = bySeg.get(seg) ?? { segment: seg, messaged: 0, messagedReturned: 0, heldBack: 0, heldBackReturned: 0, uplift: null, comesAnyway: false };
    if (r.group === "messaged") {
      e.messaged++;
      if (r.returned) e.messagedReturned++;
    } else {
      e.heldBack++;
      if (r.returned) e.heldBackReturned++;
    }
    bySeg.set(seg, e);
  };
  for (const r of rows) {
    bump("all", r);
    if (r.segment) bump(r.segment, r);
  }
  for (const e of bySeg.values()) {
    if (e.messaged >= MIN_PER_ARM && e.heldBack >= MIN_PER_ARM) {
      e.uplift = e.messagedReturned / e.messaged - e.heldBackReturned / e.heldBack;
      // Within 2 points, and held-back customers mostly return anyway.
      e.comesAnyway = e.segment !== "all" && e.uplift <= 0.02 && e.heldBackReturned / e.heldBack >= 0.5;
    }
  }
  return Array.from(bySeg.values()).sort((a, b) => (a.segment === "all" ? -1 : b.segment === "all" ? 1 : b.messaged + b.heldBack - (a.messaged + a.heldBack)));
}

/* ------------------------------ Smart offers ----------------------------- */

export interface OfferAdvice {
  /** Smallest discount band that works about as well as the best (null = not enough offers yet). */
  recommended: DiscountBand | null;
  /** Suggested % to write in the offer. */
  suggestedPercent: number;
  reason: string;
}

const BAND_PERCENT: Record<DiscountBand, number> = { none: 0, up_to_10: 10, "11_to_20": 15, over_20: 25 };
const BAND_ORDER: DiscountBand[] = ["none", "up_to_10", "11_to_20", "over_20"];

export function offerAdvice(works: WhatWorks): OfferAdvice {
  const rows = works.rows.filter((r) => r.dimension === "discount" && r.sent >= 15);
  if (rows.length < 2) {
    return { recommended: null, suggestedPercent: 10, reason: "Start small (10%). Accelio learns which discount works once you've sent a few offers." };
  }
  const best = Math.max(...rows.map((r) => r.smoothed));
  for (const band of BAND_ORDER) {
    const r = rows.find((x) => x.value === band);
    if (r && r.smoothed >= best * 0.9) {
      return {
        recommended: band,
        suggestedPercent: BAND_PERCENT[band],
        reason: `${DISCOUNT_LABELS[band]} brought ${Math.round(r.rate * 100)}% back, about as many as bigger discounts. No need to give more.`,
      };
    }
  }
  return { recommended: null, suggestedPercent: 10, reason: "Not clear yet which discount works best." };
}

/** Coming anyway: likely back within a week without any message. */
export const COMING_ANYWAY_CHANCE = 0.5;

/** Leaves out people who'd come anyway (so offers aren't wasted on them). */
export function withoutComingAnyway<T extends { returnThisWeek: number; status: string | null }>(list: T[]): { keep: T[]; skipped: number } {
  const keep: T[] = [];
  let skipped = 0;
  for (const i of list) {
    if (i.returnThisWeek >= COMING_ANYWAY_CHANCE && (i.status === "due_soon" || i.status === "due" || i.status === "early")) skipped++;
    else keep.push(i);
  }
  return { keep, skipped };
}

/* --------------------------- Message allowance --------------------------- */

export interface AllowancePlan {
  /** Messages left this month. */
  remaining: number;
  /** Customers worth a reminder between now and month end. */
  candidates: number;
  /** Reminders the allowance covers. */
  covered: number;
  /** Expected extra ₹ from those reminders. */
  expectedRupees: number;
  /** Expected ₹ if there were enough messages for every candidate. */
  allCandidatesRupees: number;
  /** Don't spend a message on anyone worth less than this (₹ expected gain). 0 = everyone fits. */
  minGain: number;
}

/**
 * Who to spend this month's messages on: everyone whose next visit falls
 * before month end, ranked by expected ₹ from a reminder. If there are more
 * of them than messages, today's reminders skip anyone below the cut-off.
 */
export function planAllowance(
  customers: { reminderPotential: number; canMessage: boolean; nextFrom: DateKey | null; status: string | null }[],
  remaining: number,
  today: DateKey,
  monthEnd: DateKey
): AllowancePlan {
  const gains = customers
    .filter((c) => c.canMessage && c.reminderPotential > 0 && c.status !== "lost" && (c.nextFrom == null || c.nextFrom <= monthEnd))
    .map((c) => c.reminderPotential)
    .sort((a, b) => b - a);
  const covered = Math.max(0, Math.min(remaining, gains.length));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    remaining,
    candidates: gains.length,
    covered,
    expectedRupees: Math.round(sum(gains.slice(0, covered))),
    allCandidatesRupees: Math.round(sum(gains)),
    minGain: gains.length > remaining && remaining > 0 ? gains[remaining - 1] : remaining <= 0 && gains.length ? Infinity : 0,
  };
}

export function monthEndOf(today: DateKey): DateKey {
  const next = `${addDaysToDateKey(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
  return addDaysToDateKey(next, -1);
}

/* ------------------------- Putting it together --------------------------- */

export interface StoredLearning {
  works: WhatWorks;
  perSegment: SegmentUplift[];
  offer: OfferAdvice;
  /** The time of day this salon's customers respond to best, if clear. */
  salonBestBand: TimeBand | null;
}

export interface AssignmentRow {
  customerId: string;
  group: "messaged" | "held_back";
  assignedAt: string;
  messagedAt: string | null;
  segment: string | null;
}

/** Days after a reminder (or hold-back) within which a visit counts, same as Money back. */
export const UPLIFT_ATTRIBUTION_DAYS = 30;

export function learnFromHistory(input: {
  messages: SentMessage[];
  assignments: AssignmentRow[];
  replyHours: Map<string, number[]>;
  customers: { id: string; segment: CustomerSegment | null; usualTime: TimeBand | null; averageTicket: number | null }[];
  visitsByCustomer: Map<string, { date: DateKey; amount: number }[]>;
  timeZone: string;
  today: DateKey;
}): { learning: StoredLearning; sendTimes: Map<string, SendTime> } {
  const { timeZone, today, visitsByCustomer } = input;
  const ticket = new Map(input.customers.map((c) => [c.id, c.averageTicket]));
  const works = whatWorks(messageOutcomes(input.messages, visitsByCustomer, timeZone, ticket, ATTRIBUTION_DAYS, today));

  const segmentNow = new Map(input.customers.map((c) => [c.id, c.segment]));
  const assignmentOutcomes: AssignmentOutcome[] = [];
  for (const a of input.assignments) {
    if (a.group === "messaged" && !a.messagedAt) continue; // never actually sent
    const startIso = a.group === "messaged" && a.messagedAt ? a.messagedAt : a.assignedAt;
    const start = businessDateKey(new Date(startIso), timeZone);
    if (daysBetweenDateKeys(start, today) < UPLIFT_ATTRIBUTION_DAYS) continue; // too recent to judge
    const end = addDaysToDateKey(start, UPLIFT_ATTRIBUTION_DAYS);
    const returned = (visitsByCustomer.get(a.customerId) ?? []).some((v) => v.date > start && v.date <= end);
    const segment = (a.segment as CustomerSegment | null) ?? segmentNow.get(a.customerId) ?? null;
    assignmentOutcomes.push({ segment, group: a.group, returned });
  }
  const perSegment = upliftBySegment(assignmentOutcomes);

  const salonBestBand = (works.best.band?.value as TimeBand | undefined) ?? null;
  const sendTimes = new Map<string, SendTime>();
  for (const c of input.customers) {
    sendTimes.set(c.id, bestSendTime({ replyHours: input.replyHours.get(c.id) ?? [], usualVisitTime: c.usualTime, salonBestBand }));
  }
  return { learning: { works, perSegment, offer: offerAdvice(works), salonBestBand }, sendTimes };
}

/** Measured uplift for a customer's group, when both sides have enough customers. */
export function segmentUpliftFor(learning: StoredLearning | null | undefined, segment: CustomerSegment | null | undefined): SegmentUplift | null {
  if (!learning || !segment) return null;
  const row = learning.perSegment.find((s) => s.segment === segment);
  return row && row.uplift != null ? row : null;
}
