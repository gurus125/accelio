import assert from "node:assert/strict";
import { gstinCheckChar, gstinProblem, isValidGstin, normalizeGstin, stateOfGstin, stateName } from "../src/lib/gst/gstin";
import { amountInWords, buildInvoice, defaultSac, financialYear, splitTax, SAC_BEAUTY, SAC_HAIR, type BuildInvoiceInput } from "../src/lib/gst/tax";
import { addMonths, buildGstReport, gstReportCsv, isMonthKey, monthDateKeys, type ReportInvoice } from "../src/lib/gst/report";

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`, err);
  }
}

// A well-known sample GSTIN with a correct check character.
const SAMPLE = "27AAPFU0939F1ZV";
const KOLKATA = `19AAPFU0939F1Z${gstinCheckChar("19AAPFU0939F1Z")}`;

test("GSTIN: checksum, format, state", () => {
  assert.equal(isValidGstin(SAMPLE), true);
  assert.equal(stateOfGstin(SAMPLE), "27");
  assert.equal(isValidGstin(KOLKATA), true);
  assert.equal(stateName("19"), "West Bengal");
  assert.equal(gstinProblem("27AAPFU0939F1ZX"), "checksum");
  assert.equal(gstinProblem("27AAPFU0939F1Z"), "length");
  assert.equal(gstinProblem("99AAPFU0939F1ZV"), "state");
  assert.equal(normalizeGstin(" 27aapfu0939f1zv "), SAMPLE);
  assert.equal(isValidGstin(null), false);
});

test("financial year runs April to March", () => {
  assert.equal(financialYear("2026-11-30"), "26-27");
  assert.equal(financialYear("2027-03-31"), "26-27");
  assert.equal(financialYear("2027-04-01"), "27-28");
  assert.equal(financialYear("2000-01-15"), "99-00");
});

test("splitTax: inclusive and exclusive", () => {
  assert.deepEqual(splitTax(105_000, 5, true), { taxable: 100_000, tax: 5_000 });
  assert.deepEqual(splitTax(100_000, 5, false), { taxable: 100_000, tax: 5_000 });
  assert.deepEqual(splitTax(50_000, 0, true), { taxable: 50_000, tax: 0 });
  const odd = splitTax(49_900, 18, true);
  assert.equal(odd.taxable + odd.tax, 49_900);
});

test("SAC: hair vs beauty", () => {
  assert.equal(defaultSac("Haircut"), SAC_HAIR);
  assert.equal(defaultSac("Facial"), SAC_BEAUTY);
});

const base: BuildInvoiceInput = {
  mode: "regular",
  supplier: { name: "Style Point", legalName: "Style Point Salon", gstin: KOLKATA, address: "Gariahat, Kolkata", stateCode: "19" },
  pricesIncludeTax: true,
  defaultRate: 5,
  lines: [
    { name: "Haircut", quantity: 1, netAmount: 1050 },
    { name: "Beard trim", quantity: 1, netAmount: 99 },
  ],
  customerName: "Rahul",
  date: "2026-11-30",
};

test("walk-in: CGST + SGST, totals add up to what the customer paid", () => {
  const doc = buildInvoice(base);
  assert.equal(doc.kind, "tax_invoice");
  assert.equal(doc.fy, "26-27");
  assert.equal(doc.place_of_supply, "19");
  assert.equal(doc.lines[0].taxable, 100_000);
  assert.equal(doc.lines[0].cgst, 2_500);
  assert.equal(doc.lines[0].sgst, 2_500);
  assert.equal(doc.igst_total, 0);
  assert.equal(doc.grand_total, 1149);
  for (const l of doc.lines) assert.equal(l.taxable + l.cgst + l.sgst + l.igst, l.total);
  assert.equal(Math.round((doc.taxable_total + doc.cgst_total + doc.sgst_total) * 100), Math.round(doc.grand_total * 100));
});

test("prices without GST: tax added on top", () => {
  const doc = buildInvoice({ ...base, pricesIncludeTax: false, lines: [{ name: "Haircut", quantity: 1, netAmount: 500 }] });
  assert.equal(doc.taxable_total, 500);
  assert.equal(doc.grand_total, 525);
});

test("per-service rate overrides the default", () => {
  const doc = buildInvoice({ ...base, lines: [{ name: "Shampoo bottle", quantity: 1, netAmount: 118, rate: 18, sac: "3305" }] });
  assert.equal(doc.lines[0].rate, 18);
  assert.equal(doc.lines[0].sac, "3305");
  assert.equal(doc.taxable_total, 100);
  assert.equal(doc.cgst_total + doc.sgst_total, 18);
});

test("business customer from another state: IGST", () => {
  const doc = buildInvoice({ ...base, customerGstin: SAMPLE.toLowerCase() });
  assert.equal(doc.customer_gstin, SAMPLE);
  assert.equal(doc.place_of_supply, "27");
  assert.equal(doc.cgst_total, 0);
  assert.equal(doc.sgst_total, 0);
  assert.equal(doc.igst_total, 54.71);
});

test("composition: bill of supply, no tax", () => {
  const doc = buildInvoice({ ...base, mode: "composition" });
  assert.equal(doc.kind, "bill_of_supply");
  assert.equal(doc.cgst_total + doc.sgst_total + doc.igst_total, 0);
  assert.equal(doc.grand_total, 1149);
  assert.ok(doc.lines.every((l) => l.rate === 0));
});

test("amount in words (Indian numbering)", () => {
  assert.equal(amountInWords(1050), "One thousand fifty rupees only");
  assert.equal(amountInWords(125000.5), "One lakh twenty-five thousand rupees and fifty paise only");
  assert.equal(amountInWords(0), "Zero rupees only");
});

test("month helpers", () => {
  assert.equal(isMonthKey("2026-11"), true);
  assert.equal(isMonthKey("2026-13"), false);
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.deepEqual(monthDateKeys("2026-12"), { start: "2026-12-01", end: "2027-01-01" });
});

test("monthly report: by rate, SAC, B2B, credit notes and CSV", () => {
  const a = buildInvoice(base);
  const b = buildInvoice({ ...base, customerGstin: SAMPLE, customerName: "Acme, Pvt" });
  const inv = (doc: ReturnType<typeof buildInvoice>, number: string, status: "issued" | "cancelled"): ReportInvoice => ({ ...doc, number, issued_at: "2026-11-30T10:00:00Z", status });
  const invoices = [inv(a, "INV/26-27/0001", "issued"), inv(b, "INV/26-27/0002", "cancelled")];
  const cn = { number: "CN/26-27/0001", issued_at: "2026-11-30T11:00:00Z", invoice_number: "INV/26-27/0002", reason: "Wrong bill", taxable_total: b.taxable_total, cgst_total: 0, sgst_total: 0, igst_total: b.igst_total, grand_total: b.grand_total };
  const report = buildGstReport(invoices, [cn]);
  assert.equal(report.invoices, 2);
  assert.equal(report.cancelled, 1);
  assert.equal(report.byRate.length, 1);
  assert.equal(report.byRate[0].rate, 5);
  assert.equal(report.bySac.length, 1);
  assert.equal(report.bySac[0].quantity, 4);
  assert.equal(report.b2b.length, 1);
  assert.equal(report.totals.total, 2298);
  assert.equal(report.net.total, 1149);
  assert.equal(report.net.igst, 0);
  const csv = gstReportCsv(report, "2026-11", invoices);
  assert.ok(csv.includes("GST report 2026-11"));
  assert.ok(csv.includes('"Acme, Pvt"'));
  assert.ok(csv.includes("CN/26-27/0001"));
});

test("CSV: names and reasons that look like formulas are made plain text", () => {
  const b = buildInvoice({ ...base, customerGstin: SAMPLE, customerName: "=HYPERLINK(\"http://x\",\"click\")" });
  const invoices: ReportInvoice[] = [{ ...b, number: "INV/26-27/0009", issued_at: "2026-11-30T10:00:00Z", status: "cancelled" }];
  const cn = { number: "CN/26-27/0009", issued_at: "2026-11-30T11:00:00Z", invoice_number: "INV/26-27/0009", reason: "@SUM(1+1)", taxable_total: b.taxable_total, cgst_total: 0, sgst_total: 0, igst_total: b.igst_total, grand_total: b.grand_total };
  const csv = gstReportCsv(buildGstReport(invoices, [cn]), "2026-11", invoices);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"",""click"")"`), "customer name neutralised");
  assert.ok(csv.includes("'@SUM(1+1)"), "credit note reason neutralised");
  assert.ok(!/(^|,)=HYPERLINK/m.test(csv), "no live formula left");
});

console.log(`gst-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
