"use client";

import * as React from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { extractSheetTable, fileErrorMessage, ImportError, readWorkbook, type SheetTable } from "@/lib/import/parse";
import { suggestMapping, mappedField } from "@/lib/import/mapping";
import { buildImportRows } from "@/lib/import/validate";
import { estimateLosing, type LosingEstimate } from "@/lib/proof/losing";
import { formatINR } from "@/lib/utils";
import type { AccelioField, ColumnMapping } from "@/types/import";

const FIELDS: { id: AccelioField; label: string; required?: boolean }[] = [
  { id: "lastVisit", label: "Last visit date", required: true },
  { id: "service", label: "Service" },
  { id: "totalSpent", label: "Total spent (₹)" },
  { id: "visitCount", label: "Number of visits" },
];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Milestone 6 — free "₹ you're losing" check. Everything happens in the
 * browser: the file is read locally and never uploaded. */
export function LosingCheck() {
  const [table, setTable] = React.useState<SheetTable | null>(null);
  const [mapping, setMapping] = React.useState<ColumnMapping>({});
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const parsed = await readWorkbook(file);
      const t = extractSheetTable(parsed.workbook, parsed.sheetNames[0]);
      setTable(t);
      setMapping(suggestMapping(t.headers));
    } catch (err) {
      setError(err instanceof ImportError ? fileErrorMessage(err.code) : "Couldn't read this file. Try an Excel or CSV file.");
    } finally {
      setBusy(false);
    }
  };

  const setColumn = (field: AccelioField, header: string) => {
    setMapping((cur) => {
      const next: ColumnMapping = {};
      for (const [h, f] of Object.entries(cur)) next[h] = f === field ? null : f;
      if (header) next[header] = field;
      return next;
    });
  };

  const hasDate = table ? mappedField(mapping, "lastVisit") !== null : false;
  const estimate: LosingEstimate | null = React.useMemo(() => {
    if (!table || !hasDate) return null;
    const rows = buildImportRows(table.rows, mapping).map((r) => ({
      lastVisit: r.lastVisit,
      service: r.service,
      totalSpent: r.totalSpent,
      visitCount: r.visitCount,
    }));
    return estimateLosing(rows, todayKey());
  }, [table, mapping, hasDate]);

  return (
    <div className="space-y-6">
      <InlineError message={error} />

      <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-white p-6 text-center">
        <Upload className="h-8 w-8 text-brand-600" />
        <span className="font-medium">{busy ? "Reading…" : table ? "Choose another file" : "Choose your customer list (Excel or CSV)"}</span>
        <span className="text-xs text-muted-foreground">Stays on your device — nothing is uploaded.</span>
        <input type="file" accept=".csv,.xlsx,.xls" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>

      {table && (
        <div className="space-y-3 rounded-2xl border border-border bg-white p-4 text-sm">
          <p className="font-medium">
            {table.rows.length} customers found. Check the columns:
          </p>
          {FIELDS.map((f) => (
            <label key={f.id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {f.label}
                {f.required ? " *" : ""}
              </span>
              <select
                className="h-11 rounded-lg border border-border bg-white px-2 sm:w-56"
                value={mappedField(mapping, f.id) ?? ""}
                onChange={(e) => setColumn(f.id, e.target.value)}
              >
                <option value="">{f.required ? "Choose column…" : "Not in my file"}</option>
                {table.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {!hasDate && <p className="text-warning-600">Choose the column with each customer&apos;s last visit date.</p>}
        </div>
      )}

      {estimate && (
        <div className="space-y-4 rounded-2xl bg-brand-500 p-5 text-white">
          <p className="text-sm opacity-90">You&apos;re losing about</p>
          <p className="text-4xl font-bold">{formatINR(estimate.monthlyLoss)} / month</p>
          <p className="text-sm opacity-90">
            ≈ {formatINR(estimate.yearlyLoss)} a year from {estimate.due + estimate.lapsed} regulars who stopped coming back. (Estimated.)
          </p>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-white/15 p-2">
              <dt className="opacity-90">Due now</dt>
              <dd className="text-xl font-semibold">{estimate.due}</dd>
            </div>
            <div className="rounded-xl bg-white/15 p-2">
              <dt className="opacity-90">Slipping away</dt>
              <dd className="text-xl font-semibold">{estimate.lapsed}</dd>
            </div>
            <div className="rounded-xl bg-white/15 p-2">
              <dt className="opacity-90">Coming regularly</dt>
              <dd className="text-xl font-semibold">{estimate.active}</dd>
            </div>
          </dl>
          <Link href="/signup" className={buttonVariants({ size: "lg", variant: "secondary", className: "h-12 w-full" })}>
            Win them back free with Accelio
          </Link>
          <details className="text-xs opacity-90">
            <summary className="min-h-11 cursor-pointer py-2">How we worked this out</summary>
            <p>
              Each customer&apos;s usual gap comes from their service (haircut 28 days, beard 10, facial 30, threading 18…, else 30
              days). &ldquo;Due&rdquo; = not back for 1–2 gaps; &ldquo;slipping away&rdquo; = longer, up to a year; over a year isn&apos;t counted. A visit is worth
              their average spend, else the service&apos;s usual price, else {formatINR(estimate.typicalVisitValue)}
              {estimate.usedDefaultValue ? " (a typical salon visit — add a spend column for a sharper number)" : " (your list's typical visit)"}.
              Monthly loss = each one&apos;s visit value × visits they&apos;d normally make in a month.
              {estimate.withDate < estimate.customers ? ` ${estimate.customers - estimate.withDate} customers had no usable date and weren't counted.` : ""}
            </p>
          </details>
        </div>
      )}

      {!table && (
        <p className="text-center text-xs text-muted-foreground">
          No list handy? Type 20 customers into Excel with a &ldquo;Last visit&rdquo; column — it takes 5 minutes.
        </p>
      )}
    </div>
  );
}
