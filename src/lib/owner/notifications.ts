/**
 * Milestone 5 — the owner on WhatsApp. Runs on every scheduler tick
 * (POST /api/automations/run) with the service-role client, and from the
 * webhook / app when the owner answers.
 *
 *  - Morning (9–11 local): digest to the owner's number (businesses.phone):
 *    customers due today and the estimated ₹, with "Send reminders" /
 *    "Not today" buttons. The due list is saved on owner_notifications.
 *  - When the owner taps "Send reminders" (or replies SEND, or approves in
 *    the app), the next tick sends the approved return reminder to each of
 *    those customers — re-checking consent and cooldown first — and tells
 *    the owner how many went out.
 *  - Evening (20–22 local): summary — visits, sales, customers who came
 *    back after a reminder and their ₹.
 *
 * Each message goes at most once per business per local day (unique
 * owner_notifications row). Owner messages aren't customer conversations,
 * so they are not stored in `messages` (same as automation Test Mode).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { getOutreachContextForBusiness } from "@/lib/recommendations/utils";
import { canMessageCustomer } from "@/lib/consent";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, getZonedParts, zonedTimeToUtc } from "@/lib/dates";
import { REACTIVATION_ATTRIBUTION_DAYS } from "@/lib/analytics/reactivation";
import { getActiveWhatsAppConnection, markMessageFailed, markMessageSent, reserveWhatsAppMessage } from "@/lib/whatsapp/queries";
import { isWhatsAppEnvConfigured } from "@/lib/whatsapp/config";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { sendWhatsAppText } from "@/lib/whatsapp/client";
import { dispatchWhatsAppMessage, messageRecordFields } from "@/lib/whatsapp/send";
import { getWhatsAppReservationContext } from "@/lib/billing/limits";
import { businessTemplateLanguage, prepareWhatsAppSend } from "@/lib/templates/prepare";
import { listMessageTemplates } from "@/lib/templates/queries";
import { planText } from "@/lib/templates/plan";
import type { TemplateValues } from "@/lib/templates/render";
import type { TemplateKey } from "@/lib/templates/catalog";
import { assignDueGroups, markReminderSent } from "@/lib/proof/assignments";
import { MAX_REMINDERS_PER_DIGEST, formatAmount, ownerFirstName, ownerSlotAt, sumEstimated, type DueCustomer } from "./digest";
import { loadBusinessInsight } from "@/lib/intelligence/queries";
import { pickForDay, pickReminders } from "@/lib/intelligence/reminders";
import { ladderOpportunityType, ladderState, winBackOfferText } from "@/lib/intelligence/win-back";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { eveningInsightLine, leakAlertLine, unusualAlertLine } from "@/lib/intelligence/owner-lines";
import { loadMoneyLeaks, loadMonthlyReport, loadTargetPace } from "@/lib/intelligence/smart-owner-queries";
import { addMonths, firstWeeksNote, monthName, monthOf, recoveredText, targetLine } from "@/lib/intelligence/monthly";
import { loadUnusualAlerts } from "@/lib/intelligence/owner-queries";
import type { BusinessRow, CustomerRow, OwnerNotificationRow } from "@/types/database";
import { remindersPausedForStaleData } from "@/lib/marketing-mode/server";

export interface OwnerRunSummary {
  digestsSent: number;
  summariesSent: number;
  remindersSent: number;
  skipped: number;
  failed: number;
}

/**
 * Customers to remind today (or, for "Fill my slow day", due by the day of
 * `at`), messageable, with estimated ₹, minus the hold-back group
 * (Milestone 6). Picked and ranked by Accelio Intelligence (see
 * src/lib/intelligence/reminders.ts); consent, opt-out, unanswered replies
 * and the 7-day contact cooldown are enforced there, the hold-back group
 * here. With `record`, first-seen hold-back assignments are stored.
 */
