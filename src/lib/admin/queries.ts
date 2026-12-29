/**
 * Reads for Accelio's admin panel. Server only: every function uses the
 * service-role client and must be called after requireAdmin().
 * Heavy counting happens in the database (migration 0049), so nothing
 * here runs into the 1,000-row limit.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { computeEffectiveStatus } from "@/lib/billing/subscription";
import type { SubscriptionRow } from "@/types/database";

export type Overview = {
  salons: number;
  demo_salons: number;
  suspended: number;
  new_salons_7d: number;
  new_salons_30d: number;
  active_salons_7d: number;
  active_salons_30d: number;
  bills_today: number;
  bills_30d: number;
  sales_30d: number;
  customers: number;
  users: number;
  plans: Record<string, number>;
  paid_active: number;
  comp_active: number;
  past_due: number;
  free_month_active: number;
  mrr_paise: number;
  topups_paise_30d: number;
  messages_sent_30d: number;
  messages_failed_30d: number;
  whatsapp_connected: number;
  whatsapp_error: number;
  opted_out: number;
  billing_events_unprocessed: number;
  signups_by_day: { day: string; n: number }[];
  bills_by_day: { day: string; n: number; sales: number }[];
};

export async function loadOverview(): Promise<Overview | { error: string }> {
  const { data, error } = await createAdminClient().rpc("admin_platform_overview");
  if (error) return { error: error.message };
  return data as Overview;
}

export interface SalonListRow {
  business_id: string;
  name: string;
  salon_type: string | null;
  city: string | null;
  phone: string | null;
  created_at: string;
  is_demo: boolean;
  suspended_at: string | null;
  owner_email: string | null;
  plan_id: string;
  sub_status: string;
  has_razorpay: boolean;
  current_period_end: string | null;
  trial_ends_at: string | null;
  whatsapp_status: string;
  customers: number;
  bills_30d: number;
  sales_30d: number;
  last_bill_at: string | null;
  messages_30d: number;
  members: number;
  total_count: number;
}

export const SALON_PAGE_SIZE = 50;

export async function loadSalonList(q: { search?: string; plan?: string; state?: string; sort?: string; page?: number }): Promise<{ rows: SalonListRow[]; total: number } | { error: string }> {
  const page = Math.max(1, q.page ?? 1);
  const { data, error } = await createAdminClient().rpc("admin_salon_list", {
    p_search: q.search?.trim() || null,
    p_plan: q.plan || null,
    p_state: q.state || null,
    p_sort: q.sort || "newest",
    p_limit: SALON_PAGE_SIZE,
    p_offset: (page - 1) * SALON_PAGE_SIZE,
  });
  if (error) return { error: error.message };
  const rows = (data ?? []) as SalonListRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export interface SalonDetail {
  business: Record<string, unknown> & { id: string; name: string; owner_id: string; created_at: string; suspended_at: string | null; suspended_reason: string | null; is_demo?: boolean | null };
  ownerEmail: string | null;
  subscription: SubscriptionRow | null;
  effectiveStatus: string | null;
  members: { user_id: string; role: string; email: string | null; created_at: string }[];
  whatsapp: { phone_number_id: string | null; display_phone_number: string | null; connection_status: string; updated_at: string } | null;
  templates: { name: string; language: string; status: string }[];
  topups: { id: string; pack_id: string; messages: number; amount_paise: number; status: string; created_at: string; paid_at: string | null; razorpay_order_id: string }[];
  billingEvents: { id: string; event_type: string; processed_at: string | null; created_at: string }[];
  failedMessages: { id: string; error_message: string | null; template_name: string | null; created_at: string }[];
  ownerNotifications: { kind: string; local_date: string; status: string; detail: string | null }[];
  notes: { id: string; author_email: string; note: string; created_at: string }[];
  audit: AuditRow[];
  stats: Record<string, unknown> & { bills_by_day?: { day: string; n: number; sales: number }[] };
}

export interface AuditRow {
  id: string;
  admin_email: string;
  action: string;
  business_id: string | null;
  target: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export async function loadSalonDetail(businessId: string): Promise<SalonDetail | null> {
  const db = createAdminClient();
  const { data: business } = await db.from("businesses").select("*").eq("id", businessId).maybeSingle();
  if (!business) return null;
  const b = business as SalonDetail["business"];
  const [owner, sub, members, wa, templates, topups, events, failed, notifs, notes, audit, stats] = await Promise.all([
    db.auth.admin.getUserById(b.owner_id).catch(() => null),
    db.from("subscriptions").select("*").eq("business_id", businessId).maybeSingle(),
    db.from("business_members").select("user_id, role, created_at").eq("business_id", businessId).order("created_at"),
    db.from("whatsapp_connections").select("phone_number_id, display_phone_number, connection_status, updated_at").eq("business_id", businessId).maybeSingle(),
    db.from("message_templates").select("name, language, status").eq("business_id", businessId).order("name").limit(100),
    db.from("whatsapp_topups").select("id, pack_id, messages, amount_paise, status, created_at, paid_at, razorpay_order_id").eq("business_id", businessId).order("created_at", { ascending: false }).limit(20),
    db.from("billing_events").select("id, event_type, processed_at, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(20),
    db.from("messages").select("id, error_message, template_name, created_at").eq("business_id", businessId).eq("status", "failed").order("created_at", { ascending: false }).limit(15),
    db.from("owner_notifications").select("kind, local_date, status, detail").eq("business_id", businessId).order("local_date", { ascending: false }).limit(14),
    db.from("admin_notes").select("id, author_email, note, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(50),
    db.from("admin_audit_log").select("*").eq("business_id", businessId).order("created_at", { ascending: false }).limit(30),
    db.rpc("admin_salon_stats", { p_business_id: businessId }),
  ]);
  const memberRows = (members.data ?? []) as { user_id: string; role: string; created_at: string }[];
  const emails = await Promise.all(memberRows.map((m) => db.auth.admin.getUserById(m.user_id).then((r) => r.data.user?.email ?? null).catch(() => null)));
  const subscription = (sub.data ?? null) as SubscriptionRow | null;
  return {
    business: b,
    ownerEmail: owner?.data.user?.email ?? null,
    subscription,
    effectiveStatus: subscription ? computeEffectiveStatus(subscription) : null,
    members: memberRows.map((m, i) => ({ ...m, email: emails[i] })),
    whatsapp: (wa.data ?? null) as SalonDetail["whatsapp"],
    templates: (templates.data ?? []) as SalonDetail["templates"],
    topups: (topups.data ?? []) as SalonDetail["topups"],
    billingEvents: (events.data ?? []) as SalonDetail["billingEvents"],
    failedMessages: (failed.data ?? []) as SalonDetail["failedMessages"],
    ownerNotifications: (notifs.data ?? []) as SalonDetail["ownerNotifications"],
    notes: (notes.data ?? []) as SalonDetail["notes"],
    audit: (audit.data ?? []) as AuditRow[],
    stats: (stats.data ?? {}) as SalonDetail["stats"],
  };
}

export interface UserRow {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  confirmed: boolean;
  salons: { business_id: string; name: string; role: string }[];
}

export const USER_PAGE_SIZE = 50;

/** Sign-in accounts, newest first, with the salons each belongs to. */
export async function loadUsers(page: number, search: string): Promise<{ rows: UserRow[]; hasMore: boolean } | { error: string }> {
  const db = createAdminClient();
  const term = search.trim().toLowerCase();
  // The auth API has no search: with a search term, look through the first pages.
  const pages = term ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [page];
  const users: { id: string; email?: string; created_at: string; last_sign_in_at?: string; banned_until?: string; email_confirmed_at?: string }[] = [];
  let hasMore = false;
  for (const p of pages) {
    const { data, error } = await db.auth.admin.listUsers({ page: p, perPage: term ? 200 : USER_PAGE_SIZE });
    if (error) return { error: error.message };
    const list = data.users as unknown as typeof users;
    users.push(...(term ? list.filter((u) => (u.email ?? "").toLowerCase().includes(term)) : list));
    hasMore = list.length === (term ? 200 : USER_PAGE_SIZE);
    if (!hasMore) break;
  }
  const ids = users.map((u) => u.id);
  const { data: memberships } = ids.length
    ? await db.from("business_members").select("user_id, role, business_id, businesses(name)").in("user_id", ids)
    : { data: [] };
  const byUser = new Map<string, UserRow["salons"]>();
  for (const m of (memberships ?? []) as unknown as { user_id: string; role: string; business_id: string; businesses: { name: string } | null }[]) {
    const list = byUser.get(m.user_id) ?? [];
    list.push({ business_id: m.business_id, name: m.businesses?.name ?? "—", role: m.role });
    byUser.set(m.user_id, list);
  }
  return {
    rows: users.slice(0, term ? 100 : USER_PAGE_SIZE).map((u) => ({
      id: u.id,
      email: u.email ?? null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      banned_until: u.banned_until ?? null,
      confirmed: Boolean(u.email_confirmed_at),
      salons: byUser.get(u.id) ?? [],
    })),
    hasMore: term ? false : hasMore,
  };
}

