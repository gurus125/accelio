/**
 * Right from day one: what Accelio says to a salon that has just imported
 * its register, is three weeks into billing, or is four months in.
 *
 * Three facts the engine must respect:
 *  - a register import is a last-visit date with no amount: still a customer
 *    worth bringing back, never ₹0 and never "new";
 *  - days from before the salon's first bill are days Accelio never saw, not
 *    zero-sales days;
 *  - a first bill in the salon's first weeks is usually an old customer.
 *
 * Run with `npm test`.
 */
import { analyzeBusiness, salonMaturity, seenOccasions, weekdayProfile } from "@/lib/intelligence/business";
import { describeRhythm } from "@/lib/intelligence/describe";
import {
  STANDARD_TICKET,
  analyzeCustomer,
  estimateTicket,
  groupOccasions,
  learnTickets,
  lifetimeSpent,
  priceFor,
  serviceKeyFor,
  ticketBasisText,
  ticketOf,
  visitsKnown,
  type CustomerInsight,
  type IntelContext,
  type IntelCustomer,
  type IntelVisit,
  type Occasion,
} from "@/lib/intelligence/engine";
import { MAX_GAP_DAYS, WARMUP_DAYS, WARMUP_DAYS_LONG, maturity, newIsMeaningful, salonHistory, tenureOf, warmupDaysFor, warmupWindows, type SalonHistory } from "@/lib/intelligence/history";
import { expectedToday } from "@/lib/intelligence/expected";
import { eveningInsightLine } from "@/lib/intelligence/owner-lines";
import { SEGMENT_LABELS, computeSalonSignals, customerSegment, isLegacySegment } from "@/lib/intelligence/signals";
import { dailySeries, forecast, newKnown, serviceTrends, weeklyHealth, type DailyPoint, type ServiceLine } from "@/lib/intelligence/owner";
import { growthLevers, newCustomerKeeping, salesBridge, simBase } from "@/lib/intelligence/levers";
import { pickReminders } from "@/lib/intelligence/reminders";
import { customerAdvice } from "@/lib/intelligence/advice";
import { realNumber } from "@/lib/proof/real-number";
import { firstWeeksNote, monthlyReport, recoveredText, type PeriodSummary } from "@/lib/intelligence/monthly";
import { IMPORTED_VISIT_NOTE, buildImportedEvents, isImportedVisit, parseImportSummary } from "@/lib/import/events";
import { draftOffers } from "@/lib/offers/planner";
import { opportunityFromInsight } from "@/lib/opportunities/calculate";
import { addDaysToDateKey, type DateKey } from "@/lib/dates";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
const ok = (cond: boolean, label: string) => eq(cond, true, label);

const NOW = new Date("2026-12-27T06:30:00Z");
const TODAY = "2026-12-27" as DateKey;
const TZ = "Asia/Kolkata";
const ctx: IntelContext = { now: NOW, timeZone: TZ, salonType: "salon" };
/** ISO time `ago` days before NOW, at an hour that is the same calendar day in India. */
const iso = (ago: number, h = 6) => {
  const d = new Date(NOW.getTime() - ago * 86400000);
  d.setUTCHours(h, 30, 0, 0);
  return d.toISOString();
};
const day = (ago: number) => addDaysToDateKey(TODAY, -ago);
const cust = (id: string, extra: Partial<IntelCustomer> = {}): IntelCustomer => ({
  id,
  name: `Customer ${id}`,
  phone: `+9198${String(10000000 + Math.abs(hash(id))).slice(-8)}`,
  gender: "male",
  canMessage: true,
  lastMessagedAt: null,
  ...extra,
});
function hash(s: string) {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 89999999;
  return h;
}
const bill = (customerId: string, ago: number, amount = 200, service = "Haircut", h = 6): IntelVisit => ({ customerId, at: iso(ago, h), service, amount, billId: `b-${customerId}-${ago}`, staff: "Sonu" });
const imported = (customerId: string, ago: number, service: string | null = "Haircut"): IntelVisit => ({ customerId, at: iso(ago), service, amount: null, billId: null, staff: null, imported: true });
const occ = (date: DateKey, extra: Partial<Occasion> = {}): Occasion => ({ date, at: `${date}T06:30:00Z`, services: ["haircut_men"], amount: 200, staff: [], ...extra });

/* ----------------------- Where the real data starts ---------------------- */
{
  const none = salonHistory([], TODAY);
  eq(none.observedFrom, null, "no visits: no real data yet");
  eq(none.observedDays, 0, "no visits: 0 days seen");

  const registerOnly = salonHistory([[occ(day(40), { imported: true })], [occ(day(10), { imported: true })]], TODAY);
  eq(registerOnly.observedFrom, null, "a register import alone is not day-by-day data");
  eq(registerOnly.importedCustomers, 2, "but its customers are counted");
  eq(registerOnly.warmupUntil, null, "no warm-up until the first bill");

  const mixed = salonHistory([[occ(day(60), { imported: true }), occ(day(5))], [occ(day(20))], [occ(day(12)), occ(day(1))]], TODAY);
  eq(mixed.observedFrom, day(20), "real data starts at the first bill, not at the register's dates");
  eq(mixed.observedDays, 20, "20 complete days seen");
  eq(mixed.warmupUntil, addDaysToDateKey(day(20), WARMUP_DAYS), `warm-up lasts ${WARMUP_DAYS} days from the first bill`);
  eq(mixed.importedCustomers, 1, "one customer came from the register");

  // A test bill made months before the salon really started is not history.
  const stray = salonHistory([[occ(day(200))], [occ(day(30)), occ(day(2))], [occ(day(25))]], TODAY);
  eq(stray.observedFrom, day(30), `a lone entry more than ${MAX_GAP_DAYS} days before the rest doesn't start the history`);
  const steady = salonHistory([[occ(day(100)), occ(day(70)), occ(day(40)), occ(day(10))]], TODAY);
  eq(steady.observedFrom, day(100), "gaps within the limit keep one unbroken history");
  eq(salonHistory([[occ(addDaysToDateKey(TODAY, 3))]], TODAY).observedFrom, null, "a future-dated entry is not history");
}

/* --------------------------- Who is really new --------------------------- */
{
  const h: Pick<SalonHistory, "warmupUntil"> = { warmupUntil: day(30) };
  eq(tenureOf([], h), "unknown", "no visits: unknown");
  eq(tenureOf([occ(day(50), { imported: true })], h), "existing", "in the register: an existing customer");
  eq(tenureOf([occ(day(50), { imported: true }), occ(day(3))], h), "existing", "register + a bill: still existing");
  eq(tenureOf([occ(day(50), { imported: true })], h, 1), "existing", "even one the register shows once: Accelio never saw their first visit");
  eq(tenureOf([occ(day(5), { registered: true })], h), "existing", "a bill on the register's own last-visit day: still a register customer");
  eq(tenureOf([occ(day(10))], h, 14), "existing", "14 visits in the register (no last-visit date): existing");
  eq(tenureOf([occ(day(40))], h), "unknown", "first bill in the salon's first weeks: can't tell");
  eq(tenureOf([occ(day(40)), occ(day(5))], h), "unknown", "…and a second bill doesn't make their first one a first visit");
  eq(tenureOf([occ(day(30))], h), "new", "first bill on the day the warm-up ends: new");
  eq(tenureOf([occ(day(3))], h), "new", "first bill after the warm-up: new");
  eq(tenureOf([occ(day(3))], { warmupUntil: null }), "unknown", "no warm-up date known: unknown");
  ok(newIsMeaningful({ warmupUntil: day(40) }, TODAY, 35), "a 35-day window after the warm-up can count new customers");
  ok(!newIsMeaningful({ warmupUntil: day(20) }, TODAY, 35), "a window that reaches into the warm-up can't");
  ok(!newIsMeaningful(null, TODAY, 35) && !newIsMeaningful({ warmupUntil: null }, TODAY, 35), "nothing known: can't");
}

