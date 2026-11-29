/**
 * "Share bill on WhatsApp" from the staff member's own phone (wa.me link):
 * free for every plan, no Meta template needed. Pure.
 */

import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";

export function billShareText(input: {
  businessName: string | null;
  customerName: string | null;
  billNumber: number;
  items: { name: string; amount: number }[];
  total: number;
}): string {
  const first = (input.customerName ?? "").trim().split(/\s+/)[0];
  const items = input.items.map((i) => `${i.name} ₹${Math.round(i.amount).toLocaleString("en-IN")}`).join(", ");
  const shop = input.businessName?.trim() || "us";
  return [
    `${first ? `Hi ${first}, thank` : "Thank"} you for visiting ${shop}!`,
    `Bill #${input.billNumber}: ${items}.`,
    `Total ₹${Math.round(input.total).toLocaleString("en-IN")}.`,
    "See you again soon 🙏",
  ].join(" ");
}

/** wa.me link to open WhatsApp with the text; null without a usable number. */
export function whatsappShareLink(phone: string | null | undefined, text: string): string | null {
  const to = phone ? normalizePhoneForWhatsApp(phone) : null;
  if (!to) return null;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
