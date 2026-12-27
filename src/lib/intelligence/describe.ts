/**
 * Plain-language summary of a customer insight for the customer page:
 * "Usually every 31 days · due in 4 days · 92% still yours". Pure.
 */

import { WEEKDAY_NAMES, ticketBasisText, type CustomerInsight, type ServiceInsight } from "./engine";
import { STATUS_LABELS, type Cycle, type ReturnStatus } from "./models";
import { SEGMENT_LABELS, shortDate } from "./signals";
import { insightConfidence } from "./cache";

export interface RhythmLine {
  label: string;
  every: string | null;
  last: string;
  due: string | null;
  status: ReturnStatus | null;
}

export interface RhythmSummary {
  every: string | null;
  due: string | null;
  stillYoursPct: number | null;
  status: ReturnStatus | null;
  statusLabel: string | null;
  value: string | null;
  usualDay: string | null;
  confidence: Cycle["confidence"] | null;
  services: RhythmLine[];
  /** "Likely 24–30 Nov" and why it moved. */
  nextVisit: string | null;
  nextVisitWhy: string[];
  /** Group in salon words, with a one-line hint. */
  segment: { label: string; hint: string } | null;
  warnings: { text: string; severity: 1 | 2 | 3 }[];
  favouriteStaff: string | null;
  /** First-timers: "Nudge on 12 Dec for a second visit". */
  secondVisit: string | null;
  /** "Best time to message: around 6 pm (usually replies in the evening)". */
  sendTime: string | null;
  /** How far to trust this, in words. */
  trust: { level: "high" | "medium" | "low" | "thin"; label: string; explain: string } | null;
  /** Every reason behind the numbers. */
  why: string[];
}

export function dueText(daysSince: number, cycleDays: number): string {
  const delta = cycleDays - daysSince;
  if (delta > 1) return `due in ${delta} days`;
  if (delta === 1) return "due tomorrow";
  if (delta === 0) return "due today";
  if (delta === -1) return "1 day late";
  return `${-delta} days late`;
}

function ago(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function line(s: ServiceInsight): RhythmLine {
  return {
    label: s.label,
    every: s.cycle ? `every ${s.cycle.days} days` : null,
    last: ago(s.daysSince),
    due: s.cycle ? dueText(s.daysSince, s.cycle.days) : null,
    status: s.status,
  };
}

export function describeRhythm(insight: CustomerInsight): RhythmSummary {
  if (insight.occasions === 0 || !insight.cycle || insight.daysSince === null) {
    return {
      every: null,
      due: null,
      stillYoursPct: null,
      status: null,
      statusLabel: null,
      value: null,
      usualDay: null,
      confidence: null,
      services: [],
      nextVisit: null,
      nextVisitWhy: [],
      segment: null,
      warnings: [],
      favouriteStaff: null,
      secondVisit: null,
      sendTime: null,
      trust: null,
      why: [],
    };
  }
  const anchor = insight.focus?.cycle ? { daysSince: insight.focus.daysSince, days: insight.focus.cycle.days } : { daysSince: insight.daysSince, days: insight.cycle.days };
  const ticket = insight.averageTicket;
  const estimate = !ticket && insight.valueTicket ? insight.valueTicket : null;
  return {
    // One visit seen: this is the usual gap for their service, not yet their own rhythm.
    every: insight.occasions >= 2 ? `Usually every ${insight.cycle.days} days` : `About every ${insight.cycle.days} days (the usual gap for their service)`,
    due: insight.occasions >= 1 ? dueText(anchor.daysSince, anchor.days) : null,
    stillYoursPct: Math.round(insight.stillWithUs * 100),
    status: insight.status,
    statusLabel: insight.status ? STATUS_LABELS[insight.status] : null,
    value: ticket
      ? `${rupees(ticket)} a visit · about ${rupees(insight.expectedYearValue)} a year`
      : estimate
        ? `About ${rupees(estimate)} a visit (${ticketBasisText(insight.ticketBasis)}) · about ${rupees(insight.expectedYearValue)} a year`
        : null,
    usualDay: insight.usualWeekday !== null ? `Usually comes on ${WEEKDAY_NAMES[insight.usualWeekday]}s` : null,
    confidence: insight.cycle.confidence,
    services: insight.services.filter((s) => s.key !== "general").slice(0, 6).map(line),
    nextVisit: insight.nextVisit?.label ?? null,
    nextVisitWhy: insight.nextVisit?.adjustments ?? [],
    segment: insight.segment ? SEGMENT_LABELS[insight.segment] : null,
    warnings: (insight.warnings ?? []).map((w) => ({ text: w.text, severity: w.severity })),
    favouriteStaff: insight.favouriteStaff ?? null,
    secondVisit: insight.secondVisit
      ? `Send a second-visit nudge on ${shortDate(insight.secondVisit.nudgeOn)} (new customers here usually return within ${insight.secondVisit.typicalGap} days)`
      : null,
    sendTime:
      insight.sendHour != null
        ? `Best time to message: around ${insight.sendHour > 12 ? `${insight.sendHour - 12} pm` : insight.sendHour === 12 ? "12 noon" : `${insight.sendHour} am`}${insight.sendReason ? ` (${insight.sendReason.charAt(0).toLowerCase()}${insight.sendReason.slice(1)})` : ""}`
        : null,
    trust: trustOf(insight),
    why: [...insight.reasons, ...(insight.nextVisit?.adjustments ?? []), insight.blockedReason ? `Not reminded now: ${insight.blockedReason}` : ""].filter(Boolean),
  };
}

const TRUST_TEXT = {
  high: { label: "High confidence", explain: "Based on many visits with a steady rhythm." },
  medium: { label: "Fair confidence", explain: "Based on a few visits; it gets sharper with each one." },
  low: { label: "Low confidence", explain: "Their visits vary a lot, or the history may have double entries." },
  thin: { label: "Early guess", explain: "Only one visit (or an uncertain import date), so this uses what's normal for the service." },
} as const;

function trustOf(insight: CustomerInsight): RhythmSummary["trust"] {
  const level = insightConfidence(insight);
  return { level, ...TRUST_TEXT[level] };
}
