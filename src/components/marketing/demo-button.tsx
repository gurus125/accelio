import { CalendarCheck } from "lucide-react";
import { supportWhatsAppLink } from "@/lib/help/support";
import { cn } from "@/lib/utils";

/**
 * "Get a free demo": opens WhatsApp with a message ready (or the Contact
 * page if no WhatsApp number is set in site-config).
 */
export function DemoButton({ className, label = "Get a free demo", variant = "outline" }: { className?: string; label?: string; variant?: "outline" | "light" | "plain" }) {
  const wa = supportWhatsAppLink("Hi Accelio, I'd like a free demo for my salon.");
  const styles =
    variant === "light"
      ? "border border-white/30 bg-white/10 text-white hover:bg-white/20"
      : variant === "plain"
        ? "text-brand-700 hover:underline"
        : "border border-border bg-white text-foreground hover:bg-muted";
  return (
    <a
      href={wa ?? "/contact"}
      target={wa ? "_blank" : undefined}
      rel={wa ? "noopener noreferrer" : undefined}
      className={cn("inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold transition-colors", styles, className)}
    >
      <CalendarCheck className="h-5 w-5" />
      {label}
    </a>
  );
}
