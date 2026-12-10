import { DemoSalonCard } from "@/components/settings/demo-salon-card";
import { ScreenLanguageCard } from "@/components/settings/screen-language-card";
import { isScreenLanguage } from "@/lib/i18n/ui-labels";
import { FileText, Gift, Landmark, QrCode, Star, Package as PackageIcon, Store as StoreIcon, ScanLine, Scissors, Store, MessageCircle, Database, Bell, CreditCard, Server, UserCircle, Wrench, Globe, Zap, CalendarClock, Target } from "lucide-react";
import { headers } from "next/headers";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { BUSINESS } from "@/lib/mock-data";
import { SupabaseStatus } from "@/components/supabase-status";
import { LogoutButton } from "@/components/auth/logout-button";
import { BusinessProfileForm } from "@/components/settings/business-profile-form";
import { SeedDemoDataButton } from "@/components/settings/seed-demo-data-button";
import { WhatsAppConnectionCard } from "@/components/settings/whatsapp-connection-card";
import { WhatsAppTemplatesCard } from "@/components/settings/whatsapp-templates-card";
import { listMessageTemplates } from "@/lib/templates/queries";
import { listServices, listStaff } from "@/lib/counter/queries";
import { ServicesCard } from "@/components/settings/services-card";
import { GstCard } from "@/components/settings/gst-card";
import { UpiCard } from "@/components/settings/upi-card";
import { TargetSettingCard } from "@/components/settings/target-card";
import { loadLastMonthSales, monthlyTarget } from "@/lib/intelligence/smart-owner-queries";
import { suggestedTarget } from "@/lib/intelligence/monthly";
import { FeedbackCard } from "@/components/settings/feedback-card";
import { BillingModeCard } from "@/components/settings/billing-mode-card";
import { PackagesCard } from "@/components/settings/packages-card";
import { listPackages } from "@/lib/packages/queries";
import { joinLink } from "@/lib/marketing-mode/visits";
import { qrSvg } from "@/lib/help/qr";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";
import { planAllowsGst } from "@/lib/gst/queries";
import { defaultSac } from "@/lib/gst/tax";
import { StaffCard } from "@/components/settings/staff-card";
import { RewardsCard } from "@/components/settings/rewards-card";
import { OwnerWhatsAppCard } from "@/components/settings/owner-whatsapp-card";
import { businessTemplateLanguage } from "@/lib/templates/prepare";
import { LeadWidgetCard } from "@/components/settings/lead-widget-card";
import { AutomationsPauseAllCard } from "@/components/settings/automations-pause-all-card";
import { ServiceBaselinesCard } from "@/components/settings/service-baselines-card";
import { ensureWidgetForBusiness } from "@/lib/leads/queries";
import { listServiceBaselines, listDistinctServiceNamesForBusiness } from "@/lib/opportunities/baselines";
import { listAutomationsForBusiness } from "@/lib/automations/queries";
import { createClient } from "@/lib/supabase/server";
import { isDevelopment, isSupabaseConfigured } from "@/lib/config";
import { redirect } from "next/navigation";
import { getAuthUser, getBusinessForCurrentUser, getCurrentMembership } from "@/lib/business/queries";
import { getWhatsAppConnection } from "@/lib/whatsapp/queries";
import { isWhatsAppEnvConfigured } from "@/lib/whatsapp/config";
import { guardPage } from "@/lib/auth/page-guard";

