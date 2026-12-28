"use client";

import * as React from "react";
import { Calculator } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";
import { simulate, type SimBase } from "@/lib/intelligence/levers";

function Slider({ label, hint, value, min, max, step, onChange, format }: { label: string; hint: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  const id = React.useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="text-sm font-semibold text-brand-700">{format(value)}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 h-11 w-full accent-brand-600" />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

/** What-if: move a lever, see the month and the year, from this salon's own numbers. */
export function WhatIfCard({ base }: { base: SimBase }) {
  const [ret, setRet] = React.useState(10);
  const [bill, setBill] = React.useState(20);
  const [fresh, setFresh] = React.useState(5);
  const r = simulate(base, { extraReturningVisits: ret, billChange: bill, extraNewCustomers: fresh });
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Calculator className="h-4 w-4 text-brand-600" /> What if…
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Your usual month now: {formatINR(base.monthlySales)} from {base.monthlyVisits} visits at {formatINR(base.averageBill)} each
          {base.monthlyNew != null ? `, ${base.monthlyNew} new customers` : ""}.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Slider label="More regulars coming back" hint="Extra returning visits a month (reminders, win-back offers)" value={ret} min={0} max={60} step={1} onChange={setRet} format={(v) => `+${v} visits`} />
        <Slider label="Average bill" hint="Add-ons and combos; or a price change" value={bill} min={-50} max={150} step={10} onChange={setBill} format={(v) => `${v >= 0 ? "+" : "−"}₹${Math.abs(v)}`} />
        <Slider label="More new customers" hint="Extra first-timers a month (Google reviews, QR join, referrals)" value={fresh} min={0} max={30} step={1} onChange={setFresh} format={(v) => `+${v} a month`} />
        <div className="rounded-xl bg-success-50/70 p-3" aria-live="polite">
          <p className="text-sm">
            A month like that: <strong>{formatINR(r.monthlySales)}</strong>{" "}
            <span className={r.monthlyGain >= 0 ? "font-semibold text-success-600" : "font-semibold text-danger-600"}>
              ({r.monthlyGain >= 0 ? "+" : "−"}
              {formatINR(Math.abs(r.monthlyGain))})
            </span>
          </p>
          <p className="text-sm">
            Over a year: <strong>{r.yearlyGain >= 0 ? "+" : "−"}{formatINR(Math.abs(r.yearlyGain))}</strong>
          </p>
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {r.parts.map((p) => (
              <li key={p.label}>
                {p.label}: {p.monthly >= 0 ? "+" : "−"}
                {formatINR(Math.abs(p.monthly))} a month
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">
          Uses your last 90 days. New customers become regulars at your current rate ({Math.round(base.firstReturnRate * 100)}%), each worth about{" "}
          {formatINR(base.regularYearValue)} a year; only the first month of that is counted here.
        </p>
      </CardContent>
    </Card>
  );
}
