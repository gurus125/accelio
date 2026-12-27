-- Day-one customer groups.
--
-- Accelio now tells apart customers it knows are new from two groups it
-- used to call "new" by mistake:
--   from_register : in the salon's register before Accelio (only their last
--                   visit is known);
--   first_bill    : billed for the first time in the salon's first weeks on
--                   Accelio (may be a regular of ten years).
--
-- reminder_assignments.segment (0033) only accepted the eight older group
-- names, so the hold-back record of a reminder to one of these customers
-- could not keep its group. This widens the list. Until it is applied the
-- app saves those two groups as "no group" and everything else unchanged.
--
-- Idempotent: safe to re-run.

alter table public.reminder_assignments drop constraint if exists reminder_assignments_segment_check;
alter table public.reminder_assignments add constraint reminder_assignments_segment_check
  check (
    segment is null
    or segment in ('gold', 'regular', 'new', 'one_time', 'big_occasional', 'deal_seeker', 'slipping', 'lost', 'from_register', 'first_bill')
  );
