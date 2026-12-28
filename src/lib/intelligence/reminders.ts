/**
 * Accelio Intelligence: who gets a return reminder today. Shared by the
 * owner's morning digest and the due-for-return / service-reminder
 * automations, so both pick the same people the same way. Pure.
 *
 * Every existing safety rule still applies on top of this:
 *  - only customers who agreed to WhatsApp and haven't opted out;
 *  - a usable WhatsApp number;
 *  - nobody whose latest message to us is still unanswered (that needs a
 *    person, not a reminder);
 *  - nobody messaged in the last 7 days;
 *  - the hold-back group, the plan's message limit and daily caps are
 *    applied by the callers exactly as before.
 *
 * What's new: who counts as due and in what order. Customers are ranked by
 * the extra ₹ a reminder is likely to bring back, and a customer who is
 * just due (not late) waits up to 3 days for the day before they usually
 * come in, if that's still inside their normal window.
 */

import { getZonedParts } from "@/lib/dates";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { bestReminderWeekday, ticketOf, visitsKnown, type CustomerInsight } from "./engine";
import { REMINDER_TIMING_FACTOR, returnStatus, stillWithUs, type ReturnStatus } from "./models";
import { ladderState, WIN_BACK_MAX_DAYS_AWAY, WIN_BACK_MIN_VISITS, type LadderStep } from "./win-back";
import { onePerPhone } from "@/lib/customers/family";

/**
 * Family members share a phone (0045): the latest message to anyone on a
 * number counts for everyone on it, so the 7-day gap is per phone.
 */
function lastMessageByPhone(insights: CustomerInsight[], outreach?: Map<string, ReminderOutreach>): Map<string, string> {
  const out = new Map<string, string>();
  if (!outreach) return out;
  for (const i of insights) {
    const at = outreach.get(i.customer.id)?.lastQualifyingMessageAt;
    const phone = normalizePhoneForWhatsApp(i.customer.phone);
    if (!at || !phone) continue;
    const cur = out.get(phone);
    if (!cur || at > cur) out.set(phone, at);
  }
  return out;
}

export interface ReminderOutreach {
  lastQualifyingMessageAt: string | null;
  hasUnansweredReply: boolean;
  /** Send times of reminder / win-back messages (for the win-back ladder). */
  reminderSentAt?: string[];
}

export interface ReminderPick {
  customerId: string;
  name: string;
  phone: string;
  /** ISO of their latest visit: the hold-back episode. */
  lastVisitAt: string | null;
  /** due_to_return for a general visit rhythm, service_reminder for a named service. */
  opportunityType: "due_to_return" | "service_reminder";
  serviceKey: string | null;
  serviceLabel: string | null;
  status: ReturnStatus;
  /** Expected extra ₹ from reminding them now. */
  gain: number;
  /** What a visit is usually worth (for the digest's "about ₹X"). */
  estimatedValue: number;
  /** Customer group, recorded with the hold-back assignment. */
  segment: string | null;
  /** Local hour to send from (their best time), if known. */
  sendHour: number | null;
  /** Win-back ladder: 1 = reminder, 2 = small offer, 3 = last offer. */
  ladderStep: LadderStep;
}

export interface DeferredPick extends ReminderPick {
  /** Weekday (0 = Sunday) we're waiting for. */
  waitingFor: number;
}

export interface PickRemindersOptions {
  now: Date;
  timeZone: string;
  outreach?: Map<string, ReminderOutreach>;
  limit?: number;
  /** Max days to wait for a customer's best day. Default 3. */
  maxWaitDays?: number;
  /** Skip anyone whose expected gain is below this (keeps the month's messages for better picks). */
  minGain?: number;
}

const SENDABLE: ReturnStatus[] = ["due", "overdue", "slipping"];
const DAY_MS = 86400000;

