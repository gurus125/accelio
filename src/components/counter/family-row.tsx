"use client";

import * as React from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { T } from "@/components/i18n/screen-language";
import { addFamilyMember } from "@/lib/customers/family-actions";
import { cn } from "@/lib/utils";

type Gender = "female" | "male" | "other";

/**
 * Counter: others on the same number (tap to bill them instead) and
 * "+ Family member" to add someone who shares this phone.
 */
export function FamilyRow({
  customerId,
  family,
  needsGender,
  onPick,
  onAdded,
  addLabel = "Add and bill them",
}: {
  customerId: string;
  family: { id: string; name: string; isMain: boolean }[];
  needsGender: boolean;
  onPick: (id: string) => void;
  onAdded: (c: { id: string; name: string; phone: string; updated_at: string }) => void;
  addLabel?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [gender, setGender] = React.useState<Gender | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    const r = await addFamilyMember({ customerId, name, gender }).catch(() => ({ error: "Couldn't add. Check the internet and try again." }) as { error: string });
    setBusy(false);
    if ("customer" in r && r.customer) {
      setOpen(false);
      setName("");
      setGender(null);
      onAdded(r.customer);
    } else setError(r.error ?? "Couldn't add.");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
        {family.length > 0 && <span className="text-xs text-muted-foreground"><T>Family</T>:</span>}
        {family.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p.id)} className="min-h-11 rounded-full border border-border bg-white px-3 font-medium">
            {p.name}
          </button>
        ))}
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full px-2 font-medium text-brand-700">
            + Family member
          </button>
        )}
      </div>
      {open && (
        <div className="space-y-2 rounded-xl bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">Someone else who uses this number (e.g. daughter, husband). They get their own visits and reminders.</p>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Their name" className="h-12 text-base" autoFocus aria-label="Family member's name" />
          {needsGender && (
            <div className="grid grid-cols-3 gap-2">
              {(["female", "male", "other"] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={cn("h-12 rounded-xl border text-sm font-medium capitalize", gender === g ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white")}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          {error && <p className="text-sm text-danger-600">{error}</p>}
          <div className="flex gap-2">
            <Button className="h-12 flex-1" onClick={add} disabled={busy || !name.trim() || (needsGender && !gender)}>
              {busy ? "Adding…" : addLabel}
            </Button>
            <Button variant="ghost" className="h-12" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