/* ------------------------- What a visit is worth ------------------------- */
{
  const many = (n: number, amount: number, services: string[]) => Array.from({ length: n }, (_, i) => occ(day(i + 1), { amount, services }));
  const guide = learnTickets([many(6, 250, ["haircut_men"]), many(5, 400, ["haircut_men", "beard_trim"]), many(3, 900, ["hair_colour"]), [occ(day(2), { amount: 0, imported: true })]]);
  eq(guide.salon, 400, "salon's usual bill = median of its 14 paid visits");
  eq(guide.byService["haircut_men"], 250, "haircut visits usually bill ₹250 (11 visits)");
  eq(guide.byService["beard_trim"], 400, "beard visits usually bill ₹400 (5 visits)");
  eq(guide.byService["hair_colour"], undefined, "3 colour visits are too few to learn from");
  eq(learnTickets([many(9, 300, ["haircut_men"])]).salon, null, "under 10 paid visits: no salon figure yet");
  eq(learnTickets([[occ(day(1), { amount: 300, services: ["general"] })]]).byService["general"], undefined, "visits with no named service teach no service price");

  const haircut = [{ key: "haircut_men", original: "Haircut" }];
  const prices = { haircut: 220, "beard trim": 120, "hair colour": 600 };
  eq(estimateTicket({ averageTicket: 310, register: { visits: 10, spend: 9000 }, services: haircut, tickets: guide, prices, salonType: "salon" }), { ticket: 310, basis: "own" }, "their own bills come first");
  eq(estimateTicket({ averageTicket: null, register: { visits: 12, spend: 3600 }, services: haircut, tickets: guide, prices, salonType: "salon" }), { ticket: 300, basis: "register" }, "then the register: ₹3,600 over 12 visits");
  eq(estimateTicket({ averageTicket: null, register: { visits: 12, spend: null }, services: haircut, tickets: guide, prices, salonType: "salon" }), { ticket: 250, basis: "salon_service" }, "then what this service bills here");
  eq(estimateTicket({ averageTicket: null, register: { visits: 2, spend: 4 }, services: haircut, tickets: guide, prices, salonType: "salon" }), { ticket: 250, basis: "salon_service" }, "a register figure of ₹2 a visit is a typo, not a price");
  eq(estimateTicket({ averageTicket: null, services: haircut, prices, salonType: "salon" }), { ticket: 220, basis: "price_list" }, "then the owner's price list");
  eq(
    estimateTicket({ averageTicket: null, services: [...haircut, { key: serviceKeyFor("Beard trim", { salonType: "salon" }), original: "Beard trim" }], prices, salonType: "salon" }),
    { ticket: 340, basis: "price_list" },
    "two services on the last visit: their prices add up"
  );
  eq(estimateTicket({ averageTicket: null, services: [{ key: "general", original: null }], tickets: guide, prices, salonType: "salon" }), { ticket: 400, basis: "salon" }, "no service named: the salon's usual bill");
  eq(estimateTicket({ averageTicket: null, services: haircut, salonType: "salon" }), { ticket: 200, basis: "standard" }, "nothing of the salon's own: the standard price for the service");
  eq(estimateTicket({ averageTicket: null, services: [{ key: "general", original: null }], salonType: "parlour" }), { ticket: STANDARD_TICKET.parlour, basis: "standard" }, "nothing at all: a typical bill for the salon type");
  ok(estimateTicket({ averageTicket: null, services: [], salonType: null }).ticket > 0, "never ₹0");
  eq(priceFor("haircut_men", "Haircut", prices, "salon"), 220, "price by the name as written");
  eq(priceFor("haircut_men", "hair cut gents", { haircut: 220, "haircut senior stylist": 400 }, "salon"), 220, "price by meaning: the lowest of the matching lines");
  eq(priceFor("haircut_men", "Haircut", undefined, "salon"), null, "no price list: no price");
  eq(ticketOf({ averageTicket: null, valueTicket: 300 }), 300, "ticketOf: the estimate when there are no bills");
  eq(ticketOf({ averageTicket: 250 }), 250, "ticketOf: stored answers from before this change still work");
  eq(ticketOf({ averageTicket: null }, 180), 180, "ticketOf: the fallback last");
  eq(visitsKnown({ occasions: 1, knownVisits: 12 }), 12, "visitsKnown: the register's count");
  eq(visitsKnown({ occasions: 3 }), 3, "visitsKnown: what Accelio saw");
  ok(ticketBasisText("price_list").includes("price list") && ticketBasisText("own") === "", "basis text for screens");
}

/* ------------------------ One customer, from a register ------------------ */
{
  const history: SalonHistory = { observedFrom: day(10), observedDays: 10, warmupUntil: addDaysToDateKey(day(10), WARMUP_DAYS), importedCustomers: 1 };
  const base: IntelContext = { ...ctx, history, prices: { haircut: 220 } };
  const regular = analyzeCustomer({ customer: cust("r1", { register: { visits: 12, spend: 3600 } }), visits: [imported("r1", 40)], ctx: base, learned: new Map() });
  eq(regular.occasions, 1, "Accelio has seen one date");
  eq(regular.knownVisits, 12, "but knows of 12 visits");
  eq(regular.averageTicket, null, "no bill of their own: no measured average");
  eq(regular.totalSpent, 0, "and no ₹ recorded in Accelio");
  eq([regular.valueTicket, regular.ticketBasis], [300, "register"], "worth ₹300 a visit, from the register");
  eq(regular.tenure, "existing", "an existing customer");
  eq(regular.segment, "regular", "12 visits on record: a regular");
  eq(regular.secondVisit, null, "no second-visit nudge for a customer of 12 visits");
  ok(regular.expectedYearValue > 0 && regular.reminderPotential > 0, "has a yearly value and is worth a reminder");
  ok(regular.canRemindNow, "40 days after a haircut: remind now");
  ok(regular.reasons.some((r) => r.includes("12 visits in your register")), `the reasons say where it comes from (${regular.reasons.join(" | ")})`);
  ok(regular.reasons.some((r) => r.includes("from your register")), "and that the ₹ is from the register");

  const plain = analyzeCustomer({ customer: cust("r2"), visits: [imported("r2", 40)], ctx: base, learned: new Map() });
  eq(plain.segment, "slipping", "only a date, 40 days ago: slipping (how late they are still comes first)");
  eq([plain.valueTicket, plain.ticketBasis], [220, "price_list"], "worth the price-list price of their service");
  const recent = analyzeCustomer({ customer: cust("r2b"), visits: [imported("r2b", 15)], ctx: base, learned: new Map() });
  eq(recent.segment, "from_register", "only a date, 15 days ago: 'From your register', not 'new'");
  eq(recent.secondVisit, null, "and no new-customer nudge");
  eq(plain.knownVisits, undefined, "nothing more known than Accelio saw");
  ok(plain.stillWithUs < regular.stillWithUs, "12 visits on record make them likelier to still be a customer than one date does");
  ok(plain.reasons.some((r) => r.startsWith("From your register")), "the reasons say it's from the register");

  const once = analyzeCustomer({ customer: cust("r3", { register: { visits: 1, spend: 200 } }), visits: [imported("r3", 12)], ctx: base, learned: new Map() });
  eq(once.tenure, "existing", "the register says one visit: still a register customer (Accelio didn't see that visit)");
  eq(once.segment, "from_register", "so they are 'From your register', not 'new'");
  eq(once.secondVisit, null, "and get a normal reminder when due, not a new-customer nudge");
  // The register says one visit but gives no date, and they have been billed once since: that bill is their second visit.
  const third = analyzeCustomer({ customer: cust("r3b", { register: { visits: 1, spend: null } }), visits: [bill("r3b", 12)], ctx: base, learned: new Map() });
  eq([third.tenure, third.knownVisits, third.segment], ["existing", 2, "regular"], "one visit in the register + one bill: a returning customer");
  eq(third.secondVisit, null, "no '% off your second visit' for what would be their third");

  const back = analyzeCustomer({ customer: cust("r4", { register: { visits: 6, spend: null } }), visits: [imported("r4", 33), bill("r4", 3, 260)], ctx: base, learned: new Map() });
  eq(back.occasions, 2, "register date + a bill: two visits seen");
  eq(back.knownVisits, 7, "6 in the register + 1 bill");
  eq([back.averageTicket, back.valueTicket, back.ticketBasis], [260, 260, "own"], "their own bill replaces the estimate");
  eq(back.segment, "regular", "came back after the register date: a regular");
  eq(back.tenure, "existing", "still an existing customer");
  ok(back.cycle != null && back.cycle.days >= 28 && back.cycle.days <= 31, `the gap from the register date to the bill is a real gap (${back.cycle?.days})`);

  const sameDay = groupOccasions([imported("r5", 5), bill("r5", 5)], TZ, () => "haircut_men");
  eq(sameDay.length, 1, "register date and a bill on the same day: one visit");
  eq(sameDay[0].imported, undefined, "and it is a real day");
  eq(groupOccasions([imported("r5", 5)], TZ, () => "haircut_men")[0].imported, true, "a register date alone is marked imported");
  eq(seenOccasions(new Map([["a", [occ(day(9), { imported: true }), occ(day(2))]], ["b", [occ(day(9), { imported: true })]]])).size, 1, "seenOccasions drops customers with only register dates");
}

/* ----------------------- One customer, first weeks ----------------------- */
{
  const learned = new Map();
  const legacy = analyzeCustomer({ customer: cust("n1"), visits: [bill("n1", 10)], ctx, learned });
  eq([legacy.tenure, legacy.segment], ["new", "new"], "without salon history a first bill is a first visit (as before)");
  ok(legacy.secondVisit != null, "…with a second-visit plan (as before)");

  const warm: SalonHistory = { observedFrom: day(20), observedDays: 20, warmupUntil: addDaysToDateKey(day(20), WARMUP_DAYS), importedCustomers: 0 };
  const early = analyzeCustomer({ customer: cust("n2"), visits: [bill("n2", 10)], ctx: { ...ctx, history: warm }, learned });
  eq([early.tenure, early.segment], ["unknown", "first_bill"], "day 20 of the salon: a first bill is 'First bill on Accelio', not 'new'");
  eq(early.secondVisit, null, "no new-customer nudge for someone who may be a regular of ten years");
  ok(early.reasons.some((r) => r.includes("may be an old customer")), "the reasons say so");
  ok(early.reminderPotential >= 0 && early.valueTicket === 200, "their own bill is their value");

  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 0 };
  const fresh = analyzeCustomer({ customer: cust("n3"), visits: [bill("n3", 10)], ctx: { ...ctx, history: settled }, learned });
  eq([fresh.tenure, fresh.segment], ["new", "new"], "day 200 of the salon: a first bill is a new customer");
  ok(fresh.secondVisit != null, "and gets the second-visit plan");
  const oldTimer = analyzeCustomer({ customer: cust("n4"), visits: [bill("n4", 190), bill("n4", 160), bill("n4", 20)], ctx: { ...ctx, history: settled }, learned });
  eq(oldTimer.tenure, "unknown", "first billed in the first weeks: tenure stays unknown");
  eq(oldTimer.segment, "regular", "but three visits make a regular all the same");

  const quick = analyzeCustomer({ customer: cust("n5"), visits: [{ customerId: "n5", at: iso(30), service: "Haircut", amount: null, billId: null, staff: null }], ctx: { ...ctx, history: settled, prices: { haircut: 180 } }, learned });
  eq([quick.valueTicket, quick.ticketBasis], [180, "price_list"], "a quick visit with no amount is worth the price-list price");
  ok(quick.reminderPotential > 0, "and worth a reminder");
}

