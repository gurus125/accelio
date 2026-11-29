-- Every business gets its Free subscription row from the database.
--
-- Until now only ensureFreeSubscriptionForBusiness (service-role key)
-- created it. Without SUPABASE_SERVICE_ROLE_KEY, or if that call failed,
-- the business had no subscription row and every plan check failed closed:
-- "Your business's billing couldn't be verified" on adding a customer,
-- sending WhatsApp, etc. Same pattern as the owner-membership trigger
-- (0015). The app code stays as a harmless second attempt.
--
-- Idempotent: safe to re-run.

create or replace function public.create_free_subscription_for_business()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscriptions (business_id, plan_id, status)
  values (new.id, 'free', 'active')
  on conflict (business_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_free_subscription_for_business() from public;
revoke execute on function public.create_free_subscription_for_business() from anon, authenticated;

drop trigger if exists businesses_create_free_subscription on public.businesses;
create trigger businesses_create_free_subscription
  after insert on public.businesses
  for each row execute function public.create_free_subscription_for_business();

-- Backfill businesses that never got one.
insert into public.subscriptions (business_id, plan_id, status)
select b.id, 'free', 'active'
from public.businesses b
where not exists (select 1 from public.subscriptions s where s.business_id = b.id)
on conflict (business_id) do nothing;
