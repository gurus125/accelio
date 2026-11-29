"use client";

import * as React from "react";

/**
 * Error monitoring in the browser. Does nothing (and loads nothing) unless
 * NEXT_PUBLIC_SENTRY_DSN is set, so cheap phones don't pay for it.
 */
export function SentryInit() {
  React.useEffect(() => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn) return;
    void import("@sentry/nextjs").then((Sentry) =>
      Sentry.init({ dsn, tracesSampleRate: 0, sendDefaultPii: false, environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV })
    );
  }, []);
  return null;
}
