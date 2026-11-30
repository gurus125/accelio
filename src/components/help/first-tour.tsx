"use client";

import * as React from "react";

interface TourStep {
  /** data-tour value of the element to point at (first visible one wins). */
  target: string[];
  title: string;
  text: string;
}

const STEPS: TourStep[] = [
  { target: ["nav-counter"], title: "Bill here", text: "Tap Bill for every customer. A regular takes about 10 seconds." },
  { target: ["today-panel"], title: "Today at a glance", text: "Sales today, customers likely this week and money at risk." },
  { target: ["getting-started"], title: "Finish setting up", text: "Six short steps, each with a 30-second video." },
  { target: ["nav-insights", "nav-more"], title: "Insights", text: "Who to remind, who is slipping, and what's changing in your salon." },
  { target: ["whatsapp-us"], title: "Stuck?", text: "WhatsApp us any time. A real person replies." },
];

const KEY = "accelio.tour.done";

function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** First-login tour: 5 hints pointing at real buttons. Skippable; shown once per device. */
export function FirstTour() {
  const [step, setStep] = React.useState<number | null>(null);
  const [box, setBox] = React.useState<DOMRect | null>(null);

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY)) return;
    } catch {
      return; // no storage: don't nag every visit
    }
    const t = window.setTimeout(() => setStep(0), 800);
    return () => window.clearTimeout(t);
  }, []);

  React.useEffect(() => {
    if (step === null) return;
    const s = STEPS[step];
    const el = s.target.flatMap((t) => Array.from(document.querySelectorAll(`[data-tour="${t}"]`))).find(visible);
    if (!el) {
      setBox(null);
      return;
    }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const update = () => setBox(el.getBoundingClientRect());
    const t = window.setTimeout(update, 350);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step]);

  const finish = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setStep(null);
  };

  if (step === null) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Quick tour">
      <div className="absolute inset-0 bg-slate-900/50" onClick={finish} />
      {box && (
        <div
          className="pointer-events-none absolute rounded-xl ring-4 ring-amber-400"
          style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12, boxShadow: "0 0 0 9999px rgba(15,23,42,0.35)" }}
        />
      )}
      <div className="absolute inset-x-3 bottom-24 mx-auto max-w-md rounded-2xl bg-white p-4 shadow-xl md:bottom-8">
        <p className="text-xs font-medium text-muted-foreground">
          {step + 1} of {STEPS.length}
        </p>
        <p className="mt-1 text-lg font-semibold">{s.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={finish} className="min-h-11 flex-1 rounded-xl border border-border font-medium">
            Skip
          </button>
          <button type="button" onClick={() => (last ? finish() : setStep(step + 1))} className="min-h-11 flex-1 rounded-xl bg-brand-600 font-semibold text-white">
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
