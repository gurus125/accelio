"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveRewardSettings, type RewardSettingsInput } from "@/lib/counter/actions";
import { rewardLabel } from "@/lib/counter/loyalty";
import { T } from "@/components/i18n/screen-language";

/** Settings → Customer rewards (Milestone 4): WhatsApp bills, wallet
 * cashback, stamp card. */
export function RewardsCard({ initial }: { initial: RewardSettingsInput }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const set = (patch: Partial<RewardSettingsInput>) => {
    setV((cur) => ({ ...cur, ...patch }));
    setSaved(false);
  };
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await saveRewardSettings(v);
    setBusy(false);
    if (r.error !== undefined) setError(r.error);
    else {
      setSaved(true);
      router.refresh();
    }
  };

  const num = (s: string) => (s === "" ? 0 : Number(s.replace(/[^\d.]/g, "")));

  return (
    <div className="space-y-5 text-sm">
      <InlineError message={error} />

      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={v.sendWhatsAppBills} onChange={(e) => set({ sendWhatsAppBills: e.target.checked })} />
        <span>
          <span className="font-medium">Send a WhatsApp bill after every bill</span>
          <span className="block text-muted-foreground">
            With a &ldquo;Get reminders and offers? Yes / No&rdquo; button that records the customer&apos;s choice.
          </span>
        </span>
      </label>

      <fieldset className="space-y-2 rounded-xl border border-border p-3">
        <legend className="px-1 font-medium"><T>Wallet cashback</T></legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">₹ per visit (0 = off)</span>
            <Input className="h-11" inputMode="decimal" value={String(v.cashbackPerVisit)} onChange={(e) => set({ cashbackPerVisit: num(e.target.value) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Expires after (days)</span>
            <Input className="h-11" inputMode="numeric" value={String(v.walletExpiryDays)} onChange={(e) => set({ walletExpiryDays: num(e.target.value) })} />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Customers get a WhatsApp reminder 3 days before unused cashback expires (if they agreed to messages).
        </p>
      </fieldset>

      <fieldset className="space-y-2 rounded-xl border border-border p-3">
        <legend className="px-1 font-medium"><T>Stamp card</T></legend>
        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Reward on visit no. (0 = off)</span>
            <Input className="h-11" inputMode="numeric" value={String(v.stampTarget)} onChange={(e) => set({ stampTarget: num(e.target.value) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Reward</span>
            <select className="h-11 rounded-lg border border-border bg-white px-2" value={v.stampRewardType} onChange={(e) => set({ stampRewardType: e.target.value as "percent" | "amount" })}>
              <option value="percent">% off</option>
              <option value="amount">₹ off</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">{v.stampRewardType === "percent" ? "% (100 = free)" : "₹"}</span>
            <Input className="h-11" inputMode="decimal" value={String(v.stampRewardValue)} onChange={(e) => set({ stampRewardValue: num(e.target.value) })} />
          </label>
        </div>
        {v.stampTarget > 1 && v.stampRewardValue > 0 && (
          <p className="text-xs text-muted-foreground">
            Every {ordinal(v.stampTarget)} visit gets{" "}
            {rewardLabel({ target: v.stampTarget, rewardType: v.stampRewardType, rewardValue: v.stampRewardValue })}. Progress is shown on the
            WhatsApp bill.
          </p>
        )}
      </fieldset>

      {dirty && (
        <Button className="min-h-11" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save rewards"}
        </Button>
      )}
      {saved && !dirty && <p role="status" className="text-success-600">Saved.</p>}
    </div>
  );
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}
