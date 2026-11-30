"use client";

import * as React from "react";
import Link from "next/link";
import { MessageCircleQuestion, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { askAccelio } from "@/lib/intelligence/ask-actions";
import { SUGGESTED_QUESTIONS, type AskAnswer } from "@/lib/intelligence/ask";
import { T } from "@/components/i18n/screen-language";

/** Owner question box: type or tap a question, get an answer from your own data. */
export function AskBox() {
  const [question, setQuestion] = React.useState("");
  const [answer, setAnswer] = React.useState<AskAnswer | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const ask = (q: string) => {
    setQuestion(q);
    start(async () => {
      const r = await askAccelio(q);
      if ("error" in r) {
        setError(r.error);
        setAnswer(null);
      } else {
        setError(null);
        setAnswer(r);
      }
    });
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageCircleQuestion className="h-4 w-4 text-brand-600" /> <T>Ask Accelio</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) ask(question);
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Who stopped coming this month?"
            className="min-h-11 flex-1 rounded-lg border border-border bg-background px-3"
            maxLength={200}
            aria-label="Your question"
          />
          <Button type="submit" className="min-h-11" disabled={pending || !question.trim()} aria-label="Ask">
            <Send className="h-4 w-4" />
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.slice(0, 6).map((q) => (
            <button key={q} type="button" onClick={() => ask(q)} className="min-h-10 rounded-full border border-border px-3 text-xs hover:bg-muted" disabled={pending}>
              {q}
            </button>
          ))}
        </div>
        {pending && <p className="text-muted-foreground">Looking…</p>}
        {error && <p className="text-danger-600">{error}</p>}
        {answer && !pending && (
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="font-medium">{answer.text}</p>
            {answer.items.length > 0 && (
              <ul className="mt-2 divide-y divide-border">
                {answer.items.map((it) => (
                  <li key={`${it.label}-${it.detail}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    {it.href ? (
                      <Link href={it.href} className="font-medium text-brand-700 underline">
                        {it.label}
                      </Link>
                    ) : answer.intent === "unknown" ? (
                      <button type="button" className="text-left font-medium text-brand-700 underline" onClick={() => ask(it.label)}>
                        {it.label}
                      </button>
                    ) : (
                      <span className="font-medium">{it.label}</span>
                    )}
                    {it.detail && <span className="text-muted-foreground">{it.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Answers come straight from your bills by fixed rules. Nothing is sent to an AI service.</p>
      </CardContent>
    </Card>
  );
}
