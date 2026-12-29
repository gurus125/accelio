import type { ConsentSource } from "@/lib/consent";
import type { SalonType } from "@/lib/counter/presets";
import type { BillPaymentMode } from "@/lib/counter/bill";
import type {
  TemplateCategory,
  TemplateKey,
  TemplateLanguage,
  TemplateStatus,
  TemplateButton,
  TemplateVariable,
  TemplateVariant,
} from "@/lib/templates/catalog";
import type { DerivedCustomerStatus } from "@/lib/customers/status";
/**
 * Row shapes for the Phase 4 Supabase tables. These mirror
 * `supabase/migrations/0001_phase4_core_schema.sql` exactly — if a column
 * changes there, it should change here too.
 */

import type { CustomerStatus } from "@/types";

export interface BusinessRow {
  id: string;
  owner_id: string;
  name: string;
  business_type: string | null;
  owner_name: string | null;
  city: string | null;
  phone: string | null;
  /** Phase 14 emergency stop (Settings -> Automations -> Pause all):
   * when set, the scheduler must not execute ANY automation for this
   * business, regardless of each automation's own status. Never cleared
   * automatically. */
  automations_paused_at: string | null;
  /** Migration 0049: set by an Accelio admin; the app shows a notice and no WhatsApp leaves the salon's number. */
  suspended_at?: string | null;
  suspended_reason?: string | null;
  /** Milestone 1 — IANA zone for every "today"/date/hour decision
   * (migration 0017). Defaults to Asia/Kolkata; read it via
   * `getBusinessTimeZone()` so a missing/invalid value falls back safely. */
  timezone?: string | null;
  /** Milestone 2 (migration 0020) — language for WhatsApp templates. */
  whatsapp_language?: TemplateLanguage | null;
  /** Milestone 2 — parlour "discreet" mode: reminders never name the service. */
  discreet_reminders?: boolean | null;
  /** Milestone 3 (migration 0021) — salon | parlour | unisex. */
  salon_type?: SalonType | null;
  /** Milestone 4 (migration 0022) — customer benefit settings. */
  send_whatsapp_bills?: boolean | null;
  wallet_cashback_per_visit?: number | null;
  wallet_expiry_days?: number | null;
  stamp_target?: number | null;
  stamp_reward_type?: "percent" | "amount" | null;
  stamp_reward_value?: number | null;
  /** Milestone 5 (migration 0023) */
  owner_digest_enabled?: boolean | null;
  owner_summary_enabled?: boolean | null;
  /** Milestone 6 (migration 0024) — % of due customers held back (0–50). */
  holdout_percent?: number | null;
  /** Demo salon (migration 0029): sample data, WhatsApp permanently off. */
  is_demo?: boolean | null;
  /** Screen language (migration 0031): English only, or English + Hindi / Bengali. */
  screen_language?: "en" | "hi" | "bn" | null;
  /** Migration 0035: Hindi/Bengali big, small English under it. */
  screen_language_first?: boolean | null;
  /** Migration 0035: staff see only Bill, Customers, Day report, Help. */
  staff_simple_menu?: boolean | null;
  /** Migration 0037: GST invoices. */
  gst_mode?: "none" | "composition" | "regular" | null;
  gstin?: string | null;
  gst_legal_name?: string | null;
  gst_address?: string | null;
  gst_state_code?: string | null;
  gst_prices_include_tax?: boolean | null;
  gst_default_rate?: number | null;
  invoice_prefix?: string | null;
  /** 0038: UPI id for the counter QR code. */
  upi_id?: string | null;
  /** 0040: feedback after each visit, Google reviews. */
  feedback_enabled?: boolean;
  google_review_url?: string | null;
  feedback_delay_hours?: number;
  review_min_rating?: number;
  /** 0041: "accelio" (bills in Accelio) or "external" (own billing software; marketing mode). */
  billing_mode?: string | null;
  /** 0044 — owner's monthly sales target in ₹ (optional). */
  monthly_target?: number | string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerRow {
  id: string;
  business_id: string;
  name: string;
  phone: string;
  /** 0045: the main customer on this number (null = this is the main one). */
  family_of?: string | null;
  /** Deprecated (Milestone 1): the old manual status. No longer written or
   * shown — use the engine-derived status (src/lib/customers/status.ts). */
  status: CustomerStatus;
  tags: string[];
  notes: string | null;
  /** Milestone 1 (migration 0018) — see src/lib/consent.ts. */
  whatsapp_consent: boolean;
  consent_source: ConsentSource | null;
  consent_at: string | null;
  opted_out_at: string | null;
  /** Milestone 3 — optional; asked for at parlours / unisex salons. */
  gender?: "female" | "male" | "other" | null;
  /** Milestone 4 — stamps since the last reward. */
  stamp_count?: number | null;
  created_at: string;
  updated_at: string;
}

export type CustomerEventType = "visit" | "note" | "other";

export interface CustomerEventRow {
  id: string;
  business_id: string;
  customer_id: string;
  event_type: CustomerEventType;
  service: string | null;
  amount: number | null;
  occurred_at: string;
  notes: string | null;
  created_at: string;
  /** Phase 15 — which team member logged this (null for CSV-imported /
   * system-generated events, or events created before this column existed). */
  created_by: string | null;
}

/** A customer row plus basic stats derived from its `customer_events` — no
 * "opportunity" intelligence, just honest counts and sums. */
export interface RealCustomer extends CustomerRow {
  visitCount: number;
  totalSpent: number;
  lastVisitAt: string | null;
  /** Milestone 1 — computed by the opportunity engine (see
   * src/lib/customers/status.ts); `status` (the old manual column) is no
   * longer shown or edited anywhere. */
  derivedStatus: DerivedCustomerStatus;
}

/** Phase 13 — a person who has voluntarily expressed interest via a
 * business's website but has not (yet) been established as a customer.
 * Mirrors `supabase/migrations/0008_phase13_leads.sql`'s `leads` table. */
export type LeadSource =
  | "website"
  | "website_brochure"
  | "website_pricing"
  | "website_contact"
  | "website_booking"
  | "manual"
  | "other";

export type LeadStatus = "new" | "contacted" | "replied" | "qualified" | "converted" | "lost";

export type LeadConsentStatus = "given" | "not_recorded";

export interface LeadRow {
  id: string;
  business_id: string;
  name: string | null;
  phone: string | null;
  phone_normalized: string | null;
  email: string | null;
  source: LeadSource;
  source_url: string | null;
  interest: string | null;
  message: string | null;
  status: LeadStatus;
  consent_status: LeadConsentStatus | null;
  consent_text: string | null;
  consent_given_at: string | null;
  /** Milestone 1 — set when the lead replies STOP on WhatsApp. */
  opted_out_at?: string | null;
  captured_at: string;
  last_contacted_at: string | null;
  converted_at: string | null;
  customer_id: string | null;
  created_at: string;
  updated_at: string;
}

/** One business's public website lead-capture form configuration. The
 * `widget_key` is the only field ever exposed to a website's client-side
 * JS — see lib/leads/widget-public.ts. */
export interface LeadWidgetRow {
  id: string;
  business_id: string;
  widget_key: string;
  button_text: string;
  intro_text: string | null;
  consent_text: string;
  default_source: Exclude<LeadSource, "manual" | "other">;
  interest_options: string[];
  accent_color: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Phase 15 — a user's access to a business: role (owner/staff) and status
 * (active/suspended). `name`/`email` are denormalized snapshots from
 * invite/accept time — there's no `profiles` table, so this is how the
 * Team page and audit trails show a person's name without extra API calls. */
/** 0046: "manager" runs the counter and customer follow-up, not money or settings (src/lib/auth/page-access.ts). */
export type BusinessMemberRole = "owner" | "manager" | "staff";
export type BusinessMemberStatus = "active" | "suspended";

export interface BusinessMemberRow {
  id: string;
  business_id: string;
  user_id: string;
  role: BusinessMemberRole;
  status: BusinessMemberStatus;
  name: string | null;
  email: string;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BusinessInvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export interface BusinessInvitationRow {
  id: string;
  business_id: string;
  email: string;
  name: string | null;
  role: BusinessMemberRole;
  invited_by: string;
  status: BusinessInvitationStatus;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type TeamAuditEventType =
  | "staff_invited"
  | "invitation_accepted"
  | "invitation_revoked"
  | "invitation_resent"
  | "staff_removed"
  | "role_changed";

export interface TeamAuditLogRow {
  id: string;
  business_id: string;
  actor_id: string | null;
  event_type: TeamAuditEventType;
  target_email: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

/**
 * One row per business's billing state. `plan_id` intentionally doesn't
 * reference a `plans` table: plans are centralized in code (see
 * `lib/billing/plans.ts`), not database-driven, so this is just the id
 * that indexes into that config. `provider_subscription_id` is null for
 * every Free-plan business, permanently — Free never talks to Razorpay at
 * all, so it lives in `status: "active"` indefinitely with no Razorpay
 * object ever existing. `"trial"` is kept as a status value purely for
 * reuse (nothing currently puts a subscription into it — every new
 * business starts on Free, not a trial). */
export type SubscriptionStatus = "trial" | "active" | "past_due" | "cancelled" | "expired";

export interface SubscriptionRow {
  id: string;
  business_id: string;
  plan_id: "free" | "starter" | "growth";
  provider: "razorpay";
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  status: SubscriptionStatus;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  /** Migration 0036: when the free month was armed (once per business). */
  trial_used_at?: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  /** Set when a paid plan is scheduled to end on Free rather than being
   * left in a blocked "cancelled" state — the webhook reads this once the
   * Razorpay cancellation actually completes and lands the business on
   * this plan with `status: "active"` instead. `null` the rest of the
   * time (including for a paid -> paid switch, which reschedules a new
   * checkout instead of landing on any fallback plan). */
  downgrade_to_plan_id: "free" | null;
  created_at: string;
  updated_at: string;
}

/** Phase 16 — append-only webhook/audit log, deduped on
 * `(provider, provider_event_id)` so a retried Razorpay delivery is never
 * double-applied. */
export interface BillingEventRow {
  id: string;
  business_id: string | null;
  provider: "razorpay";
  provider_event_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  processed_at: string | null;
  created_at: string;
}

/**
 * Business-defined expected return interval per service name. Accelio
 * Intelligence uses it as the owner's setting for that service (the price
 * list's return days win if both are set) until the salon has enough
 * history to learn its own cycle.
 */
export interface ServiceBaselineRow {
  id: string;
  business_id: string;
  service: string;
  expected_return_days: number;
  created_at: string;
  updated_at: string;
}

export type RecurringScheduleIntervalType = "monthly";
export type RecurringScheduleStatus = "active" | "paused";

/**
 * A per-customer calendar-anchored recurring reminder (e.g. a monthly
 * coaching fee due on the join-date anniversary). Deliberately separate
 * from the opportunity engine — see `lib/recurring-schedules/`.
 */
export interface RecurringScheduleRow {
  id: string;
  business_id: string;
  customer_id: string;
  label: string;
  anchor_date: string;
  interval_type: RecurringScheduleIntervalType;
  status: RecurringScheduleStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Milestone 2 — `message_templates` (migration 0020). */
export interface MessageTemplateRow {
  id: string;
  business_id: string;
  key: TemplateKey;
  language: TemplateLanguage;
  meta_language_code: string;
  variant: TemplateVariant;
  name: string;
  category: TemplateCategory;
  body: string;
  variables: TemplateVariable[];
  /** Milestone 4 (migration 0022) — quick-reply buttons. */
  buttons?: TemplateButton[] | null;
  status: TemplateStatus;
  provider_template_id: string | null;
  rejection_reason: string | null;
  status_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Milestone 3 — `services` (the price list). */
export interface ServiceRow {
  id: string;
  business_id: string;
  name: string;
  price: number;
  default_return_days: number | null;
  /** Migration 0037: per-service GST rate and SAC code (null = salon default). */
  gst_rate?: number | null;
  sac_code?: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Milestone 3 — `staff_members` (names for bill attribution). */
export interface StaffMemberRow {
  id: string;
  business_id: string;
  name: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** Milestone 3 — `bills`. */
export interface BillRow {
  id: string;
  business_id: string;
  customer_id: string | null;
  bill_number: number;
  subtotal: number;
  discount: number;
  total: number;
  payment_mode: BillPaymentMode;
  notes: string | null;
  billed_at: string;
  created_by: string | null;
  created_at: string;
  /** Milestone 4 */
  wallet_used?: number;
  amount_due?: number;
  cashback_earned?: number;
  stamp_reward_applied?: boolean;
  /** 0038: the phone's id for this bill (no double bills). */
  client_ref?: string | null;
  /** 0038: split payment parts (payment_mode "split"). */
  paid_cash?: number | null;
  paid_upi?: number | null;
  paid_card?: number | null;
  /** 0039: a bill fixed at the counter (cancelled, kept for the record). */
  voided_at?: string | null;
  void_reason?: string | null;
}

/** Milestone 4 — `wallet_credits`. */
export interface WalletCreditRow {
  id: string;
  business_id: string;
  customer_id: string;
  bill_id: string | null;
  amount: number;
  remaining: number;
  expires_at: string;
  reminded_at: string | null;
  created_at: string;
}

/** Milestone 3 — `bill_items`. */
export interface BillItemRow {
  id: string;
  business_id: string;
  bill_id: string;
  service_id: string | null;
  service_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  net_amount: number;
  staff_member_id: string | null;
  staff_name: string | null;
  note: string | null;
  created_at: string;
}

/** Milestone 5 — `owner_notifications`. */
export interface OwnerNotificationRow {
  id: string;
  business_id: string;
  kind: "morning_digest" | "evening_summary" | "monthly_report";
  local_date: string;
  /** "sending": claimed by a cron tick that is sending it right now (0043). */
  status: "sending" | "sent" | "skipped" | "failed";
  detail: string | null;
  provider_message_id: string | null;
  customer_ids: string[];
  estimated_amount: number | null;
  approved_at: string | null;
  declined_at: string | null;
  processed_at: string | null;
  processed_count: number | null;
  created_at: string;
  updated_at: string;
}

/** 0042 — `packages` (what the salon sells). */
export interface PackageRow {
  id: string;
  business_id: string;
  name: string;
  price: number;
  validity_days: number;
  items: { service_id?: string | null; service_name: string; sessions: number }[];
  active: boolean;
  created_at: string;
  updated_at: string;
}
