/**
 * Accelio Intelligence at the billing counter: a compact per-service rhythm
 * for the selected customer (computed on the server with the full engine),
 * and the suggestions shown while staff build the bill (computed in the
 * browser as lines are added). Pure.
 */

import { analyzeCustomer, serviceKeyFor, type IntelContext, type IntelCustomer, type IntelVisit, type LearnedCycle } from "./engine";
import { getServiceKnowledge } from "./knowledge";
import type { ReturnStatus } from "./models";

export interface CounterRhythmService {
  key: string;
  label: string;
  daysSince: number;
  cycleDays: number | null;
  status: ReturnStatus | null;
  occasions: number;
}

export interface CounterRhythm {
  occasions: number;
  services: CounterRhythmService[];
}

/** The selected customer's per-service rhythm, small enough to send to the browser. */
export function buildCounterRhythm(
  customer: IntelCustomer,
  visits: IntelVisit[],
  ctx: IntelContext,
  learned: Map<string, LearnedCycle> = new Map()
): CounterRhythm {
  const insight = analyzeCustomer({ customer, visits, ctx, learned });
  return {
    occasions: insight.occasions,
    services: insight.services.map((s) => ({
      key: s.key,
      label: s.label,
      daysSince: s.daysSince,
      cycleDays: s.cycle?.days ?? null,
      status: s.status,
      occasions: s.occasions,
    })),
  };
}

export interface PriceListService {
  id: string;
  name: string;
  price: number;
}

export interface CounterSuggestionChip {
  service: PriceListService;
  reason: string;
  kind: "due" | "habit" | "pair";
}

export interface SuggestOptions {
  gender?: IntelCustomer["gender"];
  salonType?: IntelContext["salonType"];
  limit?: number;
}

/**
 * Up to `limit` (default 2) one-tap suggestions from the salon's own price
 * list: first what the customer is due for, then what they usually have,
 * then what usually goes with what's on the bill. Never repeats a service
 * already on the bill, and only suggests services on the price list.
 */
export function suggestAtCounter(
  rhythm: CounterRhythm | null,
  onBillNames: string[],
  priceList: PriceListService[],
  options: SuggestOptions = {}
): CounterSuggestionChip[] {
  const ctx = { gender: options.gender ?? null, salonType: options.salonType ?? null };
  const limit = options.limit ?? 2;
  const onBill = new Set(onBillNames.map((n) => serviceKeyFor(n, ctx)));
  const byKey = new Map<string, PriceListService>();
  for (const s of priceList) {
    const key = serviceKeyFor(s.name, ctx);
    if (!byKey.has(key)) byKey.set(key, s);
  }

  const out: CounterSuggestionChip[] = [];
  const used = new Set<string>();
  const push = (key: string, reason: string, kind: CounterSuggestionChip["kind"]) => {
    if (out.length >= limit || key === "general" || onBill.has(key) || used.has(key)) return;
    const service = byKey.get(key);
    if (!service) return;
    out.push({ service, reason, kind });
    used.add(key);
  };

  if (rhythm) {
    const due = rhythm.services
      .filter((s) => s.cycleDays && (s.status === "due" || s.status === "overdue" || (s.status === "due_soon" && s.daysSince >= s.cycleDays * 0.85)))
      .sort((a, b) => b.daysSince / (b.cycleDays ?? 1) - a.daysSince / (a.cycleDays ?? 1));
    for (const s of due) push(s.key, `Due: last time ${s.daysSince} days ago, usually every ${s.cycleDays} / बाकी है`, "due");

    if (rhythm.occasions >= 3) {
      for (const s of rhythm.services) {
        if (s.occasions / rhythm.occasions >= 0.5) push(s.key, `Usually has it (${s.occasions} of ${rhythm.occasions} visits)`, "habit");
      }
    }
  }

  for (const key of onBill) {
    for (const pair of getServiceKnowledge(key)?.pairsWith ?? []) {
      const known = getServiceKnowledge(pair);
      if (!known) continue;
      if (known.audience === "men" && ctx.gender === "female") continue;
      if (known.audience === "women" && ctx.gender === "male") continue;
      push(pair, `Often done with ${getServiceKnowledge(key)?.label.toLowerCase() ?? "this"}`, "pair");
    }
  }
  return out;
}
