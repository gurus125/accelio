"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Sparkles, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The bar on a computer. */
const NAV_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/features", label: "Features" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/smart-offers", label: "Smart offers" },
  { href: "/why-accelio", label: "Why Accelio" },
  { href: "/pricing", label: "Pricing" },
  { href: "/check", label: "Free ₹ check" },
];

/** The phone menu has room for more. */
const MENU_LINKS = [
  ...NAV_LINKS.slice(0, 2),
  { href: "/features/billing-counter", label: "Billing counter" },
  { href: "/features/whatsapp-reminders", label: "WhatsApp reminders" },
  { href: "/features/proof-of-money", label: "Proof of money" },
  ...NAV_LINKS.slice(2),
  { href: "/#for-your-shop", label: "For your salon" },
  { href: "/faq", label: "Questions" },
  { href: "/trust", label: "Trust and privacy" },
  { href: "/help", label: "Help" },
];

export function SiteNavbar() {
  const [open, setOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-white/90 backdrop-blur transition-shadow duration-200",
        scrolled ? "border-border shadow-sm" : "border-border/80 shadow-none"
      )}
    >
      <div className="container flex h-16 items-center justify-between">
        <Link prefetch={false} href="/" className="group flex min-h-11 items-center gap-2" onClick={() => setOpen(false)}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white transition-transform duration-200 group-hover:scale-105">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Accelio</span>
        </Link>

        <nav className="hidden items-center gap-5 text-sm font-medium text-muted-foreground lg:flex xl:gap-7">
          {NAV_LINKS.map((link) => (
            <Link prefetch={false}
              key={link.href}
              href={link.href}
              className="relative py-1 transition-colors hover:text-foreground after:absolute after:bottom-0 after:left-0 after:h-px after:w-0 after:bg-foreground after:transition-all after:duration-200 hover:after:w-full"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link prefetch={false} href="/login" className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            Log in
          </Link>
          <Link prefetch={false} href="/signup" className={buttonVariants({ size: "sm" })}>
            Start free
          </Link>
        </div>

        <div className="flex items-center gap-1 lg:hidden">
        <Link prefetch={false} href="/signup" onClick={() => setOpen(false)} className={buttonVariants({ size: "sm", className: "min-h-10" })}>
          Start free
        </Link>
        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-foreground transition-transform duration-150 active:scale-90"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        </div>
      </div>

      {open && (
        <div className="animate-fade-in-up max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-border/80 bg-white lg:hidden">
          <nav className="container flex flex-col gap-1 py-3 text-sm font-medium">
            {MENU_LINKS.map((link) => (
              <Link prefetch={false}
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-2.5 text-foreground transition-colors hover:bg-muted"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-border/80 pt-3">
              <Link prefetch={false}
                href="/login"
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Log in
              </Link>
              <Link prefetch={false}
                href="/signup"
                onClick={() => setOpen(false)}
                className={buttonVariants({ size: "default", className: "w-full" })}
              >
                Start free
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
