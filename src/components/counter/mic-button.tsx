"use client";

import * as React from "react";
import { Mic } from "lucide-react";
import { speechLang, spokenToQuery } from "@/lib/counter/easy";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

function getRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speak a name or number instead of typing ("Riya", "nine eight three
 * zero…"). Uses the phone's own voice typing (Chrome on Android supports
 * Hindi and Bengali). Hidden where the browser can't do it.
 */
export function MicButton({ language, onText }: { language: "en" | "hi" | "bn"; onText: (text: string) => void }) {
  const [supported, setSupported] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const recRef = React.useRef<SpeechRecognitionLike | null>(null);

  React.useEffect(() => setSupported(getRecognition() !== null), []);
  if (!supported) return null;

  const start = () => {
    const Rec = getRecognition();
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = speechLang(language);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      if (text) onText(spokenToQuery(text));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => (listening ? recRef.current?.stop() : start())}
      aria-label={listening ? "Stop listening" : "Speak the name or number"}
      aria-pressed={listening}
      className={`flex h-10 w-10 items-center justify-center rounded-lg border ${listening ? "animate-pulse border-danger-500 bg-danger-50 text-danger-600" : "border-border bg-muted/60 text-muted-foreground"}`}
    >
      <Mic className="h-5 w-5" />
    </button>
  );
}
