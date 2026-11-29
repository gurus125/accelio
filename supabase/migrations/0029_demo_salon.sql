-- Demo salon: a business filled with realistic sample data (Settings ->
-- "Fill with demo data") for showing Accelio to salon owners.
--
-- Safety: demo customers have made-up but real-looking phone numbers, so a
-- demo business can NEVER connect WhatsApp (every send needs a
-- connection), and it can't be switched back to a normal business.
--
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists is_demo boolean not null default false;

alter table public.customers drop constraint if exists customers_consent_source_check;
alter table public.customers add constraint customers_consent_source_check
  check (consent_source is null or consent_source in ('manual', 'import', 'billing', 'whatsapp', 'lead', 'legacy', 'demo'));

create or replace function public.block_whatsapp_for_demo_business()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.businesses b where b.id = new.business_id and b.is_demo) then
    raise exception 'A demo salon can''t connect WhatsApp. Use your real business account.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.block_whatsapp_for_demo_business() from public;
revoke execute on function public.block_whatsapp_for_demo_business() from anon, authenticated;

drop trigger if exists whatsapp_connections_block_demo on public.whatsapp_connections;
create trigger whatsapp_connections_block_demo
  before insert or update on public.whatsapp_connections
  for each row execute function public.block_whatsapp_for_demo_business();

create or replace function public.keep_demo_business_demo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_demo and not new.is_demo then
    raise exception 'A demo salon stays a demo salon. Create a new account for your real business.' using errcode = '42501';
  end if;
  if new.is_demo and not old.is_demo and exists (select 1 from public.whatsapp_connections w where w.business_id = new.id) then
    raise exception 'Disconnect WhatsApp before making this a demo salon.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_keep_demo on public.businesses;
create trigger businesses_keep_demo
  before update of is_demo on public.businesses
  for each row execute function public.keep_demo_business_demo();
