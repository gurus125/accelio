import { T } from "@/components/i18n/screen-language";
import { WatchHow } from "@/components/help/watch-how";
import type { GuideId } from "@/lib/help/guides";
import { BackButton } from "./back-button";

interface TopBarProps {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  /** Shows a "Watch how" button for this screen's how-to video. */
  guide?: GuideId;
}

/**
 * The page title. The title row (with a back arrow on pages that aren't a
 * main tab) stays at the top while the page scrolls; the subtitle, "Watch
 * how" and the page's button scroll away with the page, so the pinned bar
 * stays one short line on a phone.
 */
export function TopBar({ title, subtitle, action, guide }: TopBarProps) {
  const extra = Boolean(subtitle || guide || action);
  return (
    <>
      <div className={`sticky top-0 z-30 bg-white/95 backdrop-blur print:static ${extra ? "shadow-[0_1px_0_rgba(15,23,42,0.06)]" : "border-b border-border"}`}>
        <div className="flex min-h-14 items-center gap-2 px-4 sm:min-h-16 sm:px-8">
          <BackButton />
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight sm:text-2xl">
            <T>{title}</T>
          </h1>
        </div>
      </div>
      {extra && (
        <div className="flex flex-col gap-3 border-b border-border bg-white px-4 pb-3 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pb-4">
          <div className="min-w-0">
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            {guide && <WatchHow guide={guide} className={subtitle ? "mt-2" : ""} />}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
    </>
  );
}
