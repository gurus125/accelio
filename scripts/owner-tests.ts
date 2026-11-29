/**
 * Milestone 5 — owner digest / summary timing, due customers, replies.
 * Run with `npm test`.
 */
import { formatAmount, ownerFirstName, ownerSlotAt, parseOwnerReply, pickDueCustomers, sumEstimated, type DueCandidate } from "@/lib/owner/digest";
import type { Opportunity } from "@/lib/opportunities/types";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

const IST = "Asia/Kolkata";
eq(ownerSlotAt(new Date("2026-11-29T03:29:00Z"), IST), null, "8:59 IST: nothing");
eq(ownerSlotAt(new Date("2026-11-29T03:30:00Z"), IST), "morning_digest", "9:00 IST: morning digest");
eq(ownerSlotAt(new Date("2026-11-29T05:29:00Z"), IST), "morning_digest", "10:59 IST: still morning");
eq(ownerSlotAt(new Date("2026-11-29T05:30:00Z"), IST), null, "11:00 IST: window closed");
eq(ownerSlotAt(new Date("2026-11-29T14:30:00Z"), IST), "evening_summary", "20:00 IST: evening summary");
eq(ownerSlotAt(new Date("2026-11-29T16:30:00Z"), IST), null, "22:00 IST: closed");
eq(ownerSlotAt(new Date("2026-11-29T05:00:00Z"), "Asia/Dubai"), "morning_digest", "uses the business's own zone (9am Dubai)");

const NOW = new Date("2026-11-29T04:00:00Z");
const opp = (type: Opportunity["type"]) => ({ type, customerPhone: "+919876543210", customerCanMessage: true }) as Opportunity;
const ok = { whatsapp_consent: true, opted_out_at: null };
const candidates: DueCandidate[] = [
  { opportunity: opp("due_to_return"), customer: { id: "a", ...ok }, averageSpend: 410, servicePrice: 300 },
  { opportunity: opp("service_reminder"), customer: { id: "b", ...ok }, averageSpend: 512.4, servicePrice: null },
  { opportunity: opp("inactive"), customer: { id: "c", ...ok }, averageSpend: 900, servicePrice: null },
  { opportunity: opp("due_to_return"), customer: { id: "d", whatsapp_consent: false, opted_out_at: null }, averageSpend: 300, servicePrice: null },
  { opportunity: opp("due_to_return"), customer: { id: "e", whatsapp_consent: true, opted_out_at: "2026-11-01T00:00:00Z" }, averageSpend: 300, servicePrice: null },
  {
    opportunity: opp("due_to_return"),
    customer: { id: "f", ...ok },
    outreach: { lastQualifyingMessageAt: new Date(NOW.getTime() - 2 * 86_400_000).toISOString(), hasUnansweredReply: false } as never,
    averageSpend: 300,
    servicePrice: null,
  },
];
const due = pickDueCustomers(candidates, NOW);
eq(due.map((d) => [d.customerId, d.estimatedValue, d.opportunityType]), [["a", 300, "due_to_return"], ["b", 512, "service_reminder"]], "due = reminder types, consented, not opted out, not contacted in the cooldown");
eq(sumEstimated(due), 812, "estimated ₹ total");
eq(formatAmount(482300), "4,82,300", "Indian number grouping");

eq(parseOwnerReply("DIGEST_SEND", null), "send", "button: send");
eq(parseOwnerReply("DIGEST_SKIP", "anything"), "skip", "button: skip");
for (const t of ["SEND", "haan", "Bhejo!", "भेजो", "Yes."]) eq(parseOwnerReply(null, t), "send", `"${t}" = send`);
for (const t of ["no", "Aaj nahi", "नहीं"]) eq(parseOwnerReply(null, t), "skip", `"${t}" = skip`);
eq(parseOwnerReply(null, "how many customers came yesterday?"), null, "ordinary message ignored");
eq([ownerFirstName("Ravi Kumar", "en"), ownerFirstName(null, "hi")], ["Ravi", "जी"], "owner first name");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
