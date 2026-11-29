import * as React from "react";
import { appear, progress } from "@/lib/marketing/timeline";
import { Bubble, ChatShell, DayChip, In, QuickReplies, Tap, TypingDots } from "./primitives";

export const CUSTOMER_CHAT_SCENE_LENGTH = 13000;

const T = {
  bill: 700,
  tapYes: 4300,
  yesSent: 4700,
  later: 6200,
  reminderTyping: 6900,
  reminder: 7700,
  replyTyping: 10000,
  reply: 10500,
  fadeOut: 12300,
};

/**
 * What the customer sees: the WhatsApp bill (utility template with the
 * consent buttons and stamp progress), they tap "Yes", and when they're
 * due the return reminder arrives and they reply to book.
 * Texts are the real English templates from src/lib/templates/catalog.ts.
 */
export function CustomerChatScene({ t }: { t: number }) {
  // Once the reminder arrives, scroll the bill up out of the way.
  const scroll = appear(t, T.later, 700) * 348;
  const fade = progress(t, T.fadeOut, 600);

  return (
    <div className="relative h-full w-full overflow-hidden font-sans">
      <ChatShell title="Style Studio" subtitle="Business account" initials="SS" time="7:01">
        <div style={{ transform: `translateY(-${scroll}px)` }}>
          <DayChip>Today</DayChip>
          {t >= T.bill && t < T.bill + 500 && <TypingDots t={t} />}
          <In t={t} at={T.bill + 500}>
            <Bubble side="in" time="6:43 pm">
              Hi Ananya, thank you for visiting Style Studio. Your bill: Haircut ₹250, Hair spa ₹600. Total: ₹850 on 29
              Nov 2026.{" "}
              <span className="font-medium">
                Stamps: 5 of 6 — 1 more for 20% off. ₹50 used. Wallet: ₹20 cashback, use by 28 Jan 2027.
              </span>{" "}
              Would you like reminders and offers from us on WhatsApp?
            </Bubble>
            <QuickReplies labels={["Yes, send offers", "No thanks"]} pressed={t >= T.tapYes ? 0 : undefined} />
          </In>
          <In t={t} at={T.yesSent}>
            <Bubble side="out" time="6:44 pm">
              Yes, send offers
            </Bubble>
          </In>

          <In t={t} at={T.later}>
            <DayChip>26 days later</DayChip>
          </In>
          {t >= T.reminderTyping && t < T.reminder && <TypingDots t={t} />}
          <In t={t} at={T.reminder}>
            <Bubble side="in" time="10:05 am">
              Hi Ananya, it&apos;s been a while since your last haircut at Style Studio. Reply to this message to book your
              next visit. Reply STOP to stop these messages.
            </Bubble>
          </In>
          <In t={t} at={T.reply}>
            <Bubble side="out" time="10:07 am">
              Saturday 5 pm? Same as last time 🙂
            </Bubble>
          </In>
        </div>
      </ChatShell>

      {/* Typing indicator in the composer while the customer writes */}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-[#efe7dc] px-2 pb-4 pt-2">
        <div className="flex h-11 flex-1 items-center rounded-full bg-white px-4 text-[14px] text-slate-400 shadow-sm">
          {t >= T.replyTyping && t < T.reply ? (
            <span className="text-slate-800">Saturday 5 pm? Same as last…</span>
          ) : (
            "Message"
          )}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0b6b5c] text-lg text-white">➤</div>
      </div>

      <Tap t={t} at={T.tapYes} x={160} y={352} />
      {fade > 0 && <div className="absolute inset-0 z-[60] bg-white" style={{ opacity: fade }} />}
    </div>
  );
}
