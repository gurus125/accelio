/**
 * Report an error to Sentry if it's configured (SENTRY_DSN on the server,
 * NEXT_PUBLIC_SENTRY_DSN in the browser); otherwise just log it. Never
 * throws, never blocks. Keep customer phone numbers and names out of
 * `context`.
 */
export function reportError(error: unknown, context: Record<string, string | number | boolean | null> = {}): void {
  console.error("[error]", error instanceof Error ? error.message : error, context);
  const dsn = typeof window === "undefined" ? process.env.SENTRY_DSN : process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  void import("@sentry/nextjs")
    .then((Sentry) => Sentry.captureException(error, { extra: context }))
    .catch(() => undefined);
}
