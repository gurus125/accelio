/**
 * The 30-second "₹ you're losing" calculator: no file, no signup. The owner
 * taps three answers and sees, with the maths shown, roughly how much money
 * walks away each month because regulars drift off and nobody reminds them.
 * Deliberately conservative, and always labelled "estimated". Pure.
 */

export interface CalculatorInput {
  /** Customers on a normal day. */
  customersPerDay: number;
  /** Average bill in ₹. */
  averageBill: number;
  /** Regular customers, or null for "not sure" (estimated from customers per day). */
  regulars: number | null;
  /** Shop type tunes the usual return gap. */
  salonType?: "salon" | "parlour" | "unisex" | null;
}

export interface CalculatorStep {
  label: string;
  value: string;
}

export interface CalculatorResult {
  regulars: number;
  regularsEstimated: boolean;
  /** Regulars who stop coming in a year without reminders. */
  lostPerYear: number;
  /** ₹ one regular brings in a month. */
  monthlyPerRegular: number;
  /** ₹ a month that walks away (estimated). */
  monthlyLoss: number;
  yearlyLoss: number;
  /** ₹ a month reminders could win back (estimated). */
  recoverable: number;
  /** New customers a month who never come back. */
  firstTimersLostPerMonth: number;
  steps: CalculatorStep[];
}

/** Share of regulars who drift away in a year when nobody follows up (conservative). */
export const YEARLY_DRIFT = 0.2;
/** Share of that money timely reminders typically win back (conservative). */
export const WIN_BACK_SHARE = 0.25;
/** Usual days between visits. */
export const RETURN_DAYS: Record<"salon" | "parlour" | "unisex", number> = { salon: 28, parlour: 32, unisex: 30 };
/** Open days in a month. */
export const OPEN_DAYS = 26;
/** Share of daily customers who are new. */
export const NEW_SHARE = 0.15;
/** Share of new customers who never come back without a nudge. */
export const NEW_NEVER_BACK = 0.55;

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const round10 = (n: number) => Math.round(n / 10) * 10;

/** "Not sure" regulars: most monthly visits are regulars coming about once a month. */
export function estimateRegulars(customersPerDay: number, salonType: CalculatorInput["salonType"] = null): number {
  const cycle = RETURN_DAYS[salonType ?? "unisex"];
  const monthlyVisits = customersPerDay * OPEN_DAYS;
  return Math.max(10, Math.round((monthlyVisits * (1 - NEW_SHARE) * cycle) / 30 / 10) * 10);
}

export function quickLosing(input: CalculatorInput): CalculatorResult {
  const perDay = Math.max(1, Math.min(500, input.customersPerDay || 0));
  const bill = Math.max(50, Math.min(20000, input.averageBill || 0));
  const cycle = RETURN_DAYS[input.salonType ?? "unisex"];
  const regularsEstimated = input.regulars == null || input.regulars <= 0;
  const regulars = regularsEstimated ? estimateRegulars(perDay, input.salonType) : Math.min(20000, Math.round(input.regulars as number));

  const lostPerYear = Math.round(regulars * YEARLY_DRIFT);
  const monthlyPerRegular = bill * (30 / cycle);
  const monthlyLoss = round10(lostPerYear * monthlyPerRegular);
  const recoverable = round10(monthlyLoss * WIN_BACK_SHARE);
  const firstTimersLostPerMonth = Math.round(perDay * OPEN_DAYS * NEW_SHARE * NEW_NEVER_BACK);

  const steps: CalculatorStep[] = [
    { label: regularsEstimated ? "Regular customers (estimated from customers a day)" : "Regular customers", value: regulars.toLocaleString("en-IN") },
    { label: `About 1 in 5 stop coming in a year when nobody reminds them`, value: `${lostPerYear} customers` },
    { label: `Each regular brings in a month (₹${bill} every ~${cycle} days)`, value: rupees(monthlyPerRegular) },
    { label: "Money walking away every month", value: rupees(monthlyLoss) },
    { label: "Timely reminders usually win back about a quarter of it", value: rupees(recoverable) },
  ];
  return { regulars, regularsEstimated, lostPerYear, monthlyPerRegular, monthlyLoss, yearlyLoss: monthlyLoss * 12, recoverable, firstTimersLostPerMonth, steps };
}

/** Text for sharing the result on WhatsApp. */
export function shareText(r: CalculatorResult, url: string): string {
  return [
    `My salon may be losing about ${rupees(r.monthlyLoss)} a month (${rupees(r.yearlyLoss)} a year, estimated) from regulars who quietly stop coming.`,
    `Reminders on WhatsApp could win back about ${rupees(r.recoverable)} a month.`,
    `Check yours in 30 seconds: ${url}`,
  ].join("\n");
}

/* ------------------------- The example salon story ------------------------ */

export interface StoryMonth {
  month: number;
  /** Regulars still coming without Accelio. */
  without: number;
  /** With reminders. */
  with: number;
  /** ₹ that month without / with. */
  withoutRupees: number;
  withRupees: number;
}

/**
 * Six months of an example salon: regulars slowly drift away without
 * reminders; with reminders, a quarter of the would-be-lost come back each
 * month. Clearly an example, built from the same assumptions as the calculator.
 */
export function exampleStory(input: CalculatorInput, months = 6): StoryMonth[] {
  const r = quickLosing(input);
  const monthlyDrift = YEARLY_DRIFT / 12;
  let without = r.regulars;
  let withA = r.regulars;
  const out: StoryMonth[] = [];
  for (let m = 1; m <= months; m++) {
    without -= without * monthlyDrift;
    withA -= withA * monthlyDrift * (1 - WIN_BACK_SHARE);
    out.push({
      month: m,
      without: Math.round(without),
      with: Math.round(withA),
      withoutRupees: round10(without * r.monthlyPerRegular),
      withRupees: round10(withA * r.monthlyPerRegular),
    });
  }
  return out;
}

/** The example used on the homepage: a 3-chair parlour in Behala. */
export const EXAMPLE_PARLOUR: CalculatorInput = { customersPerDay: 18, averageBill: 450, regulars: 320, salonType: "parlour" };
