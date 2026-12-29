"use client";

import * as React from "react";
import { useActionState } from "react";
import type { ActionResult } from "@/lib/admin/actions";
import { cn } from "@/lib/utils";

/**
 * A small form for one admin action: shows "Working…" while it runs and the
 * result underneath. `confirm` asks before submitting a change that
 * matters (suspend, block, pause all WhatsApp).
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  confirm,
  tone = "primary",
  className,
}: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;
  children?: React.ReactNode;
  submitLabel: string;
  confirm?: string;
  tone?: "primary" | "danger" | "plain";
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const tones = {
    primary: "bg-brand-600 text-white hover:bg-brand-700",
    danger: "bg-danger-600 text-white hover:bg-danger-600/90",
    plain: "border border-border bg-white text-foreground hover:bg-muted",
  } as const;
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={cn("space-y-2", className)}
    >
      {children}
      <button type="submit" disabled={pending} className={cn("inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-60", tones[tone])}>
        {pending ? "Working…" : submitLabel}
      </button>
      {state && <p className={cn("text-sm", state.ok ? "text-success-600" : "text-danger-600")}>{state.ok ? state.message : state.error}</p>}
    </form>
  );
}

export const inputClass = "w-full min-h-10 rounded-lg border border-border bg-white px-3 text-sm";
