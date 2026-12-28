import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SentryInit } from "@/components/monitoring/sentry-init";
import { siteOrigin } from "@/lib/marketing/site";

// The site's own address, for canonical links and link previews (unset on a local run: Next's default applies).
const origin = siteOrigin();

export const metadata: Metadata = {
  ...(origin ? { metadataBase: new URL(origin) } : {}),
  title: "Accelio — Bring your customers back",
  description:
    "The free billing counter for salons and beauty parlours that brings customers back on WhatsApp and shows the money it recovered.",
  applicationName: "Accelio",
  appleWebApp: { capable: true, title: "Accelio", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#2f52e0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans antialiased">
        <SentryInit />
        {children}
      </body>
    </html>
  );
}
