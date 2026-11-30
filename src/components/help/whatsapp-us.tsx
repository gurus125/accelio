import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { supportWhatsAppLink } from "@/lib/help/support";

/** Floating "Stuck? WhatsApp us" on every app screen (above the phone menu bar). */
export function WhatsAppUs() {
  const href = supportWhatsAppLink("Hi Accelio, I need help with: ");
  const className =
    "fixed bottom-20 right-3 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white shadow-lg md:bottom-5 md:right-5 print:hidden";
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label="Stuck? WhatsApp us" data-tour="whatsapp-us">
      <MessageCircle className="h-5 w-5" /> <span className="hidden sm:inline">Stuck?</span> WhatsApp us
    </a>
  ) : (
    <Link href="/help" className={className} aria-label="Help" data-tour="whatsapp-us">
      <MessageCircle className="h-5 w-5" /> Help
    </Link>
  );
}
