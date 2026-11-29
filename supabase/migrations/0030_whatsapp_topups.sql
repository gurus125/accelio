-- WhatsApp top-ups: extra messages for the current billing month, bought
-- once through Razorpay (Billing page). A paid top-up raises that month's
-- WhatsApp limit by its `messages`.
--
-- Members can READ their business's top-ups. Nobody can insert or update
-- them from the browser: rows are written only by the server (service
-- role) after Razorpay's signature checks out, so a paid row can't be faked.
--
-- Idempotent: safe to re-run.

create table if not exists public.whatsapp_topups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  pack_id text not null check (pack_id in ('wa200', 'wa500')),
  messages integer not null check (messages > 0 and messages <= 100000),
  amount_paise integer not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  razorpay_order_id text not null,
  razorpay_payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create unique index if not exists whatsapp_topups_order_key on public.whatsapp_topups (razorpay_order_id);
create index if not exists whatsapp_topups_business_id_idx on public.whatsapp_topups (business_id);
create index if not exists whatsapp_topups_business_paid_idx on public.whatsapp_topups (business_id, paid_at) where status = 'paid';

alter table public.whatsapp_topups enable row level security;

drop policy if exists whatsapp_topups_select_member on public.whatsapp_topups;
create policy whatsapp_topups_select_member on public.whatsapp_topups
  for select using (public.is_business_member(business_id));
-- No insert/update/delete policies on purpose (service role only).
