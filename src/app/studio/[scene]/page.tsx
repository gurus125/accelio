import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudioPlayer } from "@/components/marketing/studio/studio-player";
import { isSceneId } from "@/components/marketing/studio/scenes";
import { HELP_LANGUAGES } from "@/lib/help/guides";

export const metadata: Metadata = {
  title: "Accelio demo",
  robots: { index: false, follow: false },
};

/**
 * Plays a homepage demo scene on its own (used to record the homepage
 * videos — see scripts/record-marketing-media.ts). Not linked anywhere.
 */
export default async function StudioPage(
  props: {
    params: Promise<{ scene: string }>;
    searchParams: Promise<{ t?: string; caption?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  if (!isSceneId(params.scene)) notFound();
  const frozen = searchParams.t !== undefined && Number.isFinite(Number(searchParams.t)) ? Number(searchParams.t) : null;
  const captionLang = HELP_LANGUAGES.find((l) => l === searchParams.caption) ?? null;
  return (
    <main className="flex min-h-screen items-start justify-start bg-white">
      <StudioPlayer scene={params.scene} frozenAt={frozen} captionLang={captionLang} />
    </main>
  );
}
