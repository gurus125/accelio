/**
 * Support WhatsApp number: SITE.whatsapp (src/lib/site-config.ts), or the
 * NEXT_PUBLIC_SUPPORT_WHATSAPP environment variable. Pure.
 */
import { SITE } from "@/lib/site-config";

export function supportWhatsAppNumber(): string | null {
  const raw = SITE.whatsapp || process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return null;
}

/** wa.me link with a pre-filled message, or null when no number is set. */
export function supportWhatsAppLink(message: string): string | null {
  const n = supportWhatsAppNumber();
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(message)}` : null;
}
