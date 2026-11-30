/**
 * One free month of reminders (Growth features). Pure.
 *
 *  - The owner arms it ("Start my free month"); stored as a subscription in
 *    status "trial" on the Growth plan, trial_started_at = null, and
 *    trial_ends_at = the deadline to send the first reminder (21 days).
 *  - The first reminder that goes out starts the 30 days.
 *  - Up to 300 reminders/offers (and bills on top) in the free month.
 *  - One free month per business and per WhatsApp number.
 *  - Day 7, 14, 21: "this week N customers came back"; day 25: "keep it?".
 *  - When it ends unpaid, the salon is on Free again: billing and data stay.
 */

import { addDaysToDateKey, type DateKey } from "@/lib/dates";
import type { SubscriptionRow } from "@/types/database";

export const FREE_MONTH_DAYS = 30;
/** Days after arming to send the first reminder, else the free month ends unused. */
export const FREE_MONTH_START_WINDOW_DAYS = 21;
/** Reminders and offers in the free month. */
export const FREE_MONTH_OUTREACH_CAP = 300;
/** All WhatsApp messages in the free month (reminders/offers + bills + owner messages). */
export const FREE_MONTH_TOTAL_CAP = 900;
export const FREE_MONTH_UPDATE_DAYS = [7, 14, 21, 25] as const;

const DAY_MS = 86_400_000;

export type FreeMonthPhase =
  /** Never armed: can start one. */
  | "available"
  /** Armed, waiting for the first reminder. */
  | "ready"
  /** The 30 days are running. */
  | "active"
  /** Over (used, ended, or paid since). */
  | "used";

type Sub = Pick<SubscriptionRow, "status" | "plan_id" | "trial_started_at" | "trial_ends_at"> & { trial_used_at?: string | null; provider_subscription_id?: string | null };

export function freeMonthPhase(sub: Sub | null | undefined, now: Date = new Date()): FreeMonthPhase {
  if (!sub) return "available";
  if (sub.status === "trial") {
    const ends = sub.trial_ends_at ? new Date(sub.trial_ends_at) : null;
    if (ends && ends <= now) return "used";
    return sub.trial_started_at ? "active" : "ready";
  }
  if (sub.trial_used_at) return "used";
  // Only salons on Free (never paid) can start one.
  return sub.plan_id === "free" && !sub.provider_subscription_id ? "available" : "used";
}

/** Day of the free month (1 on the day of the first reminder), or null if not running. */
export function freeMonthDay(sub: Sub | null | undefined, now: Date = new Date()): number | null {
  if (freeMonthPhase(sub, now) !== "active" || !sub?.trial_started_at) return null;
  return Math.floor((now.getTime() - new Date(sub.trial_started_at).getTime()) / DAY_MS) + 1;
}

export function freeMonthDaysLeft(sub: Sub | null | undefined, now: Date = new Date()): number | null {
  if (!sub?.trial_ends_at) return null;
  return Math.max(0, Math.ceil((new Date(sub.trial_ends_at).getTime() - now.getTime()) / DAY_MS));
}

/** What to store when the owner arms the free month. */
export function armFreeMonth(now: Date = new Date()) {
  return {
    plan_id: "growth" as const,
    status: "trial" as const,
    trial_started_at: null,
    trial_ends_at: new Date(now.getTime() + FREE_MONTH_START_WINDOW_DAYS * DAY_MS).toISOString(),
    trial_used_at: now.toISOString(),
  };
}

/** What to store when the first reminder goes out. */
export function startFreeMonthClock(now: Date = new Date()) {
  return {
    trial_started_at: now.toISOString(),
    trial_ends_at: new Date(now.getTime() + FREE_MONTH_DAYS * DAY_MS).toISOString(),
  };
}

/** What to store when the free month is over and unpaid: back to Free. */
export function endFreeMonth() {
  return { plan_id: "free" as const, status: "active" as const };
}

/** Reminders/offers left in the free month. */
export function outreachRemaining(sentSinceStart: number): number {
  return Math.max(0, FREE_MONTH_OUTREACH_CAP - sentSinceStart);
}

/* -------------------------------- Results -------------------------------- */

export interface ReminderSent {
  customerId: string;
  name: string;
  /** Business date of the reminder. */
  date: DateKey;
}

export interface VisitDay {
  customerId: string;
  date: DateKey;
  amount: number;
}

export interface FreeMonthResults {
  reminded: number;
  cameBack: number;
  rupees: number;
  /** First names of customers who came back, most recent first. */
  names: string[];
}

/** Days after a reminder within which a visit counts, same as Money back. */
export const CAME_BACK_WITHIN_DAYS = 30;

/**
 * Customers who came back after a reminder: their first visit after their
 * first reminder in the window (one per customer), with that visit's ₹.
 */
export function freeMonthResults(reminders: ReminderSent[], visits: VisitDay[], from: DateKey, to: DateKey): FreeMonthResults {
  const firstReminder = new Map<string, ReminderSent>();
  for (const r of [...reminders].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (r.date < from || r.date > to) continue;
    if (!firstReminder.has(r.customerId)) firstReminder.set(r.customerId, r);
  }
  const visitsBy = new Map<string, VisitDay[]>();
  for (const v of visits) {
    const list = visitsBy.get(v.customerId) ?? [];
    list.push(v);
    visitsBy.set(v.customerId, list);
  }
  const back: { name: string; date: DateKey; amount: number }[] = [];
  for (const r of firstReminder.values()) {
    const limit = addDaysToDateKey(r.date, CAME_BACK_WITHIN_DAYS);
    const hit = (visitsBy.get(r.customerId) ?? [])
      .filter((v) => v.date > r.date && v.date <= limit && v.date <= to)
      .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    if (hit) back.push({ name: r.name, date: hit.date, amount: hit.amount });
  }
  back.sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    reminded: firstReminder.size,
    cameBack: back.length,
    rupees: Math.round(back.reduce((a, b) => a + b.amount, 0)),
    names: back.map((b) => b.name.trim().split(/\s+/)[0]),
  };
}

