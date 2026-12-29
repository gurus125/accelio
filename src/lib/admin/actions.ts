"use server";

/**
 * Everything an Accelio admin can change. Each action checks the admin's
 * role first, uses the service-role client, and writes to the audit log.
 */
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { invalidateInsightCache } from "@/lib/intelligence/queries";
import { adminFor } from "./auth";
import { logAdminAction } from "./audit";
import { MAX_COMP_DAYS, MAX_CREDIT_MESSAGES, MAX_FREE_MONTH_EXTENSION_DAYS, cleanText, isAdminRole, parseWholeNumber } from "./roles";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const DAY = 86_400_000;
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function idFrom(form: FormData, key = "businessId"): string | null {
  const v = String(form.get(key) ?? "");
  return isUuid(v) ? v : null;
}

function done(path: string, message: string): ActionResult {
  revalidatePath(path);
  return { ok: true, message };
}

/* --------------------------------- Salons --------------------------------- */

export async function addSalonNote(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.note");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  if (!businessId || !note) return { ok: false, error: "Write a note first." };
  const db = createAdminClient();
  const { error } = await db.from("admin_notes").insert({ business_id: businessId, author_email: gate.admin.email, note });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "salon.note", { businessId, details: { length: note.length } });
  return done(`/admin/salons/${businessId}`, "Note saved.");
}

/** Put a salon on a plan by hand: Free, or Starter / Growth for a number of days (a free gift, a pilot, a deal paid outside Razorpay). */
export async function setSalonPlan(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.plan");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const plan = String(form.get("plan") ?? "");
  const reason = cleanText(form.get("reason"), 300);
  if (!businessId || !["free", "starter", "growth"].includes(plan)) return { ok: false, error: "Choose a plan." };
  if (!reason) return { ok: false, error: "Say why (it goes in the audit log)." };
  const days = plan === "free" ? 0 : parseWholeNumber(form.get("days"), 1, MAX_COMP_DAYS);
  if (plan !== "free" && days == null) return { ok: false, error: `Days must be 1 to ${MAX_COMP_DAYS}.` };
  const db = createAdminClient();
  const { data: current } = await db.from("subscriptions").select("plan_id, status, provider_subscription_id, current_period_end").eq("business_id", businessId).maybeSingle();
  const cur = current as { plan_id: string; status: string; provider_subscription_id: string | null; current_period_end: string | null } | null;
  if (cur?.provider_subscription_id && ["active", "past_due"].includes(cur.status)) {
    return { ok: false, error: "This salon pays through Razorpay. Cancel or change it in Razorpay first, or the next payment will overwrite this." };
  }
  const now = new Date();
  const row: Record<string, unknown> =
    plan === "free"
      ? { business_id: businessId, plan_id: "free", status: "active", current_period_start: now.toISOString(), current_period_end: null, cancel_at_period_end: false, cancelled_at: null, downgrade_to_plan_id: null, trial_ends_at: null }
      : {
          business_id: businessId,
          plan_id: plan,
          status: "active",
          current_period_start: now.toISOString(),
          current_period_end: new Date(now.getTime() + (days as number) * DAY).toISOString(),
          cancel_at_period_end: false,
          cancelled_at: null,
          downgrade_to_plan_id: null,
        };
  const { error } = await db.from("subscriptions").upsert(row, { onConflict: "business_id" });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "salon.plan", { businessId, details: { from: cur ?? null, to: plan, days, reason } });
  return done(`/admin/salons/${businessId}`, plan === "free" ? "Moved to Free." : `On ${plan} for ${days} days. When that ends, set the salon to Free here (or they subscribe).`);
}

