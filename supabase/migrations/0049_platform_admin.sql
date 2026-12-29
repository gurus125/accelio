-- 0049: Accelio's own admin panel (/admin).
--
-- Everything here is for the people who run Accelio, not for salons.
-- None of these tables is readable by a salon: RLS is on with no policies,
-- so only the server's service-role key reaches them, and the server only
-- does so after checking the signed-in user is a platform admin.
--
-- Idempotent: safe to run more than once.

-- 1. Who can open the admin panel.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'support' check (role in ('owner', 'support', 'viewer')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
create index if not exists platform_admins_email_idx on public.platform_admins (lower(email));

-- 2. Every change an admin makes, kept for good.
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid,
  admin_email text not null,
  action text not null,
  business_id uuid references public.businesses(id) on delete set null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_business_idx on public.admin_audit_log (business_id, created_at desc);

-- 3. Notes about a salon (calls, promises, issues), visible only in the admin panel.
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  author_email text not null,
  note text not null check (length(trim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.admin_notes enable row level security;
create index if not exists admin_notes_business_idx on public.admin_notes (business_id, created_at desc);

-- 4. Platform-wide switches: the announcement banner in the app, and an emergency stop for all WhatsApp sending.
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
insert into public.platform_settings (key, value) values
  ('announcement', '{"active": false, "text": "", "tone": "info"}'::jsonb),
  ('whatsapp_paused', '{"paused": false, "reason": ""}'::jsonb)
on conflict (key) do nothing;

-- The announcement is shown to signed-in salon users, so they may read that one key.
create or replace function public.platform_announcement()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select value from public.platform_settings where key = 'announcement' and coalesce((value->>'active')::boolean, false);
$$;
revoke all on function public.platform_announcement() from public, anon;
grant execute on function public.platform_announcement() to authenticated, service_role;

-- 5. Suspending a salon (unpaid, abuse, owner's request).
alter table public.businesses add column if not exists suspended_at timestamptz;
alter table public.businesses add column if not exists suspended_reason text;

-- A salon's own members can see their salon row already; the new columns ride along.

-- 6. Free WhatsApp messages granted by an admin (goodwill, a fault on our side) sit beside paid top-ups.
alter table public.whatsapp_topups drop constraint if exists whatsapp_topups_pack_id_check;
alter table public.whatsapp_topups add constraint whatsapp_topups_pack_id_check check (pack_id in ('wa200', 'wa500', 'admin_credit'));
alter table public.whatsapp_topups drop constraint if exists whatsapp_topups_amount_paise_check;
alter table public.whatsapp_topups add constraint whatsapp_topups_amount_paise_check check (amount_paise >= 0 and (amount_paise > 0 or pack_id = 'admin_credit'));

-- 7. May this WhatsApp number send right now? False when all sending is paused, or the salon is suspended.
create or replace function public.whatsapp_send_allowed(p_phone_number_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    not coalesce((select (value->>'paused')::boolean from public.platform_settings where key = 'whatsapp_paused'), false)
    and not exists (
      select 1
      from public.whatsapp_connections c
      join public.businesses b on b.id = c.business_id
      where c.phone_number_id = p_phone_number_id and b.suspended_at is not null
    );
$$;
revoke all on function public.whatsapp_send_allowed(text) from public, anon, authenticated;
grant execute on function public.whatsapp_send_allowed(text) to service_role;

-- 8. The numbers for the admin overview, worked out in the database (no 1,000-row limit).
create or replace function public.admin_platform_overview(p_since timestamptz default now() - interval '30 days')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'salons', (select count(*) from public.businesses where not coalesce(is_demo, false)),
    'demo_salons', (select count(*) from public.businesses where coalesce(is_demo, false)),
    'suspended', (select count(*) from public.businesses where suspended_at is not null),
    'new_salons_7d', (select count(*) from public.businesses where created_at >= now() - interval '7 days' and not coalesce(is_demo, false)),
    'new_salons_30d', (select count(*) from public.businesses where created_at >= now() - interval '30 days' and not coalesce(is_demo, false)),
    'active_salons_7d', (select count(distinct business_id) from public.bills where billed_at >= now() - interval '7 days' and voided_at is null),
    'active_salons_30d', (select count(distinct business_id) from public.bills where billed_at >= now() - interval '30 days' and voided_at is null),
    'bills_today', (select count(*) from public.bills where billed_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' and voided_at is null),
    'bills_30d', (select count(*) from public.bills where billed_at >= p_since and voided_at is null),
    'sales_30d', (select coalesce(sum(total), 0) from public.bills where billed_at >= p_since and voided_at is null),
    'customers', (select count(*) from public.customers),
    'users', (select count(*) from auth.users),
    'plans', (
      select coalesce(jsonb_object_agg(plan_id, n), '{}'::jsonb)
      from (select plan_id, count(*) n from public.subscriptions where status in ('active', 'past_due', 'trial') group by plan_id) p
    ),
    'paid_active', (select count(*) from public.subscriptions where plan_id in ('starter', 'growth') and status in ('active', 'past_due') and provider_subscription_id is not null),
    'comp_active', (select count(*) from public.subscriptions where plan_id in ('starter', 'growth') and status = 'active' and provider_subscription_id is null),
    'past_due', (select count(*) from public.subscriptions where status = 'past_due'),
    'free_month_active', (select count(*) from public.subscriptions where status = 'trial'),
    'mrr_paise', (
      select coalesce(sum(case plan_id when 'starter' then 69900 when 'growth' then 129900 else 0 end), 0)
      from public.subscriptions where status in ('active', 'past_due') and provider_subscription_id is not null
    ),
    'topups_paise_30d', (select coalesce(sum(amount_paise), 0) from public.whatsapp_topups where status = 'paid' and paid_at >= p_since),
    'messages_sent_30d', (select count(*) from public.messages where status = 'sent' and sent_at >= p_since),
    'messages_failed_30d', (select count(*) from public.messages where status = 'failed' and created_at >= p_since),
    'whatsapp_connected', (select count(*) from public.whatsapp_connections where connection_status = 'connected'),
    'whatsapp_error', (select count(*) from public.whatsapp_connections where connection_status = 'error'),
    'opted_out', (select count(*) from public.customers where opted_out_at is not null),
    'billing_events_unprocessed', (select count(*) from public.billing_events where processed_at is null and created_at < now() - interval '15 minutes'),
    'signups_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'n', n) order by d), '[]'::jsonb)
      from (
        select (created_at at time zone 'Asia/Kolkata')::date d, count(*) n
        from public.businesses where created_at >= now() - interval '30 days' and not coalesce(is_demo, false)
        group by 1
      ) s
    ),
    'bills_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'n', n, 'sales', s) order by d), '[]'::jsonb)
      from (
        select (billed_at at time zone 'Asia/Kolkata')::date d, count(*) n, sum(total) s
        from public.bills where billed_at >= now() - interval '30 days' and voided_at is null
        group by 1
      ) b
    )
  );
$$;
revoke all on function public.admin_platform_overview(timestamptz) from public, anon, authenticated;
grant execute on function public.admin_platform_overview(timestamptz) to service_role;

-- 9. The salon list with the numbers support needs, searchable and paged in the database.
create or replace function public.admin_salon_list(
  p_search text default null,
  p_plan text default null,
  p_state text default null,
  p_sort text default 'newest',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  business_id uuid,
  name text,
  salon_type text,
  city text,
  phone text,
  created_at timestamptz,
  is_demo boolean,
  suspended_at timestamptz,
  owner_email text,
  plan_id text,
  sub_status text,
  has_razorpay boolean,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  whatsapp_status text,
  customers bigint,
  bills_30d bigint,
  sales_30d numeric,
  last_bill_at timestamptz,
  messages_30d bigint,
  members bigint,
  total_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select
      b.id, b.name, b.salon_type, b.city, b.phone, b.created_at, coalesce(b.is_demo, false) is_demo, b.suspended_at,
      u.email::text owner_email,
      s.plan_id, s.status sub_status, s.provider_subscription_id is not null has_razorpay, s.current_period_end, s.trial_ends_at,
      coalesce(w.connection_status, 'not_connected') whatsapp_status,
      (select count(*) from public.customers c where c.business_id = b.id) customers,
      (select count(*) from public.bills x where x.business_id = b.id and x.billed_at >= now() - interval '30 days' and x.voided_at is null) bills_30d,
      (select coalesce(sum(x.total), 0) from public.bills x where x.business_id = b.id and x.billed_at >= now() - interval '30 days' and x.voided_at is null) sales_30d,
      (select max(x.billed_at) from public.bills x where x.business_id = b.id and x.voided_at is null) last_bill_at,
      (select count(*) from public.messages m where m.business_id = b.id and m.status = 'sent' and m.sent_at >= now() - interval '30 days') messages_30d,
      (select count(*) from public.business_members bm where bm.business_id = b.id) members
    from public.businesses b
    left join auth.users u on u.id = b.owner_id
    left join public.subscriptions s on s.business_id = b.id
    left join public.whatsapp_connections w on w.business_id = b.id
    where (p_search is null or p_search = '' or b.name ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%'
           or b.phone ilike '%' || p_search || '%' or b.city ilike '%' || p_search || '%' or b.id::text = p_search)
      and (p_plan is null or p_plan = '' or coalesce(s.plan_id, 'free') = p_plan)
  ),
  filtered as (
    select * from base
    where case coalesce(p_state, '')
      when 'active' then last_bill_at >= now() - interval '7 days'
      when 'idle' then (last_bill_at is null or last_bill_at < now() - interval '14 days') and not is_demo
      when 'suspended' then suspended_at is not null
      when 'past_due' then sub_status = 'past_due'
      when 'free_month' then sub_status = 'trial'
      when 'demo' then is_demo
      when 'whatsapp_error' then whatsapp_status = 'error'
      else true
    end
  )
  select f.id, f.name, f.salon_type, f.city, f.phone, f.created_at, f.is_demo, f.suspended_at, f.owner_email,
         coalesce(f.plan_id, 'free'), coalesce(f.sub_status, 'none'), f.has_razorpay, f.current_period_end, f.trial_ends_at,
         f.whatsapp_status, f.customers, f.bills_30d, f.sales_30d, f.last_bill_at, f.messages_30d, f.members,
         count(*) over () total_count
  from filtered f
  order by
    case when p_sort = 'sales' then f.sales_30d end desc nulls last,
    case when p_sort = 'bills' then f.bills_30d end desc nulls last,
    case when p_sort = 'last_bill' then f.last_bill_at end desc nulls last,
    case when p_sort = 'name' then f.name end asc,
    f.created_at desc
  limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
$$;
revoke all on function public.admin_salon_list(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_salon_list(text, text, text, text, integer, integer) to service_role;

-- 10. One salon's numbers for its admin page.
create or replace function public.admin_salon_stats(p_business_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'customers', (select count(*) from public.customers where business_id = p_business_id),
    'customers_consented', (select count(*) from public.customers where business_id = p_business_id and whatsapp_consent = true and opted_out_at is null),
    'customers_opted_out', (select count(*) from public.customers where business_id = p_business_id and opted_out_at is not null),
    'bills_total', (select count(*) from public.bills where business_id = p_business_id and voided_at is null),
    'bills_30d', (select count(*) from public.bills where business_id = p_business_id and voided_at is null and billed_at >= now() - interval '30 days'),
    'sales_30d', (select coalesce(sum(total), 0) from public.bills where business_id = p_business_id and voided_at is null and billed_at >= now() - interval '30 days'),
    'voided_30d', (select count(*) from public.bills where business_id = p_business_id and voided_at >= now() - interval '30 days'),
    'first_bill_at', (select min(billed_at) from public.bills where business_id = p_business_id),
    'last_bill_at', (select max(billed_at) from public.bills where business_id = p_business_id and voided_at is null),
    'messages_sent_30d', (select count(*) from public.messages where business_id = p_business_id and status = 'sent' and sent_at >= now() - interval '30 days'),
    'messages_failed_30d', (select count(*) from public.messages where business_id = p_business_id and status = 'failed' and created_at >= now() - interval '30 days'),
    'services', (select count(*) from public.services where business_id = p_business_id),
    'automations_active', (select count(*) from public.automations where business_id = p_business_id and status = 'active'),
    'campaigns_30d', (select count(*) from public.campaigns where business_id = p_business_id and created_at >= now() - interval '30 days'),
    'last_snapshot_day', (select max(day) from public.insight_snapshots where business_id = p_business_id),
    'bills_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'n', n, 'sales', s) order by d), '[]'::jsonb)
      from (
        select (billed_at at time zone 'Asia/Kolkata')::date d, count(*) n, sum(total) s
        from public.bills where business_id = p_business_id and billed_at >= now() - interval '30 days' and voided_at is null
        group by 1
      ) x
    )
  );
$$;
revoke all on function public.admin_salon_stats(uuid) from public, anon, authenticated;
grant execute on function public.admin_salon_stats(uuid) to service_role;
