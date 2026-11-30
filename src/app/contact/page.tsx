import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SITE } from "@/lib/site-config";

export const metadata = { title: "Contact — Accelio", description: "Talk to the Accelio team in Kolkata." };

function waLink(number: string): string {
  const digits = number.replace(/\D/g, "");
  const text = encodeURIComponent("Hi Accelio, I'd like to know more for my salon.");
  return `https://wa.me/${digits}?text=${text}`;
}

/** Contact details come from src/lib/site-config.ts; only filled-in ones are shown. */
export default function ContactPage() {
  const methods = [
    SITE.whatsapp && { icon: MessageCircle, label: "WhatsApp", value: SITE.whatsapp, href: waLink(SITE.whatsapp), note: "Fastest. Message us any time." },
    SITE.contactPhone && { icon: Phone, label: "Call", value: SITE.contactPhone, href: `tel:${SITE.contactPhone.replace(/\s/g, "")}`, note: "Mon–Sat, 10 am – 8 pm" },
    SITE.contactEmail && { icon: Mail, label: "Email", value: SITE.contactEmail, href: `mailto:${SITE.contactEmail}`, note: "We reply within a day" },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href: string; note: string }[];

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteNavbar />
      <main className="container max-w-3xl flex-1 py-14 sm:py-20">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Talk to us</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Questions about Accelio for your salon or parlour, help with setup, or WhatsApp? We&apos;re in {SITE.city}.
        </p>

        {methods.length > 0 ? (
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {methods.map((m) => (
              <a key={m.label} href={m.href} target={m.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="flex min-h-20 items-center gap-4 rounded-2xl border border-border p-4 shadow-card hover:bg-muted/40">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <m.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm text-muted-foreground">{m.label}</span>
                  <span className="block font-semibold">{m.value}</span>
                  <span className="block text-xs text-muted-foreground">{m.note}</span>
                </span>
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-border bg-muted/40 p-5 text-muted-foreground">
            Our contact details will be here soon. Meanwhile you can{" "}
            <Link prefetch={false} href="/signup" className="font-medium text-brand-700 underline">
              start free
            </Link>{" "}
            or{" "}
            <Link prefetch={false} href="/check" className="font-medium text-brand-700 underline">
              check what your customer list is losing
            </Link>
            .
          </p>
        )}

        {SITE.address && (
          <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            {SITE.companyName ? `${SITE.companyName}, ` : ""}
            {SITE.address}
          </p>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
