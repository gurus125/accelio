/**
 * Help, how-to guides, getting started, practice bill, support link, QR. `npm test`.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { GUIDES, HELP_LANGUAGES, STEP_MS, getGuide, guideForPath, guideLengthMs, guideVtt } from "../src/lib/help/guides";
import { FAQ } from "../src/lib/help/faq";
import { gettingStartedSteps, setupProgress } from "../src/lib/help/getting-started";
import { practiceBill, practiceCard, practiceSearchResults, PRACTICE_CUSTOMER_ID } from "../src/lib/counter/practice";
import { supportWhatsAppLink, supportWhatsAppNumber } from "../src/lib/help/support";
import { qrSvg } from "../src/lib/help/qr";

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
const root = path.resolve(__dirname, process.env.TEST_BUILD_DIR ? "../.." : "..");

test("every guide: unique id, 4+ steps, all three languages, 20-40 seconds", () => {
  const ids = new Set<string>();
  for (const g of GUIDES) {
    assert.ok(!ids.has(g.id), g.id);
    ids.add(g.id);
    assert.ok(g.steps.length >= 4, g.id);
    for (const l of HELP_LANGUAGES) {
      assert.ok(g.title[l] && g.summary[l], `${g.id} ${l}`);
      for (const s of g.steps) assert.ok(s.caption[l].length > 5, `${g.id} ${l}`);
    }
    const secs = guideLengthMs(g) / 1000;
    assert.ok(secs >= 20 && secs <= 40, `${g.id} ${secs}s`);
  }
  assert.equal(getGuide("nope"), null);
});

test("each guide's 'Watch how' screen exists in the app", () => {
  for (const g of GUIDES) {
    const page = path.join(root, "src/app/(app)", g.appPath, "page.tsx");
    assert.ok(existsSync(page), `${g.id}: ${page}`);
  }
  assert.equal(guideForPath("/counter")?.id, "first-bill");
  assert.equal(guideForPath("/reports/day")?.id, "day-report");
  assert.equal(guideForPath("/nowhere"), null);
});

test("recorded video and poster files exist for every guide", () => {
  for (const g of GUIDES) {
    assert.ok(existsSync(path.join(root, "public/marketing/videos/guides", `${g.id}.mp4`)), g.id);
    assert.ok(existsSync(path.join(root, "public/marketing/posters/guides", `${g.id}.jpg`)), g.id);
  }
});

test("captions are valid WebVTT, one cue per step, in each language", () => {
  const g = getGuide("first-bill")!;
  const vtt = guideVtt(g, "bn");
  assert.ok(vtt.startsWith("WEBVTT\n\n"));
  assert.equal((vtt.match(/-->/g) ?? []).length, g.steps.length);
  assert.ok(vtt.includes("00:00:00.200 --> 00:00:04.800"));
  assert.ok(vtt.includes(g.steps[1].caption.bn));
  assert.equal(STEP_MS, 5000);
});

test("FAQ in three languages", () => {
  for (const f of FAQ) for (const l of HELP_LANGUAGES) assert.ok(f.q[l] && f.a[l]);
});

test("getting started: 6 steps, progress and next step", () => {
  const steps = gettingStartedSteps({ salonTypeSet: true, services: 10, staff: 0, bills: 0, whatsappConnected: false, remindersSent: 0 });
  assert.equal(steps.length, 6);
  assert.deepEqual(setupProgress(steps), { done: 2, total: 6, complete: false });
  assert.equal(steps.find((s) => !s.done)?.key, "staff");
  assert.equal(setupProgress(gettingStartedSteps({ salonTypeSet: true, services: 1, staff: 1, bills: 1, whatsappConnected: true, remindersSent: 1 })).complete, true);
});

test("practice bill uses a sample customer and saves nothing real", () => {
  assert.deepEqual(practiceSearchResults(""), []);
  assert.equal(practiceSearchResults("98")[0].id, PRACTICE_CUSTOMER_ID);
  const card = practiceCard([{ id: "s1", name: "Haircut", price: 200 }, { id: "s2", name: "Beard trim", price: 100 }]);
  assert.equal(card.usualServices.length, 2);
  assert.match(card.customer.name, /practice/);
  const bill = practiceBill([{ unitPrice: 200, quantity: 1 }, { unitPrice: 100, quantity: 1 }], { type: "amount", value: 50 }, "upi", 40);
  assert.equal(bill.total, 250);
  assert.equal(bill.amount_due, 210);
  assert.equal(bill.customer_id, null);
});

test("support WhatsApp link only with a valid number", () => {
  const before = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP = "";
  assert.equal(supportWhatsAppLink("hi"), null);
  process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP = "+91 98300 12345";
  assert.equal(supportWhatsAppNumber(), "919830012345");
  assert.equal(supportWhatsAppLink("Hi Accelio"), "https://wa.me/919830012345?text=Hi%20Accelio");
  process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP = before;
});

test("QR code renders as SVG", () => {
  const { svg, size } = qrSvg("https://accelio.in/help#first-bill", 4);
  assert.ok(svg.startsWith("<svg") && svg.includes("<path"));
  assert.ok(size > 80);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
