/**
 * The public website's address and its list of pages, for the sitemap,
 * robots.txt, canonical links and the navigation. Pure.
 */

/** The website's own address: NEXT_PUBLIC_APP_URL, else the Vercel production address. Null when neither is set (local runs). */
export function siteOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const explicit = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (explicit && /^https?:\/\//.test(explicit)) return explicit;
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim().replace(/\/+$/, "");
  return vercel ? `https://${vercel.replace(/^https?:\/\//, "")}` : null;
}

export interface SitePage {
  path: string;
  label: string;
  /** How much it matters to a search engine, 0 to 1. */
  priority: number;
  group: "product" | "learn" | "shop" | "company" | "legal";
}

/** Every public page a visitor or a search engine should find. */
export const SITE_PAGES: SitePage[] = [
  { path: "/", label: "Home", priority: 1, group: "product" },
  { path: "/how-it-works", label: "How it works", priority: 0.9, group: "product" },
  { path: "/features", label: "Features", priority: 0.9, group: "product" },
  { path: "/features/billing-counter", label: "Billing counter", priority: 0.8, group: "product" },
  { path: "/features/whatsapp-reminders", label: "WhatsApp reminders", priority: 0.8, group: "product" },
  { path: "/features/proof-of-money", label: "Proof of money", priority: 0.8, group: "product" },
  { path: "/intelligence", label: "Accelio's mind", priority: 0.8, group: "product" },
  { path: "/smart-offers", label: "Smart offers", priority: 0.8, group: "product" },
  { path: "/pricing", label: "Pricing", priority: 0.8, group: "product" },
  { path: "/check", label: "Free ₹ loss check", priority: 0.7, group: "product" },
  { path: "/why-accelio", label: "Why Accelio", priority: 0.7, group: "learn" },
  { path: "/faq", label: "Questions and answers", priority: 0.7, group: "learn" },
  { path: "/trust", label: "Trust and privacy", priority: 0.6, group: "learn" },
  { path: "/help", label: "Help and how-to videos", priority: 0.5, group: "learn" },
  { path: "/for/mens-salon", label: "Men's salons", priority: 0.7, group: "shop" },
  { path: "/for/unisex-salon", label: "Unisex salons", priority: 0.7, group: "shop" },
  { path: "/for/beauty-parlour", label: "Beauty parlours", priority: 0.7, group: "shop" },
  { path: "/about", label: "About", priority: 0.4, group: "company" },
  { path: "/contact", label: "Contact", priority: 0.4, group: "company" },
  { path: "/privacy", label: "Privacy", priority: 0.3, group: "legal" },
  { path: "/terms", label: "Terms", priority: 0.3, group: "legal" },
];

/** Parts of the site a search engine has no business in: the app itself, private share links, the API. */
export const PRIVATE_PATHS = [
  "/admin",
  "/api/",
  "/i/",
  "/studio",
  "/auth/",
  "/dashboard",
  "/counter",
  "/customers",
  "/invoices",
  "/reports",
  "/offers",
  "/opportunities",
  "/campaigns",
  "/fill-slow-day",
  "/automations",
  "/insights",
  "/analytics",
  "/activity",
  "/leads",
  "/visits",
  "/team",
  "/billing",
  "/settings",
  "/onboarding",
  "/invite",
  "/forgot-password",
  "/reset-password",
];