/* ------------------------------- Segments -------------------------------- */
{
  const salon = { goldValue: null, bigTicket: null, firstReturn: null };
  const one = [{ date: day(10), at: iso(10), amount: 0, staff: [] }];
  const seg = (extra: object) => customerSegment({ occasions: one, status: "due_soon", daysSince: 10, stillWithUs: 0.7, expectedYearValue: 2000, averageTicket: null, visitsPerYear: 12, salon, ...extra });
  eq(seg({}), "new", "default: new");
  eq(seg({ tenure: "unknown" }), "first_bill", "unknown tenure: first bill");
  eq(seg({ tenure: "existing" }), "from_register", "existing: from the register");
  eq(seg({ tenure: "existing", knownVisits: 3 }), "regular", "3 visits on record: regular");
  eq(seg({ tenure: "existing", daysSince: 80 }), "from_register", "a register customer is never 'came once'");
  eq(seg({ tenure: "unknown", daysSince: 80 }), "one_time", "an unknown one after the window: came once (on Accelio)");
  eq(seg({ tenure: "existing", status: "slipping" }), "slipping", "status still comes first");
  const two = [...one, { date: day(2), at: iso(2), amount: 900, staff: [] }];
  const top = { occasions: two, status: "early", daysSince: 2, stillWithUs: 0.9, expectedYearValue: 9000, averageTicket: 900, visitsPerYear: 12, salon: { goldValue: 6000, bigTicket: null, firstReturn: null } };
  eq(customerSegment({ ...top, knownVisits: 31 }), "gold", "30 visits in the register + a bill, top-20% value: a gold regular (no discount offers)");
  eq(customerSegment(top), "regular", "the same value on two visits alone is not yet gold");
  ok(Boolean(SEGMENT_LABELS.from_register.label && SEGMENT_LABELS.first_bill.hint), "both groups have a label and a hint");
  ok(isLegacySegment("regular") && !isLegacySegment("from_register") && !isLegacySegment("first_bill"), "the two day-one groups are the only ones an old database rejects");
}

/* ============ A. A salon that has only imported its register ============= */
{
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  for (let i = 0; i < 200; i++) {
    customers.push(cust(`i${i}`, i % 4 === 0 ? { register: { visits: 12, spend: 3600 } } : {}));
    visits.push(imported(`i${i}`, 5 + ((i * 13) % 66)));
  }
  const b = analyzeBusiness({ customers, visits, ctx: { ...ctx, prices: { haircut: 220 } } });
  const segs = new Map<string, number>();
  for (const c of b.customers) segs.set(String(c.segment), (segs.get(String(c.segment)) ?? 0) + 1);
  eq(b.salon.history?.observedFrom ?? null, null, "A: no real days yet");
  eq(b.salon.history?.importedCustomers, 200, "A: 200 register customers");
  eq(b.daily.length, 0, "A: no day-by-day series from register dates");
  ok(b.customers.every((c) => c.tenure === "existing"), "A: everyone is an existing customer");
  eq((segs.get("new") ?? 0) + (segs.get("first_bill") ?? 0) + (segs.get("one_time") ?? 0), 0, "A: nobody is called new or came-once");
  ok((segs.get("from_register") ?? 0) > 0 && (segs.get("regular") ?? 0) > 0, `A: register customers and known regulars (${JSON.stringify(Array.from(segs))})`);
  ok(b.customers.every((c) => (c.valueTicket ?? 0) > 0), "A: every customer has a value");
  ok(b.monthlyAtRisk > 5000, `A: ₹ at risk is real (₹${Math.round(b.monthlyAtRisk)}; it was ₹0 before)`);
  ok(b.remindToday.length > 0 && b.expectedGainToday > 0, `A: there are people to remind today (${b.remindToday.length}; it was 0 before)`);
  ok(b.customers.every((c) => !c.secondVisit), "A: no new-customer nudges");
  eq(b.salon.firstReturn, null, "A: nothing learned about new customers from a register");
  eq([b.pulse.newCustomers30, b.pulse.returningCustomers30, b.pulse.firstBills30 ?? 0], [0, 0, 0], "A: nobody 'came in the last 30 days' from register dates");
  eq(b.pulse.dayVisits, 0, "A: yesterday had no visits");
  ok(b.weekdays.every((w) => w.averageVisits === 0), "A: no weekday pattern from register dates");
  eq(b.pairs.length, 0, "A: no bought-together pairs from register dates");
  eq(b.serviceTrends.length, 0, "A: no service trends from register dates");
  eq(salesBridge(b.daily), null, "A: no sales bridge");
  eq(simBase(b.daily, null, b.customers), null, "A: no what-if yet");
  const f = forecast({ customers: b.customers, daily: b.daily, today: TODAY });
  ok(f.next7.customers > 5 && f.next7.sales > 1000, `A: the forecast comes from the register's rhythms (${f.next7.customers} customers, ₹${f.next7.sales})`);
  eq(f.basis, "rhythm", "A: …and says so (no days seen to go by)");
  const real = realNumber(b.daily, b.customers);
  eq([real.ready, real.basis], [true, "register"], "A: the dashboard shows a real number from the register on day one");
  ok(real.overdueRegulars > 0 && real.monthlyAtRisk > 0, "A: with late customers and ₹");
  const m = salonMaturity(b, TODAY)!;
  ok(m.headline.includes("register") && m.day === 0, `A: the learning card says the register is in (${m.headline})`);
  eq(m.capabilities.find((c) => c.key === "reminders")?.ready, true, "A: reminders are ready on day one");
  eq(m.capabilities.find((c) => c.key === "weekly_compare")?.ready, false, "A: weekly comparison is not");
  const picks = pickReminders(b.customers, { now: NOW, timeZone: TZ });
  ok(picks.send.length > 0, `A: the reminder run picks people (${picks.send.length}; it was 0 before)`);
  ok(picks.send.every((p) => p.estimatedValue > 0 && p.gain > 0), "A: each with a ₹ value");
  ok(picks.send.every((p) => p.segment === "regular" || p.segment === "from_register" || p.segment === "slipping" || p.segment === "lost"), "A: recorded under honest groups");
}

/* ======= B. 21 days on Accelio, no register: 5 bills a day, 4 old ======== */
function threeWeeks() {
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  let n = 0;
  for (let d = 21; d >= 1; d--) {
    for (let k = 0; k < 5; k++) {
      const id = `b${n++}`;
      customers.push(cust(id));
      visits.push(bill(id, d, 200, "Haircut", 5 + k));
    }
  }
  return { customers, visits };
}
{
  const { customers, visits } = threeWeeks();
  const b = analyzeBusiness({ customers, visits, ctx });
  eq(b.salon.history?.observedFrom, day(21), "B: real data starts 21 days ago");
  eq(b.daily.length, 21, "B: the daily series has 21 days, not 120 with 99 empty ones");
  ok(b.daily.every((p) => p.warmup === true), "B: every day is in the warm-up");
  ok(b.daily.every((p) => p.newCustomers === 0 && p.visits === 5 && p.sales === 1000), "B: 5 visits and ₹1,000 a day; new customers not claimed");
  ok(b.customers.every((c) => c.segment === "first_bill" && c.tenure === "unknown"), "B: all 105 are 'First bill on Accelio' (it said 105 new customers before)");
  ok(b.customers.every((c) => !c.secondVisit), "B: no '% off your second visit' for old regulars");
  eq([b.pulse.newCustomers30, b.pulse.firstBills30], [0, 105], "B: 0 new, 105 first bills");
  eq(salesBridge(b.daily), null, "B: no 'sales up ₹3,500, biggest reason: new customers' story");
  eq(simBase(b.daily, null, b.customers), null, "B: no what-if on 21 days (it said ₹7,000 a month before; the truth is ₹30,000)");
  eq(weeklyHealth({ daily: b.daily, retentionScore: b.retentionScore, monthlyAtRisk: b.monthlyAtRisk }).score, null, "B: no health score yet");
  const f = forecast({ customers: b.customers, daily: b.daily, today: TODAY });
  ok(f.next7.customers >= 33 && f.next7.customers <= 37, `B: forecast ${f.next7.customers} customers next week (truth 35; it said 23 before)`);
  ok(f.next7.sales >= 6600 && f.next7.sales <= 7400, `B: forecast ₹${f.next7.sales} (truth ₹7,000; it said ₹4,602 before)`);
  eq(f.basis, "pattern", "B: the forecast goes by what the days have looked like, and says so");
  eq(b.slowDays.length, 0, "B: no 'slowest day' named from 3 weeks of equal days");
  ok(b.serviceTrends.every((t) => t.trend === "too_early"), "B: a service isn't 'new' because the salon is");
  eq(b.salon.firstReturn, null, "B: nothing claimed about new customers");
  const levers = growthLevers({ today: TODAY, customers: b.customers, daily: b.daily, pairs: b.pairs, trends: b.serviceTrends, prices: new Map(), busy: null, measuredUplift: null, firstReturnRate: null });
  eq(levers.levers.filter((l) => l.key !== "win_back").length, 0, "B: no ₹-a-month ideas scaled up from 3 weeks");
  eq(newCustomerKeeping(b.customers, TODAY).months.length, 0, "B: no new-customer cohorts");
  const m = salonMaturity(b, TODAY)!;
  eq(m.day, 22, "B: day 22 with Accelio");
  const weekly = m.capabilities.find((c) => c.key === "weekly_compare")!;
  eq([weekly.ready, weekly.readyOn], [false, addDaysToDateKey(day(21), 35)], "B: weekly comparison ready 35 days after the first bill");
  ok(weekly.detail.startsWith("Ready on "), `B: and it says the date (${weekly.detail})`);
  ok(m.percent > 0 && m.percent < 100 && !m.complete, "B: partly ready");
  eq(realNumber(b.daily, b.customers).ready, true, "B: 14+ days of bills: the dashboard number is on");
  const offers = draftOffers({
    today: TODAY,
    salonType: "salon",
    customers: b.customers,
    services: [],
    pairs: b.pairs,
    trends: b.serviceTrends,
    weekdays: b.weekdays,
    moments: [],
    learning: null,
    measuredUplift: null,
    pastResults: [],
    holdoutPercent: 20,
    discreet: false,
    language: "en",
  });
  eq(offers.drafts.find((d) => d.type === "second_visit")?.cands.length ?? 0, 0, "B: the second-visit offer has nobody in it");
}

