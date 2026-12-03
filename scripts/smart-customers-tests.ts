/**
 * Smart customers: why customers are unhappy, the win-back ladder and
 * family on one number. Run with `npm test`.
 */
import { classifyComplaint, reasonWords, summarizeReasons } from "@/lib/feedback/reasons";
import { lowRatingAlertText } from "@/lib/feedback/feedback";
import { ladderLabel, ladderOpportunityType, ladderState, summarizeWinBack, winBackOfferText } from "@/lib/intelligence/win-back";
import { cleanMemberName, familyOf, nameTakenInFamily, onePerPhone } from "@/lib/customers/family";
import { analyzeCustomer, type IntelContext, type IntelCustomer } from "@/lib/intelligence/engine";
import { pickForDay, pickReminders } from "@/lib/intelligence/reminders";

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

/* --------------------------- Why customers are unhappy --------------------------- */

eq(classifyComplaint("Had to wait 45 minutes even with an appointment"), ["waiting"], "waiting (en)");
eq(classifyComplaint("bahut der lagi, 1 ghanta intezaar"), ["waiting"], "waiting (hinglish)");
eq(classifyComplaint("बहुत देर लगी"), ["waiting"], "waiting (hi)");
eq(classifyComplaint("অনেক অপেক্ষা করতে হল"), ["waiting"], "waiting (bn)");
eq(classifyComplaint("Too expensive for a simple trim"), ["price", "result"], "price + result");
eq(classifyComplaint("bahut mehenga hai"), ["price"], "price (hinglish)");
eq(classifyComplaint("The barber was rude to me"), ["staff"], "staff (en)");
eq(classifyComplaint("स्टाफ का व्यवहार अच्छा नहीं था"), ["staff"], "staff (hi)");
eq(classifyComplaint("haircut was uneven on one side"), ["result"], "result (en)");
eq(classifyComplaint("towel was dirty"), ["hygiene"], "hygiene (en)");
eq(classifyComplaint("জায়গাটা নোংরা"), ["hygiene"], "hygiene (bn)");
eq(classifyComplaint("not happy"), ["other"], "no keyword -> other");
eq(classifyComplaint("It was great, rated well"), ["other"], "'rate' doesn't match 'great' / 'rated' mid-word");
eq(classifyComplaint(""), [], "empty -> nothing");
eq(classifyComplaint("thunder"), ["other"], "'der' needs a word start (not 'thunder')");

{
  const rows = [
    { rating: 2, comment: "Waited one hour", rated_at: "2026-11-20T10:00:00Z" },
    { rating: 1, comment: "had to wait so long, staff rude", rated_at: "2026-11-22T10:00:00Z" },
    { rating: 3, comment: "bahut der lagi", rated_at: "2026-11-25T10:00:00Z" },
    { rating: 2, comment: "too expensive", rated_at: "2026-11-21T10:00:00Z" },
    { rating: 2, comment: null, rated_at: "2026-11-23T10:00:00Z" },
    { rating: 5, comment: "waited but lovely", rated_at: "2026-11-24T10:00:00Z" },
  ];
  const s = summarizeReasons(rows);
  eq(s.unhappy, 5, "ratings 3 or lower");
  eq(s.withComment, 4, "of which 4 wrote why");
  eq(s.groups[0].reason, "waiting", "waiting is the top reason");
  eq(s.groups[0].count, 3, "3 waiting comments (the 5★ one is ignored)");
  eq(s.groups[0].share, 75, "3 of 4 comments");
  eq(s.groups[0].examples[0], "bahut der lagi", "latest example first");
  eq(s.headline, "Waiting time comes up most: 3 of 4 unhappy comments.", "headline");
  ok(s.groups.every((g) => g.tip.length > 20), "every group says what helps");
  eq(summarizeReasons([]).headline, null, "nothing to say with no ratings");
}
eq(reasonWords("waited long and too expensive"), "waiting time, price", "reason words for the owner alert");
ok(lowRatingAlertText("Riya", "+919830012345", 1, "had to wait an hour").includes("About: waiting time."), "low-rating alert names the reason");
ok(!lowRatingAlertText("Riya", "+919830012345", 2, "meh").includes("About:"), "no reason -> no 'About'");

