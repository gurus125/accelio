"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InlineError } from "@/components/inline-error";
import { updateScreenLanguage, updateScreenOptions } from "@/lib/i18n/actions";
import { SCREEN_LANGUAGES, SCREEN_LANGUAGE_LABELS, type ScreenLanguage } from "@/lib/i18n/ui-labels";
import { cn } from "@/lib/utils";

const EXAMPLE: Record<ScreenLanguage, string> = {
  en: "New bill",
  hi: "New bill / नया बिल",
  bn: "New bill / নতুন বিল",
};

/** Settings -> Screen language. English always; optionally Hindi or Bengali next to it. */
export function ScreenLanguageCard({
  current,
  localFirst: initialLocalFirst = false,
  staffSimpleMenu: initialSimple = true,
}: {
  current: ScreenLanguage;
  localFirst?: boolean;
  staffSimpleMenu?: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = React.useState<ScreenLanguage>(current);
  const [localFirst, setLocalFirst] = React.useState(initialLocalFirst);
  const [simple, setSimple] = React.useState(initialSimple);
  const saveOption = async (patch: { localFirst?: boolean; staffSimpleMenu?: boolean }) => {
    setBusy(true);
    setError(null);
    const r = await updateScreenOptions(patch);
    setBusy(false);
    if (r.error) {
      setError(r.error);
      if (patch.localFirst !== undefined) setLocalFirst(!patch.localFirst);
      if (patch.staffSimpleMenu !== undefined) setSimple(!patch.staffSimpleMenu);
    } else router.refresh();
  };
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const choose = async (language: ScreenLanguage) => {
    if (language === value || busy) return;
    const previous = value;
    setValue(language);
    setBusy(true);
    setError(null);
    const r = await updateScreenLanguage(language);
    setBusy(false);
    if (r.error) {
      setValue(previous);
      setError(r.error);
    } else router.refresh();
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Languages className="h-4 w-4" />
        </div>
        <div>
          <CardTitle>Screen language</CardTitle>
          <CardDescription>
            Accelio is in English. Add Hindi or Bengali next to the English for your staff. Customer WhatsApp messages have
            their own language below.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <InlineError message={error} />
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Screen language">
          {SCREEN_LANGUAGES.map((language) => (
            <button
              key={language}
              type="button"
              role="radio"
              aria-checked={value === language}
              disabled={busy}
              onClick={() => choose(language)}
              className={cn(
                "flex min-h-16 flex-col items-start justify-center rounded-xl border px-4 py-2 text-left",
                value === language ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-border hover:bg-muted/50"
              )}
            >
              <span className="text-sm font-semibold">{SCREEN_LANGUAGE_LABELS[language]}</span>
              <span className="text-xs text-muted-foreground">e.g. “{EXAMPLE[language]}”</span>
            </button>
          ))}
        </div>
        {value !== "en" && (
          <Toggle
            checked={localFirst}
            disabled={busy}
            onChange={(v) => {
              setLocalFirst(v);
              saveOption({ localFirst: v });
            }}
            title={value === "hi" ? "हिन्दी पहले, English छोटा (Hindi first)" : "বাংলা আগে, English ছোট (Bengali first)"}
            hint={value === "hi" ? "e.g. “नया बिल” with “New bill” small underneath" : "e.g. “নতুন বিল” with “New bill” small underneath"}
          />
        )}
        <Toggle
          checked={simple}
          disabled={busy}
          onChange={(v) => {
            setSimple(v);
            saveOption({ staffSimpleMenu: v });
          }}
          title="Simple menu for staff"
          hint="Staff see only Bill, Customers, Day report and Help. You (the owner) always see everything."
        />
      </CardContent>
    </Card>
  );
}

function Toggle({ checked, disabled, onChange, title, hint }: { checked: boolean; disabled: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border px-4 py-2">
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <input type="checkbox" className="h-6 w-6 shrink-0 accent-brand-600" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