export default async function SettingsPage() {
  await guardPage("/settings");
  let email: string | undefined;

  if (isSupabaseConfigured) {
    email = (await getAuthUser())?.email;

    // Phase 15 — business settings (WhatsApp config, widget config,
    // automations pause-all, business profile) are owner-only.
    const membership = await getCurrentMembership();
    if (membership && membership.role !== "owner") redirect("/dashboard");
  }

  const business = isSupabaseConfigured ? await getBusinessForCurrentUser() : null;
  // Everything below is independent: load it all at once (one wait instead of a dozen).
  const live = Boolean(isSupabaseConfigured && business);
  const id = business?.id ?? "";
  const [
    whatsappConnection,
    leadWidget,
    automations,
    serviceBaselines,
    suggestedServices,
    messageTemplates,
    services,
    staff,
    customerCount,
    billingSnapshot,
    lastMonthSales,
  ] = await Promise.all([
    live ? getWhatsAppConnection(id) : null,
    live ? ensureWidgetForBusiness(id) : null,
    live ? listAutomationsForBusiness(id) : [],
    live ? listServiceBaselines(id) : [],
    live ? listDistinctServiceNamesForBusiness(id) : [],
    live ? listMessageTemplates(id) : [],
    live ? listServices(id, undefined, true) : [],
    live ? listStaff(id, undefined, true) : [],
    // Demo salon card: only on an empty account, or on a demo salon.
    live
      ? createClient()
          .from("customers")
          .select("id", { count: "exact", head: true })
          .eq("business_id", id)
          .then((r) => r.count ?? 0)
      : 0,
    live ? getBillingSnapshotForBusiness(id).catch(() => null) : null,
    live && business ? loadLastMonthSales(business).catch(() => null) : null,
  ]);
  const packages = live ? await listPackages(id, true) : [];
  const activeAutomationCount = automations.filter((a) => a.status === "active").length;
  const isDemo = Boolean(business?.is_demo);
  const gstAllowed = live ? planAllowsGst(billingSnapshot) : false;

  // Derived from the request itself (never hardcoded) so the embed snippet
  // always points at wherever this Accelio instance is actually running —
  // staging or production.
  const headersList = await headers();
  const host = headersList.get("x-forwarded-host") ?? headersList.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
  const siteOrigin = `${protocol}://${host}`;

  return (
    <>
      <TopBar guide="services-staff" title="Settings" />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-4 sm:p-8">
        {email && (
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <UserCircle className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle>Account</CardTitle>
                  <CardDescription>Signed in as {email}.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <LogoutButton className="w-auto" />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Business profile</CardTitle>
              <CardDescription>How your business appears to Accelio and your customers.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured ? (
              business ? (
                <BusinessProfileForm
                  initialName={business.name}
                  initialType={business.business_type ?? ""}
                  initialCity={business.city ?? ""}
                  initialOwnerName={business.owner_name ?? ""}
                  initialPhone={business.phone ?? ""}
                />
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Finish the quick setup steps to create your business profile.
                  </p>
                  <Link href="/onboarding" className={buttonVariants({ size: "sm" })}>
                    Finish setting up
                  </Link>
                </div>
              )
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Business name</label>
                    <Input defaultValue={BUSINESS.name} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Business type</label>
                    <Input defaultValue={BUSINESS.type} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">City</label>
                    <Input defaultValue={BUSINESS.city} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Owner</label>
                    <Input defaultValue={BUSINESS.ownerName} disabled />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Connect Supabase (see the Database connection card below) to edit real business details.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {isSupabaseConfigured && business && (
          <ScreenLanguageCard
            current={isScreenLanguage(business.screen_language) ? business.screen_language : "en"}
            localFirst={business.screen_language_first === true}
            staffSimpleMenu={business.staff_simple_menu !== false}
          />
        )}

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>WhatsApp Business</CardTitle>
              <CardDescription>Connect the number you message customers from.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured ? (
              business ? (
                <WhatsAppConnectionCard
                  envConfigured={isWhatsAppEnvConfigured}
                  status={whatsappConnection?.connection_status ?? "not_connected"}
                  phoneNumberId={whatsappConnection?.phone_number_id ?? ""}
                  businessAccountId={whatsappConnection?.business_account_id ?? ""}
                  displayPhoneNumber={whatsappConnection?.display_phone_number ?? null}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Finish setting up your business profile first.
                </p>
              )
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">+91 98765 43210 · Luxury Hair Studio</p>
                <Badge variant="success">Connected</Badge>
              </div>
            )}
          </CardContent>
        </Card>

        {isSupabaseConfigured && business && (
          <Card id="services">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <Scissors className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Services &amp; prices</CardTitle>
                <CardDescription>Your price list for the billing counter. &ldquo;Comes back in&rdquo; drives reminders.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ServicesCard salonType={business.salon_type ?? null} services={services} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="billing-mode">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <StoreIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>How you bill</CardTitle>
                <CardDescription>Already using billing software? Keep it. Accelio does the reminders.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <BillingModeCard initial={business.billing_mode === "external" ? "external" : "accelio"} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="join-qr">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
                <ScanLine className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>QR to join on WhatsApp</CardTitle>
                <CardDescription>Customers scan it at the counter and tap Send: they&apos;re added, with their yes to reminders and offers.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {(() => {
                const link = whatsappConnection?.connection_status === "connected" ? joinLink(whatsappConnection.display_phone_number, business.name) : null;
                return link ? (
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    <div className="w-40 shrink-0 rounded-xl border border-border bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg(link, 4, 1).svg }} />
                    <div className="space-y-2 text-sm">
                      <p>It opens WhatsApp with &ldquo;JOIN {business.name}&rdquo; ready. When they send it, Accelio adds them and sends a welcome.{business.billing_mode === "external" ? " It also counts as today's visit." : ""}</p>
                      <Link href="/settings/qr" className={buttonVariants({ size: "sm" })}>
                        Print the QR for the counter
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Connect your WhatsApp number first (above). The QR opens a chat with your salon&apos;s number.</p>
                );
              })()}
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="feedback">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Star className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Feedback &amp; Google reviews</CardTitle>
                <CardDescription>Hear how each visit went. Happy customers get your Google review link; unhappy ones reach you first.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <FeedbackCard
                initial={{
                  enabled: business.feedback_enabled === true,
                  reviewUrl: business.google_review_url ?? "",
                  delayHours: Number(business.feedback_delay_hours ?? 3),
                  minRating: Number(business.review_min_rating ?? 4),
                }}
              />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="target">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Target className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Monthly target</CardTitle>
                <CardDescription>Set a sales goal and see each day what it takes to reach it.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <TargetSettingCard initial={monthlyTarget(business)} suggested={suggestedTarget(lastMonthSales)} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="upi">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>UPI QR at the counter</CardTitle>
                <CardDescription>The customer scans; the bill amount is already filled in. No typing, no wrong amounts.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <UpiCard initial={business.upi_id ?? null} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="gst">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <Landmark className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>GST invoices</CardTitle>
                <CardDescription>A numbered GST invoice for every bill, and a monthly report for your CA.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <GstCard
                allowed={gstAllowed}
                initial={{
                  mode: business.gst_mode === "regular" || business.gst_mode === "composition" ? business.gst_mode : "none",
                  gstin: business.gstin ?? "",
                  legalName: business.gst_legal_name ?? business.name,
                  address: business.gst_address ?? "",
                  stateCode: business.gst_state_code ?? "19",
                  pricesIncludeTax: business.gst_prices_include_tax !== false,
                  defaultRate: Number(business.gst_default_rate ?? 5),
                  prefix: business.invoice_prefix ?? "INV",
                }}
                services={services.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, gst_rate: s.gst_rate ?? null, sac_code: s.sac_code ?? null, default_sac: defaultSac(s.name) }))}
              />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="packages">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <PackageIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Packages</CardTitle>
                <CardDescription>Prepaid bundles like &ldquo;5 facials for ₹2,500&rdquo;: money upfront, and customers come back to use them.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <PackagesCard packages={packages} services={services.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, price: Number(s.price) }))} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="rewards">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
                <Gift className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Customer rewards</CardTitle>
                <CardDescription>WhatsApp bills, wallet cashback and a stamp card.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <RewardsCard
                initial={{
                  sendWhatsAppBills: business.send_whatsapp_bills !== false,
                  cashbackPerVisit: Number(business.wallet_cashback_per_visit ?? 0),
                  walletExpiryDays: Number(business.wallet_expiry_days ?? 60),
                  stampTarget: Number(business.stamp_target ?? 0),
                  stampRewardType: business.stamp_reward_type === "amount" ? "amount" : "percent",
                  stampRewardValue: Number(business.stamp_reward_value ?? 0),
                }}
              />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="staff">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <UserCircle className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Staff for bills</CardTitle>
                <CardDescription>Names shown on each bill line and the day-end report. No login needed.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <StaffCard staff={staff} />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="owner-whatsapp">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Your WhatsApp updates</CardTitle>
                <CardDescription>A morning digest and an evening summary on your own WhatsApp.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <OwnerWhatsAppCard
                ownerPhone={business.phone}
                digest={business.owner_digest_enabled !== false}
                summary={business.owner_summary_enabled !== false}
              />
            </CardContent>
          </Card>
        )}

        {isSupabaseConfigured && business && (
          <Card id="whatsapp-templates">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-600">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>WhatsApp templates</CardTitle>
                <CardDescription>Approved messages for reminders, offers, reviews, bills and your daily digest.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <WhatsAppTemplatesCard
                templates={messageTemplates}
                language={businessTemplateLanguage(business)}
                discreet={business.discreet_reminders === true}
                whatsappConnected={whatsappConnection?.connection_status === "connected"}
                hasBusinessAccountId={Boolean(whatsappConnection?.business_account_id)}
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Website lead capture</CardTitle>
              <CardDescription>A small form your website visitors can use to reach you — no Accelio account needed.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured ? (
              business && leadWidget ? (
                <LeadWidgetCard widget={leadWidget} siteOrigin={siteOrigin} />
              ) : (
                <p className="text-sm text-muted-foreground">Finish setting up your business profile first.</p>
              )
            ) : (
              <p className="text-sm text-muted-foreground">Connect Supabase to set up website lead capture.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-50 text-warning-600">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Automations</CardTitle>
              <CardDescription>Safe, predefined WhatsApp follow-ups you turn on and stay in control of.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured && business ? (
              <AutomationsPauseAllCard
                isPaused={Boolean(business.automations_paused_at)}
                activeAutomationCount={activeAutomationCount}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Finish setting up your business profile first.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Service return intervals</CardTitle>
              <CardDescription>
                How often customers should return for each service — used to give new customers a relevant
                recommendation before Accelio has learned their own pattern.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured && business ? (
              <ServiceBaselinesCard baselines={serviceBaselines} suggestedServices={suggestedServices} />
            ) : (
              <p className="text-sm text-muted-foreground">Finish setting up your business profile first.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-foreground">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Customer data</CardTitle>
              <CardDescription>Manage where your customer records come from.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {isSupabaseConfigured
                ? "CSV/Excel import isn't built yet — add customers one at a time from the Customers page."
                : "22 customers imported from customers.xlsx"}
            </p>
            {!isSupabaseConfigured && (
              <Button size="sm" variant="secondary">
                Re-import
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-foreground">
                <Server className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Database connection</CardTitle>
                <CardDescription>The Supabase project holding your real business and customer data.</CardDescription>
              </div>
            </div>
            <SupabaseStatus />
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Set <code className="rounded bg-muted px-1 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">.env.local</code>, then run the migration in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">supabase/migrations/</code> to connect a real
              project (see <code className="rounded bg-muted px-1 py-0.5 text-xs">.env.example</code>).
            </p>
          </CardContent>
        </Card>

        {isSupabaseConfigured && business && (customerCount === 0 || isDemo) && <DemoSalonCard isDemo={isDemo} />}

        {isDevelopment && isSupabaseConfigured && business && (
          <Card>
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-50 text-warning-600">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Developer tools</CardTitle>
                <CardDescription>
                  Only visible in development. Adds a handful of realistic sample customers to try the app with.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <SeedDemoDataButton />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-50 text-warning-600">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Notifications</CardTitle>
              <CardDescription>Choose when Accelio should ping you.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Daily opportunity summary · 9:00 AM</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Subscription</CardTitle>
                <CardDescription>You&apos;re on the free plan.</CardDescription>
              </div>
            </div>
            <Button size="sm" variant="secondary">
              Upgrade
            </Button>
          </CardHeader>
        </Card>
      </div>
    </>
  );
}
