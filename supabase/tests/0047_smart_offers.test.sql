-- Security and results checks for migration 0047 (smart offers).
-- Run against a database that has migrations 0001-0047 applied (never production):
--   psql "$DATABASE_URL" -q -At -f supabase/tests/0047_smart_offers.test.sql | grep -E 'PASS|FAIL'
-- Everything runs inside one transaction that is rolled back at the end.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id) values ('11111111-0000-4000-8000-000000000001'),('11111111-0000-4000-8000-000000000002'),('11111111-0000-4000-8000-000000000003'),('11111111-0000-4000-8000-000000000004') on conflict do nothing;
insert into public.businesses(id, owner_id, name) values ('22222222-0000-4000-8000-00000000000a','11111111-0000-4000-8000-000000000001','A'),('22222222-0000-4000-8000-00000000000b','11111111-0000-4000-8000-000000000004','B');
insert into public.business_members(business_id,user_id,role,email) values
 ('22222222-0000-4000-8000-00000000000a','11111111-0000-4000-8000-000000000001','owner','o@a'),
 ('22222222-0000-4000-8000-00000000000a','11111111-0000-4000-8000-000000000002','manager','m@a'),
 ('22222222-0000-4000-8000-00000000000a','11111111-0000-4000-8000-000000000003','staff','s@a'),
 ('22222222-0000-4000-8000-00000000000b','11111111-0000-4000-8000-000000000004','owner','o@b') on conflict do nothing;
insert into public.customers(id,business_id,name,phone) values
 ('33333333-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','C1','+919830000001'),
 ('33333333-0000-4000-8000-000000000002','22222222-0000-4000-8000-00000000000a','C2','+919830000002'),
 ('33333333-0000-4000-8000-000000000003','22222222-0000-4000-8000-00000000000a','C3','+919830000003'),
 ('33333333-0000-4000-8000-0000000000b1','22222222-0000-4000-8000-00000000000b','B1','+919830000009');

create or replace function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $f$
begin
  begin execute sql; raise notice 'FAIL (was allowed): %', label;
  exception when others then raise notice 'PASS (blocked): % [%]', label, sqlerrm; end;
end $f$;
create or replace function pg_temp.as_user(uid text) returns void language sql as $f$ select set_config('request.jwt.claim.sub', uid, true); $f$;
set local role authenticated;
-- manager of A prepares an offer and its members
select pg_temp.as_user('11111111-0000-4000-8000-000000000002');
insert into public.smart_offers(id,business_id,plan_key,offer_type,title,offer_text,discount_percent,valid_from,valid_to,created_at)
  values ('44444444-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','win_back','win_back','Win back','15% off your next visit',15, current_date - 3, current_date + 10, now() - interval '3 days');
insert into public.smart_offer_members(offer_id,business_id,customer_id,group_name) values
 ('44444444-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000001','offered'),
 ('44444444-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000002','offered'),
 ('44444444-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000003','held_back');
select 'PASS: manager prepared an offer with 3 members' where (select count(*) from public.smart_offer_members) = 3;
select pg_temp.expect_fail($$insert into public.smart_offer_members(offer_id,business_id,customer_id,group_name) values ('44444444-0000-4000-8000-000000000001','22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-0000000000b1','offered')$$, 'customer from another business');
select pg_temp.expect_fail($$insert into public.smart_offers(business_id,plan_key,offer_type,title,offer_text,valid_from,valid_to) values ('22222222-0000-4000-8000-00000000000a','win_back','win_back','Again','15% off again', current_date - 3, current_date + 10)$$, 'same plan twice on the same day');
select pg_temp.expect_fail($$insert into public.smart_offers(business_id,plan_key,offer_type,title,offer_text,valid_from,valid_to) values ('22222222-0000-4000-8000-00000000000a','x','not_a_type','X','xxx', current_date, current_date)$$, 'unknown offer type');
select pg_temp.expect_fail($$insert into public.smart_offers(business_id,plan_key,offer_type,title,offer_text,discount_percent,valid_from,valid_to) values ('22222222-0000-4000-8000-00000000000a','y','win_back','X','xxx',95, current_date, current_date)$$, '95% discount');
-- counter staff of A
select pg_temp.as_user('11111111-0000-4000-8000-000000000003');
select pg_temp.expect_fail($$insert into public.smart_offers(business_id,plan_key,offer_type,title,offer_text,valid_from,valid_to) values ('22222222-0000-4000-8000-00000000000a','z','win_back','X','xxx', current_date, current_date)$$, 'counter staff prepares an offer');
select 'PASS: staff can read their salon offers' where (select count(*) from public.smart_offers) = 1;
-- owner of B
select pg_temp.as_user('11111111-0000-4000-8000-000000000004');
select case when (select count(*) from public.smart_offers) = 0 and (select count(*) from public.smart_offer_members) = 0 then 'PASS: another salon sees nothing' else 'FAIL: another salon sees offers' end;
select pg_temp.expect_fail($$insert into public.smart_offers(business_id,plan_key,offer_type,title,offer_text,valid_from,valid_to) values ('22222222-0000-4000-8000-00000000000a','w','win_back','X','xxx', current_date, current_date)$$, 'another salon prepares an offer for A');
select case when count(*) = 0 then 'PASS: another salon gets no results for A' else 'FAIL: results leak' end from public.smart_offer_results('22222222-0000-4000-8000-00000000000a');
-- visits: C1 came back after the offer, C2 came before it (doesn't count), C3 (held back) came back
reset role;
insert into public.customer_events(business_id,customer_id,event_type,service,amount,occurred_at) values
 ('22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000001','visit','Haircut',250, now() - interval '1 day'),
 ('22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000001','visit','Beard trim',100, now() - interval '1 day'),
 ('22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000002','visit','Haircut',250, now() - interval '5 days'),
 ('22222222-0000-4000-8000-00000000000a','33333333-0000-4000-8000-000000000003','visit','Haircut',250, now() - interval '2 days');
set local role authenticated;
select pg_temp.as_user('11111111-0000-4000-8000-000000000001');
select case when offered = 2 and offered_returned = 1 and held_back = 1 and held_returned = 1 and offered_sales = 350
  then 'PASS: results: 1 of 2 offered came back (₹350), 1 of 1 held back'
  else format('FAIL: results %s %s %s %s %s', offered, offered_returned, held_back, held_returned, offered_sales) end
from public.smart_offer_results('22222222-0000-4000-8000-00000000000a');
reset role;
set local role anon;
select pg_temp.expect_fail($$select * from public.smart_offers$$, 'anonymous read');
rollback;
