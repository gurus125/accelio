/**
 * Accelio Intelligence at the counter's start screen: regulars likely to
 * walk in today, so staff can tap instead of typing. Pure.
 */

import { visitsKnown, type CustomerInsight } from "./engine";
import { STATUS_LABELS } from "./models";

export interface ExpectedCustomer {
  id: string;
  name: string;
  phone: string;
  /** e.g. "Haircut · Due now" */
  hint: string;
}

/** Up to `limit` customers most likely to come in this week who are due now-ish and still customers. */
export function expectedToday(insights: CustomerInsight[], limit = 6): ExpectedCustomer[] {
  return insights
    .filter((i) => visitsKnown(i) >= 2 && i.stillWithUs >= 0.5)
    .filter((i) => i.status === "due_soon" || i.status === "due" || i.status === "overdue")
    .sort((a, b) => b.returnThisWeek - a.returnThisWeek)
    .slice(0, limit)
    .map((i) => {
      const status = i.focus?.status ?? i.status;
      const service = i.focus && i.focus.key !== "general" ? i.focus.label : null;
      return {
        id: i.customer.id,
        name: i.customer.name,
        phone: i.customer.phone,
        hint: [service, status ? STATUS_LABELS[status] : null].filter(Boolean).join(" · "),
      };
    });
}
