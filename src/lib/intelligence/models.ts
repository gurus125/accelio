/**
 * Accelio Intelligence: the core statistical models. All pure functions.
 *
 *  - estimateCycle: how often this customer comes back for a service,
 *    blending their own gaps with what is normal (for this salon if we have
 *    enough data, else the owner's setting, else standard knowledge).
 *  - stillWithUs: the probability a customer who hasn't come back for d days
 *    is still a customer (a "buy till you die" style calculation).
 *  - returnStatus: early / due soon / due / overdue / slipping / lost.
 */

export interface Cycle {
  /** Usual gap in days (the median). */
  days: number;
  /** 80% of this customer's returns fall between low and high. */
  low: number;
  high: number;
  /** Log-scale spread of their gaps. */
  sigma: number;
  confidence: "low" | "medium" | "high";
  /** Where the number mostly comes from. */
  source: "personal" | "blended" | "salon" | "owner" | "standard";
  /** How many real gaps of their own were used. */
  gaps: number;
}

export interface CyclePrior {
  typical: number;
  min: number;
  max: number;
  source: "salon" | "owner" | "standard";
}

const Z80 = 1.2816; // 80% two-sided interval
const Z90 = 1.6449;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/** Spread implied by a prior's min..max being roughly its 90% range. */
export function priorSigma(prior: CyclePrior): number {
  return clamp(Math.log(prior.max / prior.min) / (2 * Z90), 0.12, 0.9);
}

/**
 * Gaps longer than 2.5x the normal maximum are a break (they lapsed and
 * came back), not their rhythm, so they don't count towards the cycle.
 * If every gap is a break, the shortest one is kept.
 */
export function rhythmGaps(gaps: number[], prior: CyclePrior): number[] {
  const positive = gaps.filter((g) => Number.isFinite(g) && g > 0);
  const kept = positive.filter((g) => g <= prior.max * 2.5);
  if (kept.length === 0 && positive.length > 0) return [Math.min(...positive)];
  return kept;
}

/** Minimum spread by how many gaps we've seen: unknown customers are less predictable. */
function sigmaFloor(gaps: number): number {
  if (gaps === 0) return 0.5;
  if (gaps === 1) return 0.4;
  if (gaps === 2) return 0.32;
  return 0.15;
}

export function estimateCycle(rawGaps: number[], prior: CyclePrior): Cycle {
  const gaps = rhythmGaps(rawGaps, prior);
  const n = gaps.length;
  const pSigma = priorSigma(prior);

  let days = prior.typical;
  let sigma = pSigma;
  let source: Cycle["source"] = prior.source;

  if (n > 0) {
    const personal = median(gaps) as number;
    // Shrink towards the prior: 1 gap = 1/3 personal, 4 gaps = 2/3 personal.
    const w = n / (n + 2);
    days = Math.exp(w * Math.log(personal) + (1 - w) * Math.log(prior.typical));
    source = w >= 0.6 ? "personal" : "blended";
    if (n >= 3) {
      const logs = gaps.map((g) => Math.log(g));
      const mean = logs.reduce((a, b) => a + b, 0) / n;
      const variance = logs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
      // Pool with the prior's spread as if it were 3 extra observations.
      sigma = Math.sqrt(((n - 1) * variance + 3 * pSigma ** 2) / (n - 1 + 3));
    }
  }
  sigma = clamp(Math.max(sigma, sigmaFloor(n)), 0.12, 0.9);
  days = Math.max(1, days);

  return {
    days: Math.round(days),
    low: Math.max(1, Math.round(days * Math.exp(-Z80 * sigma))),
    high: Math.round(days * Math.exp(Z80 * sigma)),
    sigma,
    confidence: n >= 4 ? "high" : n >= 2 || (n >= 1 && prior.source === "salon") ? "medium" : "low",
    source,
    gaps: n,
  };
}

/* ---------------------------- Return model ---------------------------- */

/** Share of returns that come after a skipped cycle (travel, festivals, exams). */
const SKIP_SHARE = 0.15;
const SKIP_MULTIPLIER = 2.2;
const SKIP_SIGMA = 0.5;

/** P(a loyal customer has returned within d days of their last visit). */
export function returnCdf(d: number, cycle: Pick<Cycle, "days" | "sigma">): number {
  if (d <= 0) return 0;
  const main = normalCdf((Math.log(d) - Math.log(cycle.days)) / cycle.sigma);
  const skip = normalCdf((Math.log(d) - Math.log(cycle.days * SKIP_MULTIPLIER)) / SKIP_SIGMA);
  return (1 - SKIP_SHARE) * main + SKIP_SHARE * skip;
}

/**
 * Prior chance a customer is a regular, from how many separate visits we've
 * seen: 1 visit ~ 0.67, 3 ~ 0.85, 6 ~ 0.95, 10+ ~ 0.97. One-time visitors
 * often never return; neighbourhood regulars who came many times usually do,
 * even after skipping a cycle.
 */
export function loyaltyPrior(visits: number): number {
  return 0.6 + 0.38 * (1 - Math.exp(-Math.max(0, visits) / 2.5));
}

/** P(still a customer | no visit for d days). */
export function stillWithUs(d: number, cycle: Pick<Cycle, "days" | "sigma">, visits: number): number {
  const loyal = loyaltyPrior(visits);
  const notYet = 1 - returnCdf(d, cycle);
  return (loyal * notYet) / (loyal * notYet + (1 - loyal));
}

/** P(they come back within the next `window` days), given everything so far. */
export function returnWithin(d: number, window: number, cycle: Pick<Cycle, "days" | "sigma">, visits: number): number {
  const alive = stillWithUs(d, cycle, visits);
  const notYet = 1 - returnCdf(d, cycle);
  if (notYet <= 1e-9) return 0;
  const conditional = (returnCdf(d + window, cycle) - returnCdf(d, cycle)) / notYet;
  return clamp(alive * conditional, 0, 1);
}

export type ReturnStatus = "early" | "due_soon" | "due" | "overdue" | "slipping" | "lost";

export const STATUS_LABELS: Record<ReturnStatus, string> = {
  early: "Not due yet",
  due_soon: "Due soon",
  due: "Due now",
  overdue: "Overdue",
  slipping: "Slipping away",
  lost: "Probably lost",
};

export function returnStatus(d: number, cycle: Cycle, alive: number): ReturnStatus {
  if (alive < 0.2) return "lost";
  if (alive < 0.5) return "slipping";
  if (d < cycle.low) return "early";
  if (d < cycle.days) return "due_soon";
  if (d <= cycle.high) return "due";
  return "overdue";
}

/**
 * How much a reminder helps at each stage, relative to the best moment.
 * Before they're due it's early (it can feel pushy); once they're probably
 * gone a message rarely brings them back.
 */
export const REMINDER_TIMING_FACTOR: Record<ReturnStatus, number> = {
  early: 0,
  due_soon: 0.35,
  due: 1,
  overdue: 1,
  slipping: 0.6,
  lost: 0.15,
};

/** Default share of due customers a reminder brings back who wouldn't have come anyway. */
export const DEFAULT_UPLIFT = 0.15;

export function effectiveUplift(measured: number | null | undefined): number {
  if (measured == null || !Number.isFinite(measured)) return DEFAULT_UPLIFT;
  return clamp(measured, 0.03, 0.5);
}