/** Give a salon more days on its free month. */
export async function extendFreeMonth(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.free_month");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const days = parseWholeNumber(form.get("days"), 1, MAX_FREE_MONTH_EXTENSION_DAYS);
  const reason = cleanText(form.get("reason"), 300);
  if (!businessId || days == null) return { ok: false, error: `Days must be 1 to ${MAX_FREE_MONTH_EXTENSION_DAYS}.` };
  if (!reason) return { ok: false, error: "Say why (it goes in the audit log)." };
  const db = createAdminClient();
  const { data } = await db.from("subscriptions").select("status, trial_ends_at").eq("business_id", businessId).maybeSingle();
  const sub = data as { status: string; trial_ends_at: string | null } | null;
  if (!sub || sub.status !== "trial" || !sub.trial_ends_at) return { ok: false, error: "This salon is not on its free month." };
  const from = Math.max(new Date(sub.trial_ends_at).getTime(), Date.now());
  const until = new Date(from + days * DAY).toISOString();
  const { error } = await db.from("subscriptions").update({ trial_ends_at: until }).eq("business_id", businessId);
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "salon.free_month", { businessId, details: { days, from: sub.trial_ends_at, to: until, reason } });
  return done(`/admin/salons/${businessId}`, `Free month extended by ${days} days.`);
}

/** Free WhatsApp messages for this billing month (on top of the plan, like a top-up). */
export async function grantMessageCredit(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.credit");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const messages = parseWholeNumber(form.get("messages"), 1, MAX_CREDIT_MESSAGES);
  const reason = cleanText(form.get("reason"), 300);
  if (!businessId || messages == null) return { ok: false, error: `Messages must be 1 to ${MAX_CREDIT_MESSAGES}.` };
  if (!reason) return { ok: false, error: "Say why (it goes in the audit log)." };
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await db.from("whatsapp_topups").insert({
    business_id: businessId,
    pack_id: "admin_credit",
    messages,
    amount_paise: 0,
    status: "paid",
    razorpay_order_id: `admin:${crypto.randomUUID()}`,
    paid_at: now,
  });
  if (error) return { ok: false, error: error.message.includes("check") ? "Apply migration 0049 first." : error.message };
  await logAdminAction(db, gate.admin, "salon.credit", { businessId, details: { messages, reason } });
  return done(`/admin/salons/${businessId}`, `${messages} free messages added for this billing month.`);
}

/** Suspend: the app shows a notice instead of the counter, and no WhatsApp leaves the salon's number. */
export async function setSalonSuspended(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.suspend");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const suspend = form.get("suspend") === "1";
  const reason = cleanText(form.get("reason"), 300);
  if (!businessId) return { ok: false, error: "No salon." };
  if (suspend && !reason) return { ok: false, error: "Say why (the salon sees this)." };
  const db = createAdminClient();
  const { error } = await db
    .from("businesses")
    .update(suspend ? { suspended_at: new Date().toISOString(), suspended_reason: reason } : { suspended_at: null, suspended_reason: null })
    .eq("id", businessId);
  if (error) return { ok: false, error: error.message.includes("suspended") ? "Apply migration 0049 first." : error.message };
  await logAdminAction(db, gate.admin, suspend ? "salon.suspend" : "salon.unsuspend", { businessId, details: { reason } });
  return done(`/admin/salons/${businessId}`, suspend ? "Salon suspended." : "Salon active again.");
}

/** Pause or restart all of a salon's automations (the salon's own emergency stop, from our side). */
export async function setSalonAutomationsPaused(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.automations");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  const pause = form.get("pause") === "1";
  if (!businessId) return { ok: false, error: "No salon." };
  const db = createAdminClient();
  const { error } = await db.from("businesses").update({ automations_paused_at: pause ? new Date().toISOString() : null }).eq("id", businessId);
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, pause ? "salon.automations_pause" : "salon.automations_resume", { businessId });
  return done(`/admin/salons/${businessId}`, pause ? "Automations paused." : "Automations running again.");
}

/** Throw away the stored analysis so the salon's screens work it out again. */
export async function refreshSalonInsights(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("salon.refresh");
  if ("error" in gate) return { ok: false, error: gate.error };
  const businessId = idFrom(form);
  if (!businessId) return { ok: false, error: "No salon." };
  const db = createAdminClient();
  await invalidateInsightCache(businessId, db);
  await logAdminAction(db, gate.admin, "salon.refresh_insights", { businessId });
  return done(`/admin/salons/${businessId}`, "Stored analysis cleared; it is worked out again on the salon's next visit.");
}

