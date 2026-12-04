-- 0046 — Roles by department: owner, manager, counter staff.
--
--   business_members.role / business_invitations.role   now also 'manager'
--   team_audit_log.event_type                           now also 'role_changed'
--   is_business_manager(business_id)                    owner or manager (active)
--   campaigns / campaign_recipients                     owner or manager can create,
--                                                       edit and send offers
--
-- Which pages each role sees is decided in the app
-- (src/lib/auth/page-access.ts). A manager is a member for every other rule,
-- exactly like staff; owner-only rules (settings, automations, plan,
-- team changes, money reports) stay owner-only.
--
-- Idempotent: safe to re-run.

alter table public.business_members drop constraint if exists business_members_role_check;
alter table public.business_members add constraint business_members_role_check
  check (role in ('owner', 'manager', 'staff'));

alter table public.business_invitations drop constraint if exists business_invitations_role_check;
alter table public.business_invitations add constraint business_invitations_role_check
  check (role in ('owner', 'manager', 'staff'));

alter table public.team_audit_log drop constraint if exists team_audit_log_event_type_check;
alter table public.team_audit_log add constraint team_audit_log_event_type_check
  check (event_type in ('staff_invited', 'invitation_accepted', 'invitation_revoked', 'invitation_resent', 'staff_removed', 'role_changed'));

create or replace function public.is_business_manager(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.status = 'active'
      and bm.role in ('owner', 'manager')
  );
$$;
revoke all on function public.is_business_manager(uuid) from public;
revoke execute on function public.is_business_manager(uuid) from anon;
grant execute on function public.is_business_manager(uuid) to authenticated, service_role;

-- Offers: owner or manager.
drop policy if exists campaigns_insert_own_business on public.campaigns;
create policy campaigns_insert_own_business on public.campaigns
  for insert with check (public.is_business_manager(business_id));

drop policy if exists campaigns_update_own_business on public.campaigns;
create policy campaigns_update_own_business on public.campaigns
  for update using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));

drop policy if exists campaign_recipients_insert_own_business on public.campaign_recipients;
create policy campaign_recipients_insert_own_business on public.campaign_recipients
  for insert with check (
    customer_id in (select c.id from public.customers c where public.is_business_manager(c.business_id))
  );

drop policy if exists campaign_recipients_delete_own_business on public.campaign_recipients;
create policy campaign_recipients_delete_own_business on public.campaign_recipients
  for delete using (public.is_business_manager(business_id));