/* ============= C. 130 days on Accelio, steady, 35% of new return ========= */
{
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  let n = 0;
  let seed = 3;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  // 100 regulars who were customers before Accelio: first billed over the first 28 days, then every 28 days.
  for (let i = 0; i < 100; i++) {
    const id = `r${n++}`;
    customers.push(cust(id));
    for (let ago = 130 - (i % 28); ago >= 1; ago -= 28) visits.push(bill(id, ago, 200, "Haircut", 5 + (i % 6)));
  }
  // One truly new customer a day; 35% of them come back about monthly.
  for (let ago = 130; ago >= 1; ago--) {
    const id = `n${n++}`;
    customers.push(cust(id));
    visits.push(bill(id, ago, 200, "Haircut", 11));
    if (rand() < 0.35) for (let again = ago - 30; again >= 1; again -= 30) visits.push(bill(id, again, 200, "Haircut", 11));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  const history = b.salon.history!;
  eq(history.observedFrom, day(130), "C: real data starts 130 days ago");
  eq(b.daily.length, 120, "C: the daily series is the last 120 days");
  eq(b.daily.filter((p) => p.warmup).length, WARMUP_DAYS - 10, "C: its first 35 days are still inside the warm-up");
  ok(newKnown(b.daily.slice(-35)), "C: the last 5 weeks are after the warm-up");
  const rate = b.salon.firstReturn?.returnRate ?? null;
  ok(rate != null && rate > 0.15 && rate < 0.58, `C: new customers' return rate is near the true 35% (${rate == null ? "none" : Math.round(rate * 100) + "%"}; it said 74% before)`);
  ok((b.salon.firstReturn?.measured ?? 999) < 60, "C: measured only on customers Accelio knows were new");
  const keeping = newCustomerKeeping(b.customers, TODAY);
  ok(keeping.trend !== "worse", `C: no false alarm 'fewer new customers are coming back' (${keeping.text ?? "no text"})`);
  ok(keeping.months.every((m) => `${m.month}-01` >= history.warmupUntil!.slice(0, 7) + "-01"), "C: cohorts start after the warm-up");
  ok(b.customers.filter((c) => c.customer.id.startsWith("r")).every((c) => c.tenure === "unknown" && c.segment !== "new"), "C: the 100 old regulars are never called new");
  const lateNew = b.customers.filter((c) => c.customer.id.startsWith("n") && (c.firstDate ?? "") >= history.warmupUntil!);
  ok(lateNew.length > 60 && lateNew.every((c) => c.tenure === "new"), "C: customers first seen after the warm-up are new");
  const bridge = salesBridge(b.daily);
  ok(bridge != null && bridge.drivers.some((d) => d.key === "new_visits"), "C: the sales bridge can split new from returning now");
  ok(bridge != null && bridge.drivers.reduce((s, d) => s + d.amount, 0) === bridge.change, "C: and its parts add up");
  const health = weeklyHealth({ daily: b.daily, retentionScore: b.retentionScore, monthlyAtRisk: b.monthlyAtRisk });
  ok(health.score != null && /\d+ new, usually \d+/.test(health.parts.find((p) => p.label === "New customers")?.detail ?? ""), "C: the health score counts new customers");
  const sim = simBase(b.daily, rate, b.customers)!;
  ok(sim.monthlyNew != null && sim.monthlyNew >= 25 && sim.monthlyNew <= 35, `C: about 30 new customers a month (${sim.monthlyNew})`);
  eq(forecast({ customers: b.customers, daily: b.daily, today: TODAY }).basis, "rhythm", "C: by now the forecast is each customer's own rhythm");
  const m = salonMaturity(b, TODAY)!;
  ok(m.capabilities.filter((c) => c.ready).length >= 6, `C: most things are ready (${m.capabilities.filter((c) => c.ready).map((c) => c.key).join(",")})`);
  eq(m.capabilities.find((c) => c.key === "trends")?.ready, true, "C: service trends are ready at 130 days");
  ok(b.serviceTrends.length > 0 && b.serviceTrends.every((t) => t.trend !== "too_early" && t.trend !== "new"), `C: haircut is compared, not called new (${b.serviceTrends.map((t) => t.trend).join(",")})`);
}

/* ------------------------------ Daily series ----------------------------- */
{
  const history: SalonHistory = { observedFrom: day(50), observedDays: 50, warmupUntil: addDaysToDateKey(day(50), WARMUP_DAYS), importedCustomers: 1 };
  const map = new Map<string, Occasion[]>([
    ["old", [occ(day(90), { imported: true, amount: 0 }), occ(day(40)), occ(day(10))]],
    ["early", [occ(day(48)), occ(day(20))]],
    ["new", [occ(day(3), { amount: 350 })]],
    ["new2", [occ(day(5)), occ(day(1))]],
  ]);
  const tenures = new Map<string, "existing" | "new" | "unknown">([["old", "existing"], ["early", "unknown"], ["new", "new"], ["new2", "new"]]);
  const series = dailySeries(map, TODAY, 120, { history, tenures });
  eq(series.length, 50, "the series starts where the real data starts");
  eq(series[0].date, day(50), "first day = first real day");
  eq(series.reduce((s, p) => s + p.visits, 0), 7, "7 real visits (the register date is not one)");
  eq(series.reduce((s, p) => s + p.newCustomers, 0), 2, "2 new customers (not the register one, not the first-weeks one)");
  eq(series.find((p) => p.date === day(48))?.newCustomers, 0, "a first bill in the warm-up isn't counted as new");
  eq(series.filter((p) => p.warmup).length, 45, "45 warm-up days are flagged");
  ok(newKnown(series.slice(-5)) && !newKnown(series.slice(-10)) && !newKnown(series.slice(0, 10)) && !newKnown([]), "newKnown: only when every day is after the warm-up");
  eq(dailySeries(map, TODAY, 120, { history: { observedFrom: null, observedDays: 0, warmupUntil: null, importedCustomers: 4 } }).length, 0, "no real data: an empty series");
  const legacy = dailySeries(map, TODAY, 120);
  eq(legacy.length, 120, "without history the series is the full 120 days (as before)");
  eq(legacy.reduce((s, p) => s + p.newCustomers, 0), 3, "…and every non-register first visit counts as new (as before)");
}

/* ------------------- Sales bridge and health in warm-up ------------------ */
{
  const mk = (n: number, f: (i: number) => Omit<DailyPoint, "date">): DailyPoint[] => Array.from({ length: n }, (_, i) => ({ date: addDaysToDateKey(TODAY, -(n - i)), ...f(i) }));
  // 4 warm-up weeks (new customers unknown) then a week after it with 2 known new customers a day.
  const daily = [...mk(35, (i) => (i < 28 ? { sales: 3000, visits: 10, newCustomers: 0, warmup: true } : { sales: 3300, visits: 11, newCustomers: 2 }))];
  const b = salesBridge(daily)!;
  eq(b.drivers.map((d) => d.key).sort(), ["average_bill", "visits"], "warm-up in the window: visits are not split into new and returning");
  eq(b.drivers.reduce((s, d) => s + d.amount, 0), b.change, "the two parts add up to the change");
  eq(b.drivers.find((d) => d.key === "visits")?.amount, 2100, "7 more visits × ₹300");
  ok(!b.headline.toLowerCase().includes("new customers"), `no new-customer story (${b.headline})`);
  const h = weeklyHealth({ daily, retentionScore: 0.8, monthlyAtRisk: 0 });
  const part = h.parts.find((p) => p.label === "New customers")!;
  eq(part.score, 60, "health: new customers scored neutral while they can't be counted");
  ok(part.detail.includes("first weeks"), "health: and it says why");
  ok(!h.changes.some((c) => c.startsWith("New customers")), "health: no 'new customers up' line");
  const after = mk(35, (i) => ({ sales: 3000, visits: 10, newCustomers: i < 28 ? 2 : 4 }));
  ok(salesBridge(after)!.drivers.some((d) => d.key === "new_visits"), "after the warm-up the split is back");
}

/* ----------------------------- Service trends ---------------------------- */
{
  const lines = (from: number, to: number, perDay = 1): ServiceLine[] => {
    const out: ServiceLine[] = [];
    for (let ago = from; ago >= to; ago--) for (let k = 0; k < perDay; k++) out.push({ key: "haircut_men", label: "Haircut", customerId: `c${ago}-${k}`, date: day(ago), amount: 200 });
    return out;
  };
  const none = new Map<string, { date: DateKey; keys: string[]; returned: boolean }>();
  eq(serviceTrends(lines(100, 1), none, TODAY, { observedFrom: day(100) })[0].trend, "too_early", "100 days: only 10 days of 'before', too early to compare");
  const steady = serviceTrends(lines(130, 1), none, TODAY, { observedFrom: day(130) })[0];
  eq(steady.trend, "steady", "130 days at one a day: steady (the 40 days before are scaled to 90)");
  eq([steady.last90, steady.prior90], [90, 90], "like for like: 90 vs 40 scaled to 90");
  const grew = serviceTrends([...lines(130, 91), ...lines(90, 1, 2)], none, TODAY, { observedFrom: day(130) })[0];
  eq(grew.trend, "growing", "twice as many a day in the last 90: growing");
  eq(serviceTrends(lines(90, 1), none, TODAY)[0].trend, "new", "without history (as before): nothing before = new");
  eq(serviceTrends(lines(250, 1), none, TODAY, { observedFrom: day(250) })[0].trend, "steady", "a long history compares full 90-day stretches");
}

/* ------------------------- Salon signals by tenure ----------------------- */
{
  const occs = new Map<string, { date: DateKey; at: string; amount: number; staff: string[]; imported?: boolean }[]>();
  const tenures = new Map<string, "existing" | "new" | "unknown">();
  // 12 customers known to be new 90 days ago: 4 came back after 30 days.
  for (let i = 0; i < 12; i++) {
    const list = [{ date: day(90), at: iso(90), amount: 200, staff: [] }];
    if (i < 4) list.push({ date: day(60), at: iso(60), amount: 200, staff: [] });
    occs.set(`n${i}`, list);
    tenures.set(`n${i}`, "new");
  }
  // 30 old regulars first billed in the warm-up: every one "came back".
  for (let i = 0; i < 30; i++) {
    occs.set(`o${i}`, [{ date: day(120), at: iso(120), amount: 200, staff: [] }, { date: day(92), at: iso(92), amount: 200, staff: [] }]);
    tenures.set(`o${i}`, "unknown");
  }
  // And a second-visit gap for one more new customer so 5 gaps exist.
  occs.set("n12", [{ date: day(80), at: iso(80), amount: 200, staff: [] }, { date: day(52), at: iso(52), amount: 200, staff: [] }]);
  tenures.set("n12", "new");
  const aware = computeSalonSignals(occs, [], TODAY, [], tenures);
  eq(aware.firstReturn?.returnRate.toFixed(2), (5 / 13).toFixed(2), "with tenures: 5 of 13 new customers came back (38%)");
  const blind = computeSalonSignals(occs, [], TODAY, []);
  ok((blind.firstReturn?.returnRate ?? 0) > 0.8, "without tenures the 30 old regulars make it look like 81%");
  const withImport = new Map(occs);
  withImport.set("reg", [{ date: day(400), at: iso(400), amount: 0, staff: [], imported: true }]);
  eq(computeSalonSignals(withImport, [], TODAY, [], tenures).lastOpenDay, day(52), "register dates don't move the last open day");
}

/* ------------------------------- Reminders ------------------------------- */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 2 };
  const warm: SalonHistory = { observedFrom: day(30), observedDays: 30, warmupUntil: addDaysToDateKey(day(30), WARMUP_DAYS), importedCustomers: 0 };
  const learned = new Map();
  const reg = analyzeCustomer({ customer: cust("p1"), visits: [imported("p1", 35)], ctx: { ...ctx, history: settled }, learned });
  const picked = pickReminders([reg], { now: NOW, timeZone: TZ }).send;
  eq(picked.length, 1, "a register customer who is due gets a reminder (was skipped as worth ₹0)");
  eq(picked[0]?.estimatedValue, 200, "valued at the standard haircut price until there are bills");
  eq(picked[0]?.segment, "from_register", "recorded in the 'from register' group");
  // Same bill, 26 days ago. Known to be new: nudged for the second visit before they are 'due'. First-weeks customer: not.
  const freshNew = analyzeCustomer({ customer: cust("p2"), visits: [bill("p2", 26)], ctx: { ...ctx, history: settled }, learned });
  const firstBill = analyzeCustomer({ customer: cust("p3"), visits: [bill("p3", 26)], ctx: { ...ctx, history: warm }, learned });
  ok(freshNew.secondVisit != null && firstBill.secondVisit == null, "only the customer known to be new has a second-visit plan");
  eq([freshNew.status, firstBill.status], ["due_soon", "due_soon"], "neither is due yet");
  eq(pickReminders([freshNew], { now: NOW, timeZone: TZ }).send.length, 1, "the new customer gets the second-visit nudge now");
  eq(pickReminders([firstBill], { now: NOW, timeZone: TZ }).send.length, 0, "the first-weeks customer waits for a normal reminder when due");
  const lostRegular = analyzeCustomer({ customer: cust("p4", { register: { visits: 9, spend: 2700 } }), visits: [imported("p4", 150)], ctx: { ...ctx, history: settled }, learned });
  ok(visitsKnown(lostRegular) >= 3, "a lost customer with 9 register visits counts as a regular for the win-back ladder");
}

