/**
 * When the dashboard switches from the example to the salon's own number:
 * after 14 days of bills. Pure.
 */

import type { DailyPoint } from "@/lib/intelligence/owner";

export const DAYS_FOR_REAL_NUMBER = 14;

/** A register import with this many customers gives a real number on day one. */
export const REGISTER_CUSTOMERS_FOR_REAL_NUMBER = 20;

export interface RealNumber {
  ready: boolean;
  /** Days of billing so far (out of DAYS_FOR_REAL_NUMBER until ready). */
  daysSoFar: number;
  overdueRegulars: number;
  monthlyAtRisk: number;
  /**
   * bills: from the salon's own bills · register: from the imported register
   * (last-visit dates, estimated ₹) · both: some of the late customers are
   * known only from the register.
   */
  basis: "bills" | "register" | "both";
}

export function realNumber(
  daily: DailyPoint[],
  customers: { occasions: number; status: string | null; monthlyAtRisk: number; tenure?: string; knownVisits?: number }[]
): RealNumber {
  const first = daily.findIndex((p) => p.visits > 0);
  const daysSoFar = first < 0 ? 0 : daily.length - first;
  // Known customers who are late: 2+ visits seen, or in the register from before Accelio.
  const known = (c: (typeof customers)[number]) => c.occasions >= 2 || (c.knownVisits ?? 0) >= 2 || c.tenure === "existing";
  const atRisk = customers.filter((c) => known(c) && (c.status === "overdue" || c.status === "slipping"));
  const fromRegister = customers.filter((c) => c.tenure === "existing" && c.occasions > 0).length;
  const byBills = daysSoFar >= DAYS_FOR_REAL_NUMBER;
  const byRegister = !byBills && fromRegister >= REGISTER_CUSTOMERS_FOR_REAL_NUMBER;
  // Late customers Accelio has not billed twice: it knows them from the register, not from its own bills.
  const registerOnlyLate = atRisk.filter((c) => c.occasions < 2).length;
  return {
    ready: byBills || byRegister,
    daysSoFar: Math.min(daysSoFar, DAYS_FOR_REAL_NUMBER),
    overdueRegulars: atRisk.length,
    monthlyAtRisk: Math.round(atRisk.reduce((a, c) => a + c.monthlyAtRisk, 0) / 10) * 10,
    basis: byRegister ? "register" : registerOnlyLate > 0 ? "both" : "bills",
  };
}
