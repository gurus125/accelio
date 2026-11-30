"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveFeedbackSettings, type FeedbackSettingsInput } from "@/lib/feedback/actions";
import { isValidReviewUrl } from "@/lib/feedback/feedback";

/** Settings → Feedback & Google reviews. */
export function FeedbackCard({ initial }: { initial: FeedbackSettingsInput }) {
  const router = useRouter();
  const [form, setForm] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const set = <K extends keyof FeedbackSettingsInput>(k: K, v: FeedbackSettingsInput[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: v }));
  };
  const urlOk = form.reviewUrl.trim() === "" || isValidReviewUrl(form.reviewUrl);

  async function save() {
    setBusy(true);
    setError(null);
    const r = await saveFeedbackSettings(form);
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <InlineError message={error} />
      <label className="flex min-h-12 items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
        <span>
          <span className="font-medium">Ask customers how their visit was</span>
          <span className="block text-xs text-muted-foreground">
            A short WhatsApp a few hours after the bill: &ldquo;How was your visit? Reply 1 to 5.&rdquo; Only customers who agreed to WhatsApp, at most once a month.
          </span>
        </span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Your Google review link</span>
        <Input value={form.reviewUrl} onChange={(e) => set("reviewUrl", e.target.value.trim())} placeholder="https://g.page/r/..." autoCapitalize="none" className="h-12 text-base" />
        <span className={`text-xs ${urlOk ? "text-muted-foreground" : "text-danger-600"}`}>
          {urlOk
            ? "Google Business Profile → \"Ask for reviews\" → copy the link. Happy customers get it right after their rating."
            : "That doesn't look like a Google review link."}
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Ask after</span>
          <select value={form.delayHours} onChange={(e) => set("delayHours", Number(e.target.value))} className="h-12 rounded-lg border border-border bg-white px-3 text-base">
            {[1, 2, 3, 6, 24].map((h) => (
              <option key={h} value={h}>
                {h === 24 ? "Next day" : `${h} hour${h === 1 ? "" : "s"}`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Send the Google link for</span>
          <select value={form.minRating} onChange={(e) => set("minRating", Number(e.target.value))} className="h-12 rounded-lg border border-border bg-white px-3 text-base">
            <option value={5}>5 only</option>
            <option value={4}>4 and 5</option>
            <option value={3}>3, 4 and 5</option>
          </select>
        </label>
      </div>
      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        A rating of 1 or 2 never gets the Google link. You get a WhatsApp right away so you can call them. Needs the &ldquo;Feedback / review request&rdquo; template approved (WhatsApp templates, below).
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={save} disabled={busy || !urlOk}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {saved && <span role="status" className="text-sm text-success-600">Saved</span>}
        <Link href="/reports/feedback" className="text-sm font-medium text-brand-700 hover:underline">
          See feedback →
        </Link>
      </div>
    </div>
  );
}