/* --------------------------------- Win-back ladder -------------------------------- */

const NOW = new Date("2026-11-29T12:00:00Z");
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

{
  const lastVisit = ago(60);
  eq(ladderState([], lastVisit, NOW).nextStep, 1, "no tries yet -> step 1");
  eq(ladderState([], lastVisit, NOW).ready, true, "step 1 ready at once");
  const one = ladderState([ago(10)], lastVisit, NOW);
  eq([one.sent, one.nextStep, one.ready], [1, 2, false], "1 try 10 days ago -> step 2 not ready (needs 14)");
  eq(ladderState([ago(15)], lastVisit, NOW).ready, true, "1 try 15 days ago -> step 2 ready");
  eq(ladderState([ago(40), ago(15)], lastVisit, NOW).ready, false, "step 3 needs 21 days after step 2");
  eq(ladderState([ago(45), ago(22)], lastVisit, NOW).nextStep, 3, "step 3 next");
  eq(ladderState([ago(45), ago(22)], lastVisit, NOW).ready, true, "step 3 ready after 21 days");
  const done = ladderState([ago(55), ago(40), ago(15)], lastVisit, NOW);
  eq([done.nextStep, done.ready], [null, false], "3 tries -> stopped");
  eq(ladderState([ago(90), ago(80), ago(70)], lastVisit, NOW).nextStep, 1, "tries before the last visit don't count (new absence)");
  ok(ladderLabel(done, (iso) => iso.slice(0, 10)).startsWith("Win-back stopped after 3 tries"), "stopped label");
  ok(ladderLabel(one, (iso) => iso.slice(0, 10)).includes("1 of 3 tries sent. Next: a small offer from"), `in-progress label: ${ladderLabel(one, (i) => i.slice(0, 10))}`);
}
eq(ladderOpportunityType(1, "service_reminder"), "service_reminder", "step 1 keeps the reminder type");
eq(ladderOpportunityType(2, "due_to_return"), "win_back_offer", "step 2 type");
eq(ladderOpportunityType(3, "due_to_return"), "win_back_last", "step 3 type");
eq(winBackOfferText(2, 12, "en"), "12% off your next visit this month", "step 2 offer");
ok(winBackOfferText(3, 15, "en").includes("last reminder"), "step 3 says it's the last");
ok(winBackOfferText(3, 15, "hi").includes("आख़िरी"), "step 3 Hindi says last");
eq(winBackOfferText(2, 80, "en"), "50% off your next visit this month", "discount capped at 50%");
{
  const s = summarizeWinBack(
    [
      { customerId: "a", type: "due_to_return", sentAt: ago(40) },
      { customerId: "a", type: "win_back_offer", sentAt: ago(20) },
      { customerId: "b", type: "due_to_return", sentAt: ago(60) },
      { customerId: "b", type: "win_back_offer", sentAt: ago(45) },
      { customerId: "b", type: "win_back_last", sentAt: ago(20) },
      { customerId: "c", type: "service_reminder", sentAt: ago(5) },
      { customerId: "d", type: "feedback_request", sentAt: ago(5) },
    ],
    new Map([
      ["a", ago(3)],
      ["b", ago(90)],
      ["c", ago(40)],
    ]),
    NOW
  );
  eq(s, { inProgress: 1, cameBack: 1, stopped: 1, offersSent: 3 }, "win-back summary");
}

/* ------------------------------ Ladder inside reminder picking ------------------------------ */