/* ----------------------- "First visit: say thanks" ---------------------- */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 1 };
  const warm: SalonHistory = { observedFrom: day(20), observedDays: 20, warmupUntil: addDaysToDateKey(day(20), WARMUP_DAYS), importedCustomers: 0 };
  const learned = new Map();
  const fresh = analyzeCustomer({ customer: cust("t1"), visits: [bill("t1", 3)], ctx: { ...ctx, history: settled }, learned });
  const fromRegister = analyzeCustomer({ customer: cust("t2"), visits: [imported("t2", 3)], ctx: { ...ctx, history: settled }, learned });
  const firstWeeks = analyzeCustomer({ customer: cust("t3"), visits: [bill("t3", 3)], ctx: { ...ctx, history: warm }, learned });
  const regularInRegister = analyzeCustomer({ customer: cust("t4", { register: { visits: 20, spend: null } }), visits: [bill("t4", 3)], ctx: { ...ctx, history: settled }, learned });
  eq(opportunityFromInsight(fresh)?.type, "follow_up", "a customer known to be new, 3 days after their visit: say thanks");
  eq(opportunityFromInsight(fromRegister)?.type ?? null, null, "a register customer is not thanked for a 'first visit' (the follow-up automation used to message them)");
  eq(opportunityFromInsight(firstWeeks)?.type ?? null, null, "nor is an old regular billed here for the first time");
  eq(opportunityFromInsight(regularInRegister)?.type ?? null, null, "nor someone with 20 visits in the register and one bill");
  const bigSpender = analyzeCustomer({ customer: cust("t5", { register: { visits: 30, spend: 60000 } }), visits: [imported("t5", 75, "Hair colour")], ctx: { ...ctx, history: settled }, learned });
  const o = opportunityFromInsight(bigSpender)!;
  eq([o.visitCount, o.totalSpent], [30, 60000], "an opportunity shows what the register knows: 30 visits, ₹60,000 (not '1 visit, ₹0')");
  ok((bigSpender.status === "due" || bigSpender.status === "overdue") && o.type === "service_reminder", `30 visits on record, 75 days after a colour: due for it, not written off (${bigSpender.status})`);
  const gone = opportunityFromInsight(analyzeCustomer({ customer: cust("t6", { register: { visits: 30, spend: 60000 } }), visits: [imported("t6", 260, "Hair colour")], ctx: { ...ctx, history: settled }, learned }));
  eq(gone?.type, "high_value_inactive", "the same customer 260 days on: a big spender gone quiet");
  eq(bigSpender.totalSpent, 0, "while Accelio's own bills for them are still ₹0");
}

