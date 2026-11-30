-- GST invoices (paid plans and the free month).
--
-- businesses: GST settings (mode none/composition/regular, GSTIN, legal name,
--   address, state code, whether prices include GST, default rate, invoice
--   number prefix).
-- services.gst_rate / sac_code: per-service overrides (e.g. products at 18%).
-- invoices: one per bill, numbered without gaps per financial year
--   ("INV/26-27/0001"), with the supplier's details and every line's tax
--   frozen at issue time. Tax invoices for regular GST salons, bills of supply
--   for composition salons.
-- credit_notes: the only way to cancel or correct an issued invoice
--   ("CN/26-27/0001"); the invoice is marked cancelled, never edited or deleted.
--
-- Invoices and credit notes are created only through create_invoice() /
-- create_credit_note() (they allocate the number under a lock and check
-- membership). Nobody can update or delete them directly; the law requires
-- keeping them (about 6 years).
--
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists gst_mode text not null default 'none';
alter table public.businesses drop constraint if exists businesses_gst_mode_check;
alter table public.businesses add constraint businesses_gst_mode_check check (gst_mode in ('none', 'composition', 'regular'));
alter table public.businesses add column if not exists gstin text;
alter table public.businesses drop constraint if exists businesses_gstin_check;
alter table public.businesses add constraint businesses_gstin_check check (gstin is null or gstin ~ '^[0-9]{2}[A-Z0-9]{13}$');
alter table public.businesses add column if not exists gst_legal_name text;
alter table public.businesses add column if not exists gst_address text;
alter table public.businesses add column if not exists gst_state_code text;
alter table public.businesses drop constraint if exists businesses_gst_state_code_check;
alter table public.businesses add constraint businesses_gst_state_code_check check (gst_state_code is null or gst_state_code ~ '^[0-9]{2}$');
alter table public.businesses add column if not exists gst_prices_include_tax boolean not null default true;
alter table public.businesses add column if not exists gst_default_rate numeric(5, 2) not null default 5;
alter table public.businesses drop constraint if exists businesses_gst_default_rate_check;
alter table public.businesses add constraint businesses_gst_default_rate_check check (gst_default_rate in (0, 5, 12, 18, 28));
alter table public.businesses add column if not exists invoice_prefix text not null default 'INV';
alter table public.businesses drop constraint if exists businesses_invoice_prefix_check;
alter table public.businesses add constraint businesses_invoice_prefix_check check (invoice_prefix ~ '^[A-Z0-9]{1,5}$');

alter table public.services add column if not exists gst_rate numeric(5, 2);
alter table public.services drop constraint if exists services_gst_rate_check;
alter table public.services add constraint services_gst_rate_check check (gst_rate is null or gst_rate in (0, 5, 12, 18, 28));
alter table public.services add column if not exists sac_code text;
alter table public.services drop constraint if exists services_sac_code_check;
alter table public.services add constraint services_sac_code_check check (sac_code is null or sac_code ~ '^[0-9]{4,8}$');

-- ---------------------------------------------------------------------------
create table if not exists public.invoice_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  series text not null check (series in ('invoice', 'credit_note')),
  fy text not null check (fy ~ '^[0-9]{2}-[0-9]{2}$'),
  last_seq integer not null default 0,
  primary key (business_id, series, fy)
);
alter table public.invoice_counters enable row level security;
drop policy if exists invoice_counters_select_member on public.invoice_counters;
create policy invoice_counters_select_member on public.invoice_counters
  for select using (public.is_business_member(business_id));

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  kind text not null check (kind in ('tax_invoice', 'bill_of_supply')),
  fy text not null,
  seq integer not null check (seq > 0),
  number text not null check (length(number) between 1 and 20),
  issued_at timestamptz not null default now(),
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  supplier jsonb not null,
  customer_name text,
  customer_gstin text check (customer_gstin is null or customer_gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  place_of_supply text not null check (place_of_supply ~ '^[0-9]{2}$'),
  lines jsonb not null,
  taxable_total numeric(12, 2) not null,
  cgst_total numeric(12, 2) not null default 0,
  sgst_total numeric(12, 2) not null default 0,
  igst_total numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null,
  share_token uuid not null default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (business_id, fy, seq)
);
create unique index if not exists invoices_bill_key on public.invoices (bill_id) where bill_id is not null;
create unique index if not exists invoices_share_token_key on public.invoices (share_token);
create index if not exists invoices_business_id_idx on public.invoices (business_id);
create index if not exists invoices_business_issued_idx on public.invoices (business_id, issued_at desc);
alter table public.invoices enable row level security;
drop policy if exists invoices_select_member on public.invoices;
create policy invoices_select_member on public.invoices
  for select using (public.is_business_member(business_id));

create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  fy text not null,
  seq integer not null check (seq > 0),
  number text not null check (length(number) between 1 and 20),
  issued_at timestamptz not null default now(),
  reason text not null check (length(trim(reason)) between 3 and 200),
  taxable_total numeric(12, 2) not null,
  cgst_total numeric(12, 2) not null default 0,
  sgst_total numeric(12, 2) not null default 0,
  igst_total numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (business_id, fy, seq),
  unique (invoice_id)
);
create index if not exists credit_notes_business_id_idx on public.credit_notes (business_id);
create index if not exists credit_notes_business_issued_idx on public.credit_notes (business_id, issued_at desc);
alter table public.credit_notes enable row level security;
drop policy if exists credit_notes_select_member on public.credit_notes;
create policy credit_notes_select_member on public.credit_notes
  for select using (public.is_business_member(business_id));

