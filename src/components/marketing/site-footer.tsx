import Link from "next/link";
import { Sparkles } from "lucide-react";

const FOOTER_COLUMNS = [
  {
    heading: "Product",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/features", label: "All features" },
      { href: "/features/billing-counter", label: "Billing counter" },
      { href: "/features/whatsapp-reminders", label: "WhatsApp reminders" },
      { href: "/features/proof-of-money", label: "Proof of money" },
      { href: "/intelligence", label: "Accelio's mind" },
      { href: "/smart-offers", label: "Smart offers" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    heading: "Learn",
    links: [
      { href: "/why-accelio", label: "Why Accelio" },
      { href: "/faq", label: "Questions and answers" },
      { href: "/trust", label: "Trust and privacy" },
      { href: "/check", label: "Free ₹ loss check" },
      { href: "/help", label: "Help & how-to videos" },
    ],
  },
  {
    heading: "For your shop",
    links: [
      { href: "/for/mens-salon", label: "Men's salons" },
      { href: "/for/unisex-salon", label: "Unisex salons" },
      { href: "/for/beauty-parlour", label: "Beauty parlours" },
    ],
  },
  {
    heading: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="py-12">
      <div className="container">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <span className="font-semibold text-foreground">Accelio</span>
            </div>
            <p className="mt-3 max-w-[16rem] text-sm text-muted-foreground">
              The free billing counter for salons and beauty parlours that brings customers back on WhatsApp.
            </p>
          </div>
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.heading}>
              <p className="text-sm font-semibold text-foreground">{column.heading}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link prefetch={false} href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border/80 pt-6 text-sm text-muted-foreground sm:flex-row">
          <p>© 2026 Accelio. Made in Kolkata.</p>
          <Link prefetch={false} href="/login" className="inline-flex min-h-11 items-center transition-colors hover:text-foreground">
            Log in
          </Link>
        </div>
      </div>
    </footer>
  );
}
