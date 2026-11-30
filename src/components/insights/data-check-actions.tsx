"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteServiceAlias, saveServiceAliases } from "@/lib/intelligence/data-actions";

/** "Merge into Haircut": maps every other spelling to the main one. */
export function MergeNamesButton({ keep, variants }: { keep: string; variants: string[] }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [message, setMessage] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await saveServiceAliases(variants.map((alias) => ({ alias, serviceName: keep })));
            setMessage(r.error ?? "Merged. Predictions update on your next visit to Insights.");
            if (!r.error) router.refresh();
          })
        }
      >
        {pending ? "Saving…" : `Treat all as “${keep}”`}
      </Button>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}

/** Pick which known service an unrecognised name means. */
export function MapUnknownService({ name, suggestion, choices }: { name: string; suggestion: string | null; choices: string[] }) {
  const router = useRouter();
  const [value, setValue] = React.useState(suggestion ?? "");
  const [pending, start] = React.useTransition();
  const [message, setMessage] = React.useState<string | null>(null);
  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <select
        aria-label={`What is ${name}?`}
        className="min-h-11 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="">It&apos;s our own service (keep as is)</option>
        {choices.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        disabled={pending || !value}
        onClick={() =>
          start(async () => {
            const r = await saveServiceAliases([{ alias: name, serviceName: value }]);
            setMessage(r.error ?? "Saved.");
            if (!r.error) router.refresh();
          })
        }
      >
        {pending ? "Saving…" : "Save"}
      </Button>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}

export function RemoveAliasButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await deleteServiceAlias(id);
          if (!r.error) router.refresh();
        })
      }
    >
      {pending ? "Removing…" : "Undo"}
    </Button>
  );
}
