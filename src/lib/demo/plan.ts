/**
 * Turns generated demo visits into bills (one per customer per business
 * day, numbered in time order). Pure.
 */

import { businessDateKeyFast } from "@/lib/dates";
import type { DemoData } from "./generate";

export interface DemoBill {
  billNumber: number;
  customerKey: string;
  billedAt: string;
  total: number;
  paymentMode: "cash" | "upi" | "card";
  items: { service: string; price: number; staff: string }[];
}

export function planDemoBills(data: DemoData, timeZone: string): DemoBill[] {
  const groups = new Map<string, DemoBill>();
  const sorted = [...data.visits].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  for (const v of sorted) {
    const key = `${v.customerKey}|${businessDateKeyFast(new Date(v.at), timeZone)}`;
    let bill = groups.get(key);
    if (!bill) {
      bill = { billNumber: 0, customerKey: v.customerKey, billedAt: v.at, total: 0, paymentMode: "upi", items: [] };
      groups.set(key, bill);
    }
    bill.items.push({ service: v.service, price: v.amount, staff: v.staff });
    bill.total += v.amount;
  }
  const bills = Array.from(groups.values()).sort((a, b) => (a.billedAt < b.billedAt ? -1 : 1));
  bills.forEach((b, i) => {
    b.billNumber = i + 1;
    // Kolkata counters: mostly UPI, then cash, some card.
    const r = (i * 37) % 100;
    b.paymentMode = r < 60 ? "upi" : r < 90 ? "cash" : "card";
  });
  return bills;
}