export async function loadBillingPage() {
  const db = createAdminClient();
  const [subs, events, topups, unprocessed] = await Promise.all([
    db.from("subscriptions").select("business_id, plan_id, status, provider_subscription_id, current_period_end, cancel_at_period_end, trial_ends_at, updated_at, businesses(name)").neq("plan_id", "free").order("updated_at", { ascending: false }).limit(200),
    db.from("billing_events").select("id, business_id, event_type, processed_at, created_at, businesses(name)").order("created_at", { ascending: false }).limit(50),
    db.from("whatsapp_topups").select("id, business_id, pack_id, messages, amount_paise, status, created_at, paid_at, businesses(name)").order("created_at", { ascending: false }).limit(50),
    db.from("billing_events").select("id", { count: "exact", head: true }).is("processed_at", null),
  ]);
  return {
    subscriptions: (subs.data ?? []) as unknown as { business_id: string; plan_id: string; status: string; provider_subscription_id: string | null; current_period_end: string | null; cancel_at_period_end: boolean; trial_ends_at: string | null; updated_at: string; businesses: { name: string } | null }[],
    events: (events.data ?? []) as unknown as { id: string; business_id: string | null; event_type: string; processed_at: string | null; created_at: string; businesses: { name: string } | null }[],
    topups: (topups.data ?? []) as unknown as { id: string; business_id: string; pack_id: string; messages: number; amount_paise: number; status: string; created_at: string; paid_at: string | null; businesses: { name: string } | null }[],
    unprocessed: unprocessed.count ?? 0,
  };
}