const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };
function insight(id: string, phone: string, agos: number[], amount = 400, extra: Partial<IntelCustomer> = {}) {
  return analyzeCustomer({
    customer: { id, name: `Customer ${id}`, phone, gender: "male", canMessage: true, lastMessagedAt: null, ...extra },
    visits: agos.map((a) => ({ customerId: id, at: ago(a), service: "Haircut", amount, billId: null, staff: null })),
    ctx,
    learned: new Map(),
  });
}
// 34, 62, 90, 118 days ago were Mondays: due now.
const MONDAYS = [34, 62, 90, 118];
{
  const fresh = insight("fresh", "+919811111111", MONDAYS);
  const waiting = insight("waiting", "+919822222222", MONDAYS);
  const second = insight("second", "+919833333333", MONDAYS);
  const stopped = insight("stopped", "+919844444444", MONDAYS);
  const outreach = new Map([
    ["waiting", { lastQualifyingMessageAt: ago(10), hasUnansweredReply: false, reminderSentAt: [ago(10)] }],
    ["second", { lastQualifyingMessageAt: ago(16), hasUnansweredReply: false, reminderSentAt: [ago(16)] }],
    ["stopped", { lastQualifyingMessageAt: ago(8), hasUnansweredReply: false, reminderSentAt: [ago(30), ago(20), ago(8)] }],
  ]);
  const { send } = pickReminders([fresh, waiting, second, stopped], { now: NOW, timeZone: "Asia/Kolkata", outreach });
  const steps = Object.fromEntries(send.map((p) => [p.customerId, p.ladderStep]));
  eq(steps, { fresh: 1, second: 2 }, "fresh -> step 1, 16 days after a try -> step 2, too soon and stopped are left out");
  const day = pickForDay([stopped, fresh], { now: NOW, timeZone: "Asia/Kolkata", targetDate: "2026-12-01", outreach });
  ok(!day.some((p) => p.customerId === "stopped"), "slow-day offers skip customers whose ladder stopped");
}
{
  // A regular gone ~200 days (normally "lost") still gets the ladder.
  const lost = insight("lost", "+919855555555", [200, 228, 256, 284, 312]);
  ok(lost.focus?.status === "lost", `fixture is lost (got ${lost.focus?.status})`);
  const { send } = pickReminders([lost], { now: NOW, timeZone: "Asia/Kolkata" });
  eq(send.map((p) => [p.customerId, p.ladderStep]), [["lost", 1]], "lost regular gets a first try");
  const casual = insight("casual", "+919866666666", [200, 228]);
  eq(pickReminders([casual], { now: NOW, timeZone: "Asia/Kolkata" }).send.length, 0, "a 2-visit customer who's lost isn't chased");
}

/* -------------------------------- Family on one number -------------------------------- */

eq(cleanMemberName("  tia   sen "), "Tia Sen", "tidy name");
eq(cleanMemberName("McKenzie"), "McKenzie", "mixed case kept");
eq(cleanMemberName("   "), null, "empty name");
{
  const fam = familyOf({ id: "t", name: "Tia", family_of: "r" }, [
    { id: "r", name: "Riya", family_of: null },
    { id: "t", name: "Tia", family_of: "r" },
    { id: "a", name: "Arjun", family_of: "r" },
  ]);
  eq(fam.map((p) => [p.name, p.isMain]), [["Riya", true], ["Arjun", false]], "family: main first, self left out");
  ok(nameTakenInFamily("  tia ", [{ id: "t", name: "Tia" }]), "name taken (case-insensitive)");
}
eq(
  onePerPhone([{ phone: "+919800000001", gain: 1, id: "a" }, { phone: "+919800000001", gain: 5, id: "b" }, { phone: "+919800000002", gain: 2, id: "c" }], (p) => p).map((p) => p.id),
  ["b", "c"],
  "one per phone, best first"
);
{
  // Mother and daughter on one number, both due: one reminder today.
  const mum = insight("mum", "+919877777777", MONDAYS, 600);
  const daughter = insight("daughter", "+919877777777", MONDAYS, 300);
  const { send } = pickReminders([mum, daughter], { now: NOW, timeZone: "Asia/Kolkata" });
  eq(send.map((p) => p.customerId), ["mum"], "one reminder per family phone, the more valuable first");
  // A message to anyone on the number counts for the 7-day gap.
  const outreach = new Map([["mum", { lastQualifyingMessageAt: ago(2), hasUnansweredReply: false, reminderSentAt: [ago(2)] }]]);
  eq(pickReminders([mum, daughter], { now: NOW, timeZone: "Asia/Kolkata", outreach }).send.length, 0, "the 7-day gap is per phone");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
