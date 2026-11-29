/**
 * Milestone 3 — the facts shown on the counter's customer card, from that
 * customer's visit events and bill lines. Pure (no Supabase import).
 */

export interface CardVisitEvent {
  occurred_at: string;
  service: string | null;
  event_type: string;
}

export interface CardBillItem {
  service_name: string;
  service_id: string | null;
  unit_price: number;
  staff_member_id: string | null;
  staff_name: string | null;
  created_at: string;
}

export interface UsualService {
  name: string;
  serviceId: string | null;
  price: number;
  count: number;
}

export interface CustomerCardSummary {
  lastVisitAt: string | null;
  visitCount: number;
  usualServices: UsualService[];
  preferredStaff: { id: string; name: string } | null;
}

/** Visits = distinct timestamps (one bill's lines share one timestamp). */
export function summariseCustomerCard(events: CardVisitEvent[], items: CardBillItem[], maxUsual = 3): CustomerCardSummary {
  const visits = events.filter((e) => e.event_type === "visit");
  const visitTimes = Array.from(new Set(visits.map((e) => e.occurred_at))).sort();
  const lastVisitAt = visitTimes.length > 0 ? visitTimes[visitTimes.length - 1] : null;

  // Usual services: most frequent first, from bill lines (with price) and
  // older visit events (e.g. imported) — newest price wins.
  const byName = new Map<string, UsualService & { latest: string }>();
  const sortedItems = [...items].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const item of sortedItems) {
    const key = item.service_name.trim().toLowerCase();
    const cur = byName.get(key);
    byName.set(key, {
      name: item.service_name.trim(),
      serviceId: item.service_id ?? cur?.serviceId ?? null,
      price: item.unit_price,
      count: (cur?.count ?? 0) + 1,
      latest: item.created_at,
    });
  }
  for (const e of visits) {
    const name = e.service?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!byName.has(key)) byName.set(key, { name, serviceId: null, price: 0, count: 1, latest: e.occurred_at });
  }
  const usualServices = Array.from(byName.values())
    .sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest))
    .slice(0, maxUsual)
    .map(({ name, serviceId, price, count }) => ({ name, serviceId, price, count }));

  const staffCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const item of items) {
    if (!item.staff_member_id || !item.staff_name) continue;
    const cur = staffCounts.get(item.staff_member_id);
    staffCounts.set(item.staff_member_id, { id: item.staff_member_id, name: item.staff_name, count: (cur?.count ?? 0) + 1 });
  }
  const preferred = Array.from(staffCounts.values()).sort((a, b) => b.count - a.count)[0];

  return {
    lastVisitAt,
    visitCount: visitTimes.length,
    usualServices,
    preferredStaff: preferred ? { id: preferred.id, name: preferred.name } : null,
  };
}
