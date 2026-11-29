import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Accelio — Bring your customers back",
  description:
    "The free billing counter for salons and beauty parlours that brings customers back on WhatsApp and shows the money it recovered.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans antialiased">{children}</body>
    </html>
  );
}
