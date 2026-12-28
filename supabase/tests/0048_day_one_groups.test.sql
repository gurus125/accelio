-- Checks for migration 0048 (day-one customer groups on hold-back records).
-- Run against a database that has migrations 0001-0048 applied (never production):
--   psql "$DATABASE_URL" -q -At -f supabase/tests/0048_day_one_groups.test.sql | grep -E 'PASS|FAIL'
-- Everything runs inside one transaction that is rolled back at the end.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id) values ('11111111-0000-4000-8000-000000000041') on conflict do nothing;
insert into public.businesses(id, owner_id, name) values ('22222222-0000-4000-8000-00000000004a','11111111-0000-4000-8000-000000000041','A');
insert into public.customers(id,business_id,name,phone) values
 ('33333333-0000-4000-8000-000000000041','22222222-0000-4000-8000-00000000004a','C1','+919830000041');

create or replace function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $f$
begin
  begin execute sql; raise notice 'FAIL (was allowed): %', label;
  exception when others then raise notice 'PASS (blocked): % [%]', label, sqlerrm; end;
end $f$;

-- Every group name the app can record is accepted, old and new.
insert into public.reminder_assignments(business_id, customer_id, episode_key, group_name, holdout_percent, segment)
select '22222222-0000-4000-8000-00000000004a', '33333333-0000-4000-8000-000000000041', 'k-' || s, 'messaged', 20, s
from unnest(array['gold','regular','new','one_time','big_occasional','deal_seeker','slipping','lost','from_register','first_bill']) as s;
select case when count(*) = 10 then 'PASS: all 10 group names are accepted, including from_register and first_bill'
            else 'FAIL: only ' || count(*) || ' group names accepted' end
from public.reminder_assignments where business_id = '22222222-0000-4000-8000-00000000004a';

-- No group at all is still fine (older rows, and rows saved before this migration).
insert into public.reminder_assignments(business_id, customer_id, episode_key, group_name, holdout_percent, segment)
values ('22222222-0000-4000-8000-00000000004a', '33333333-0000-4000-8000-000000000041', 'k-null', 'held_back', 20, null);
select 'PASS: a record with no group is accepted' where exists (select 1 from public.reminder_assignments where episode_key = 'k-null' and segment is null);

-- A name the app doesn't know is still refused.
select pg_temp.expect_fail($$insert into public.reminder_assignments(business_id, customer_id, episode_key, group_name, holdout_percent, segment)
  values ('22222222-0000-4000-8000-00000000004a', '33333333-0000-4000-8000-000000000041', 'k-bad', 'messaged', 20, 'vip')$$, 'unknown group name');

-- The refusal names the column, which is what the app's fallback looks for.
do $f$
begin
  begin
    insert into public.reminder_assignments(business_id, customer_id, episode_key, group_name, holdout_percent, segment)
    values ('22222222-0000-4000-8000-00000000004a', '33333333-0000-4000-8000-000000000041', 'k-bad2', 'messaged', 20, 'vip');
    raise notice 'FAIL: unknown group was allowed';
  exception when check_violation then
    if sqlerrm like '%segment%' then raise notice 'PASS: the refusal mentions "segment" (the app saves such a row without a group)';
    else raise notice 'FAIL: refusal text has no "segment": %', sqlerrm; end if;
  end;
end $f$;

select case when count(*) = 1 then 'PASS: exactly one segment check on the table (safe to re-run)'
            else 'FAIL: ' || count(*) || ' segment checks on the table' end
from pg_constraint where conrelid = 'public.reminder_assignments'::regclass and conname = 'reminder_assignments_segment_check';
rollback;