/* ---------------------------------- Users ---------------------------------- */

export async function setUserBlocked(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("user.ban");
  if ("error" in gate) return { ok: false, error: gate.error };
  const userId = idFrom(form, "userId");
  const block = form.get("block") === "1";
  const reason = cleanText(form.get("reason"), 300);
  if (!userId) return { ok: false, error: "No user." };
  if (userId === gate.admin.userId) return { ok: false, error: "You can't block yourself." };
  if (block && !reason) return { ok: false, error: "Say why (it goes in the audit log)." };
  const db = createAdminClient();
  const { error } = await db.auth.admin.updateUserById(userId, { ban_duration: block ? "876000h" : "none" });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, block ? "user.block" : "user.unblock", { target: userId, details: { reason } });
  return done("/admin/users", block ? "Login blocked. They can't sign in until unblocked." : "Login unblocked.");
}

/* -------------------------------- Platform -------------------------------- */

export async function saveAnnouncement(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("platform.announcement");
  if ("error" in gate) return { ok: false, error: gate.error };
  const active = form.get("active") === "1";
  const text = cleanText(form.get("text"), 280);
  const tone = ["info", "warning", "success"].includes(String(form.get("tone"))) ? String(form.get("tone")) : "info";
  if (active && !text) return { ok: false, error: "Write the message first." };
  const db = createAdminClient();
  const { error } = await db.from("platform_settings").upsert({ key: "announcement", value: { active, text, tone }, updated_by: gate.admin.email, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "platform.announcement", { details: { active, text, tone } });
  return done("/admin/settings", active ? "Announcement is showing in every salon's app." : "Announcement hidden.");
}

export async function setWhatsAppPaused(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("platform.whatsapp_pause");
  if ("error" in gate) return { ok: false, error: gate.error };
  const paused = form.get("paused") === "1";
  const reason = cleanText(form.get("reason"), 300);
  if (paused && !reason) return { ok: false, error: "Say why (it goes in the audit log)." };
  const db = createAdminClient();
  const { error } = await db.from("platform_settings").upsert({ key: "whatsapp_paused", value: { paused, reason }, updated_by: gate.admin.email, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, paused ? "platform.whatsapp_pause" : "platform.whatsapp_resume", { details: { reason } });
  revalidatePath("/admin/whatsapp");
  return done("/admin/settings", paused ? "All WhatsApp sending is paused for every salon." : "WhatsApp sending is back on.");
}

/* ---------------------------------- Admins --------------------------------- */

export async function addAdmin(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("admins.manage");
  if ("error" in gate) return { ok: false, error: gate.error };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !isAdminRole(role)) return { ok: false, error: "Enter an email and choose a role." };
  const db = createAdminClient();
  // They must already have an Accelio login (sign up first, then be added here).
  let userId: string | null = null;
  for (let page = 1; page <= 20 && !userId; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return { ok: false, error: error.message };
    userId = data.users.find((u) => (u.email ?? "").toLowerCase() === email)?.id ?? null;
    if (data.users.length < 200) break;
  }
  if (!userId) return { ok: false, error: "No Accelio login with that email. Ask them to sign up first." };
  const { error } = await db.from("platform_admins").upsert({ user_id: userId, email, role, added_by: gate.admin.userId });
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "admins.add", { target: email, details: { role } });
  return done("/admin/admins", `${email} is now an admin (${role}).`);
}

export async function removeAdmin(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const gate = await adminFor("admins.manage");
  if ("error" in gate) return { ok: false, error: gate.error };
  const userId = idFrom(form, "userId");
  if (!userId) return { ok: false, error: "No admin." };
  if (userId === gate.admin.userId) return { ok: false, error: "You can't remove yourself." };
  const db = createAdminClient();
  const { data } = await db.from("platform_admins").select("email").eq("user_id", userId).maybeSingle();
  const { error } = await db.from("platform_admins").delete().eq("user_id", userId);
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, gate.admin, "admins.remove", { target: (data as { email?: string } | null)?.email ?? userId });
  return done("/admin/admins", "Admin removed.");
}
