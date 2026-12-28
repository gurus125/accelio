/**
 * Accelio's advice for one customer: what to do about them now, and why.
 * Uses their own analysis and, when they're in one, this week's smart offer.
 * Pure (no Supabase).
 */

import type { CustomerInsight } from "./engine";
import { SEGMENT_LABELS, shortDate as shortDay } from "./signals";
import type { OfferPlan } from "@/lib/offers/planner";

export type AdviceTone = "act" | "offer" | "wait" | "care" | "stop" | "info";

export interface CustomerAdvice {
  tone: AdviceTone;
  headline: string;
  headlineHi: string;
  lines: string[];
  /** Where to act, when there's something to do. */
  action: { label: string; href: string } | null;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function customerAdvice(c: CustomerInsight, plan: Pick<OfferPlan, "key" | "title" | "offerTextEn" | "expected" | "customerIds"> | null): CustomerAdvice {
  const lines: string[] = [];
  if (c.segment) lines.push(`${SEGMENT_LABELS[c.segment].label}: ${SEGMENT_LABELS[c.segment].hint}`);
  if (c.expectedYearValue > 0) lines.push(`Worth about ${inr(c.expectedYearValue)} to you over the next year.`);
  if (c.favouriteStaff) lines.push(`Usually sees ${c.favouriteStaff}.`);
  for (const w of c.warnings ?? []) lines.push(w.text);

  if (c.occasions === 0) {
    return { tone: "info", headline: "No visits yet", headlineHi: "अभी तक कोई विज़िट नहीं", lines: ["Bill them at the counter and Accelio starts learning their rhythm."], action: null };
  }
  const o = c.override;
  if (o && (o.kind === "do_not_remind" || o.kind === "moved_away")) {
    return {
      tone: "stop",
      headline: o.kind === "moved_away" ? "Marked as moved away: no messages" : "You asked Accelio not to remind them",
      headlineHi: "इन्हें मैसेज नहीं भेजे जाएँगे",
      lines,
      action: null,
    };
  }
  if (plan && plan.customerIds.includes(c.customer.id)) {
    return {
      tone: "offer",
      headline: `In this week's smart offer: ${plan.title}`,
      headlineHi: `इस हफ़्ते के स्मार्ट ऑफ़र में: ${plan.title}`,
      lines: [`Offer: ${plan.offerTextEn}.`, "This is the offer that earns most from them, after the discount.", ...lines],
      action: { label: "See the offer", href: `/offers#${encodeURIComponent(plan.key)}` },
    };
  }
  if (!c.customer.canMessage) {
    return {
      tone: "info",
      headline: "Can't WhatsApp them yet",
      headlineHi: "अभी WhatsApp नहीं कर सकते",
      lines: ["They haven't agreed to WhatsApp messages (or replied STOP). Ask at their next visit; the WhatsApp bill has a Yes button.", ...lines],
      action: null,
    };
  }
  const anyway = c.returnThisWeek >= 0.5 && (c.status === "early" || c.status === "due_soon" || c.status === "due");
  if (anyway) {
    return {
      tone: "wait",
      headline: `No offer needed: ${Math.round(c.returnThisWeek * 100)}% likely to come this week`,
      headlineHi: "ऑफ़र की ज़रूरत नहीं: इस हफ़्ते आने की पूरी संभावना",
      lines: ["A discount now would go to a visit that's happening anyway.", ...lines],
      action: null,
    };
  }
  if (c.segment === "gold" && ((c.warnings ?? []).length > 0 || c.status === "overdue" || c.status === "slipping")) {
    return {
      tone: "care",
      headline: "A top customer drifting: call them yourself",
      headlineHi: "सबसे अच्छे customer दूर हो रहे हैं: ख़ुद फ़ोन करें",
      lines: ["A personal call or a small thank-you keeps a top customer better than a discount.", ...lines],
      action: { label: "Call", href: `tel:${c.customer.phone}` },
    };
  }
  if (c.status === "lost") {
    return {
      tone: "stop",
      headline: "Probably lost",
      headlineHi: "शायद अब नहीं आएँगे",
      lines: ["One strong offer is the last try; after that Accelio stops messaging them (no spam).", ...lines],
      action: null,
    };
  }
  if (c.canRemindNow && c.reminderGain > 0) {
    return {
      tone: "act",
      headline: `Due now: remind them (about ${inr(c.reminderGain)} expected)`,
      headlineHi: "अभी रिमाइंडर भेजें",
      lines: [...(c.focus ? [`Due for ${c.focus.label}.`] : []), ...lines],
      action: { label: "See who's due", href: "/opportunities" },
    };
  }
  if (c.segment === "new" && c.secondVisit) {
    return {
      tone: "act",
      headline: "New customer: the second visit makes a regular",
      headlineHi: "नया customer: दूसरी विज़िट से regular बनते हैं",
      lines: [
        `Best day for a nudge: ${shortDay(c.secondVisit.nudgeOn)} (new customers here usually return after about ${c.secondVisit.typicalGap} days).`,
        ...lines,
      ],
      action: null,
    };
  }
  if (c.segment === "from_register") {
    return {
      tone: "wait",
      headline: c.nextVisit ? `From your register. ${c.nextVisit.label}` : "From your register: nothing to do now",
      headlineHi: "आपके रजिस्टर से: अगले बिल से इनका समय पता चलेगा",
      lines: ["Accelio knows only their last visit so far, so it uses the usual gap for their service. Their next bill shows their own rhythm.", ...lines],
      action: null,
    };
  }
  if (c.segment === "first_bill") {
    return {
      tone: "wait",
      headline: c.nextVisit ? `First bill on Accelio. ${c.nextVisit.label}` : "First bill on Accelio: nothing to do now",
      headlineHi: "Accelio पर पहला बिल: पुराने customer भी हो सकते हैं",
      lines: ["They may be an old customer of yours, so Accelio doesn't send them a new-customer offer. They get a normal reminder when they are due.", ...lines],
      action: null,
    };
  }
  return {
    tone: "wait",
    headline: c.nextVisit ? `On their own rhythm. ${c.nextVisit.label}` : "On their own rhythm: nothing to do now",
    headlineHi: "अपने समय पर आ रहे हैं: अभी कुछ नहीं करना",
    lines,
    action: null,
  };
}
