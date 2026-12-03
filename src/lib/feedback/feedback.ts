/**
 * Feedback after a visit, and Google reviews. Pure.
 *
 *  - A few hours after a bill, a customer who agreed to WhatsApp gets the
 *    review_request template ("How was your visit? Reply 1 to 5").
 *  - Not more than once in 30 days per customer, and only bills from the
 *    last day (no old visits).
 *  - Their reply: 4-5 (or the salon's threshold) → thank you + the salon's
 *    Google review link; 1-2 → the owner is told at once, no link;
 *    3 → a simple thank you.
 */

import { reasonWords } from "./reasons";

export const FEEDBACK_COOLDOWN_DAYS = 30;
/** A rating reply counts if it arrives within this many days of the request. */
export const FEEDBACK_REPLY_DAYS = 7;
export const LOW_RATING = 2;

/** Bills billed in this window get a feedback request now. */
export function feedbackBillWindow(now: Date, delayHours: number): { from: Date; to: Date } {
  const to = new Date(now.getTime() - delayHours * 3_600_000);
  return { from: new Date(to.getTime() - 24 * 3_600_000), to };
}

export function askedRecently(lastRequestedAt: string | null | undefined, now: Date, days = FEEDBACK_COOLDOWN_DAYS): boolean {
  return Boolean(lastRequestedAt && now.getTime() - new Date(lastRequestedAt).getTime() < days * 86_400_000);
}

/** Google review links: g.page, maps.app.goo.gl, google.com / search.google.com review links. */
export function isValidReviewUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:") return false;
    return /(^|\.)g\.page$|(^|\.)goo\.gl$|(^|\.)google\.[a-z.]+$/.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Reads a reply to the feedback request: "5", "4/5", "5 stars", "⭐⭐⭐⭐",
 * "5 very good service". Returns the rating and anything said after it.
 */
export function parseFeedbackReply(text: string | null | undefined): { rating: number; comment: string | null } | null {
  if (!text) return null;
  const t = text.trim();
  const stars = /^(⭐{1,5})\s*([\s\S]*)$/u.exec(t);
  if (stars) return { rating: Array.from(stars[1]).length, comment: stars[2].trim() || null };
  const m = /^([1-5])(?![0-9])\s*(?:\/\s*5|stars?)?\s*[.,!:-]?\s*([\s\S]*)$/iu.exec(t);
  if (!m) return null;
  return { rating: Number(m[1]), comment: m[2].trim().slice(0, 1000) || null };
}

export type AfterRating = "review_link" | "alert_owner" | "thanks";

export function afterRating(rating: number, minForReview: number, hasReviewUrl: boolean): AfterRating {
  if (rating <= LOW_RATING) return "alert_owner";
  if (rating >= minForReview && hasReviewUrl) return "review_link";
  return "thanks";
}

type Lang = "en" | "hi" | "hinglish" | "bn";

export function reviewLinkText(lang: Lang, businessName: string, url: string): string {
  switch (lang) {
    case "hi":
      return `धन्यवाद! 🙏 क्या आप ${businessName} के बारे में Google पर दो लाइन लिख देंगे? इससे दूसरों को हमें ढूंढने में मदद मिलती है: ${url}`;
    case "hinglish":
      return `Thank you! 🙏 Kya aap ${businessName} ke baare mein Google par do line likh denge? Isse doosron ko humein dhoondhne mein madad milti hai: ${url}`;
    case "bn":
      return `ধন্যবাদ! 🙏 ${businessName} নিয়ে Google-এ দুই লাইন লিখবেন? এতে অন্যরা আমাদের খুঁজে পান: ${url}`;
    default:
      return `Thank you! 🙏 Would you share a line about ${businessName} on Google? It helps others find us: ${url}`;
  }
}

export function thanksText(lang: Lang): string {
  switch (lang) {
    case "hi":
      return "आपके फ़ीडबैक के लिए धन्यवाद! 🙏";
    case "hinglish":
      return "Feedback ke liye thank you! 🙏";
    case "bn":
      return "আপনার মতামতের জন্য ধন্যবাদ! 🙏";
    default:
      return "Thank you for your feedback! 🙏";
  }
}

/** To the owner, in English (they read the app in English or set otherwise). */
export function lowRatingAlertText(customerName: string, phone: string, rating: number, comment: string | null): string {
  const about = reasonWords(comment);
  return `⚠️ ${customerName} rated their visit ${rating}/5${comment ? `: "${comment.slice(0, 200)}"` : ""}.${about ? ` About: ${about}.` : ""} A quick call today can save this customer: ${phone}`;
}

export interface FeedbackRowLite {
  rating: number | null;
  requested_at: string;
  review_link_sent_at: string | null;
}

export interface FeedbackSummary {
  asked: number;
  answered: number;
  responseRate: number | null;
  average: number | null;
  /** Count per rating, index 0 = 1 star. */
  distribution: [number, number, number, number, number];
  reviewLinksSent: number;
  low: number;
}

export function summarizeFeedback(rows: FeedbackRowLite[]): FeedbackSummary {
  const rated = rows.filter((r) => r.rating != null) as (FeedbackRowLite & { rating: number })[];
  const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const r of rated) distribution[r.rating - 1]++;
  const sum = rated.reduce((a, r) => a + r.rating, 0);
  return {
    asked: rows.length,
    answered: rated.length,
    responseRate: rows.length ? Math.round((rated.length / rows.length) * 100) : null,
    average: rated.length ? Math.round((sum / rated.length) * 10) / 10 : null,
    distribution,
    reviewLinksSent: rows.filter((r) => r.review_link_sent_at).length,
    low: rated.filter((r) => r.rating <= LOW_RATING).length,
  };
}
