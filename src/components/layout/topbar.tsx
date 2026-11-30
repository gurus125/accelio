import { Sparkles } from "lucide-react";
import { T } from "@/components/i18n/screen-language";
import { WatchHow } from "@/components/help/watch-how";
import type { GuideId } from "@/lib/help/guides";

interface TopBarProps {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  /** Shows a "Watch how" button for this screen's how-to video. */
  guide?: GuideId;
}

export function TopBar({ title, subtitle, action, guide }: TopBarProps) {
  return (
    <div className="flex flex-col gap-4 border-b border-border bg-white px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <div className="flex items-center gap-2 md:hidden">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-white">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
      </div>
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          <T>{title}</T>
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        {guide && <WatchHow guide={guide} className="mt-2" />}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
