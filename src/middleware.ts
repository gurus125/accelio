import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on every request except static assets, image optimization files,
     * and API routes (none of which need this session-cookie/redirect
     * logic — /api/health is intentionally public, and any future route
     * that does need auth checks its own session directly).
     */
    "/((?!_next/static|_next/image|favicon.ico|api/|marketing/|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|vtt|js|json|txt|xml|webmanifest)$).*)",
  ],
};