export async function loadWhatsAppPage() {
  const db = createAdminClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [connections, failed, templateStatus, setting] = await Promise.all([
    db.from("whatsapp_connections").select("business_id, display_phone_number, phone_number_id, connection_status, updated_at, businesses(name, suspended_at)").neq("connection_status", "not_connected").order("updated_at", { ascending: false }).limit(300),
    db.from("messages").select("id, business_id, error_message, template_name, created_at, businesses(name)").eq("status", "failed").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
    db.from("message_templates").select("status").limit(1000),
    db.from("platform_settings").select("value, updated_by, updated_at").eq("key", "whatsapp_paused").maybeSingle(),
  ]);
  const counts: Record<string, number> = {};
  for (const t of (templateStatus.data ?? []) as { status: string }[]) counts[t.status] = (counts[t.status] ?? 0) + 1;
  return {
    connections: (connections.data ?? []) as unknown as { business_id: string; display_phone_number: string | null; phone_number_id: string | null; connection_status: string; updated_at: string; businesses: { name: string; suspended_at: string | null } | null }[],
    failed: (failed.data ?? []) as unknown as { id: string; business_id: string; error_message: string | null; template_name: string | null; created_at: string; businesses: { name: string } | null }[],
    templateCounts: counts,
    paused: (setting.data as { value?: { paused?: boolean; reason?: string }; updated_by?: string; updated_at?: string } | null) ?? null,
  };
}