export async function computeDueCustomers(
  business: BusinessRow,
  supabase: SupabaseClient,
  at: Date,
  now: Date = at,
  options: { record?: boolean } = { record: true }
): Promise<DueCustomer[]> {
  const timeZone = getBusinessTimeZone(business);
  const outreach = await getOutreachContextForBusiness(business.id, supabase);
  const lastMessagedAt = new Map<string, string | null>();
  for (const [id, ctx] of outreach) lastMessagedAt.set(id, ctx.lastQualifyingMessageAt);

  const insight = await loadBusinessInsight(business, { supabase, now, lastMessagedAt });
  const targetDate = businessDateKey(at, timeZone);
  const isFutureDay = targetDate > businessDateKey(now, timeZone);
  const picks = isFutureDay
    ? pickForDay(insight.customers, { now, timeZone, targetDate, outreach, limit: MAX_REMINDERS_PER_DIGEST })
    : pickReminders(insight.customers, { now, timeZone, outreach, limit: MAX_REMINDERS_PER_DIGEST }).send;

  const due: DueCustomer[] = picks.map((p) => ({
    customerId: p.customerId,
    estimatedValue: p.estimatedValue,
    lastVisitAt: p.lastVisitAt,
    opportunityType: p.opportunityType,
  }));
  const segmentOf = new Map(picks.map((p) => [p.customerId, p.segment]));
  const groups = await assignDueGroups(
    business,
    due.map((d) => ({ ...d, segment: segmentOf.get(d.customerId) ?? null })),
    supabase,
    { record: options.record, now }
  );
  return due.filter((d) => groups.get(d.customerId) !== "held_back");
}

async function sendToOwner(
  business: BusinessRow,
  supabase: SupabaseClient,
  purpose: TemplateKey,
  values: TemplateValues,
  now: Date
): Promise<{ ok: true; providerMessageId: string } | { ok: false; error: string }> {
  const to = business.phone ? normalizePhoneForWhatsApp(business.phone) : null;
  if (!to) return { ok: false, error: "Add your own WhatsApp number in Settings → Business profile." };
  const connection = await getActiveWhatsAppConnection(business.id, supabase);
  if (!connection) return { ok: false, error: "WhatsApp isn't connected." };
  const language = businessTemplateLanguage(business);
  const plan = await prepareWhatsAppSend({
    business,
    recipient: { name: business.owner_name },
    purpose,
    forceTemplate: true,
    lastInboundAt: null,
    supabase,
    now,
    extraValues: { owner_first_name: ownerFirstName(business.owner_name, language), ...values },
  });
  if (!plan.ok) return { ok: false, error: plan.error };
  return dispatchWhatsAppMessage({ phoneNumberId: connection.phone_number_id, to, plan });
}

/**
 * Free text to the owner (free-month updates), between 9am and 9pm their
 * time. Free text only reaches them inside their 24-hour WhatsApp window
 * (they usually tap the morning digest); the app shows the same results.
 */
export async function sendOwnerFreeText(business: BusinessRow, text: string, supabase: SupabaseClient, now: Date = new Date()): Promise<boolean | null> {
  const hour = getZonedParts(now, getBusinessTimeZone(business)).hour;
  if (hour < 9 || hour >= 21) return null;
  if (!isWhatsAppEnvConfigured) return false;
  const to = business.phone ? normalizePhoneForWhatsApp(business.phone) : null;
  const connection = await getActiveWhatsAppConnection(business.id, supabase);
  if (!to || !connection) return false;
  try {
    await sendWhatsAppText(connection.phone_number_id, { to, body: text });
    return true;
  } catch {
    return false;
  }
}

async function recordNotification(
  supabase: SupabaseClient,
  row: Pick<OwnerNotificationRow, "business_id" | "kind" | "local_date" | "status"> & Partial<OwnerNotificationRow>
): Promise<void> {
  const { error } = await supabase.from("owner_notifications").insert(row);
  // 23505: another tick already recorded today's — fine, nothing to do.
  if (error && error.code !== "23505") console.error("[owner] Couldn't record notification.", error.message);
}

/**
 * Claims today's digest / summary before sending, so two overlapping cron
 * ticks can't both send it. Returns the row id, or null if another tick
 * already has it.
 */
async function claimNotification(
  supabase: SupabaseClient,
  row: Pick<OwnerNotificationRow, "business_id" | "kind" | "local_date"> & Partial<OwnerNotificationRow>
): Promise<string | null> {
  const { data, error } = await supabase.from("owner_notifications").insert({ ...row, status: "sending" }).select("id").maybeSingle();
  if (error) {
    if (error.code !== "23505") console.error("[owner] Couldn't claim notification.", error.message);
    return null;
  }
  return (data as { id: string } | null)?.id ?? null;
}

