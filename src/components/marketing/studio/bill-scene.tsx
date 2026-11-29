import * as React from "react";
import { Check, Search, Timer, X } from "lucide-react";
import { appear, progress, stopwatch, typed } from "@/lib/marketing/timeline";
import { cn } from "@/lib/utils";
import { In, StatusBar, Tap } from "./primitives";

/** Length of one loop of the scene, in ms. */
export const BILL_SCENE_LENGTH = 12000;

const T = {
  typeStart: 600,
  resultShown: 2000,
  tapResult: 2600,
  card: 2900,
  tapHaircut: 3900,
  tapSpa: 4600,
  tapWallet: 5500,
  tapUpi: 6300,
  tapSave: 7100,
  saved: 7400,
  fadeOut: 11300,
};

const USUAL = [
  { name: "Haircut", price: 250, left: 16, width: 116, tap: T.tapHaircut },
  { name: "Hair spa", price: 600, left: 140, width: 124, tap: T.tapSpa },
  { name: "Threading", price: 40, left: 272, width: 102, tap: Infinity },
];

const PAY_MODES = ["Cash", "UPI", "Card"];

/**
 * "A repeat customer's bill in about 10 seconds" — the counter screen as
 * staff see it, scripted: type 4 digits, tap the customer, tap their usual
 * services, use wallet, UPI, Save. A pure function of `t` (ms).
 */
