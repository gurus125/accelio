-- 0045 — Family on one number.
--
-- Many families share one phone (a mother books for her daughter, a father
-- for his son). Each person now gets their own customer record (their own
-- visits, rhythm, reminders, wallet, stamps and packages) while sharing the
-- one WhatsApp number.
--
--   customers.family_of   the main customer on this number (null = main).
--                         A family member always has the main's phone and
--                         the main's WhatsApp consent / STOP: the number's
--                         owner decides for everyone on it.
--   unique phone          now only among main customers (members share it).
--   unique member name    one "Tia" per family.
--
-- Rules (enforced here, whatever the app sends):
--   - a member belongs to the same salon as its main, and a main can't
--     itself be a member (one level only);
--   - a member's phone and consent always copy the main's;
--   - when the main's phone or consent changes (e.g. they reply STOP), every
--     member follows;
--   - a main that still has family members can't be deleted.
--
-- Idempotent: safe to re-run.

alter table public.customers add column if not exists family_of uuid references public.customers(id);

create index if not exists customers_family_of_idx on public.customers (business_id, family_of) where family_of is not null;

drop index if exists public.customers_business_id_phone_key;
create unique index if not exists customers_business_phone_main_key on public.customers (business_id, phone) where family_of is null;
create unique index if not exists customers_family_member_name_key on public.customers (family_of, lower(name)) where family_of is not null;

-- Before insert / update: a member copies its main's phone and consent.
create or replace function public.customers_family_before()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_main public.customers;
begin
  if new.family_of is null then
    return new;
  end if;
  if new.family_of = new.id then
    raise exception 'A customer can''t be their own family.' using errcode = 'P0001';
  end if;
  select * into v_main from public.customers where id = new.family_of;
  if not found or v_main.business_id <> new.business_id then
    raise exception 'A family member must belong to the same salon.' using errcode = '42501';
  end if;
  if v_main.family_of is not null then
    raise exception 'Add family to the main customer on this number.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.customers c where c.family_of = new.id) then
    raise exception 'This customer has family on their number, so they stay the main customer.' using errcode = 'P0001';
  end if;
  new.phone := v_main.phone;
  new.whatsapp_consent := v_main.whatsapp_consent;
  new.consent_source := v_main.consent_source;
  new.consent_at := v_main.consent_at;
  new.opted_out_at := v_main.opted_out_at;
  return new;
end; $$;
drop trigger if exists customers_family_before on public.customers;
create trigger customers_family_before before insert or update on public.customers
  for each row execute function public.customers_family_before();

-- After the main changes phone or consent: members follow. Runs as the
-- function owner so the STOP / consent copy isn't blocked by the column
-- guard (0043) that stops staff from clearing a STOP by hand.
create or replace function public.customers_family_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.family_of is not null then
    return new;
  end if;
  if new.phone is distinct from old.phone
     or new.whatsapp_consent is distinct from old.whatsapp_consent
     or new.consent_source is distinct from old.consent_source
     or new.consent_at is distinct from old.consent_at
     or new.opted_out_at is distinct from old.opted_out_at then
    update public.customers c
    set phone = new.phone,
        whatsapp_consent = new.whatsapp_consent,
        consent_source = new.consent_source,
        consent_at = new.consent_at,
        opted_out_at = new.opted_out_at
    where c.family_of = new.id;
  end if;
  return new;
end; $$;
revoke all on function public.customers_family_after() from public;
drop trigger if exists customers_family_after on public.customers;
create trigger customers_family_after after update on public.customers
  for each row execute function public.customers_family_after();

-- The duplicate-phone report (0016) ignores people in the same family:
-- sharing a number is expected for them.
create or replace view public.customer_phone_issues
with (security_invoker = true)
as
select c.business_id,
       c.id as customer_id,
       c.name,
       c.phone,
       public.normalize_indian_mobile(c.phone) as normalized_phone,
       case
         when public.normalize_indian_mobile(c.phone) is null then 'invalid_phone'
         else 'duplicate'
       end as issue,
       c.created_at
from public.customers c
where public.normalize_indian_mobile(c.phone) is null
   or exists (
     select 1 from public.customers other
     where other.business_id = c.business_id
       and other.id <> c.id
       and coalesce(other.family_of, other.id) <> coalesce(c.family_of, c.id)
       and public.normalize_indian_mobile(other.phone) = public.normalize_indian_mobile(c.phone)
   );

grant select on public.customer_phone_issues to authenticated, service_role;
revoke all on public.customer_phone_issues from anon;
