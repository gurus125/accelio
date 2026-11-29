import { existsSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import { SalonIllustration, type SalonKind } from "./salon-illustrations";

const EXTENSIONS = ["webp", "jpg", "jpeg", "png"] as const;

/** Finds public/marketing/photos/<kind>.(webp|jpg|jpeg|png), if added. */
function findPhoto(kind: SalonKind): string | null {
  for (const ext of EXTENSIONS) {
    const file = path.join(process.cwd(), "public", "marketing", "photos", `${kind}.${ext}`);
    if (existsSync(file)) return `/marketing/photos/${kind}.${ext}`;
  }
  return null;
}

/**
 * A shop photo. Drop a real photo at public/marketing/photos/<kind>.jpg
 * (mens, unisex or parlour; landscape, ~1200 px wide) and it replaces the
 * illustration on the next build. The homepage is static, so the check
 * runs once at build time.
 */
export function SalonPhoto({ kind, alt, priority = false }: { kind: SalonKind; alt: string; priority?: boolean }) {
  const src = findPhoto(kind);
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
      {src ? (
        <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" priority={priority} />
      ) : (
        <SalonIllustration kind={kind} />
      )}
    </div>
  );
}
