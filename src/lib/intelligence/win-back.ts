/**
 * Win-back ladder for regulars who stopped coming. Each absence (the time
 * since their last visit) gets at most three tries, then Accelio stops:
 *
 *   1. a friendly return reminder (the normal reminder);
 *   2. 14+ days later, a small offer (the smallest discount that works);
 *   3. 21+ days after that, a last offer that says it's the last message.
 *
 * After the third, the customer is left alone until they visit again (a new
 * visit starts a new absence). The hold-back group still applies, so the
 * money-back report measures the ladder fairly. Steps 2 and 3 go out only
 * in the owner's morning digest (the owner approves offers); automations
 * only ever send step 1. Pure.
 */

export const WIN_BACK_MAX_TRIES = 3;
/** Days to wait before each step (index = step). */
export const WIN_BACK_GAP_DAYS: Record<1 | 2 | 3, number> = { 1: 0, 2: 14, 3: 21 };
/** Regulars only: lost customers with at least this many visits get the ladder. */
export const WIN_BACK_MIN_VISITS = 3;
/** Don't start a ladder for someone gone longer than this. */
export const WIN_BACK_MAX_DAYS_AWAY = 365;

/** Message types that count as a try. */
export const LADDER_MESSAGE_TYPES = ["due_to_return", "service_reminder", "win_back_offer", "win_back_last"] as const;

export type LadderStep = 1 | 2 | 3;

export interface LadderState {
  /** Tries sent since their last visit. */
  sent: number;
  lastSentAt: string | null;
  /** Next try, or null when all three were sent (stopped). */
  nextStep: LadderStep | null;
  /** When the next try may go (ISO), null when stopped. */
  readyAt: string | null;
  ready: boolean;
}

const DAY_MS = 86_400_000;

/**
 * Where a customer is on the ladder. `reminderSentAt` holds the send times
 * of their reminder/win-back messages; only those after `lastVisitAt` count.
 */
export function ladderState(reminderSentAt: readonly string[], lastVisitAt: string | null, now: Date): LadderState {
  const since = lastVisitAt ? Date.parse(lastVisitAt) : now.getTime() - WIN_BACK_MAX_DAYS_AWAY * DAY_MS;
  const times = reminderSentAt
    .map((t) => Date.parse(t))
    .filter((t) => Number.isFinite(t) && t > since && t <= now.getTime())
    .sort((a, b) => a - b);
  const sent = times.length;
  const last = sent ? times[sent - 1] : null;
  if (sent >= WIN_BACK_MAX_TRIES) {
    return { sent, lastSentAt: last ? new Date(last).toISOString() : null, nextStep: null, readyAt: null, ready: false };
  }
  const nextStep = (sent + 1) as LadderStep;
  const readyMs = last == null ? now.getTime() : last + WIN_BACK_GAP_DAYS[nextStep] * DAY_MS;
  return {
    sent,
    lastSentAt: last ? new Date(last).toISOString() : null,
    nextStep,
    readyAt: new Date(readyMs).toISOString(),
    ready: now.getTime() >= readyMs,
  };
}

/** The message type recorded for a try. Step 1 keeps the reminder's own type. */
export function ladderOpportunityType(step: LadderStep, base: "due_to_return" | "service_reminder"): string {
  if (step === 2) return "win_back_offer";
  if (step === 3) return "win_back_last";
  return base;
}

type Lang = "en" | "hi" | "hinglish" | "bn";

/** What goes in the offer template's {{offer}} slot for steps 2 and 3. */
export function winBackOfferText(step: 2 | 3, percent: number, language: Lang): string {
  const p = Math.max(5, Math.min(50, Math.round(percent)));
  if (step === 2) {
    if (language === "hi") return `आपकी अगली विज़िट पर ${p}% छूट, इस महीने`;
    if (language === "bn") return `আপনার পরের ভিজিটে ${p}% ছাড়, এই মাসে`;
    if (language === "hinglish") return `aapke agle visit par ${p}% off, is mahine`;
    return `${p}% off your next visit this month`;
  }
  if (language === "hi") return `अगले 2 हफ़्तों में आएँ तो ${p}% छूट। यह हमारा आख़िरी रिमाइंडर है`;
  if (language === "bn") return `পরের 2 সপ্তাহে এলে ${p}% ছাড়। এটাই আমাদের শেষ রিমাইন্ডার`;
  if (language === "hinglish") return `agle 2 hafte mein aayein to ${p}% off. Yeh hamara last reminder hai`;
  return `${p}% off if you come in the next 2 weeks. This is our last reminder`;
}

/** Plain words for a customer's card. */
export function ladderLabel(state: LadderState, formatDate: (iso: string) => string): string {
  if (state.nextStep === null) return `Win-back stopped after ${WIN_BACK_MAX_TRIES} tries${state.lastSentAt ? ` (last on ${formatDate(state.lastSentAt)})` : ""}. No more messages until they visit again.`;
  if (state.sent === 0) return "No reminders since their last visit.";
  const what = state.nextStep === 2 ? "a small offer" : "a last offer";
  return `${state.sent} of ${WIN_BACK_MAX_TRIES} tries sent. Next: ${what}${state.readyAt && !state.ready ? ` from ${formatDate(state.readyAt)}` : ""}.`;
}

export interface LadderMessage {
  customerId: string;
  type: string;
  sentAt: string;
}

export interface WinBackSummary {
  /** Customers with 1–2 tries this absence and no visit since. */
  inProgress: number;
  /** Customers who visited after a win-back offer (step 2 or 3). */
  cameBack: number;
  /** Customers who got all 3 tries and haven't come back. */
  stopped: number;
  offersSent: number;
}

/** Owner's view of the ladder, from recent messages and each customer's last visit. */
export function summarizeWinBack(messages: LadderMessage[], lastVisitAt: Map<string, string | null>, now: Date): WinBackSummary {
  const byCustomer = new Map<string, string[]>();
  const offers = new Map<string, number>();
  let offersSent = 0;
  for (const m of messages) {
    if (!(LADDER_MESSAGE_TYPES as readonly string[]).includes(m.type)) continue;
    byCustomer.set(m.customerId, [...(byCustomer.get(m.customerId) ?? []), m.sentAt]);
    if (m.type === "win_back_offer" || m.type === "win_back_last") {
      offersSent++;
      const t = Date.parse(m.sentAt);
      offers.set(m.customerId, Math.max(offers.get(m.customerId) ?? 0, t));
    }
  }
  let inProgress = 0;
  let cameBack = 0;
  let stopped = 0;
  for (const [id, times] of byCustomer) {
    const last = lastVisitAt.get(id) ?? null;
    const offerAt = offers.get(id);
    if (offerAt && last && Date.parse(last) > offerAt) {
      cameBack++;
      continue;
    }
    const state = ladderState(times, last, now);
    if (state.nextStep === null) stopped++;
    else if (state.sent > 0) inProgress++;
  }
  return { inProgress, cameBack, stopped, offersSent };
}