export function BillScene({ t }: { t: number }) {
  const showSearch = t < T.card;
  const haircut = t >= T.tapHaircut;
  const spa = t >= T.tapSpa;
  const walletUsed = t >= T.tapWallet;
  const upi = t >= T.tapUpi;
  const subtotal = (haircut ? 250 : 0) + (spa ? 600 : 0);
  const total = subtotal - (walletUsed ? 50 : 0);
  const sheet = appear(t, T.saved, 420);
  const fade = progress(t, T.fadeOut, 600);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-50 font-sans text-slate-900">
      <StatusBar time="6:42" />

      {/* App bar */}
      <div className="absolute left-0 right-0 top-7 flex h-[52px] items-center justify-between border-b border-slate-200 bg-white px-4">
        <p className="text-[17px] font-semibold">
          New bill <span className="text-slate-500">/ नया बिल</span>
        </p>
        <span
          className={cn(
            "flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums",
            t >= T.saved ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
          )}
        >
          <Timer className="h-3.5 w-3.5" />
          {stopwatch(t, 300, T.saved)} s
        </span>
      </div>

      {showSearch ? (
        <>
          <div className="absolute left-4 right-4 top-[92px] flex h-[52px] items-center gap-2 rounded-xl border-2 border-blue-500 bg-white px-3 shadow-sm">
            <Search className="h-5 w-5 text-slate-400" />
            {t < T.typeStart ? (
              <span className="text-[16px] text-slate-400">Phone or name / फ़ोन या नाम</span>
            ) : (
              <span className="text-[18px] font-medium tracking-wide">
                {typed("9903", t, T.typeStart, 320)}
                <span className="ml-0.5 inline-block h-5 w-[2px] translate-y-1 bg-blue-500" />
              </span>
            )}
          </div>
          <In t={t} at={T.resultShown} className="absolute left-4 right-4 top-[156px]">
            <div
              className={cn(
                "flex h-16 items-center gap-3 rounded-xl border border-slate-200 px-3 shadow-sm",
                t >= T.tapResult ? "bg-blue-50" : "bg-white"
              )}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-sm font-bold text-rose-700">
                AD
              </div>
              <div>
                <p className="text-[15px] font-semibold">Ananya Das</p>
                <p className="text-[12px] text-slate-500">+91 99030 59457 · last visit 26 days ago</p>
              </div>
            </div>
          </In>
          <In t={t} at={T.resultShown + 120} className="absolute left-4 right-4 top-[232px]">
            <p className="text-center text-[12px] text-slate-400">Matches after 4 digits</p>
          </In>
        </>
      ) : (
        <>
          {/* Customer card */}
          <In t={t} at={T.card} className="absolute left-4 right-4 top-[92px]">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-sm font-bold text-rose-700">
                  AD
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold leading-tight">Ananya Das</p>
                  <p className="text-[12px] text-slate-500">Last visit 26 days ago · 14 visits</p>
                </div>
                <X className="h-5 w-5 text-slate-400" />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] font-medium">
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Wallet ₹50</span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">Stamps 4 of 6</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Prefers Rahul</span>
              </div>
              <p className="mt-2 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-[12px] text-amber-900">
                Note: colour Burgundy 4.20, no ammonia
              </p>
            </div>
          </In>

          {/* Usual services */}
          <In t={t} at={T.card + 150} className="absolute left-4 top-[268px]">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
              Usual services / रोज़ की सर्विस
            </p>
          </In>
          {USUAL.map((s) => {
            const on = t >= s.tap;
            return (
              <In key={s.name} t={t} at={T.card + 200} className="absolute top-[292px]">
                <div
                  className={cn(
                    "flex h-11 flex-col items-center justify-center rounded-xl border text-center",
                    on ? "border-blue-500 bg-blue-500 text-white" : "border-slate-200 bg-white text-slate-800"
                  )}
                  style={{ position: "absolute", left: s.left, width: s.width }}
                >
                  <span className="text-[13px] font-semibold leading-tight">{s.name}</span>
                  <span className={cn("text-[11px]", on ? "text-blue-100" : "text-slate-500")}>₹{s.price}</span>
                </div>
              </In>
            );
          })}

          {/* Bill lines */}
          <In t={t} at={T.card + 250} className="absolute left-4 right-4 top-[352px]">
            <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
              {!haircut && <p className="py-3 text-center text-[13px] text-slate-400">Tap a service to add it</p>}
              {haircut && (
                <In t={t} at={T.tapHaircut} dy={6}>
                  <BillLine name="Haircut" staff="Rahul" amount={250} />
                </In>
              )}
              {spa && (
                <In t={t} at={T.tapSpa} dy={6}>
                  <BillLine name="Hair spa" staff="Rahul" amount={600} />
                </In>
              )}
              {haircut && (
                <div className="mt-1 space-y-1.5 border-t border-dashed border-slate-200 pt-2 text-[13px]">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal</span>
                    <span className="tabular-nums">₹{subtotal}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={walletUsed ? "text-emerald-700" : "text-slate-600"}>Use wallet (₹50)</span>
                    <span
                      className={cn(
                        "relative inline-block h-6 w-11 rounded-full transition-none",
                        walletUsed ? "bg-emerald-500" : "bg-slate-300"
                      )}
                    >
                      <span
                        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
                        style={{ left: walletUsed ? 22 : 2 }}
                      />
                    </span>
                  </div>
                  <div className="flex justify-between pt-0.5 text-[16px] font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">₹{total}</span>
                  </div>
                </div>
              )}
            </div>
          </In>

          {/* Payment mode */}
          <In t={t} at={T.card + 300} className="absolute left-4 right-4 top-[588px]">
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Payment / भुगतान</p>
            <div className="grid grid-cols-3 gap-2">
              {PAY_MODES.map((m) => (
                <div
                  key={m}
                  className={cn(
                    "flex h-12 items-center justify-center rounded-xl border text-[15px] font-semibold",
                    upi && m === "UPI" ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700"
                  )}
                >
                  {m}
                </div>
              ))}
            </div>
          </In>

          {/* Save */}
          <In t={t} at={T.card + 300} className="absolute left-4 right-4 top-[712px]">
            <div
              className={cn(
                "flex h-[58px] items-center justify-center rounded-2xl text-[17px] font-semibold text-white shadow-lg",
                upi ? "bg-blue-600" : "bg-blue-300"
              )}
            >
              Save bill{haircut ? ` · ₹${total}` : ""}
            </div>
          </In>
        </>
      )}

      {/* Saved sheet */}
      {sheet > 0 && (
        <>
          <div className="absolute inset-0 z-30 bg-slate-900" style={{ opacity: sheet * 0.35 }} />
          <div
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-white px-6 pb-8 pt-6"
            style={{ transform: `translateY(${(1 - sheet) * 100}%)` }}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
              <Check className="h-8 w-8 text-emerald-600" strokeWidth={3} />
            </div>
            <p className="mt-3 text-center text-[20px] font-semibold">Bill #128 saved</p>
            <p className="text-center text-[14px] text-slate-500">₹800 · UPI · Ananya Das</p>
            <div className="mt-5 space-y-2.5">
              <SavedRow t={t} at={T.saved + 450} text="Visit added to Ananya's history" />
              <SavedRow t={t} at={T.saved + 800} text="WhatsApp bill sent" />
              <SavedRow t={t} at={T.saved + 1150} text="+1 stamp (5 of 6) · ₹20 cashback" />
            </div>
            <In t={t} at={T.saved + 1600}>
              <p className="mt-5 text-center text-[13px] font-semibold text-emerald-700">
                Billed in {stopwatch(t, 300, T.saved)} seconds
              </p>
            </In>
          </div>
        </>
      )}

      <Tap t={t} at={T.tapResult} x={195} y={188} />
      <Tap t={t} at={T.tapHaircut} x={74} y={314} />
      <Tap t={t} at={T.tapSpa} x={202} y={314} />
      <Tap t={t} at={T.tapWallet} x={338} y={511} />
      <Tap t={t} at={T.tapUpi} x={195} y={634} />
      <Tap t={t} at={T.tapSave} x={195} y={741} />

      {fade > 0 && <div className="absolute inset-0 z-[60] bg-white" style={{ opacity: fade }} />}
    </div>
  );
}

function BillLine({ name, staff, amount }: { name: string; staff: string; amount: number }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <div>
        <p className="text-[14px] font-medium">{name}</p>
        <p className="text-[11.5px] text-slate-500">Staff: {staff}</p>
      </div>
      <p className="text-[14px] font-semibold tabular-nums">₹{amount}</p>
    </div>
  );
}

function SavedRow({ t, at, text }: { t: number; at: number; text: string }) {
  return (
    <In t={t} at={at} dy={6}>
      <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-[14px]">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500">
          <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
        </span>
        {text}
      </div>
    </In>
  );
}
