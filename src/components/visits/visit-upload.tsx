"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { finishVisitUpload, importVisitBatch } from "@/lib/marketing-mode/actions";
import { mappingReady, readVisitRows, suggestVisitMapping, type UploadedVisit, type VisitField, type VisitMapping, type VisitRowProblem } from "@/lib/marketing-mode/visits";

const FIELDS: { key: VisitField; label: string; required?: boolean }[] = [
  { key: "phone", label: "Mobile number", required: true },
  { key: "date", label: "Bill date", required: true },
  { key: "name", label: "Customer name" },
  { key: "service", label: "Service" },
  { key: "amount", label: "Amount (₹)" },
];
const MAPPING_KEY = "accelio.visits.mapping";
const BATCH = 300;

/**
 * Daily visits from the salon's own billing software: pick the export
 * (Excel or CSV), check which column is which (remembered for next time),
 * upload. Uploading the same file again adds nothing twice.
 */
export function VisitUpload({ today }: { today: string }) {
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = React.useState<VisitMapping>({});
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [result, setResult] = React.useState<{ added: number; duplicates: number; newCustomers: number; problems: VisitRowProblem[] } | null>(null);

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    try {
      const { readWorkbook, extractSheetTable } = await import("@/lib/import/parse");
      const wb = await readWorkbook(file);
      const table = extractSheetTable(wb.workbook, wb.sheetNames[0]);
      setHeaders(table.headers);
      setRows(table.rows);
      setFileName(file.name);
      let saved: VisitMapping = {};
      try {
        saved = JSON.parse(window.localStorage.getItem(MAPPING_KEY) ?? "{}");
      } catch {
        saved = {};
      }
      // Use the remembered columns when this file has them; otherwise guess.
      const remembered = Object.fromEntries(Object.entries(saved).filter(([, h]) => typeof h === "string" && table.headers.includes(h))) as VisitMapping;
      setMapping(mappingReady(remembered) ? remembered : suggestVisitMapping(table.headers));
    } catch {
      setError("Couldn't read that file. Use the Excel or CSV export from your billing software (first sheet, one bill per row).");
    }
  }

  const preview = React.useMemo(() => (rows.length && mappingReady(mapping) ? readVisitRows(rows, mapping, today) : null), [rows, mapping, today]);

  async function upload() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      window.localStorage.setItem(MAPPING_KEY, JSON.stringify(mapping));
    } catch {
      // not remembered; fine
    }
    const total = { added: 0, duplicates: 0, newCustomers: 0 };
    const list: UploadedVisit[] = preview.visits;
    for (let i = 0; i < list.length; i += BATCH) {
      const r = await importVisitBatch(list.slice(i, i + BATCH));
      if (r.error !== undefined) {
        setError(r.error);
        setBusy(false);
        return;
      }
      total.added += r.added;
      total.duplicates += r.duplicates;
      total.newCustomers += r.newCustomers;
      setProgress(Math.min(100, Math.round(((i + BATCH) / list.length) * 100)));
    }
    await finishVisitUpload();
    setBusy(false);
    setResult({ ...total, problems: preview.problems });
  }

  if (result) {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-white p-5 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-success-600" />
        <p className="text-xl font-semibold">{result.added} visits added</p>
        <p className="text-sm text-muted-foreground">
          {result.newCustomers} new customers · {result.duplicates} already uploaded before (skipped)
          {result.problems.length ? ` · ${result.problems.length} rows couldn't be read` : ""}
        </p>
        {result.problems.length > 0 && (
          <details className="text-left text-sm">
            <summary className="min-h-11 cursor-pointer py-2 text-muted-foreground">Rows not added</summary>
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {result.problems.slice(0, 200).map((p) => (
                <li key={p.rowNumber}>
                  Row {p.rowNumber}: {p.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="text-sm">Reminders and tomorrow&apos;s morning list now use these visits.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/dashboard" className="inline-flex h-12 items-center justify-center rounded-lg bg-brand-500 px-5 font-semibold text-white">
            Done
          </Link>
          <Button size="lg" variant="secondary" onClick={() => (setResult(null), setRows([]), setHeaders([]), setFileName(null))}>
            Upload another file
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <InlineError message={error} />
      <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-white p-5 text-center hover:bg-muted/40">
        <FileSpreadsheet className="h-8 w-8 text-brand-600" />
        <span className="font-semibold">{fileName ?? "Choose today's bills file"}</span>
        <span className="text-sm text-muted-foreground">Excel or CSV from your billing software. One bill (or one service) per row.</span>
        <input type="file" accept=".csv,.xlsx,.xls" className="sr-only" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
      </label>

      {headers.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-border bg-white p-4">
          <p className="font-semibold">Which column is which?</p>
          <p className="text-xs text-muted-foreground">Checked once; remembered for next time.</p>
          {FIELDS.map((f) => (
            <label key={f.key} className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">
                {f.label}
                {f.required ? " *" : ""}
              </span>
              <select
                value={mapping[f.key] ?? ""}
                onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || undefined }))}
                className="h-11 rounded-lg border border-border bg-white px-2 sm:w-64"
              >
                <option value="">{f.required ? "Choose…" : "Not in the file"}</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      {preview && (
        <div className="rounded-2xl border border-border bg-white p-4 text-sm">
          <p>
            <strong>{preview.visits.length}</strong> visits ready
            {preview.problems.length ? `, ${preview.problems.length} row${preview.problems.length === 1 ? "" : "s"} can't be read (no mobile number or date)` : ""}.
          </p>
          {preview.visits[0] && (
            <p className="mt-1 text-muted-foreground">
              First row: {preview.visits[0].name ?? "—"} · {preview.visits[0].phone} · {preview.visits[0].date}
              {preview.visits[0].service ? ` · ${preview.visits[0].service}` : ""}
              {preview.visits[0].amount != null ? ` · ₹${preview.visits[0].amount}` : ""}
            </p>
          )}
        </div>
      )}

      {preview && preview.visits.length > 0 && (
        <Button size="lg" className="h-14 w-full text-base" onClick={upload} disabled={busy}>
          <Upload className="h-5 w-5" /> {busy ? `Uploading… ${progress}%` : `Upload ${preview.visits.length} visits`}
        </Button>
      )}
    </div>
  );
}
