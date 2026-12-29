import type { MetadataRoute } from "next";

/** "Add to Home screen": opens full-screen like an app, straight to the counter. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Accelio — billing counter",
    short_name: "Accelio",
    description: "Accelerate your business. Free billing counter for salons and parlours that brings customers back on WhatsApp.",
    start_url: "/counter?source=home-screen",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#3b6ef6",
    lang: "en-IN",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New bill", url: "/counter", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Today", url: "/dashboard", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
