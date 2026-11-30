"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Phones: once the visitor scrolls past the top, a "Start free" bar stays at the bottom of the screen. */
export function StickyCta() {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => {
      const nearBottom = window.innerHeight + window.scrollY > document.body.scrollHeight - 700;
      setShow(window.scrollY > 650 && !nearBottom);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 p-3 backdrop-blur transition-transform duration-300 md:hidden ${show ? "translate-y-0" : "translate-y-full"}`}
      style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
      aria-hidden={!show}
    >
      <div className="flex gap-2">
        <Link prefetch={false} href="/signup" tabIndex={show ? 0 : -1} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white">
          Start billing free <ArrowRight className="h-4 w-4" />
        </Link>
        <Link prefetch={false} href="/check" tabIndex={show ? 0 : -1} className="flex min-h-12 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold">
          ₹ check
        </Link>
      </div>
    </div>
  );
}
