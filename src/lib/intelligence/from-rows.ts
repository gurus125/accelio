/**
 * Runs Accelio Intelligence straight from database-shaped rows (customers,
 * customer_events), for one customer. Pure: used by tests and anywhere the
 * rows are already in hand.
 */

import { canMessageCustomer } from "@/lib/consent";
import { getBusinessTimeZone } from "@/lib/dates";
import type { BusinessRow, CustomerEventRow, CustomerRow } from "@/types/database";
import { analyzeCustomer, type CustomerInsight, type LearnedCycle } from "./engine";
import { isImportedVisit } from "@/lib/import/events";

export function insightFromRows(
  customer: CustomerRow,
  events: CustomerEventRow[],
  business: Pick<BusinessRow, "salon_type"> & Partial<BusinessRow>,
  now: Date = new Date(),
  options: { learned?: Map<string, LearnedCycle>; ownerReturnDays?: Record<string, number>; lastMessagedAt?: string | null } = {}
): CustomerInsight {
  return analyzeCustomer({
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      gender: customer.gender ?? null,
      canMessage: canMessageCustomer(customer),
      lastMessagedAt: options.lastMessagedAt ?? null,
    },
    visits: events
      .filter((e) => e.event_type === "visit" && e.customer_id === customer.id)
      .map((e) => ({
        customerId: customer.id,
        at: e.occurred_at,
        service: e.service,
        amount: e.amount === null || e.amount === undefined ? null : Number(e.amount),
        billId: (e as CustomerEventRow & { bill_id?: string | null }).bill_id ?? null,
        staff: null,
        ...(isImportedVisit(e as CustomerEventRow & { bill_id?: string | null }) ? { imported: true } : {}),
      })),
    ctx: {
      now,
      timeZone: getBusinessTimeZone(business as BusinessRow),
      salonType: business.salon_type ?? null,
      ownerReturnDays: options.ownerReturnDays,
    },
    learned: options.learned ?? new Map(),
  });
}
