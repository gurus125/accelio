/**
 * Milestone 4 — wallet cashback, stamp card and the WhatsApp bill's
 * loyalty line. Pure (no Supabase import); unit-tested in
 * scripts/loyalty-tests.ts. The database (create_bill) re-checks every
 * amount; this is what the counter shows and sends.
 */

import type { TemplateLanguage } from "@/lib/templates/catalog";

export interface WalletCredit {
  remaining: number;
  expires_at: string;
}

export function walletBalance(credits: WalletCredit[], now: Date): number {
  const paise = credits
    .filter((c) => new Date(c.expires_at).getTime() > now.getTime())
    .reduce((sum, c) => sum + Math.round(Number(c.remaining) * 100), 0);
  return paise / 100;
}

/** The soonest expiry among credits that still have money on them. */
export function nextWalletExpiry(credits: WalletCredit[], now: Date): string | null {
  const live = credits
    .filter((c) => Number(c.remaining) > 0 && new Date(c.expires_at).getTime() > now.getTime())
    .map((c) => c.expires_at)
    .sort();
  return live[0] ?? null;
}

export type StampRewardType = "percent" | "amount";

export interface StampSettings {
  target: number; // 0 = stamp card off
  rewardType: StampRewardType;
  rewardValue: number;
}

export interface StampStatus {
  enabled: boolean;
  count: number;
  target: number;
  /** True when THIS visit is the Nth (reward can be applied now). */
  rewardDue: boolean;
}

/** stamp_count = visits since the last reward. With target N, the Nth
 * visit (count >= N-1 before it) gets the reward. */
export function stampStatus(count: number, settings: StampSettings): StampStatus {
  const enabled = settings.target > 0 && settings.rewardValue > 0;
  return { enabled, count, target: settings.target, rewardDue: enabled && count >= settings.target - 1 };
}

export function rewardLabel(settings: StampSettings, language: TemplateLanguage = "en"): string {
  if (settings.rewardType === "percent" && settings.rewardValue >= 100) {
    return language === "hi" ? "मुफ़्त विज़िट" : language === "bn" ? "ফ্রি ভিজিট" : "free visit";
  }
  if (settings.rewardType === "percent") return language === "hi" ? `${settings.rewardValue}% छूट` : language === "bn" ? `${settings.rewardValue}% ছাড়` : `${settings.rewardValue}% off`;
  return language === "hi" ? `₹${settings.rewardValue} छूट` : language === "bn" ? `₹${settings.rewardValue} ছাড়` : `₹${settings.rewardValue} off`;
}

/** Reward discount in rupees on what's left after the manual discount. */
export function rewardDiscountAmount(settings: StampSettings, amountAfterDiscount: number): number {
  const base = Math.max(0, Math.round(amountAfterDiscount * 100));
  const paise =
    settings.rewardType === "percent"
      ? Math.round((base * Math.min(100, Math.max(0, settings.rewardValue))) / 100)
      : Math.min(base, Math.round(Math.max(0, settings.rewardValue) * 100));
  return paise / 100;
}

