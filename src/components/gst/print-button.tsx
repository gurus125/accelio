"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-12 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white"
    >
      <Printer className="h-5 w-5" /> {label}
    </button>
  );
}
