import * as React from "react";
import { BatteryFull, CheckCheck, ChevronLeft, Signal, Wifi } from "lucide-react";
import { appear, progress } from "@/lib/marketing/timeline";
import { cn } from "@/lib/utils";

/** Every demo scene is drawn on a 390 x 800 CSS-pixel phone screen. */
export const SCREEN_W = 390;
export const SCREEN_H = 800;

export function StatusBar({ time = "6:42", dark = false }: { time?: string; dark?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-7 shrink-0 items-center justify-between px-5 text-[12px] font-semibold",
        dark ? "text-white" : "text-slate-900"
      )}
    >
      <span>{time}</span>
      <span className="flex items-center gap-1">
        <Signal className="h-3.5 w-3.5" />
        <Wifi className="h-3.5 w-3.5" />
        <BatteryFull className="h-4 w-4" />
      </span>
    </div>
  );
}

/** A finger-tap ripple at (x, y) that plays for ~450 ms from `at`. */
export function Tap({ t, at, x, y }: { t: number; at: number; x: number; y: number }) {
  const p = progress(t, at, 450);
  if (p <= 0 || p >= 1) return null;
  const scale = 0.4 + p * 0.9;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-50 rounded-full border-2 border-white bg-slate-900/25 shadow-lg"
      style={{
        left: x - 22,
        top: y - 22,
        width: 44,
        height: 44,
        transform: `scale(${scale})`,
        opacity: 1 - p * 0.8,
      }}
    />
  );
}

/** Fades and lifts children in from `at`. */
export function In({
  t,
  at,
  dy = 10,
  duration = 350,
  className,
  children,
}: {
  t: number;
  at: number;
  dy?: number;
  duration?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const a = appear(t, at, duration);
  if (a <= 0) return null;
  return (
    <div className={className} style={{ opacity: a, transform: `translateY(${(1 - a) * dy}px)` }}>
      {children}
    </div>
  );
}

/* ---------------- WhatsApp-style chat (generic look) ---------------- */

export function ChatShell({
  title,
  subtitle,
  initials,
  time,
  children,
}: {
  title: string;
  subtitle: string;
  initials: string;
  time?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col bg-[#efe7dc]">
      <div className="bg-[#0b6b5c]">
        <StatusBar time={time} dark />
        <div className="flex items-center gap-2.5 px-2 pb-2.5 pt-1 text-white">
          <ChevronLeft className="h-5 w-5" />
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-sm font-bold text-[#0b6b5c]">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight">{title}</p>
            <p className="truncate text-[11px] text-white/80">{subtitle}</p>
          </div>
        </div>
      </div>
      <div
        className="relative flex-1 overflow-hidden px-3 py-3"
        style={{
          backgroundImage: "radial-gradient(rgba(11,107,92,0.07) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function DayChip({ children }: { children: React.ReactNode }) {
  return (
    <div className="my-2 flex justify-center">
      <span className="rounded-md bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm">{children}</span>
    </div>
  );
}

export function Bubble({
  side,
  time,
  children,
}: {
  side: "in" | "out";
  time: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("mb-1.5 flex", side === "out" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[82%] rounded-xl px-3 pb-1.5 pt-2 text-[15px] leading-snug text-slate-900 shadow-sm",
          side === "out" ? "rounded-tr-sm bg-[#d8fdd2]" : "rounded-tl-sm bg-white"
        )}
      >
        {children}
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">
          {time}
          {side === "out" && <CheckCheck className="h-3.5 w-3.5 text-sky-500" />}
        </p>
      </div>
    </div>
  );
}

/** Quick-reply buttons under a business message. `pressed` highlights one. */
export function QuickReplies({ labels, pressed }: { labels: string[]; pressed?: number }) {
  return (
    <div className="mb-2 max-w-[82%] space-y-1">
      {labels.map((label, i) => (
        <div
          key={label}
          className={cn(
            "rounded-xl py-2.5 text-center text-[15px] font-medium text-sky-600 shadow-sm transition-none",
            pressed === i ? "bg-sky-50" : "bg-white"
          )}
        >
          {label}
        </div>
      ))}
    </div>
  );
}

export function TypingDots({ t }: { t: number }) {
  const phase = Math.floor(t / 180) % 3;
  return (
    <div className="mb-1.5 flex">
      <div className="flex gap-1 rounded-xl rounded-tl-sm bg-white px-3 py-3 shadow-sm">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("h-1.5 w-1.5 rounded-full", i === phase ? "bg-slate-500" : "bg-slate-300")} />
        ))}
      </div>
    </div>
  );
}