-- Issued documents are never edited or deleted. Allowed: an invoice's status
-- moving from issued to cancelled (create_credit_note); the link to a deleted
-- customer or bill becoming empty (the invoice keeps its own copy of the
-- name and lines); and everything going when the whole business account is
-- deleted.
create or replace function public.invoices_lock() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.businesses b where b.id = old.business_id) then
    return case when tg_op = 'DELETE' then old else new end; -- account closed
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Invoices can''t be deleted. Issue a credit note instead.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['status', 'customer_id', 'bill_id']) <> (to_jsonb(old) - array['status', 'customer_id', 'bill_id'])
     or (new.customer_id is distinct from old.customer_id and new.customer_id is not null)
     or (new.bill_id is distinct from old.bill_id and new.bill_id is not null)
     or (new.status <> old.status and not (old.status = 'issued' and new.status = 'cancelled')) then
    raise exception 'Invoices can''t be changed. Issue a credit note instead.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists invoices_lock on public.invoices;
create trigger invoices_lock before update or delete on public.invoices for each row execute function public.invoices_lock();

create or replace function public.credit_notes_lock() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.businesses b where b.id = old.business_id) then
    return case when tg_op = 'DELETE' then old else new end; -- account closed
  end if;
  raise exception 'Credit notes can''t be changed or deleted.' using errcode = '42501';
end; $$;
drop trigger if exists credit_notes_lock on public.credit_notes;
create trigger credit_notes_lock before update or delete on public.credit_notes for each row execute function public.credit_notes_lock();

-- ---------------------------------------------------------------------------
-- Next number in a series for a financial year (no gaps, no duplicates).
create or replace function public.next_invoice_seq(p_business_id uuid, p_series text, p_fy text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_seq integer;
begin
  insert into public.invoice_counters (business_id, series, fy, last_seq) values (p_business_id, p_series, p_fy, 1)
  on conflict (business_id, series, fy) do update set last_seq = public.invoice_counters.last_seq + 1
  returning last_seq into v_seq;
  return v_seq;
end; $$;
revoke all on function public.next_invoice_seq(uuid, text, text) from public;
revoke execute on function public.next_invoice_seq(uuid, text, text) from anon, authenticated;

-- Issues the invoice for one bill. The tax lines are computed in the app
-- (src/lib/gst/tax.ts) and passed in; this allocates the number and stores it.
-- Returns the existing invoice if the bill already has one.
create or replace function public.create_invoice(p_business_id uuid, p_bill_id uuid, p_doc jsonb)
returns public.invoices language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.invoices;
  v_fy text := p_doc->>'fy';
  v_prefix text;
  v_seq integer;
  v_row public.invoices;
begin
  if auth.uid() is not null and not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  if p_bill_id is not null then
    select * into v_existing from public.invoices where bill_id = p_bill_id;
    if found then return v_existing; end if;
    if not exists (select 1 from public.bills b where b.id = p_bill_id and b.business_id = p_business_id) then
      raise exception 'Bill not found.' using errcode = 'P0002';
    end if;
  end if;
  select invoice_prefix into v_prefix from public.businesses where id = p_business_id;
  v_seq := public.next_invoice_seq(p_business_id, 'invoice', v_fy);
  insert into public.invoices (
    business_id, bill_id, customer_id, kind, fy, seq, number, supplier, customer_name, customer_gstin, place_of_supply,
    lines, taxable_total, cgst_total, sgst_total, igst_total, grand_total, created_by
  ) values (
    p_business_id, p_bill_id, nullif(p_doc->>'customer_id', '')::uuid, p_doc->>'kind', v_fy, v_seq,
    coalesce(v_prefix, 'INV') || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0'),
    p_doc->'supplier', nullif(p_doc->>'customer_name', ''), nullif(p_doc->>'customer_gstin', ''), p_doc->>'place_of_supply',
    p_doc->'lines', (p_doc->>'taxable_total')::numeric, (p_doc->>'cgst_total')::numeric, (p_doc->>'sgst_total')::numeric,
    (p_doc->>'igst_total')::numeric, (p_doc->>'grand_total')::numeric, auth.uid()
  ) returning * into v_row;
  return v_row;
end; $$;
revoke all on function public.create_invoice(uuid, uuid, jsonb) from public;
grant execute on function public.create_invoice(uuid, uuid, jsonb) to authenticated, service_role;

-- Cancels an invoice with a credit note for its full value (owners only).
create or replace function public.create_credit_note(p_invoice_id uuid, p_reason text, p_fy text)
returns public.credit_notes language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invoices;
  v_seq integer;
  v_row public.credit_notes;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found.' using errcode = 'P0002'; end if;
  if auth.uid() is not null and not public.is_business_owner(v_inv.business_id) then
    raise exception 'Only the owner can cancel an invoice.' using errcode = '42501';
  end if;
  if v_inv.status = 'cancelled' then raise exception 'This invoice is already cancelled.' using errcode = 'P0001'; end if;
  v_seq := public.next_invoice_seq(v_inv.business_id, 'credit_note', p_fy);
  insert into public.credit_notes (business_id, invoice_id, fy, seq, number, reason, taxable_total, cgst_total, sgst_total, igst_total, grand_total, created_by)
  values (v_inv.business_id, v_inv.id, p_fy, v_seq, 'CN/' || p_fy || '/' || lpad(v_seq::text, 4, '0'), trim(p_reason),
    v_inv.taxable_total, v_inv.cgst_total, v_inv.sgst_total, v_inv.igst_total, v_inv.grand_total, auth.uid())
  returning * into v_row;
  update public.invoices set status = 'cancelled' where id = v_inv.id;
  return v_row;
end; $$;
revoke all on function public.create_credit_note(uuid, text, text) from public;
grant execute on function public.create_credit_note(uuid, text, text) to authenticated, service_role;
