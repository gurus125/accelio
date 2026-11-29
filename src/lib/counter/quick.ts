/**
 * Counter speed-ups. Pure.
 */

export interface QuickPriceListService {
  id: string;
  name: string;
  price: number;
}

export interface QuickStaff {
  id: string;
  name: string;
}

export interface QuickLine {
  serviceId: string;
  name: string;
  price: number;
  staffId: string | null;
}

/**
 * "Repeat last visit": the services from the customer's last bill that are
 * still on the price list (today's price), with the same staff member if
 * they're still on the team. Services no longer offered are skipped.
 */
export function repeatLastVisitLines(
  lastItems: { service_name: string; staff_name: string | null }[],
  priceList: QuickPriceListService[],
  staff: QuickStaff[]
): QuickLine[] {
  const byName = new Map(priceList.map((s) => [s.name.trim().toLowerCase(), s]));
  const staffByName = new Map(staff.map((s) => [s.name.trim().toLowerCase(), s.id]));
  const out: QuickLine[] = [];
  for (const item of lastItems) {
    const svc = byName.get(item.service_name.trim().toLowerCase());
    if (!svc) continue;
    out.push({
      serviceId: svc.id,
      name: svc.name,
      price: svc.price,
      staffId: item.staff_name ? (staffByName.get(item.staff_name.trim().toLowerCase()) ?? null) : null,
    });
  }
  return out;
}
