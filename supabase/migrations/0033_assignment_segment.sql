-- Learning from what we send: results per customer group.
--
-- reminder_assignments.segment records the customer's group (gold, regular,
-- new, slipping...) when they were put in the messaged or held-back group,
-- so the hold-back comparison can be split by group. Groups that come back
-- just as often without a reminder stop getting one. Older rows stay null
-- and use the customer's current group.
--
-- Idempotent: safe to re-run.

alter table public.reminder_assignments add column if not exists segment text;

alter table public.reminder_assignments drop constraint if exists reminder_assignments_segment_check;
alter table public.reminder_assignments add constraint reminder_assignments_segment_check
  check (segment is null or segment in ('gold', 'regular', 'new', 'one_time', 'big_occasional', 'deal_seeker', 'slipping', 'lost'));

create index if not exists reminder_assignments_business_segment_idx
  on public.reminder_assignments (business_id, segment, assigned_at);
