-- Imported plans are a kind of record of their own.
alter table public.records drop constraint records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('profile', 'items', 'areas', 'logs', 'routines', 'workouts', 'plans'));
