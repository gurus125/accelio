import { getGuide, guideVtt, HELP_LANGUAGES, type HelpLanguage } from "@/lib/help/guides";

/** WebVTT captions for a how-to video: /help/captions/<guide>/<en|hi|bn>. */
export async function GET(
  _request: Request,
  props: { params: Promise<{ id: string; lang: string }> }
) {
  const params = await props.params;
  const guide = getGuide(params.id);
  const lang = params.lang as HelpLanguage;
  if (!guide || !HELP_LANGUAGES.includes(lang)) return new Response("Not found", { status: 404 });
  return new Response(guideVtt(guide, lang), {
    headers: { "content-type": "text/vtt; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