async function finishNotification(supabase: SupabaseClient, id: string, fields: Partial<OwnerNotificationRow>): Promise<void> {
  const { error } = await supabase.from("owner_notifications").update(fields).eq("id", id);
  if (error) console.error("[owner] Couldn't update notification.", error.message);
}

async function alreadyHandled(supabase: SupabaseClient, businessId: string, kind: string, day: string): Promise<boolean> {
  const { data } = await supabase.from("owner_notifications").select("id").eq("business_id", businessId).eq("kind", kind).eq("local_date", day).maybeSingle();
  return Boolean(data);
}

async function runMorningDigest(business: BusinessRow, supabase: SupabaseClient, now: Date, day: string, summary: OwnerRunSummary) {
  // Marketing mode with old visit data: wait (not recorded, so it goes out once today's upload arrives).
  if (await remindersPausedForStaleData(supabase, business, now).catch(() => false)) {
    summary.skipped++;
    return;
  }
  const due = await computeDueCustomers(business, supabase, now);
  if (due.length === 0) {
    await recordNotification(supabase, { business_id: business.id, kind: "morning_digest", local_date: day, status: "skipped", detail: "No customers due today." });
    summary.skipped++;
    return;
  }
  const estimated = sumEstimated(due);
  const claimId = await claimNotification(supabase, {
    business_id: business.id,
    kind: "morning_digest",
    local_date: day,
    customer_ids: due.map((d) => d.customerId),
    estimated_amount: estimated,
  });
  if (!claimId) return; // another tick is sending it
  const result = await sendToOwner(business, supabase, "owner_daily_digest", { due_count: String(due.length), estimated_amount: formatAmount(estimated) }, now);
  await finishNotification(supabase, claimId, {
    status: result.ok ? "sent" : "failed",
    detail: result.ok ? null : result.error,
    provider_message_id: result.ok ? result.providerMessageId : null,
  });
  if (result.ok) summary.digestsSent++;
  else summary.failed++;
}

async function runEveningSummary(business: BusinessRow, supabase: SupabaseClient, now: Date, day: string, summary: OwnerRunSummary) {
  const timeZone = getBusinessTimeZone(business);
  const { data, error } = await supabase.rpc("owner_day_summary", {
    p_business_id: business.id,
    p_from: zonedTimeToUtc(day, "00:00", timeZone).toISOString(),
    p_to: zonedTimeToUtc(addDaysToDateKey(day, 1), "00:00", timeZone).toISOString(),
    p_attribution_days: REACTIVATION_ATTRIBUTION_DAYS,
  });
  if (error || !data) {
    console.error("[owner] Day summary failed.", error?.message);
    summary.failed++;
    return;
  }
  const s = data as { visit_count: number; sales_amount: number; returned_count: number; returned_amount: number };
  if (Number(s.visit_count) === 0) {
    await recordNotification(supabase, { business_id: business.id, kind: "evening_summary", local_date: day, status: "skipped", detail: "No visits today." });
    summary.skipped++;
    return;
  }
  const claimId = await claimNotification(supabase, { business_id: business.id, kind: "evening_summary", local_date: day });
  if (!claimId) return; // another tick is sending it
  const result = await sendToOwner(
    business,
    supabase,
    "owner_evening_summary",
    {
      visit_count: String(s.visit_count),
      sales_amount: formatAmount(Number(s.sales_amount)),
      returned_count: String(s.returned_count),
      returned_amount: formatAmount(Number(s.returned_amount)),
    },
    now
  );
  await finishNotification(supabase, claimId, {
    status: result.ok ? "sent" : "failed",
    detail: result.ok ? JSON.stringify(s) : result.error,
    provider_message_id: result.ok ? result.providerMessageId : null,
  });
  if (result.ok) summary.summariesSent++;
  else summary.failed++;
  if (result.ok) await sendEveningInsight(business, supabase, now, day);
}

/** Each customer's latest visit (for the win-back ladder). */
async function loadLastVisits(supabase: SupabaseClient, businessId: string, customerIds: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!customerIds.length) return out;
  const rows = await fetchAllPages<{ customer_id: string; occurred_at: string }>((from, to) =>
    supabase
      .from("customer_events")
      .select("customer_id, occurred_at")
      .eq("business_id", businessId)
      .eq("event_type", "visit")
      .in("customer_id", customerIds)
      .gte("occurred_at", new Date(Date.now() - 800 * 86_400_000).toISOString())
      .order("id")
      .range(from, to)
  ).catch(() => []);
  for (const r of rows) {
    const cur = out.get(r.customer_id);
    if (!cur || r.occurred_at > cur) out.set(r.customer_id, r.occurred_at);
  }
  return out;
}

