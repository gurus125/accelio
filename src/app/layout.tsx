import type { Metadata } from "next";
import "./globals.css";
import { SentryInit } from "@/components/monitoring/sentry-init";

export const metadata: Metadata = {
  title: "Accelio — Bring your customers back",
  description:
    "The free billing counter for salons and beauty parlours that brings customers back on WhatsApp and shows the money it recovered.",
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
