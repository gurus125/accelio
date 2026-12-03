/**
 * Why customers are unhappy: groups low-rating comments into a few reasons
 * a salon owner can act on, by keywords in English, Hinglish, Hindi and
 * Bengali. No AI: the same comment always lands in the same group, and the
 * owner can read every comment behind a number. Pure.
 */

export type ComplaintReason = "waiting" | "price" | "staff" | "result" | "hygiene" | "other";

export const REASON_LABELS: Record<ComplaintReason, string> = {
  waiting: "Waiting time",
  price: "Price",
  staff: "Staff behaviour",
  result: "Result (cut, colour, finish)",
  hygiene: "Cleanliness",
  other: "Something else",
};

/** What to do about each reason, in one line. */
export const REASON_TIPS: Record<ComplaintReason, string> = {
  waiting: "Check the busy hours on Insights and keep an extra person in then, or tell customers the wait when they arrive.",
  price: "Explain prices before the service and show the price list at the counter; a small loyalty reward can soften it.",
  staff: "Talk to the staff named in the comments. A quick call to the customer often wins them back.",
  result: "Ask the customer to come back for a free touch-up, and note what went wrong on their card.",
  hygiene: "Fresh towel for every customer, clean tools and a swept floor between customers.",
  other: "Read the comments below; a call to the customer usually tells you more.",
};

// Latin keywords match at the start of a word ("wait" matches "waited",
// but "rate" doesn't match "great"). Devanagari and Bengali match anywhere.
const KEYWORDS: Record<Exclude<ComplaintReason, "other">, string[]> = {
  waiting: [
    "wait", "late", "delay", "queue", "slow", "long time", "took long", "took too long", "hour", "appointment",
    "der ", "der.", "der,", "deri", "intezar", "intezaar", "intzar", "lambi line", "line mein",
    "इंतज़ार", "इंतजार", "देर", "देरी", "लाइन", "लंबी",
    "অপেক্ষা", "দেরি", "দেরী", "লাইন", "সময় লাগ",
  ],
  price: [
    "price", "expensive", "costly", "overcharg", "charged more", "too much money", "rate ", "rate,", "rate.", "rates", "bill was", "bill too", "money",
    "mehenga", "mehnga", "mahanga", "mahenga", "zyada paise", "jyada paise", "zyada paisa", "jyada paisa", "paise zyada", "paisa zyada",
    "महंगा", "महँगा", "ज़्यादा पैसे", "ज्यादा पैसे", "कीमत", "दाम", "पैसे",
    "দাম", "দামি", "বেশি টাকা", "খরচ", "টাকা",
  ],
  staff: [
    "rude", "behaviour", "behavior", "attitude", "staff", "barber", "stylist", "unfriendly", "ignored", "impolite", "not polite", "misbehav", "shout",
    "badtameez", "battameez", "badtamiz", "bartav", "bura bol", "dhyan nahi",
    "बदतमीज़", "बदतमीज", "व्यवहार", "बर्ताव", "स्टाफ",
    "ব্যবহার", "অভদ্র", "স্টাফ", "খারাপ ব্যবহার",
  ],
  result: [
    "haircut", "hair cut", "cut ", "cut.", "cut,", "cutting", "uneven", "colour", "color", "style", "shape", "finish", "result", "shave", "beard",
    "patchy", "damage", "hair fall", "not what i asked", "wrong", "burn", "threading", "waxing", "facial", "trim",
    "galat", "baal kharab", "kaat", "kata",
    "कटिंग", "बाल", "रंग", "ग़लत", "गलत", "दाढ़ी", "थ्रेडिंग", "फेशियल",
    "চুল", "কাটা", "রং", "ভুল", "দাড়ি", "ফেসিয়াল",
  ],
  hygiene: [
    "dirty", "unclean", "hygien", "clean", "towel", "smell", "dust", "rash", "allerg", "infection", "unhygien",
    "ganda", "gandagi", "safai", "saaf nahi",
    "गंदा", "गंदगी", "सफ़ाई", "सफाई", "तौलिया",
    "নোংরা", "পরিষ্কার", "পরিচ্ছন্ন", "তোয়ালে",
  ],
};

