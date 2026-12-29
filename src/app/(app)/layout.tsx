import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { isSupabaseConfigured } from "@/lib/config";
import { BUSINESS } from "@/lib/mock-data";
import { getAuthUser, getCurrentMembership } from "@/lib/business/queries";
import { createClient } from "@/lib/supabase/server";
import { BillingStatusBanner } from "@/components/billing/billing-status-banner";
import { PlatformAnnouncement, SuspendedNotice } from "@/components/layout/platform-banners";
import type { BusinessMemberRole } from "@/types/database";
import { ScreenLanguageProvider } from "@/components/i18n/screen-language";
import { WhatsAppUs } from "@/components/help/whatsapp-us";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker";
import { isScreenLanguage, type ScreenLanguage } from "@/lib/i18n/ui-labels";

// Every page in the signed-in app reads the visitor's session, so never try
// to pre-build any of them at deploy time (Next.js 15 tries unless told).
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Middleware already redirects unauthenticated requests away from this
  // group — this is a second, server-rendered check (defense in depth) so a
  // protected page never even briefly renders without a valid session.
  //
  // When Supabase isn't configured yet, skip the check entirely (same
  // graceful-degradation rule the health check uses) so the mock dashboard
  // stays reachable before a real project exists.
  let email: string | undefined;
  let businessName: string | undefined;
  let role: BusinessMemberRole | undefined;
  let businessId: string | undefined;
  let screenLanguage: ScreenLanguage = "en";
  let localFirst = false;
  let hasLeads = false;
  let suspended: { reason: string | null } | null = null;

  if (isSupabaseConfigured) {
    const user = await getAuthUser();

    if (!user) {
      redirect("/login");
    }

    email = user.email;

    // Phase 15 — the real business + role, via business_members. Falls
    // back to the signup-time metadata name only for a brand new owner who
    // hasn't finished onboarding yet (no business row exists at all).
    const membership = await getCurrentMembership();
    if (membership) {
      businessName = membership.business.name;
      role = membership.role;
      businessId = membership.business.id;
      if (membership.business.suspended_at) suspended = { reason: membership.business.suspended_reason ?? null };
      if (isScreenLanguage(membership.business.screen_language)) screenLanguage = membership.business.screen_language;
      localFirst = membership.business.screen_language_first === true;
      // Leads show in the menu only once the salon has some (the website widget).
      if (membership.role !== "staff") hasLeads = await businessHasLeads(membership.business.id);
    } else if (typeof user.user_metadata?.business_name === "string" && user.user_metadata.business_name) {
      businessName = user.user_metadata.business_name;
    }
  }

  return (
    <ScreenLanguageProvider language={screenLanguage} localFirst={localFirst}>
    <div className="flex min-h-screen bg-muted/20 print:bg-white">
      <Sidebar businessName={businessName ?? BUSINESS.name} email={email} role={role} hasLeads={hasLeads} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0 print:pb-0">
        {isSupabaseConfigured && <PlatformAnnouncement />}
        {suspended ? (
          <SuspendedNotice reason={suspended.reason} />
        ) : (
          <>
            {businessId && role && <BillingStatusBanner businessId={businessId} isOwner={role === "owner"} />}
            {children}
          </>
        )}
      </div>
      <MobileNav role={role} hasLeads={hasLeads} />
      <WhatsAppUs />
      <ServiceWorkerRegister />
    </div>
    </ScreenLanguageProvider>
  );
}

async function businessHasLeads(businessId: string): Promise<boolean> {
  const { count } = await createClient().from("leads").select("id", { count: "exact", head: true }).eq("business_id", businessId).limit(1);
  return (count ?? 0) > 0;
}