/** The monthly proof report on the owner's WhatsApp (utility template). */
async function runMonthlyReport(business: BusinessRow, supabase: SupabaseClient, now: Date, month: string, summary: OwnerRunSummary) {
  const report = await loadMonthlyReport(business, month, null, supabase, now);
  const localDate = `${month}-01`;
  if (!report || report.bills.value === 0) {
    await recordNotification(supabase, { business_id: business.id, kind: "monthly_report", local_date: localDate, status: "skipped", detail: "No bills last month." });
    summary.skipped++;
    return;
  }
  const claimId = await claimNotification(supabase, { business_id: business.id, kind: "monthly_report", local_date: localDate });
  if (!claimId) return;
  const language = businessTemplateLanguage(business);
  const result = await sendToOwner(
    business,
    supabase,
    "owner_monthly_report",
    {
      month_name: monthName(month, language),
      sales_amount: formatAmount(report.sales.value),
      new_count: String(report.newCustomers.value),
      // In a salon's first weeks "new customers" are mostly old ones billed here for the first time: say so (the template text is fixed).
      recovered_text: `${recoveredText(report.recovered.amount, report.recovered.confidence, language)}${report.newIncludesOld ? firstWeeksNote(language) : ""}`,
    },
    now
  );
  await finishNotification(supabase, claimId, {
    status: result.ok ? "sent" : "failed",
    detail: result.ok ? JSON.stringify({ sales: report.sales.value, recovered: report.recovered.amount }) : result.error,
    provider_message_id: result.ok ? result.providerMessageId : null,
  });
  if (result.ok) summary.summariesSent++;
  else summary.failed++;
}

/**
 * Accelio Intelligence: one useful line after the evening summary
 * ("3 regulars are slipping away: Ananya, Rohit…"). Free text, so WhatsApp
 * only delivers it inside the owner's 24-hour window (e.g. they answered
 * this morning's digest); outside it, it's rejected quietly, the same as
 * the "reminders sent" note. Also refreshes the salon's learned cycles
 * once a day. Never fails the summary.
 */
async function sendEveningInsight(business: BusinessRow, supabase: SupabaseClient, now: Date, day: string): Promise<void> {
  try {
    const insight = await loadBusinessInsight(business, { supabase, now });
    const tomorrow = new Date(`${addDaysToDateKey(day, 1)}T12:00:00Z`).getUTCDay();
    const language = businessTemplateLanguage(business);
    const line = eveningInsightLine(insight, language, tomorrow);
    // Owner-only: today's unusual cash / discounts, compared with the same weekday.
    const alerts = (await loadUnusualAlerts(business, supabase, now).catch(() => [])).filter((a) => a.date === day);
    // Monthly target pace, every evening when a target is set.
    const pace = await loadTargetPace(business, supabase, now).catch(() => null);
    // Money leaks per staff: once a week (Monday evening), so it doesn't repeat daily.
    const leaks = tomorrow === 2 ? await loadMoneyLeaks(business, supabase, now).catch(() => null) : null;
    const body = [
      line,
      pace ? targetLine(pace, language) : null,
      ...alerts.slice(0, 2).map((a) => unusualAlertLine(a, language)),
      ...(leaks?.alerts ?? []).slice(0, 2).map((a) => leakAlertLine(a, language)),
    ]
      .filter(Boolean)
      .join("\n");
    const connection = await getActiveWhatsAppConnection(business.id, supabase);
    const ownerTo = business.phone ? normalizePhoneForWhatsApp(business.phone) : null;
    if (body && connection && ownerTo && isWhatsAppEnvConfigured) {
      await sendWhatsAppText(connection.phone_number_id, { to: ownerTo, body }).catch(() => undefined);
    }
  } catch (err) {
    console.warn("[owner] Evening insight skipped:", err instanceof Error ? err.message : err);
  }
}

