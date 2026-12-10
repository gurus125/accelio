/**
 * Error monitoring (Sentry), server side. OFF unless SENTRY_DSN is set:
 * then the SDK is loaded and reports uncaught errors and anything passed
 * to reportError(). No customer data is sent on purpose (dataCollection
 * all off; request bodies and cookies also stripped in beforeSend).
 */
import { SENTRY_DATA_COLLECTION } from "@/lib/monitoring";

export async function register() {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0,
    dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) {
          delete event.request.headers.cookie;
          delete event.request.headers.authorization;
        }
      }
      return event;
    },
  });
}
