/**
 * When the dashboard switches from the example to the salon's own number:
 * after 14 days of bills. Pure.
 */

import type { DailyPoint } from "@/lib/intelligence/owner";

export const DAYS_FOR_REAL_NUMBER = 14;

export interface RealNumber {
  ready: boolean;
  /** Days of billing so far (out of DAYS_FOR_REAL_NUMBER until ready). */
  daysSoFar: number;
  overdueRegulars: number;
  monthlyAtRisk: number;
}

export function realNumber(
  daily: DailyPoint[],
  customers: { occasions: number; status: string | null; monthlyAtRisk: number }[]
): RealNumber {
  const first = daily.findIndex((p) => p.visits > 0);
  const daysSoFar = first < 0 ? 0 : daily.length - first;
  const atRisk = customers.filter((c) => c.occasions >= 2 && (c.status === "overdue" || c.status === "slipping"));
  return {
    ready: daysSoFar >= DAYS_FOR_REAL_NUMBER,
    daysSoFar: Math.min(daysSoFar, DAYS_FOR_REAL_NUMBER),
    overdueRegulars: atRisk.length,
    monthlyAtRisk: Math.round(atRisk.reduce((a, c) => a + c.monthlyAtRisk, 0) / 10) * 10,
  };
}
