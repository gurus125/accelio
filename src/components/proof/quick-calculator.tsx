"use client";

import * as React from "react";
import Link from "next/link";
import { Share2, Download } from "lucide-react";
import { quickLosing, shareText, type CalculatorInput, type CalculatorResult } from "@/lib/proof/calculator";
import { formatINR } from "@/lib/utils";

const PER_DAY = [8, 15, 25, 40, 60];
const BILLS = [150, 300, 500, 800, 1200];
const REGULARS: (number | null)[] = [100, 200, 350, 600, 1000, null];

/**
 * 30-second "₹ you're losing" calculator: three big taps, no file, no
 * signup. Shows the maths, and makes a picture to share on WhatsApp.
 */
export function QuickCalculator({ compact = false }: { compact?: boolean }) {
  const [perDay, setPerDay] = React.useState<number | null>(null);
  const [bill, setBill] = React.useState<number | null>(null);
  const [regulars, setRegulars] = React.useState<number | null | undefined>(undefined);
  const [salonType, setSalonType] = React.useState<CalculatorInput["salonType"]>(null);
  const ready = perDay != null && bill != null && regulars !== undefined;
  const result = React.useMemo(
    () => (ready ? quickLosing({ customersPerDay: perDay as number, averageBill: bill as number, regulars: regulars ?? null, salonType }) : null),
    [ready, perDay, bill, regulars, salonType]
  );

  return (
    <div className="space-y-5">
      <Question label="1. Customers on a normal day">
        {PER_DAY.map((n) => (
          <Chip key={n} on={perDay === n} onClick={() => setPerDay(n)}>
            {n === 60 ? "60+" : `about ${n}`}
          </Chip>
        ))}
      </Question>
      <Question label="2. Average bill">
        {BILLS.map((n) => (
          <Chip key={n} on={bill === n} onClick={() => setBill(n)}>
            ₹{n.toLocaleString("en-IN")}
          </Chip>
        ))}
      </Question>
      <Question label="3. Regular customers (roughly)">
        {REGULARS.map((n) => (
          <Chip key={String(n)} on={regulars === n} onClick={() => setRegulars(n)}>
            {n == null ? "Not sure" : n === 1000 ? "1,000+" : `about ${n}`}
          </Chip>
        ))}
      </Question>
      {!compact && (
        <Question label="Your shop (optional)">
          {(["salon", "parlour", "unisex"] as const).map((t) => (
            <Chip key={t} on={salonType === t} onClick={() => setSalonType(salonType === t ? null : t)}>
              {t === "salon" ? "Men's salon" : t === "parlour" ? "Beauty parlour" : "Unisex"}
            </Chip>
          ))}
        </Question>
      )}

      {result ? <Result result={result} /> : <p className="text-sm text-muted-foreground">Tap one answer in each row to see your number.</p>}
    </div>
  );
}

function Question({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-12 rounded-xl border px-4 text-sm font-medium transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-border bg-white hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}

function Result({ result }: { result: CalculatorResult }) {
  const [shareError, setShareError] = React.useState<string | null>(null);
  const url = typeof window !== "undefined" ? `${window.location.origin}/check` : "https://accelio.in/check";

  const share = async () => {
    setShareError(null);
    const text = shareText(result, url);
    try {
      const blob = await renderCard(result);
      const file = blob ? new File([blob], "accelio-losing.png", { type: "image/png" }) : null;
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (file && nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], text });
        return;
      }
    } catch {
      /* fall back to a WhatsApp link */
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const download = async () => {
    const blob = await renderCard(result);
    if (!blob) return setShareError("Couldn't make the picture on this phone.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "accelio-losing.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5" aria-live="polite">
      <p className="text-sm font-medium text-rose-700">Money walking away every month (estimated)</p>
      <p className="mt-1 text-4xl font-bold tracking-tight text-rose-700">about {formatINR(result.monthlyLoss)}</p>
      <p className="mt-1 text-sm text-rose-800">
        That&apos;s {formatINR(result.yearlyLoss)} a year. Reminders on WhatsApp could win back about <strong>{formatINR(result.recoverable)} a month</strong>.
      </p>
      <details className="mt-4 rounded-xl bg-white/70 p-3 text-sm">
        <summary className="cursor-pointer font-medium">See the maths</summary>
        <ol className="mt-2 space-y-1.5">
          {result.steps.map((s) => (
            <li key={s.label} className="flex justify-between gap-3">
              <span className="text-muted-foreground">{s.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{s.value}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">
          Plus about {result.firstTimersLostPerMonth} first-time customers a month who never come back. Careful, round numbers: your own bills in Accelio show the real figure
          after 2–3 weeks.
        </p>
      </details>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <button type="button" onClick={share} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 font-semibold text-white">
          <Share2 className="h-4 w-4" /> Share on WhatsApp
        </button>
        <button type="button" onClick={download} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 font-semibold">
          <Download className="h-4 w-4" /> Save picture
        </button>
        <Link href="/signup" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-4 font-semibold text-white">
          Start free
        </Link>
      </div>
      {shareError && <p className="mt-2 text-xs text-danger-600">{shareError}</p>}
    </div>
  );
}

/** A 1080×1080 picture of the result for WhatsApp. */
async function renderCard(r: CalculatorResult): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff1f2";
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = "#be123c";
  ctx.font = "600 44px system-ui, sans-serif";
  ctx.fillText("My salon may be losing", 80, 200);
  ctx.font = "800 132px system-ui, sans-serif";
  ctx.fillText(`₹${r.monthlyLoss.toLocaleString("en-IN")}`, 80, 360);
  ctx.font = "600 52px system-ui, sans-serif";
  ctx.fillText("every month (estimated)", 80, 440);
  ctx.fillStyle = "#1f2937";
  ctx.font = "400 40px system-ui, sans-serif";
  ctx.fillText(`${r.lostPerYear} regulars a year quietly stop coming.`, 80, 560);
  ctx.fillText(`WhatsApp reminders could win back`, 80, 620);
  ctx.font = "700 40px system-ui, sans-serif";
  ctx.fillText(`about ₹${r.recoverable.toLocaleString("en-IN")} a month.`, 80, 680);
  ctx.fillStyle = "#2f52e0";
  ctx.fillRect(80, 820, 920, 140);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 48px system-ui, sans-serif";
  ctx.fillText("Check yours free: Accelio", 120, 908);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}
