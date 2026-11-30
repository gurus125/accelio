import assert from "node:assert/strict";
import { afterRating, askedRecently, feedbackBillWindow, isValidReviewUrl, lowRatingAlertText, parseFeedbackReply, reviewLinkText, summarizeFeedback, thanksText } from "../src/lib/feedback/feedback";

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

test("replies that count as a rating, with a comment", () => {
  assert.deepEqual(parseFeedbackReply("5"), { rating: 5, comment: null });
  assert.deepEqual(parseFeedbackReply(" 4/5 "), { rating: 4, comment: null });
  assert.deepEqual(parseFeedbackReply("3 stars"), { rating: 3, comment: null });
  assert.deepEqual(parseFeedbackReply("⭐⭐⭐⭐"), { rating: 4, comment: null });
  assert.deepEqual(parseFeedbackReply("5 very good haircut"), { rating: 5, comment: "very good haircut" });
  assert.deepEqual(parseFeedbackReply("2. waited 40 minutes"), { rating: 2, comment: "waited 40 minutes" });
  assert.equal(parseFeedbackReply("10"), null);
  assert.equal(parseFeedbackReply("hello"), null);
  assert.equal(parseFeedbackReply("6"), null);
  assert.equal(parseFeedbackReply(""), null);
});

test("what happens after a rating", () => {
  assert.equal(afterRating(5, 4, true), "review_link");
  assert.equal(afterRating(4, 4, true), "review_link");
  assert.equal(afterRating(4, 5, true), "thanks");
  assert.equal(afterRating(5, 4, false), "thanks", "no link set");
  assert.equal(afterRating(3, 4, true), "thanks");
  assert.equal(afterRating(2, 3, true), "alert_owner");
  assert.equal(afterRating(1, 4, true), "alert_owner");
});

test("Google review links only", () => {
  assert.equal(isValidReviewUrl("https://g.page/r/CabcXYZ/review"), true);
  assert.equal(isValidReviewUrl("https://maps.app.goo.gl/abc123"), true);
  assert.equal(isValidReviewUrl("https://search.google.com/local/writereview?placeid=abc"), true);
  assert.equal(isValidReviewUrl("https://www.google.co.in/maps/place/x"), true);
  assert.equal(isValidReviewUrl("http://g.page/r/abc"), false);
  assert.equal(isValidReviewUrl("https://evil.example.com/g.page"), false);
  assert.equal(isValidReviewUrl("not a url"), false);
});

test("timing: one-day window of bills, once a month per customer", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const w = feedbackBillWindow(now, 3);
  assert.equal(w.to.toISOString(), "2026-11-30T09:00:00.000Z");
  assert.equal(w.from.toISOString(), "2026-11-29T09:00:00.000Z");
  assert.equal(askedRecently("2026-11-10T12:00:00Z", now), true);
  assert.equal(askedRecently("2026-10-20T12:00:00Z", now), false);
  assert.equal(askedRecently(null, now), false);
});

test("messages", () => {
  assert.ok(reviewLinkText("en", "Style Point", "https://g.page/x").includes("https://g.page/x"));
  assert.ok(reviewLinkText("bn", "Style Point", "https://g.page/x").includes("Google"));
  assert.ok(thanksText("hi").length > 0);
  assert.match(lowRatingAlertText("Rahul", "+919830012345", 2, "waited long"), /Rahul rated their visit 2\/5: "waited long".*\+919830012345/);
});

test("summary", () => {
  const s = summarizeFeedback([
    { rating: 5, requested_at: "x", review_link_sent_at: "y" },
    { rating: 4, requested_at: "x", review_link_sent_at: null },
    { rating: 1, requested_at: "x", review_link_sent_at: null },
    { rating: null, requested_at: "x", review_link_sent_at: null },
  ]);
  assert.equal(s.asked, 4);
  assert.equal(s.answered, 3);
  assert.equal(s.responseRate, 75);
  assert.equal(s.average, 3.3);
  assert.deepEqual(s.distribution, [1, 0, 0, 1, 1]);
  assert.equal(s.reviewLinksSent, 1);
  assert.equal(s.low, 1);
  assert.equal(summarizeFeedback([]).average, null);
});

console.log(`feedback-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