export function pickReminders(insights: CustomerInsight[], options: PickRemindersOptions): { send: ReminderPick[]; deferred: DeferredPick[] } {
  const { now, timeZone, outreach, limit = 300, maxWaitDays = 3, minGain = 0 } = options;
  const today = getZonedParts(now, timeZone).weekday;
  const send: ReminderPick[] = [];
  const deferred: DeferredPick[] = [];
  const phoneLast = lastMessageByPhone(insights, outreach);

  for (const insight of insights) {
    const focus = insight.focus;
    if (!focus?.cycle || !focus.status) continue;
    if (!insight.customer.canMessage) continue;
    if (!normalizePhoneForWhatsApp(insight.customer.phone)) continue;

    const ctx = outreach?.get(insight.customer.id);
    if (ctx?.hasUnansweredReply) continue;
    const lastOnPhone = phoneLast.get(normalizePhoneForWhatsApp(insight.customer.phone) ?? "") ?? ctx?.lastQualifyingMessageAt ?? null;
    if (lastOnPhone) {
      const days = (now.getTime() - new Date(lastOnPhone).getTime()) / DAY_MS;
      if (days < RECOMMENDATION_CONTACT_COOLDOWN_DAYS) continue;
    }
    // Win-back ladder: at most 3 tries per absence, spaced out; then stop until they visit.
    const ladder = ladderState(ctx?.reminderSentAt ?? [], insight.lastVisitAt, now);
    if (!ladder.nextStep || !ladder.ready) continue;
    const lostRegular = focus.status === "lost" && visitsKnown(insight) >= WIN_BACK_MIN_VISITS && focus.daysSince <= WIN_BACK_MAX_DAYS_AWAY;
    if (insight.reminderGain <= 0 && !lostRegular) continue;
    if (insight.reminderGain < minGain && !lostRegular) continue;

    const best = bestReminderWeekday(insight);
    const isBestDay = best !== null && best === today;
    // A first-timer inside their second-visit window is worth a nudge even before they're "due".
    const firstTimerNudge = insight.occasions === 1 && Boolean(insight.secondVisit) && insight.canRemindNow;
    if (!SENDABLE.includes(focus.status) && !(focus.status === "due_soon" && isBestDay) && !firstTimerNudge && !lostRegular) continue;

    const pick: ReminderPick = {
      customerId: insight.customer.id,
      name: insight.customer.name,
      phone: insight.customer.phone,
      lastVisitAt: insight.lastVisitAt,
      opportunityType: focus.key === "general" ? "due_to_return" : "service_reminder",
      serviceKey: focus.key === "general" ? null : focus.key,
      serviceLabel: focus.key === "general" ? null : focus.label,
      status: focus.status,
      gain: insight.reminderGain,
      estimatedValue: Math.max(0, Math.round(ticketOf(insight, focus.averageAmount ?? 0))),
      segment: insight.segment ?? null,
      sendHour: insight.sendHour ?? null,
      ladderStep: ladder.nextStep,
    };

    // Just due (not late): wait for the day before their usual day, if soon
    // and still inside their normal window.
    if (focus.status === "due" && best !== null && !isBestDay) {
      const wait = (best - today + 7) % 7;
      if (wait > 0 && wait <= maxWaitDays && focus.daysSince + wait <= focus.cycle.high) {
        deferred.push({ ...pick, waitingFor: best });
        continue;
      }
    }
    send.push(pick);
  }

  // One message per phone a day (family members share a number): the best pick wins.
  const sendOne = onePerPhone(send, normalizePhoneForWhatsApp);
  const sentPhones = new Set(sendOne.map((p) => normalizePhoneForWhatsApp(p.phone)));
  const deferredOne = onePerPhone(deferred, normalizePhoneForWhatsApp).filter((p) => !sentPhones.has(normalizePhoneForWhatsApp(p.phone)));
  return { send: sendOne.slice(0, limit), deferred: deferredOne };
}

export interface DayPick extends ReminderPick {
  /** They usually come in on that weekday. */
  usualDay: boolean;
}

/**
 * "Fill my slow day": customers who will be due by `targetDate` (a business
 * date key within the next two weeks), best first. Someone who usually comes
 * on that weekday ranks higher. Same consent / contact rules as pickReminders.
 */
export function pickForDay(
  insights: CustomerInsight[],
  options: { now: Date; timeZone: string; targetDate: string; outreach?: Map<string, ReminderOutreach>; limit?: number }
): DayPick[] {
  const { now, timeZone, targetDate, outreach, limit = 300 } = options;
  const todayKey = businessDateKeyOf(now, timeZone);
  const ahead = Math.max(0, daysBetweenKeys(todayKey, targetDate));
  const targetWeekday = new Date(`${targetDate}T12:00:00Z`).getUTCDay();
  const picks: DayPick[] = [];
  const phoneLast = lastMessageByPhone(insights, outreach);

  for (const insight of insights) {
    if (!insight.customer.canMessage || !normalizePhoneForWhatsApp(insight.customer.phone)) continue;
    const ctx = outreach?.get(insight.customer.id);
    if (ctx?.hasUnansweredReply) continue;
    const lastOnPhone = phoneLast.get(normalizePhoneForWhatsApp(insight.customer.phone) ?? "") ?? ctx?.lastQualifyingMessageAt ?? null;
    if (lastOnPhone && (now.getTime() - new Date(lastOnPhone).getTime()) / DAY_MS < RECOMMENDATION_CONTACT_COOLDOWN_DAYS) continue;
    // Someone who already got all three win-back tries is left alone until they visit.
    const ladder = ladderState(ctx?.reminderSentAt ?? [], insight.lastVisitAt, now);
    if (!ladder.nextStep) continue;

    const usualDay = insight.usualWeekday === targetWeekday;
    let best: { score: number; status: ReturnStatus; key: string; label: string } | null = null;
    for (const s of insight.services) {
      if (!s.cycle) continue;
      const d = s.daysSince + ahead;
      const alive = stillWithUs(d, s.cycle, s.knownVisits ?? s.occasions);
      const status = returnStatus(d, s.cycle, alive);
      if (!SENDABLE.includes(status) && !(status === "due_soon" && usualDay)) continue;
      const score = ticketOf(insight, s.averageAmount ?? 0) * alive * REMINDER_TIMING_FACTOR[status] * (usualDay ? 1.5 : 1);
      if (!best || score > best.score) best = { score, status, key: s.key, label: s.label };
    }
    if (!best || best.score <= 0) continue;
    picks.push({
      customerId: insight.customer.id,
      name: insight.customer.name,
      phone: insight.customer.phone,
      lastVisitAt: insight.lastVisitAt,
      opportunityType: best.key === "general" ? "due_to_return" : "service_reminder",
      serviceKey: best.key === "general" ? null : best.key,
      serviceLabel: best.key === "general" ? null : best.label,
      status: best.status,
      gain: best.score,
      estimatedValue: Math.max(0, Math.round(ticketOf(insight))),
      segment: insight.segment ?? null,
      sendHour: insight.sendHour ?? null,
      ladderStep: 1,
      usualDay,
    });
  }
  return onePerPhone(picks, normalizePhoneForWhatsApp).slice(0, limit);
}

function businessDateKeyOf(now: Date, timeZone: string): string {
  const p = getZonedParts(now, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function daysBetweenKeys(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
