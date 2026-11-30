import type { LucideIcon } from "lucide-react";
import { WatchHow } from "@/components/help/watch-how";
import type { GuideId } from "@/lib/help/guides";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Shows that screen's how-to video, e.g. "No customers yet → watch how to import". */
  guide?: GuideId;
}

export function EmptyState({ icon: Icon, title, description, action, guide }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
      {Icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
      )}
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {description && <p className="text-sm text-muted-foreground max-w-sm">{description}</p>}
      </div>
      {action}
      {guide && <WatchHow guide={guide} />}
    </div>
  );
}
