import { cn } from "@/lib/utils";

/**
 * A plain phone outline (no brand) around a 390 x 800 demo screen.
 * Width comes from the parent; the screen keeps the scenes' aspect ratio.
 */
export function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative rounded-[2.4rem] border border-slate-800 bg-slate-900 p-[9px] shadow-2xl shadow-slate-900/25",
        className
      )}
    >
      <div className="absolute left-1/2 top-[9px] z-10 h-5 w-24 -translate-x-1/2 rounded-b-2xl bg-slate-900" aria-hidden="true" />
      <div className="relative aspect-[390/800] overflow-hidden rounded-[1.9rem] bg-white">{children}</div>
    </div>
  );
}