/** Sends the return reminders the owner approved this morning. */
export async function processApprovedDigest(
  business: BusinessRow,
  digest: OwnerNotificationRow,
  supabase: SupabaseClient,
  now: Date
): Promise<{ sent: number; skipped: number; failed: number }> {
  const result = { sent: 0, skipped: 0, failed: 0 };
  // Claim it first so two overlapping ticks can't both send.
  const { data: claimed } = await supabase
    .from("owner_notifications")
    .update({ processed_at: now.toISOString() })
    .eq("id", digest.id)
    .is("processed_at", null)
    .select("id")
    .maybeSingle();
  if (!claimed) return result;

  const connection = await getActiveWhatsAppConnection(business.id, supabase);
  const reservationContext = await getWhatsAppReservationContext(business.id, supabase);
  const templates = await listMessageTemplates(business.id, supabase);
  const outreach = await getOutreachContextForBusiness(business.id, supabase);
  if (!connection || !reservationContext || !isWhatsAppEnvConfigured) {
    await supabase.from("owner_notifications").update({ processed_count: 0, detail: "WhatsApp isn't connected or billing couldn't be verified." }).eq("id", digest.id);
    return result;
  }

  // Win-back ladder: where each customer is (reminder, small offer, last offer).
  const lastVisits = await loadLastVisits(supabase, business.id, digest.customer_ids);
  const language = businessTemplateLanguage(business);
  let offerPercent: number | null = null;

  for (const customerId of digest.customer_ids) {
    const { data } = await supabase.from("customers").select("*").eq("business_id", business.id).eq("id", customerId).maybeSingle();
    const customer = data as CustomerRow | null;
    const to = customer ? normalizePhoneForWhatsApp(customer.phone) : null;
    const ctx = outreach.get(customerId);
    // Re-check: they may have opted out, visited, or been messaged since 9am.
    const recentlyContacted = Boolean(
      ctx?.lastQualifyingMessageAt && new Date(ctx.lastQualifyingMessageAt).getTime() >= new Date(digest.created_at).getTime()
    );
    if (!customer || !to || !canMessageCustomer(customer) || recentlyContacted) {
      result.skipped++;
      continue;
    }
    const ladder = ladderState(ctx?.reminderSentAt ?? [], lastVisits.get(customerId) ?? null, now);
    if (!ladder.nextStep || !ladder.ready) {
      result.skipped++; // all three tries used, or too soon for the next one
      continue;
    }
    const step = ladder.nextStep;
    if (step > 1 && offerPercent === null) {
      const insight = await getBusinessInsight(business, { supabase, now }).catch(() => null);
      offerPercent = insight?.learning?.offer?.suggestedPercent ?? 10;
    }
    const plan =
      step === 1
        ? await prepareWhatsAppSend({ business, recipient: { customerId, name: customer.name }, purpose: "return_reminder", templates, supabase, now })
        : await prepareWhatsAppSend({
            business,
            recipient: { customerId, name: customer.name },
            purpose: "offer",
            templates,
            supabase,
            now,
            extraValues: { offer_text: winBackOfferText(step, offerPercent ?? 10, language) },
          });
    if (!plan.ok) {
      result.skipped++;
      continue;
    }
    const { messageType, templateName } = messageRecordFields(plan);
    const reservation = await reserveWhatsAppMessage(
      {
        businessId: business.id,
        customerId,
        opportunityType: ladderOpportunityType(step, "due_to_return"),
        messageType,
        templateName,
        content: planText(plan),
        periodStart: reservationContext.periodStart,
        limit: reservationContext.limit,
      },
      supabase
    );
    if (!reservation) {
      result.skipped += 1;
      break; // plan's WhatsApp limit reached
    }
    if (!reservation.isNewReservation) {
      result.skipped++;
      continue;
    }
    const sent = await dispatchWhatsAppMessage({ phoneNumberId: connection.phone_number_id, to, plan });
    if (sent.ok) {
      await markMessageSent(reservation.message.id, sent.providerMessageId, supabase);
      await markReminderSent(business.id, customerId, now, supabase);
      result.sent++;
    } else {
      await markMessageFailed(reservation.message.id, sent.error, supabase);
      result.failed++;
    }
  }

  await supabase.from("owner_notifications").update({ processed_count: result.sent }).eq("id", digest.id);

  // Tell the owner. They usually just tapped the button (inside the 24h
  // window), so a plain text works; if not, WhatsApp rejects it quietly.
  const ownerTo = business.phone ? normalizePhoneForWhatsApp(business.phone) : null;
  if (ownerTo) {
    const lang = businessTemplateLanguage(business);
    const text =
      lang === "hi"
        ? `✅ ${result.sent} ग्राहकों को रिमाइंडर भेज दिया गया।${result.skipped ? ` ${result.skipped} छोड़े गए (मना किया / पहले ही मैसेज किया)।` : ""}`
        : lang === "bn"
          ? `✅ ${result.sent} জন গ্রাহককে রিমাইন্ডার পাঠানো হয়েছে।${result.skipped ? ` ${result.skipped} জনকে বাদ দেওয়া হয়েছে (মেসেজ বন্ধ / আগেই মেসেজ করা)।` : ""}`
        : lang === "hinglish"
          ? `✅ ${result.sent} customers ko reminder bhej diya.${result.skipped ? ` ${result.skipped} skip kiye (opt-out / pehle hi message).` : ""}`
          : `✅ Reminders sent to ${result.sent} customers.${result.skipped ? ` ${result.skipped} skipped (opted out or already messaged).` : ""}`;
    await sendWhatsAppText(connection.phone_number_id, { to: ownerTo, body: text }).catch(() => undefined);
  }
  return result;
}

