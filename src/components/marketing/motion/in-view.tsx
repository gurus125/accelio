"use client";

import * as React from "react";

/**
 * Marks a section with data-inview so the CSS in globals.css ("mv-*"
 * classes) can animate what is inside it, once, when it scrolls into view.
 *
 * Starts as "true": with no JavaScript, on a slow phone, or on a fast
 * flick, the content is simply visible. Only a section that is below the
 * screen when the page loads is set to "false" and then switched on when
 * reached. No animation library.
 */
export function InView({ children, className, as: Tag = "div", id }: { children: React.ReactNode; className?: string; as?: "div" | "section" | "ol" | "ul"; id?: string }) {
  const ref = React.useRef<HTMLElement>(null);
  const [seen, setSeen] = React.useState(true);

  React.useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (node.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    setSeen(false);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return React.createElement(Tag, { ref, id, className, "data-inview": seen ? "true" : "false" }, children);
}