const LATIN = /^[a-z]/;

function hasKeyword(text: string, kw: string): boolean {
  if (!LATIN.test(kw)) return text.includes(kw);
  let from = 0;
  for (;;) {
    const i = text.indexOf(kw, from);
    if (i < 0) return false;
    if (i === 0 || !/[a-z0-9]/.test(text[i - 1])) return true;
    from = i + 1;
  }
}

/** The reasons a comment mentions (several are possible); ["other"] when none match. */
export function classifyComplaint(comment: string | null | undefined): ComplaintReason[] {
  const text = ` ${(comment ?? "").toLowerCase().replace(/\s+/g, " ").trim()} `;
  if (!text.trim()) return [];
  const found = (Object.keys(KEYWORDS) as (keyof typeof KEYWORDS)[]).filter((r) => KEYWORDS[r].some((kw) => hasKeyword(text, kw)));
  return found.length ? found : ["other"];
}

export interface RatedFeedback {
  rating: number | null;
  comment: string | null;
  rated_at: string | null;
}

export interface ReasonGroup {
  reason: ComplaintReason;
  label: string;
  tip: string;
  count: number;
  /** 0–100 share of unhappy comments that mention it. */
  share: number;
  /** Up to 3 of the latest comments. */
  examples: string[];
}

export interface ReasonSummary {
  /** Ratings at or below the cut-off. */
  unhappy: number;
  /** Of those, how many wrote a comment. */
  withComment: number;
  groups: ReasonGroup[];
  /** One plain sentence for the top of the card, or null with too little to say. */
  headline: string | null;
}

/** Groups comments on ratings of `maxRating` or lower (default 3 of 5). */
export function summarizeReasons(rows: RatedFeedback[], maxRating = 3): ReasonSummary {
  const unhappy = rows
    .filter((r) => r.rating != null && r.rating <= maxRating)
    .sort((a, b) => ((a.rated_at ?? "") < (b.rated_at ?? "") ? 1 : -1));
  const commented = unhappy.filter((r) => (r.comment ?? "").trim().length > 0);
  const byReason = new Map<ComplaintReason, string[]>();
  for (const r of commented) {
    for (const reason of classifyComplaint(r.comment)) {
      const list = byReason.get(reason) ?? [];
      list.push((r.comment ?? "").trim());
      byReason.set(reason, list);
    }
  }
  const groups: ReasonGroup[] = Array.from(byReason.entries())
    .map(([reason, comments]) => ({
      reason,
      label: REASON_LABELS[reason],
      tip: REASON_TIPS[reason],
      count: comments.length,
      share: commented.length ? Math.round((comments.length / commented.length) * 100) : 0,
      examples: comments.slice(0, 3).map((c) => (c.length > 160 ? `${c.slice(0, 157)}…` : c)),
    }))
    .sort((a, b) => (a.reason === "other" ? 1 : b.reason === "other" ? -1 : b.count - a.count));

  const top = groups.find((g) => g.reason !== "other");
  const headline =
    top && top.count >= 2
      ? `${top.label} comes up most: ${top.count} of ${commented.length} unhappy comments.`
      : commented.length > 0 && !top
        ? "No clear pattern yet. Read the comments below."
        : null;
  return { unhappy: unhappy.length, withComment: commented.length, groups, headline };
}

/** "waiting time" / "price, staff behaviour" for the owner's low-rating alert. */
export function reasonWords(comment: string | null | undefined): string | null {
  const reasons = classifyComplaint(comment).filter((r) => r !== "other");
  if (!reasons.length) return null;
  return reasons.map((r) => REASON_LABELS[r].replace(/ \(.*\)$/, "").toLowerCase()).join(", ");
}
