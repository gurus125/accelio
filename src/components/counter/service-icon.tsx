import { Crown, Droplets, Eye, Hand, Palette, Scissors, Sparkles, Tag, Smile } from "lucide-react";
import type { ServiceIcon } from "@/lib/counter/easy";

const ICONS: Record<ServiceIcon, typeof Scissors> = {
  scissors: Scissors,
  beard: Smile,
  palette: Palette,
  droplets: Droplets,
  sparkles: Sparkles,
  eye: Eye,
  hand: Hand,
  crown: Crown,
  tag: Tag,
};

const COLORS: Record<ServiceIcon, string> = {
  scissors: "bg-sky-100 text-sky-700",
  beard: "bg-amber-100 text-amber-800",
  palette: "bg-fuchsia-100 text-fuchsia-700",
  droplets: "bg-cyan-100 text-cyan-700",
  sparkles: "bg-rose-100 text-rose-700",
  eye: "bg-violet-100 text-violet-700",
  hand: "bg-emerald-100 text-emerald-700",
  crown: "bg-yellow-100 text-yellow-800",
  tag: "bg-slate-100 text-slate-600",
};

/** A coloured picture for a service, recognisable without reading. */
export function ServiceIconView({ icon, className = "" }: { icon: ServiceIcon; className?: string }) {
  const Icon = ICONS[icon];
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${COLORS[icon]} ${className}`} aria-hidden="true">
      <Icon className="h-5 w-5" />
    </span>
  );
}
