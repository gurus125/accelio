import * as React from "react";
import { ChevronLeft, Sparkles } from "lucide-react";
import { appear, progress } from "@/lib/marketing/timeline";
import { STEP_MS, type Guide, type GuideScreen } from "@/lib/help/guides";
import { Bubble, ChatShell, StatusBar, Tap } from "./primitives";

/**
 * A how-to guide as an animated phone screen: one step every STEP_MS, a tap
 * on the highlighted item, then a toast. No text is burned in for captions:
 * those come from the guide's WebVTT tracks (English, Hindi, Bengali), so one
 * video serves every language. Pure function of time `t`.
 */
export function GuideScene({ guide, t }: { guide: Guide; t: number }) {
  const index = Math.min(guide.steps.length - 1, Math.floor(t / STEP_MS));
  const local = t - index * STEP_MS;
  const step = guide.steps[index];
  const fadeIn = appear(local, 0, 300);
  return (
    <div className="relative h-full w-full overflow-hidden font-sans" style={{ opacity: 0.4 + 0.6 * fadeIn }}>
      {step.screen.chat ? <ChatScreen screen={step.screen} t={local} /> : <AppScreen screen={step.screen} t={local} />}
      <StepDots count={guide.steps.length} index={index} />
    </div>
  );
}

const TAP_AT = 1800;
const TOAST_AT = 2400;
const LINE_TOP = 150;
const LINE_H = 78;

function AppScreen({ screen, t }: { screen: GuideScreen; t: number }) {
  const lines = screen.lines ?? [];
  const statOffset = screen.stat ? 120 : 0;
  const tapped = t >= TAP_AT;
  const tapLine = typeof screen.tap === "number" ? screen.tap : null;
  return (
    <div className="flex h-full flex-col bg-slate-50">
      <div className="bg-white shadow-sm">
        <StatusBar time="11:05" />
        <div className="flex items-center gap-2 px-3 pb-3 pt-1">
          <ChevronLeft className="h-5 w-5 text-slate-500" />
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <p className="text-[18px] font-semibold text-slate-900">{screen.title}</p>
        </div>
      </div>
      <div className="relative flex-1 px-4 pt-4">
        {screen.stat && (
          <div className="mb-4 rounded-2xl bg-brand-600 p-4 text-white shadow-md">
            <p className="text-[13px] opacity-80">{screen.stat.label}</p>
            <p className="mt-1 text-[30px] font-bold leading-tight">{screen.stat.value}</p>
          </div>
        )}
        <div className="space-y-3">
          {lines.map((line, i) => (
            <div
              key={`${line.text}-${i}`}
              className={`flex min-h-[64px] items-center justify-between rounded-2xl border px-4 py-3 shadow-sm ${
                tapped && tapLine === i ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white"
              }`}
              style={{ opacity: appear(t, 150 + i * 120, 300), transform: `translateY(${(1 - appear(t, 150 + i * 120, 300)) * 8}px)` }}
            >
              <div className="min-w-0">
                <p className="truncate text-[16px] font-medium text-slate-900">{line.text}</p>
                {line.sub && <p className="truncate text-[13px] text-slate-500">{line.sub}</p>}
              </div>
              {line.pill && <span className="ml-3 shrink-0 rounded-full bg-slate-100 px-3 py-1 text-[14px] font-semibold text-slate-800">{line.pill}</span>}
            </div>
          ))}
        </div>
        {tapLine !== null && <Tap t={t} at={TAP_AT} x={300} y={LINE_TOP + statOffset + tapLine * LINE_H - 60} />}
      </div>
      {screen.button && (
        <div className="relative bg-white px-4 pb-6 pt-3 shadow-[0_-2px_8px_rgba(0,0,0,0.05)]">
          <div className={`flex h-14 items-center justify-center rounded-2xl text-[17px] font-semibold text-white ${tapped && screen.tap === "button" ? "bg-brand-700" : "bg-brand-500"}`}>
            {screen.button}
          </div>
          {screen.tap === "button" && <Tap t={t} at={TAP_AT} x={195} y={40} />}
        </div>
      )}
      {screen.toast && t >= TOAST_AT && (
        <div
          className={`absolute inset-x-6 ${screen.button ? "bottom-28" : "bottom-16"} rounded-xl bg-slate-900 px-4 py-3 text-center text-[15px] font-medium text-white shadow-lg`}
          style={{ opacity: appear(t, TOAST_AT, 250) * (1 - progress(t, STEP_MS - 500, 400)) }}
        >
          ✓ {screen.toast}
        </div>
      )}
    </div>
  );
}

function ChatScreen({ screen, t }: { screen: GuideScreen; t: number }) {
  const chat = screen.chat ?? [];
  return (
    <ChatShell title="Accelio" subtitle="WhatsApp" initials="A" time="9:01">
      {chat.map((m, i) => (
        <div key={`${i}-${m.text}`} style={{ opacity: appear(t, 200 + i * 1100, 300) }}>
          <Bubble side={m.from === "me" ? "out" : "in"} time={`9:0${i}`}>
            {m.text}
          </Bubble>
        </div>
      ))}
    </ChatShell>
  );
}

function StepDots({ count, index }: { count: number; index: number }) {
  return (
    <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full ${i === index ? "w-5 bg-brand-500" : "w-1.5 bg-slate-300"}`} />
      ))}
    </div>
  );
}