/* -------------------------------- Messages ------------------------------- */

type Lang = "en" | "hi" | "hinglish" | "bn";
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function nameList(names: string[], max = 4): string {
  const shown = names.slice(0, max).join(", ");
  return names.length > max ? `${shown} +${names.length - max}` : shown;
}

/**
 * The owner's WhatsApp update on day 7/14/21 ("this week") and day 25
 * ("keep it?"). `week` = results for the last 7 days, `total` = whole free month.
 */
export function freeMonthUpdateText(input: {
  day: number;
  week: FreeMonthResults;
  total: FreeMonthResults;
  price: string;
  language: Lang;
  payLink: string;
}): string {
  const { day, week, total, price, language, payLink } = input;
  if (day >= 25) {
    if (language === "hi") return `🎉 25 दिनों में Accelio के रिमाइंडर से ${total.cameBack} ग्राहक लौटे, लगभग ${rupees(total.rupees)} (अनुमान)। ${total.cameBack ? `${nameList(total.names)}। ` : ""}${price} महीने में जारी रखें: ${payLink}`;
    if (language === "bn") return `🎉 ২৫ দিনে Accelio-র রিমাইন্ডারে ${total.cameBack} জন গ্রাহক ফিরেছেন, প্রায় ${rupees(total.rupees)} (আনুমানিক)। ${total.cameBack ? `${nameList(total.names)}। ` : ""}মাসে ${price}-এ চালিয়ে যান: ${payLink}`;
    if (language === "hinglish") return `🎉 25 din mein Accelio ke reminders se ${total.cameBack} customers wapas aaye, lagbhag ${rupees(total.rupees)} (estimated). ${total.cameBack ? `${nameList(total.names)}. ` : ""}${price}/month mein continue karein: ${payLink}`;
    return `🎉 In 25 days, Accelio's reminders brought back ${total.cameBack} customer${total.cameBack === 1 ? "" : "s"}, about ${rupees(total.rupees)} (estimated). ${total.cameBack ? `${nameList(total.names)}. ` : ""}Keep it for ${price} a month: ${payLink}`;
  }
  const left = Math.max(0, FREE_MONTH_DAYS - day);
  if (week.cameBack === 0) {
    if (language === "hi") return `Accelio मुफ़्त महीना, दिन ${day}: ${week.reminded} ग्राहकों को रिमाइंडर गया। ज़्यादातर लोग 1–2 हफ़्ते में लौटते हैं। ${left} दिन बाकी।`;
    if (language === "bn") return `Accelio ফ্রি মাস, দিন ${day}: ${week.reminded} জন গ্রাহককে রিমাইন্ডার গেছে। বেশিরভাগ ১–২ সপ্তাহে ফেরেন। আর ${left} দিন।`;
    if (language === "hinglish") return `Accelio free month, din ${day}: ${week.reminded} customers ko reminder gaya. Zyadatar log 1–2 hafte mein wapas aate hain. ${left} din baaki.`;
    return `Accelio free month, day ${day}: ${week.reminded} customers were reminded this week. Most come back within 1–2 weeks. ${left} days left.`;
  }
  if (language === "hi") return `Accelio मुफ़्त महीना, दिन ${day}: इस हफ़्ते रिमाइंडर के बाद ${week.cameBack} ग्राहक लौटे: ${nameList(week.names)}। लगभग ${rupees(week.rupees)} (अनुमान)। अब तक कुल ${rupees(total.rupees)}। ${left} दिन बाकी।`;
  if (language === "bn") return `Accelio ফ্রি মাস, দিন ${day}: এই সপ্তাহে রিমাইন্ডারের পরে ${week.cameBack} জন ফিরেছেন: ${nameList(week.names)}। প্রায় ${rupees(week.rupees)} (আনুমানিক)। এ পর্যন্ত মোট ${rupees(total.rupees)}। আর ${left} দিন।`;
  if (language === "hinglish") return `Accelio free month, din ${day}: is hafte reminder ke baad ${week.cameBack} customers wapas aaye: ${nameList(week.names)}. Lagbhag ${rupees(week.rupees)} (estimated). Ab tak total ${rupees(total.rupees)}. ${left} din baaki.`;
  return `Accelio free month, day ${day}: this week ${week.cameBack} customer${week.cameBack === 1 ? "" : "s"} came back after a reminder: ${nameList(week.names)}. About ${rupees(week.rupees)} (estimated). ${rupees(total.rupees)} so far. ${left} days left.`;
}

/** The update due today, if any (one of 7/14/21/25 not yet sent). */
export function dueUpdateDay(day: number | null, alreadySent: number[]): number | null {
  if (day == null) return null;
  const due = FREE_MONTH_UPDATE_DAYS.filter((d) => d <= day && !alreadySent.includes(d));
  // Only today's (or a missed one from the last 2 days), never a flood of old ones.
  const latest = due[due.length - 1];
  return latest != null && day - latest <= 2 ? latest : null;
}