function rupees(n: number): string {
  return `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

/** "Haircut ₹200, Beard trim x2 ₹200" for the WhatsApp bill. */
export function formatBillItems(items: { service_name: string; quantity: number; line_total: number }[], maxLength = 250): string {
  const text = items
    .map((i) => `${i.service_name.trim()}${i.quantity > 1 ? ` x${i.quantity}` : ""} ${rupees(Number(i.line_total))}`)
    .join(", ");
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

export interface LoyaltyLineInput {
  language: TemplateLanguage;
  stamps: (StampStatus & { label: string; usedNow: boolean }) | null;
  wallet: { balance: number; earnedNow: number; usedNow: number; expiresOn: string | null } | null;
}

/** The {{6}} line on the WhatsApp bill. Never empty (WhatsApp rejects blank
 * template values) — falls back to a thank-you. */
export function buildLoyaltyLine(input: LoyaltyLineInput): string {
  const { language: lang, stamps, wallet } = input;
  const parts: string[] = [];

  if (stamps?.enabled) {
    if (stamps.usedNow) {
      parts.push(lang === "hi" ? `आपका ${stamps.label} इस बिल में लगा दिया गया है।` : lang === "bn" ? `আপনার ${stamps.label} এই বিলে দেওয়া হয়েছে।` : lang === "hinglish" ? `Aapka ${stamps.label} is bill mein lag gaya hai.` : `Your ${stamps.label} was applied to this bill.`);
    } else {
      const left = Math.max(0, stamps.target - stamps.count);
      parts.push(
        lang === "hi"
          ? `स्टैम्प: ${stamps.count}/${stamps.target}${left === 0 ? `, अगली विज़िट पर ${stamps.label}!` : `, ${left} और विज़िट पर ${stamps.label}।`}`
          : lang === "bn"
            ? `স্ট্যাম্প: ${stamps.count}/${stamps.target}${left === 0 ? `, পরের ভিজিটে ${stamps.label}!` : `, আর ${left}টি ভিজিটে ${stamps.label}।`}`
          : lang === "hinglish"
            ? `Stamps: ${stamps.count}/${stamps.target}${left === 0 ? `, agle visit par ${stamps.label}!` : `, ${left} aur visit par ${stamps.label}.`}`
            : `Stamps: ${stamps.count} of ${stamps.target}${left === 0 ? ` — your next visit gets ${stamps.label}!` : ` — ${left} more for ${stamps.label}.`}`
      );
    }
  }

  if (wallet && (wallet.balance > 0 || wallet.earnedNow > 0)) {
    const used = wallet.usedNow > 0 ? (lang === "en" ? `${rupees(wallet.usedNow)} used. ` : lang === "hi" ? `${rupees(wallet.usedNow)} इस्तेमाल हुए। ` : lang === "bn" ? `${rupees(wallet.usedNow)} ব্যবহার হয়েছে। ` : `${rupees(wallet.usedNow)} use hue. `) : "";
    const until = wallet.expiresOn ? (lang === "en" ? `, use by ${wallet.expiresOn}` : lang === "hi" ? `, ${wallet.expiresOn} तक` : lang === "bn" ? `, ${wallet.expiresOn} পর্যন্ত` : `, ${wallet.expiresOn} tak`) : "";
    parts.push(
      lang === "hi"
        ? `${used}वॉलेट: ${rupees(wallet.balance)} कैशबैक${until}।`
        : lang === "bn"
          ? `${used}ওয়ালেট: ${rupees(wallet.balance)} ক্যাশব্যাক${until}।`
        : lang === "hinglish"
          ? `${used}Wallet: ${rupees(wallet.balance)} cashback${until}.`
          : `${used}Wallet: ${rupees(wallet.balance)} cashback${until}.`
    );
  }

  if (parts.length === 0) {
    return lang === "hi" ? "हमें चुनने के लिए धन्यवाद!" : lang === "bn" ? "আমাদের বেছে নেওয়ার জন্য ধন্যবাদ!" : lang === "hinglish" ? "Humein chunne ke liye shukriya!" : "Thank you for choosing us!";
  }
  return parts.join(" ");
}

/** Quick-reply payloads on the WhatsApp bill. */
export function parseConsentButton(payload: string | null | undefined): "yes" | "no" | null {
  if (payload === "CONSENT_YES") return "yes";
  if (payload === "CONSENT_NO") return "no";
  return null;
}

/** How many days before expiry the cashback reminder goes out. */
export const WALLET_REMINDER_DAYS_BEFORE = 3;

export interface ExpiringCredit {
  id: string;
  business_id: string;
  customer_id: string;
  remaining: number;
  expires_at: string;
}

/** One reminder per customer: their total expiring cashback and the
 * soonest expiry date among the credits it covers. */
export function groupExpiringCredits(credits: ExpiringCredit[]): {
  businessId: string;
  customerId: string;
  amount: number;
  expiresAt: string;
  creditIds: string[];
}[] {
  const map = new Map<string, { businessId: string; customerId: string; paise: number; expiresAt: string; creditIds: string[] }>();
  for (const c of credits) {
    const cur = map.get(c.customer_id);
    const paise = Math.round(Number(c.remaining) * 100);
    if (!cur) {
      map.set(c.customer_id, { businessId: c.business_id, customerId: c.customer_id, paise, expiresAt: c.expires_at, creditIds: [c.id] });
    } else {
      cur.paise += paise;
      cur.creditIds.push(c.id);
      if (c.expires_at < cur.expiresAt) cur.expiresAt = c.expires_at;
    }
  }
  return Array.from(map.values())
    .filter((g) => g.paise > 0)
    .map(({ paise, ...g }) => ({ ...g, amount: paise / 100 }));
}