/* --------------------------------- Offers -------------------------------- */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 40 };
  const learned = new Map();
  const list: CustomerInsight[] = [];
  // 20 register regulars (8 visits each) who stopped 70 days ago; 20 register customers with only a date, same day.
  for (let i = 0; i < 20; i++) list.push(analyzeCustomer({ customer: cust(`w${i}`, { register: { visits: 8, spend: 2000 } }), visits: [imported(`w${i}`, 70)], ctx: { ...ctx, history: settled }, learned }));
  for (let i = 0; i < 20; i++) list.push(analyzeCustomer({ customer: cust(`u${i}`), visits: [imported(`u${i}`, 70)], ctx: { ...ctx, history: settled }, learned }));
  // 10 customers known to be new, 12 days ago.
  for (let i = 0; i < 10; i++) list.push(analyzeCustomer({ customer: cust(`f${i}`), visits: [bill(`f${i}`, 12)], ctx: { ...ctx, history: settled }, learned }));
  const { drafts } = draftOffers({ today: TODAY, salonType: "salon", customers: list, services: [], pairs: [], trends: [], weekdays: [], moments: [], learning: null, measuredUplift: null, pastResults: [], holdoutPercent: 20, discreet: false, language: "en" });
  const winBack = drafts.find((d) => d.type === "win_back")!;
  ok(winBack.cands.length === 20 && winBack.cands.every((x) => x.c.customer.id.startsWith("w")), `win-back offer: the 20 known regulars, not the 20 with only a date (${winBack.cands.length})`);
  ok(winBack.cands.every((x) => x.ticket === 250), "…valued from their register (₹2,000 over 8 visits)");
  const second = drafts.find((d) => d.type === "second_visit")!;
  ok(second.cands.length === 10 && second.cands.every((x) => x.c.customer.id.startsWith("f")), `second-visit offer: only the 10 known to be new (${second.cands.length})`);
}

/* ------------------------------ Dashboard number ------------------------- */
{
  const few = Array.from({ length: 19 }, () => ({ occasions: 1, status: "overdue", monthlyAtRisk: 200, tenure: "existing" }));
  eq(realNumber([], few).ready, false, "19 register customers: not enough for a number");
  const many = [...few, { occasions: 1, status: "early", monthlyAtRisk: 0, tenure: "existing" }];
  eq([realNumber([], many).ready, realNumber([], many).basis, realNumber([], many).overdueRegulars, realNumber([], many).monthlyAtRisk], [true, "register", 19, 3800], "20 register customers: ready, from the register");
  const firstBills = Array.from({ length: 50 }, () => ({ occasions: 1, status: "overdue", monthlyAtRisk: 200, tenure: "unknown" }));
  eq([realNumber([], firstBills).ready, realNumber([], firstBills).overdueRegulars], [false, 0], "one-bill customers of unknown tenure are not 'regulars overdue'");
  const twoWeeks: DailyPoint[] = Array.from({ length: 14 }, (_, i) => ({ date: day(14 - i), sales: 1000, visits: 5, newCustomers: 0 }));
  eq(realNumber(twoWeeks, many).basis, "both", "14 days of bills but the late customers are known only from the register: 'from your bills and your register'");
  const billed = Array.from({ length: 5 }, () => ({ occasions: 3, status: "overdue", monthlyAtRisk: 300, tenure: "unknown" }));
  eq(realNumber(twoWeeks, billed).basis, "bills", "late customers Accelio has billed itself: 'from your own bills'");
  eq(realNumber(twoWeeks, [...billed, ...many]).basis, "both", "a mix says both");
}

/* ------------------------------ Monthly report --------------------------- */
{
  const sum = (over: Partial<PeriodSummary>): PeriodSummary => ({ sales: 90000, bills: 400, customers: 300, new_customers: 280, returning_customers: 20, discount: 0, fixed_bills: 0, by_staff: [], top_services: [], ...over });
  const base = { today: TODAY, recovered: { amount: null, customers: null, confidence: "none" as const }, atRisk: { regulars: 0, monthlyAmount: 0 }, nextMonthSales: null, target: null };
  const first = monthlyReport({ ...base, month: "2026-11", current: sum({}), previous: null, warmupUntil: "2026-12-16" as DateKey });
  eq(first.newIncludesOld, true, "the salon's first month: 'new' includes old customers");
  ok(first.highlights.some((h) => h.includes("billed on Accelio for the first time") && h.includes("old customers")), "and the highlight says so");
  const second = monthlyReport({ ...base, month: "2027-01", today: "2027-02-02" as DateKey, current: sum({ new_customers: 30, returning_customers: 270 }), previous: sum({}), warmupUntil: "2026-12-16" as DateKey });
  eq(second.newIncludesOld, false, "two months later 'new' means new");
  eq(second.newCustomers.pct, null, "and isn't compared with the inflated month before (no 'down 89%')");
  const normal = monthlyReport({ ...base, month: "2027-03", today: "2027-04-02" as DateKey, current: sum({ new_customers: 33 }), previous: sum({ new_customers: 30 }), warmupUntil: "2026-12-16" as DateKey });
  eq(normal.newCustomers.pct, 10, "later months compare as usual");
  eq(monthlyReport({ ...base, month: "2026-11", current: sum({}), previous: null }).newIncludesOld, false, "no warm-up date known: as before");
}

/* --------------------------------- Advice -------------------------------- */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 1 };
  const warm: SalonHistory = { observedFrom: day(20), observedDays: 20, warmupUntil: addDaysToDateKey(day(20), WARMUP_DAYS), importedCustomers: 0 };
  const reg = analyzeCustomer({ customer: cust("a1"), visits: [imported("a1", 8)], ctx: { ...ctx, history: settled }, learned: new Map() });
  const a = customerAdvice(reg, null);
  ok(a.headline.startsWith("From your register") && a.lines[0].includes("last visit"), `advice for a register customer (${a.headline})`);
  const fb = analyzeCustomer({ customer: cust("a2"), visits: [bill("a2", 8)], ctx: { ...ctx, history: warm }, learned: new Map() });
  const f = customerAdvice(fb, null);
  ok(f.headline.startsWith("First bill on Accelio") && f.lines[0].includes("old customer"), `advice for a first-weeks customer (${f.headline})`);
  ok([a, f].every((x) => /[\u0900-\u097F]/.test(x.headlineHi)), "both with Hindi");
}

/* ------------------------------ Learning card ---------------------------- */
{
  const none = maturity({ today: TODAY, history: { observedFrom: null, observedDays: 0, warmupUntil: null, importedCustomers: 0 }, customersWithVisits: 0, repeatCustomers: 0, firstReturnMeasured: false, upliftMeasured: false });
  eq([none.day, none.percent, none.complete], [0, 0, false], "nothing yet: 0%");
  ok(none.headline.includes("first bill"), "…and it says learning starts with the first bill");
  const d12 = maturity({ today: TODAY, history: { observedFrom: day(11), observedDays: 11, warmupUntil: addDaysToDateKey(day(11), WARMUP_DAYS), importedCustomers: 0 }, customersWithVisits: 60, repeatCustomers: 2, firstReturnMeasured: false, upliftMeasured: false });
  eq(d12.day, 12, "day 12");
  eq(d12.capabilities.filter((c) => c.ready).map((c) => c.key), ["reminders"], "day 12: reminders work");
  eq(d12.capabilities.find((c) => c.key === "busy_hours")?.readyOn, addDaysToDateKey(day(11), 28), "busy hours: ready 28 days after the first bill");
  eq(d12.capabilities.find((c) => c.key === "what_if")?.readyOn, addDaysToDateKey(day(11), 30), "what-if: 30 days");
  eq(d12.capabilities.find((c) => c.key === "trends")?.readyOn, addDaysToDateKey(day(11), 118), "service trends: 118 days");
  ok(d12.headline.includes("Day 12") && d12.headline.includes("Next: busy hours"), `headline names the day and the nearest thing to unlock (${d12.headline})`);
  ok(/[\u0900-\u097F]/.test(d12.headlineHi), "Hindi headline");
  ok(d12.capabilities.find((c) => c.key === "rhythm")!.detail.includes("2 of 20"), "rhythm: 2 of 20 customers seen twice");
  const full = maturity({ today: TODAY, history: { observedFrom: day(300), observedDays: 300, warmupUntil: day(255), importedCustomers: 0 }, customersWithVisits: 500, repeatCustomers: 300, firstReturnMeasured: true, upliftMeasured: true });
  eq([full.percent, full.complete], [100, true], "an established salon: everything ready (the card hides)");
  eq(salonMaturity({ customers: [], salon: { salaryLift: 1, firstReturn: null, goldValue: null, bigTicket: null, inactiveStaff: [], staffLastSeen: {}, lastOpenDay: null }, upliftMeasured: false }, TODAY), null, "answers stored before this change: no card");
}

/* ------------------------------- Slow days ------------------------------- */
{
  // 5 weeks; `sales(weekday)` per visit day.
  const weeks = (n: number, sales: (wd: number) => number): Map<string, Occasion[]> => {
    const map = new Map<string, Occasion[]>();
    for (let ago = n * 7; ago >= 1; ago--) {
      const date = day(ago);
      const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
      map.set(`d${ago}`, [occ(date, { amount: sales(wd) })]);
    }
    return map;
  };
  eq(weekdayProfile(weeks(5, () => 1000), ctx).slowDays.length, 0, "seven equal days: no slow day is named");
  const tuesday = weekdayProfile(weeks(5, (wd) => (wd === 2 ? 500 : 1000)), ctx).slowDays;
  eq(tuesday.map((d) => d.name), ["Tuesday"], "a day at half the usual sales is the slow day (and only that one)");
  eq(weekdayProfile(weeks(3, (wd) => (wd === 2 ? 500 : 1000)), ctx).slowDays.length, 0, "three weeks are too few to name a slow day");
  eq(weekdayProfile(weeks(5, (wd) => (wd === 2 ? 950 : 1000)), ctx).slowDays.length, 0, "5% below the rest is not a slow day");
  // A stray entry from long before the salon really started must not thin out the averages.
  const withStray = weeks(5, (wd) => (wd === 2 ? 500 : 1000));
  withStray.set("stray", [occ(day(80), { amount: 1000 })]);
  const fair = weekdayProfile(withStray, ctx, 12, { observedFrom: day(35) });
  eq(Math.round(fair.weekdays[3].averageSales), 1000, "with the real start known, a normal weekday averages ₹1,000 (not diluted by empty weeks)");
  ok(Math.round(weekdayProfile(withStray, ctx).weekdays[3].averageSales) < 600, "…where without it the stray entry halves every average");
}

