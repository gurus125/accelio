-- 0041 — For salons that keep their own billing software ("marketing mode"),
-- and the WhatsApp QR to join.
--
--  * businesses.billing_mode: 'accelio' (bills made at Accelio's counter,
--    the default) or 'external' (visits come from a daily upload, quick
--    visits and QR check-ins). In external mode, reminders pause while the
--    visit data is more than a day and a half old, so nobody is reminded
--    who already came.
--  * customer_events.external_ref: a fingerprint of an uploaded visit
--    (phone | date | service | amount) so uploading the same file twice
--    never adds a visit twice.
-- Idempotent.

alter table public.businesses add column if not exists billing_mode text not null default 'accelio';
alter table public.businesses drop constraint if exists businesses_billing_mode_check;
alter table public.businesses add constraint businesses_billing_mode_check check (billing_mode in ('accelio', 'external'));

alter table public.customer_events add column if not exists external_ref text;
alter table public.customer_events drop constraint if exists customer_events_external_ref_check;
alter table public.customer_events add constraint customer_events_external_ref_check check (external_ref is null or length(external_ref) <= 200);
-- Not partial, so it can back "on conflict do nothing"; NULLs never clash.
create unique index if not exists customer_events_business_external_ref_key on public.customer_events (business_id, external_ref);
-- "When did visit data last arrive?" (the stale-data guard).
create index if not exists customer_events_business_visit_created_idx on public.customer_events (business_id, created_at desc) where event_type = 'visit';
