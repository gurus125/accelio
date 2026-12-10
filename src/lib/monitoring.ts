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

/**
 * What Sentry may collect. Sentry 11 collects cookies, headers, request
 * bodies and user info by default; Accelio sends none of it, so customer
 * phones, names and bills never leave the app in an error report.
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
} as const;
