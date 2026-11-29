import * as React from "react";
import { appear, progress } from "@/lib/marketing/timeline";
import { Bubble, ChatShell, DayChip, In, QuickReplies, Tap, TypingDots } from "./primitives";

export const OWNER_SCENE_LENGTH = 12500;

const T = {
  digest: 700,
  tapSend: 4200,
  sendSent: 4600,
  note: 5200,
  evening: 7000,
  summaryTyping: 7600,
  summary: 8300,
  fadeOut: 11800,
};

/**
 * The owner's WhatsApp: the morning digest with "Send reminders", and
 * the evening summary. Texts are the real English templates
 * (owner_daily_digest v2, owner_evening_summary v1).
 */
export function OwnerScene({ t }: { t: number }) {
  const scroll = appear(t, T.evening, 700) * 300;
  const fade = progress(t, T.fadeOut, 600);

  return (
    <div className="relative h-full w-full overflow-hidden font-sans">
      <ChatShell title="Style Studio · Accelio" subtitle="Your salon's WhatsApp" initials="A" time="9:02">
        <div style={{ transform: `translateY(-${scroll}px)` }}>
          <DayChip>Today</DayChip>
          {t >= T.digest && t < T.digest + 500 && <TypingDots t={t} />}
          <In t={t} at={T.digest + 500}>
            <Bubble side="in" time="9:00 am">
              Good morning Subrata. 11 customers of Style Studio are due to return today, worth about ₹6,400. Tap Send
              reminders and Accelio will message them for you.
            </Bubble>
            <QuickReplies labels={["Send reminders", "Not today"]} pressed={t >= T.tapSend ? 0 : undefined} />
          </In>
          <In t={t} at={T.sendSent}>
            <Bubble side="out" time="9:01 am">
              Send reminders
            </Bubble>
          </In>
          <In t={t} at={T.note}>
            <div className="mx-auto my-3 w-[86%] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-[12.5px] leading-snug text-emerald-800 shadow-sm">
              Accelio sends the reminders to 9 customers and keeps 2 back on purpose, so you can see what the reminders
              really brought in.
            </div>
          </In>

          <In t={t} at={T.evening}>
            <DayChip>8:30 pm</DayChip>
          </In>
          {t >= T.summaryTyping && t < T.summary && <TypingDots t={t} />}
          <In t={t} at={T.summary}>
            <Bubble side="in" time="8:30 pm">
              Good evening Subrata. Today at Style Studio: 23 visits and ₹14,250 in sales. 4 customers came back after a
              reminder, worth ₹2,900. Open Accelio for the full day report.
            </Bubble>
          </In>
        </div>
      </ChatShell>

      <Tap t={t} at={T.tapSend} x={162} y={290} />
      {fade > 0 && <div className="absolute inset-0 z-[60] bg-white" style={{ opacity: fade }} />}
    </div>
  );
}