export async function loadSystemPage() {
  const db = createAdminClient();
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const today = new Date().toISOString().slice(0, 10);
  const [runs, failedRuns, notifs, snapshotsToday, activeSalons] = await Promise.all([
    db.from("automation_runs").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("automation_runs").select("id, business_id, status, reason, created_at, businesses(name)").eq("status", "failed").gte("created_at", since).order("created_at", { ascending: false }).limit(50),
    db.from("owner_notifications").select("business_id, kind, local_date, status, detail, businesses(name)").order("local_date", { ascending: false }).limit(60),
    db.from("insight_snapshots").select("business_id", { count: "exact", head: true }).eq("day", today),
    db.from("businesses").select("id", { count: "exact", head: true }).is("suspended_at", null),
  ]);
  const env = (name: string) => Boolean(process.env[name]);
  return {
    runs48h: runs.count ?? 0,
    failedRuns: (failedRuns.data ?? []) as unknown as { id: string; business_id: string; status: string; reason: string | null; created_at: string; businesses: { name: string } | null }[],
    notifications: (notifs.data ?? []) as unknown as { business_id: string; kind: string; local_date: string; status: string; detail: string | null; businesses: { name: string } | null }[],
    snapshotsToday: snapshotsToday.count ?? 0,
    salons: activeSalons.count ?? 0,
    config: [
      { name: "Supabase", ok: env("NEXT_PUBLIC_SUPABASE_URL") && env("NEXT_PUBLIC_SUPABASE_ANON_KEY") && env("SUPABASE_SERVICE_ROLE_KEY") },
      { name: "WhatsApp access token", ok: env("WHATSAPP_ACCESS_TOKEN") },
      { name: "WhatsApp webhook secret", ok: env("WHATSAPP_APP_SECRET") },
      { name: "WhatsApp verify token", ok: env("WHATSAPP_VERIFY_TOKEN") },
      { name: "Razorpay keys", ok: env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET") },
      { name: "Razorpay webhook secret", ok: env("RAZORPAY_WEBHOOK_SECRET") },
      { name: "Razorpay plan IDs", ok: env("RAZORPAY_PLAN_ID_STARTER") && env("RAZORPAY_PLAN_ID_GROWTH") },
      { name: "Scheduler secret (cron)", ok: env("CRON_SECRET") },
      { name: "Public address", ok: env("NEXT_PUBLIC_APP_URL") || env("VERCEL_PROJECT_PRODUCTION_URL") },
      { name: "OpenAI (optional)", ok: env("OPENAI_API_KEY") },
      { name: "Sentry (optional)", ok: env("NEXT_PUBLIC_SENTRY_DSN") || env("SENTRY_DSN") },
    ],
  };
}

export async function loadSettings() {
  const { data } = await createAdminClient().from("platform_settings").select("key, value, updated_by, updated_at");
  const map = new Map(((data ?? []) as { key: string; value: Record<string, unknown>; updated_by: string | null; updated_at: string }[]).map((r) => [r.key, r]));
  return { announcement: map.get("announcement") ?? null, whatsappPaused: map.get("whatsapp_paused") ?? null };
}

export async function loadAdmins() {
  const { data } = await createAdminClient().from("platform_admins").select("user_id, email, role, created_at").order("created_at");
  return (data ?? []) as { user_id: string; email: string; role: string; created_at: string }[];
}

export const AUDIT_PAGE_SIZE = 100;
export async function loadAudit(page: number, action?: string): Promise<AuditRow[]> {
  let q = createAdminClient().from("admin_audit_log").select("*").order("created_at", { ascending: false }).range((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE - 1);
  if (action) q = q.like("action", `${action}%`);
  const { data } = await q;
  return (data ?? []) as AuditRow[];
}
