import type { MetadataRoute } from "next";
import { SITE_PAGES, siteOrigin } from "@/lib/marketing/site";

/** /sitemap.xml: every public page of the website. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin() ?? "http://localhost:3000";
  return SITE_PAGES.map((p) => ({ url: `${origin}${p.path === "/" ? "" : p.path}`, changeFrequency: p.priority >= 0.8 ? "weekly" : "monthly", priority: p.priority }));
}
