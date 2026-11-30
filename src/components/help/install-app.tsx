"use client";

import * as React from "react";
import { Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const KEY = "accelio.install.dismissed";

/**
 * "Add Accelio to your home screen": shown only when the phone's browser
 * offers it (Android Chrome), never once installed or dismissed.
 */
export function InstallApp() {
  const [event, setEvent] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = React.useState(true);

  React.useEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(KEY) === "1";
    } catch {
      /* ignore */
    }
    if (dismissed || window.matchMedia?.("(display-mode: standalone)").matches) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setHidden(true);
  };

  if (hidden || !event) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3 text-sm">
      <Smartphone className="h-6 w-6 shrink-0 text-brand-600" />
      <p className="flex-1">
        <strong>Add Accelio to your home screen.</strong> Opens full-screen, straight to the counter.
      </p>
      <button
        type="button"
        className="min-h-11 rounded-xl bg-brand-600 px-4 font-semibold text-white"
        onClick={async () => {
          await event.prompt();
          await event.userChoice.catch(() => null);
          setHidden(true);
        }}
      >
        Add
      </button>
      <button type="button" onClick={dismiss} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground" aria-label="Not now">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
