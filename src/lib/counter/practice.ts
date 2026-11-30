/**
 * Practice bill: staff try the whole counter on a sample customer and
 * nothing is saved (no customer, no bill, no visit, not in any report).
 * Pure.
 */

import type { CounterCustomerCard, CounterSearchResult } from "./queries";
import type { BillRow, ServiceRow } from "@/types/database";
import { computeBill, type DiscountInput, type PaymentMode } from "./bill";

export const PRACTICE_CUSTOMER_ID = "practice-customer";

export function practiceSearchResults(query: string): CounterSearchResult[] {
  if (!query.trim()) return [];
  return [{ id: PRACTICE_CUSTOMER_ID, name: "Riya Sen (practice)", phone: "+919800000000" }];
}

export function practiceCard(services: Pick<ServiceRow, "id" | "name" | "price">[], name = "Riya Sen (practice)", now: Date = new Date()): CounterCustomerCard {
  const at = now.toISOString();
  const lastVisit = new Date(now.getTime() - 31 * 86400000).toISOString();
  const usual = services.slice(0, 2).map((s) => ({ name: s.name, serviceId: s.id, price: Number(s.price) || 0, count: 4 }));
  return {
    customer: {
      id: PRACTICE_CUSTOMER_ID,
      business_id: "practice",
      name,
      phone: "+919800000000",
      status: "active",
      tags: [],
      notes: "Practice customer: nothing you do here is saved.",
      whatsapp_consent: true,
      consent_source: "manual",
      consent_at: at,
      opted_out_at: null,
      gender: null,
      stamp_count: 2,
      created_at: at,
      updated_at: at,
    },
    lastVisitAt: lastVisit,
    visitCount: 4,
    usualServices: usual,
    preferredStaff: null,
    walletBalance: 40,
    walletNextExpiry: null,
    stampCount: 2,
    history: [],
    rhythm: null,
    // A sample package so staff can practise "Use 1 session" (nothing is saved).
    packages: services[0]
      ? [{ id: "practice-package", name: `5 × ${services[0].name} (practice)`, expiresAt: new Date(now.getTime() + 120 * 86_400_000).toISOString(), items: [{ serviceName: services[0].name, remaining: 3, total: 5 }] }]
      : [],
  };
}

export function practiceBill(lines: { unitPrice: number; quantity: number }[], discount: DiscountInput | null, paymentMode: PaymentMode, walletUse: number, now: Date = new Date()): BillRow {
  const totals = computeBill(lines, discount);
  const at = now.toISOString();
  return {
    id: "practice-bill",
    business_id: "practice",
    customer_id: null,
    bill_number: 0,
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    payment_mode: paymentMode,
    notes: "practice",
    billed_at: at,
    created_by: null,
    created_at: at,
    wallet_used: walletUse,
    amount_due: Math.max(0, totals.total - walletUse),
    cashback_earned: 0,
    stamp_reward_applied: false,
  };
}
