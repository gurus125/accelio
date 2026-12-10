/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // src/instrumentation.ts starts error monitoring (only when SENTRY_DSN is
  // set). Next.js 15 loads it on its own; no experimental flag needed.

  // Sentry's server SDK pulls in OpenTelemetry, which uses a dynamic require
  // webpack can't analyse. Harmless; hide only that one warning.
  webpack(config) {
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /@opentelemetry\/instrumentation|require-in-the-middle/, message: /Critical dependency/ },
    ];
    return config;
  },

  // Phase 19 hardening — baseline security headers on every response.
  //
  // Deliberately NOT including a Content-Security-Policy here: the app
  // loads the Razorpay checkout script client-side (checkout.razorpay.com,
  // which itself pulls in further Razorpay/CDN subresources for the
  // payment UI) and Supabase's realtime/storage clients, and a CSP
  // written without live-testing every one of those flows risks silently
  // breaking checkout or auth in production — exactly what Phase 19's
  // spec warns against ("do not introduce a CSP that breaks the
  // application"). A CSP is worth adding later, but only after it's been
  // verified against a real checkout run and a real signed-in session.
  //
  // The headers below carry no such risk — none of them restrict what
  // this app's own pages can load or do, only how other sites/browsers
  // may treat responses from this app:
  //   - X-Content-Type-Options: stops browsers from MIME-sniffing a
  //     response into executing as something other than its declared type.
  //   - X-Frame-Options: DENY — this is a dashboard app, never meant to be
  //     embedded in an iframe on another site (the lead-capture widget in
  //     public/reelo-widget.js is a script-injected DOM form, not an
  //     iframe, so this doesn't affect it); blocks clickjacking.
  //   - Referrer-Policy: avoids leaking full URLs (which can contain
  //     business/customer identifiers in the path) to third-party
  //     destinations a user might navigate to from this app.
  //   - Permissions-Policy: no camera or location; the microphone only on
  //     our own pages (the counter's "speak a name" button).
  // The lead-capture widget script is served as /accelio-widget.js. The
  // old /reelo-widget.js path keeps working for websites that already
  // embed it (the file on disk is still public/reelo-widget.js).
  async rewrites() {
    return [{ source: "/accelio-widget.js", destination: "/reelo-widget.js" }];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // microphone=(self): the counter's mic button (speak a name) needs it on our own pages.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      {
        // Photos, posters, screenshots, videos and icons: kept on the phone
        // for a day (and reused for a week while a fresh copy loads), so
        // returning visitors don't download them again.
        source: "/:dir(marketing|icons)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // The offline service worker: always check for a new version.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
