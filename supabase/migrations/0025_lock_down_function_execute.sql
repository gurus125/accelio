-- Lock down EXECUTE on SECURITY DEFINER functions.
--
-- Supabase grants EXECUTE on new public functions to anon and authenticated
-- by default, so `revoke ... from public` alone does not stop them being
-- called over /rest/v1/rpc. The app never calls these directly:
--   * trigger functions run only from their triggers
--   * seed_default_message_templates runs only from the businesses trigger
--     and migrations
--   * create_bill needs a signed-in member, so anon never needs it
-- is_business_member / is_business_owner keep their grants: RLS policies
-- call them as the querying role.
--
-- Idempotent: safe to re-run.

revoke execute on function public.seed_default_message_templates(uuid) from anon, authenticated;
revoke execute on function public.seed_message_templates_for_new_business() from anon, authenticated;
revoke execute on function public.create_owner_membership_for_business() from anon, authenticated;
revoke execute on function public.sync_service_baseline() from anon, authenticated;
revoke execute on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean) from anon;

-- Pin search_path on the two older trigger helpers (Supabase linter 0011).
alter function public.set_updated_at() set search_path = '';
alter function public.set_customer_event_business_id() set search_path = '';