/* ----------------------------- Customer wording -------------------------- */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 1 };
  const one = describeRhythm(analyzeCustomer({ customer: cust("w1"), visits: [imported("w1", 20)], ctx: { ...ctx, history: settled, prices: { haircut: 220 } }, learned: new Map() }));
  ok(one.every?.includes("the usual gap for their service") ?? false, `one visit: the gap is the usual one, not 'their rhythm' (${one.every})`);
  ok(one.value?.startsWith("About ₹220 a visit (from your price list)") ?? false, `one register visit: the value says it is an estimate (${one.value})`);
  eq(one.segment?.label, "From your register", "and the group is 'From your register'");
  eq(one.secondVisit, null, "no second-visit line");
  const two = describeRhythm(analyzeCustomer({ customer: cust("w2"), visits: [bill("w2", 40, 260), bill("w2", 12, 260)], ctx: { ...ctx, history: settled }, learned: new Map() }));
  ok(two.every?.startsWith("Usually every") ?? false, "two visits: 'Usually every N days'");
  ok(two.value?.startsWith("₹260 a visit") ?? false, "their own bills: no 'about', no 'estimated'");
}

/* ============== Findings from the independent review ==================== */

/* Register one-timers must not drag down "do new customers come back?" */
{
  // Day 20 of billing. 150 register rows that say "1 visit on record" (visits months ago); 10 of them came in again.
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  for (let i = 0; i < 150; i++) {
    customers.push(cust(`o${i}`, { register: { visits: 1, spend: 200 } }));
    visits.push(imported(`o${i}`, 100 + (i % 80)));
    if (i < 10) visits.push(bill(`o${i}`, 1 + i));
  }
  for (let i = 0; i < 40; i++) {
    customers.push(cust(`w${i}`));
    visits.push(bill(`w${i}`, 1 + (i % 20)));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  eq(b.salon.firstReturn, null, "150 register one-timers teach nothing about new customers (it said '7% of new customers return')");
  eq(newCustomerKeeping(b.customers, TODAY).months.length, 0, "no 'keeping new customers' cohorts from months before Accelio");
  eq(salonMaturity(b, TODAY)?.capabilities.find((c) => c.key === "new_customers")?.ready, false, "the learning card doesn't claim it has measured new customers");
  ok(b.customers.filter((c) => c.customer.id.startsWith("o")).every((c) => c.tenure === "existing" && c.segment !== "new" && !c.secondVisit), "none of them is 'new'");
  eq(b.daily.reduce((s2, p) => s2 + p.newCustomers, 0), 0, "and none is counted as a new customer on any day");
}
{
  // Day 150. 60 customers Accelio saw arrive 70+ days ago, half came back; plus 150 register one-timers who never did.
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  for (let d = 150; d >= 1; d--) {
    customers.push(cust(`k${d}`));
    visits.push(bill(`k${d}`, d, 200, "Haircut", 5));
    if (d % 28 > 0 && d > 28) for (let again = d - 28; again >= 1; again -= 28) visits.push(bill(`k${d}`, again, 200, "Haircut", 5));
  }
  for (let i = 0; i < 60; i++) {
    customers.push(cust(`g${i}`));
    visits.push(bill(`g${i}`, 100 - (i % 30)));
    if (i % 2 === 0) visits.push(bill(`g${i}`, 70 - (i % 30)));
  }
  for (let i = 0; i < 150; i++) {
    customers.push(cust(`o${i}`, { register: { visits: 1, spend: 200 } }));
    visits.push(imported(`o${i}`, 200 + i));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  const rate = b.salon.firstReturn?.returnRate ?? 0;
  const g = b.customers.filter((c) => c.customer.id.startsWith("g"));
  ok(g.every((c) => c.tenure === "new"), "the 60 customers first billed after the warm-up are new");
  ok(rate > 0.4, `their return rate is not diluted by the register one-timers (${Math.round(rate * 100)}%; it read 22% with them counted)`);
}

/* Visits Accelio holds from before the register's date are the register's own visits, not extra ones. */
{
  const history: SalonHistory = { observedFrom: day(400), observedDays: 400, warmupUntil: addDaysToDateKey(day(400), WARMUP_DAYS), importedCustomers: 1, stretches: [day(400)], warmupDays: WARMUP_DAYS };
  // The register says 12 visits, ₹6,000, last visit 30 days ago. Then the salon uploads those same 12 visits from its billing software.
  const uploaded: IntelVisit[] = Array.from({ length: 12 }, (_, i) => ({ customerId: "d1", at: iso(30 + i * 28), service: "Haircut", amount: 500, billId: null, staff: null }));
  const dup = analyzeCustomer({ customer: cust("d1", { register: { visits: 12, spend: 6000 } }), visits: [imported("d1", 30), ...uploaded], ctx: { ...ctx, history }, learned: new Map() });
  eq(dup.occasions, 12, "12 visit days (the register's date is one of them)");
  eq(visitsKnown(dup), 12, "12 visits known, not 24");
  eq(lifetimeSpent(dup), 6000, "₹6,000 spent, not ₹12,000");
  eq(dup.tenure, "existing", "still a register customer");
  // And two more bills after the register's date do add.
  const more = analyzeCustomer({ customer: cust("d2", { register: { visits: 12, spend: 6000 } }), visits: [imported("d2", 60), bill("d2", 30, 500), bill("d2", 2, 500)], ctx: { ...ctx, history }, learned: new Map() });
  eq([visitsKnown(more), lifetimeSpent(more)], [14, 7000], "12 in the register + 2 bills since = 14 visits, ₹7,000");
  // A partial overlap: the register knows 12; Accelio holds 3 of them and 1 since.
  const part = analyzeCustomer({ customer: cust("d3", { register: { visits: 12, spend: 6000 } }), visits: [imported("d3", 40), bill("d3", 96, 500), bill("d3", 68, 500), bill("d3", 40, 500), bill("d3", 10, 500)], ctx: { ...ctx, history }, learned: new Map() });
  eq([visitsKnown(part), lifetimeSpent(part)], [13, 6500], "12 in the register (3 of them also in Accelio) + 1 since = 13 visits, ₹6,500");
}

/* A long closure must not wipe what Accelio knows about customers. */
{
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  // 500 days of bills, closed for 50 days, reopened 3 days ago.
  for (let i = 0; i < 100; i++) {
    customers.push(cust(`a${i}`)); // old regulars, first billed in the first weeks
    for (let ago = 553 - (i % 28); ago >= 54; ago -= 28) visits.push(bill(`a${i}`, ago));
  }
  for (let i = 0; i < 100; i++) {
    customers.push(cust(`n${i}`)); // seen arriving, long after the first warm-up
    const first = 400 - i * 3;
    visits.push(bill(`n${i}`, first));
    if (i % 2 === 0 && first - 30 >= 54) visits.push(bill(`n${i}`, first - 30));
  }
  for (let i = 0; i < 6; i++) {
    customers.push(cust(`z${i}`)); // first billed since reopening
    visits.push(bill(`z${i}`, 1 + (i % 3)));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  const h = b.salon.history!;
  eq(h.stretches, [day(553), day(3)], "two stretches of bills: before the closure and since reopening");
  eq(h.observedFrom, day(3), "day-by-day numbers start again at the reopening (the closure is not 50 days of zero sales)");
  eq(b.daily.length, 3, "3 days in the daily series");
  ok(b.customers.filter((c) => c.customer.id.startsWith("n")).every((c) => c.tenure === "new"), "customers seen arriving before the closure are still known to be new (they all became 'unknown' before)");
  ok(b.customers.filter((c) => c.customer.id.startsWith("a")).every((c) => c.tenure === "unknown"), "the first weeks' customers are still 'unknown'");
  ok(b.customers.filter((c) => c.customer.id.startsWith("z")).every((c) => c.tenure === "unknown" && !c.secondVisit), "customers first billed just after reopening: can't tell yet");
  ok(b.salon.firstReturn != null && Math.abs(b.salon.firstReturn.returnRate - 0.5) < 0.1, `what it learned about new customers is kept (${b.salon.firstReturn ? Math.round(b.salon.firstReturn.returnRate * 100) + "%" : "lost"})`);
  const m = salonMaturity(b, TODAY)!;
  ok(m.headline.startsWith("Day 4 since your bills started again"), `the learning card says bills started again, not 'Day 4 with Accelio' (${m.headline})`);
  eq(m.capabilities.find((c) => c.key === "new_customers")?.ready, true, "new customers: still measured");
  eq(m.capabilities.find((c) => c.key === "rhythm")?.ready, true, "customers' rhythms: still known");
  eq(m.capabilities.find((c) => c.key === "weekly_compare")?.ready, false, "weekly comparison waits for 5 weeks of bills after the break");
  const windows = warmupWindows(h);
  eq(windows, [{ from: day(553), until: addDaysToDateKey(day(553), 45) }, { from: day(3), until: addDaysToDateKey(day(3), 45) }], "two warm-up windows");
}

/* Warm-up length by salon type; the learning card never shows a date in the past. */
{
  eq([warmupDaysFor("salon"), warmupDaysFor("parlour"), warmupDaysFor("unisex"), warmupDaysFor(null)], [WARMUP_DAYS, WARMUP_DAYS_LONG, WARMUP_DAYS_LONG, WARMUP_DAYS_LONG], "45 days for a men's salon, 60 where a haircut or colour comes round every 6 weeks or more");
  const mk = (salonType: "salon" | "parlour") => {
    const customers: IntelCustomer[] = [];
    const visits: IntelVisit[] = [];
    for (let d = 100; d >= 1; d--) {
      customers.push(cust(`p${d}`, { gender: "female" }));
      visits.push(bill(`p${d}`, d, 300, salonType === "parlour" ? "Threading" : "Haircut"));
    }
    return analyzeBusiness({ customers, visits, ctx: { ...ctx, salonType } });
  };
  const day50 = (b: ReturnType<typeof mk>) => b.customers.find((c) => c.customer.id === "p50")!.tenure; // first billed on day 50 of the salon
  eq([day50(mk("salon")), day50(mk("parlour"))], ["new", "unknown"], "first billed on day 50: new in a men's salon, still unknown in a parlour");
  eq(mk("parlour").salon.history?.warmupDays, 60, "the parlour's history records its 60-day warm-up");

  const late = maturity({ today: TODAY, history: { observedFrom: day(150), observedDays: 150, warmupUntil: addDaysToDateKey(day(150), 45), importedCustomers: 0, stretches: [day(150)], warmupDays: 45 }, customersWithVisits: 300, repeatCustomers: 120, firstReturnMeasured: false, upliftMeasured: false });
  const nc = late.capabilities.find((c) => c.key === "new_customers")!;
  eq([nc.ready, nc.readyOn], [false, null], "day 151, new customers not measured yet: no date (the estimate has passed)");
  ok(nc.detail.startsWith("Needs a few more new customers"), `it says what it needs instead (${nc.detail})`);
  ok(!late.headline.includes("Next:"), `and the headline doesn't point at a date in the past (${late.headline})`);
  const early = maturity({ today: TODAY, history: { observedFrom: day(20), observedDays: 20, warmupUntil: addDaysToDateKey(day(20), 60), importedCustomers: 0, stretches: [day(20)], warmupDays: 60 }, customersWithVisits: 90, repeatCustomers: 3, firstReturnMeasured: false, upliftMeasured: false });
  ok(early.capabilities.find((c) => c.key === "new_customers")!.detail.includes("In the 60 days after your first bills"), "a parlour's card says 60 days");
}

/* Monthly report: every warm-up window counts, also after a break. */
{
  const sum = (over: Partial<PeriodSummary>): PeriodSummary => ({ sales: 90000, bills: 400, customers: 300, new_customers: 80, returning_customers: 220, discount: 0, fixed_bills: 0, by_staff: [], top_services: [], ...over });
  const base = { today: TODAY, recovered: { amount: null, customers: null, confidence: "none" as const }, atRisk: { regulars: 0, monthlyAmount: 0 }, nextMonthSales: null, target: null };
  const warmups = [
    { from: "2025-06-10" as DateKey, until: "2025-07-25" as DateKey },
    { from: "2026-11-20" as DateKey, until: "2027-01-04" as DateKey },
  ];
  const rep = (month: string) => monthlyReport({ ...base, month, current: sum({}), previous: sum({}), warmupUntil: "2027-01-04" as DateKey, warmups });
  eq([rep("2025-06").newIncludesOld, rep("2025-07").newIncludesOld], [true, true], "the first warm-up's months");
  eq([rep("2025-09").newIncludesOld, rep("2026-08").newIncludesOld], [false, false], "the settled months between are reported as usual (they would all be flagged with only the latest date)");
  eq([rep("2026-11").newIncludesOld, rep("2026-12").newIncludesOld], [true, true], "the months after bills started again");
  eq(rep("2025-08").newCustomers.pct, null, "August isn't compared with July's inflated count");
  eq(rep("2025-09").newCustomers.pct, 0, "September compares with August as usual");
}

/* The monthly WhatsApp report: its template says "new customers" and can't be reworded, so a note follows. */
{
  const bodies: Record<"en" | "hi" | "hinglish" | "bn", string> = {
    en: "Hi {{1}}, {{2}} at {{3}} in short: ₹{{4}} in sales and {{5}} new customers. Reminders: {{6}}. See the full monthly report in Accelio.",
    hi: "नमस्ते {{1}}, {{2}} का {{3}} का हिसाब: ₹{{4}} की बिक्री और {{5}} नए ग्राहक। रिमाइंडर: {{6}}। पूरी मासिक रिपोर्ट Accelio में देखें।",
    hinglish: "Hi {{1}}, {{2}} ka {{3}} ka hisaab: ₹{{4}} ki sale aur {{5}} naye customers. Reminders: {{6}}. Poori monthly report Accelio mein dekhiye.",
    bn: "নমস্কার {{1}}, {{2}}-এর {{3}} মাসের হিসাব: ₹{{4}} বিক্রি আর {{5}} জন নতুন গ্রাহক। রিমাইন্ডার: {{6}}। পুরো মাসিক রিপোর্ট Accelio-তে দেখুন।",
  };
  for (const lang of ["en", "hi", "hinglish", "bn"] as const) {
    const value = `${recoveredText(null, "none", lang)}${firstWeeksNote(lang)}`;
    ok(value.length <= 300 && !/[\r\n\t]/.test(value) && !/ {2,}/.test(value), `${lang}: the note fits a WhatsApp template value (${value.length} characters)`);
    const text = bodies[lang].replace("{{6}}", value);
    ok(!/[.।]\s*[.।]/.test(text), `${lang}: reads as sentences, no doubled full stop`);
  }
  ok(/[\u0900-\u097F]/.test(firstWeeksNote("hi")) && /[\u0980-\u09FF]/.test(firstWeeksNote("bn")), "Hindi and Bengali notes are in their own script");
  ok(firstWeeksNote("en").includes("old customers") && firstWeeksNote("hinglish").includes("purane customers"), "and say most 'new' customers are old ones");
}

/* "A regular" counts the register's visits everywhere. */
{
  const settled: SalonHistory = { observedFrom: day(200), observedDays: 200, warmupUntil: addDaysToDateKey(day(200), WARMUP_DAYS), importedCustomers: 2, stretches: [day(200)], warmupDays: WARMUP_DAYS };
  const regular = analyzeCustomer({ customer: cust("x1", { name: "Meena Kumari", register: { visits: 14, spend: 7000 } }), visits: [imported("x1", 31)], ctx: { ...ctx, history: settled }, learned: new Map() });
  ok(regular.status === "due" || regular.status === "overdue", `a 14-visit register regular, 31 days after a haircut: ${regular.status}`);
  eq(expectedToday([regular]).map((e) => e.name), ["Meena Kumari"], "'expected today' at the counter includes her (it needed 2 bills in Accelio before)");
  // 80 days on, she is drifting away: the evening WhatsApp line names regulars like her.
  const b = analyzeBusiness({ customers: [cust("x2", { name: "Asha Rao", register: { visits: 14, spend: 7000 } })], visits: [imported("x2", 80)], ctx: { ...ctx, history: settled } });
  const asha = b.customers[0];
  ok(asha.status === "overdue" || asha.status === "slipping", `80 days after a haircut: ${asha.status}`);
  const line = eveningInsightLine(b, "en", 1);
  ok(line != null && line.includes("Asha"), `the evening WhatsApp line names her as a regular drifting away (${line})`);
}

/* ------------------------------ Import markers --------------------------- */
{
  const events = buildImportedEvents("c1", { lastVisit: day(30), service: "Haircut", totalSpent: 3600, visitCount: 12 }, TZ, NOW);
  const visit = events.find((e) => e.event_type === "visit")!;
  const summary = events.find((e) => e.event_type === "other")!;
  eq(visit.notes, IMPORTED_VISIT_NOTE, "the import's visit carries the marker");
  ok(isImportedVisit({ bill_id: null, notes: visit.notes }), "the loader recognises it");
  ok(!isImportedVisit({ bill_id: "b1", notes: visit.notes }) && !isImportedVisit({ bill_id: null, notes: "Quick visit" }) && !isImportedVisit({ bill_id: null, notes: null }), "bills, quick visits and plain visits are not imports");
  eq(parseImportSummary(summary.notes).visitCount, 12, "the visit count reads back out of the summary note");
  eq(summary.amount, 3600, "and the lifetime spend is on the summary");
  eq(parseImportSummary(buildImportedEvents("c2", { lastVisit: day(3), service: null, totalSpent: null, visitCount: 1 }, TZ, NOW).find((e) => e.event_type === "other")!.notes).visitCount, 1, "'1 visit on record'");
  eq(parseImportSummary("Called about a wedding booking — 3 visits on record").visitCount, null, "a staff note that happens to mention visits is not a register record");
  eq(parseImportSummary(null).visitCount, null, "no note");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