/** Records the owner's answer to today's digest (WhatsApp button / reply,
 * or the in-app button). Returns false when there's no open digest today. */
export async function recordDigestAnswer(supabase: SupabaseClient, business: BusinessRow, answer: "send" | "skip", at: Date): Promise<boolean> {
  const day = businessDateKey(at, getBusinessTimeZone(business));
  const { data } = await supabase
    .from("owner_notifications")
    .update(answer === "send" ? { approved_at: at.toISOString() } : { declined_at: at.toISOString() })
    .eq("business_id", business.id)
    .eq("kind", "morning_digest")
    .eq("local_date", day)
    .eq("status", "sent")
    .is("approved_at", null)
    .is("declined_at", null)
    .select("id")
    .maybeSingle();
  return Boolean(data);
}

/** One scheduler tick for every business with an owner number. */
export async function runOwnerNotifications(admin: SupabaseClient, now: Date = new Date()): Promise<OwnerRunSummary> {
  const summary: OwnerRunSummary = { digestsSent: 0, summariesSent: 0, remindersSent: 0, skipped: 0, failed: 0 };
  if (!isWhatsAppEnvConfigured) return summary;

  let businesses: BusinessRow[];
  try {
    businesses = await fetchAllPages<BusinessRow>((from, to) => admin.from("businesses").select("*").not("phone", "is", null).order("id").range(from, to));
  } catch (err) {
    console.error("[owner] Couldn't list businesses.", err instanceof Error ? err.message : err);
    return summary;
  }

  for (const business of businesses) {
    try {
      const timeZone = getBusinessTimeZone(business);
      const day = businessDateKey(now, timeZone);

      // 1. Approved digests waiting to be sent (today's only — a stale
      //    approval never fires the next day).
      const { data: pending } = await admin
        .from("owner_notifications")
        .select("*")
        .eq("business_id", business.id)
        .eq("kind", "morning_digest")
        .eq("local_date", day)
        .not("approved_at", "is", null)
        .is("processed_at", null)
        .maybeSingle();
      if (pending) {
        const r = await processApprovedDigest(business, pending as OwnerNotificationRow, admin, now);
        summary.remindersSent += r.sent;
        summary.skipped += r.skipped;
        summary.failed += r.failed;
      }

      // 2. Morning digest / evening summary in their windows.
      const slot = ownerSlotAt(now, timeZone);
      if (slot === "morning_digest" && business.owner_digest_enabled !== false && !(await alreadyHandled(admin, business.id, slot, day))) {
        await runMorningDigest(business, admin, now, day, summary);
      }
      if (slot === "evening_summary" && business.owner_summary_enabled !== false && !(await alreadyHandled(admin, business.id, slot, day))) {
        await runEveningSummary(business, admin, now, day, summary);
      }
      // 3. Monthly report: last month's, in the morning window of the 1st–3rd.
      const reportMonth = addMonths(monthOf(day), -1);
      if (
        slot === "morning_digest" &&
        Number(day.slice(8, 10)) <= 3 &&
        business.owner_summary_enabled !== false &&
        !(await alreadyHandled(admin, business.id, "monthly_report", `${reportMonth}-01`))
      ) {
        await runMonthlyReport(business, admin, now, reportMonth, summary);
      }
    } catch (err) {
      summary.failed++;
      console.error("[owner] Tick failed for a business.", err instanceof Error ? err.message : err);
    }
  }
  return summary;
}
