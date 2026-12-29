-- Everything a person saves, one row per object from src/data/types.ts.
-- shortcut: one jsonb table loaded whole per person, split out dated items when the server must query by date (notifications)
create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  kind text not null check (kind in ('profile', 'items', 'areas', 'logs', 'routines', 'workouts')),
  data jsonb not null check (octet_length(data::text) <= 102400),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.records enable row level security;

revoke all on public.records from anon, authenticated;
grant select, insert, update, delete on public.records to authenticated;

create policy "read own" on public.records for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own" on public.records for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own" on public.records for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.records for delete to authenticated using (user_id = (select auth.uid()));

create function public.touch_record() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger touch before update on public.records for each row execute function public.touch_record();

-- One statement, so an area, its items and their logs go together or not at all. It finds them on the
-- server, so it also takes rows another device added. Same rules as removeRow in src/data/memoryStore.ts.
create function public.remove_record(record_kind text, record_id text) returns void
language sql security invoker set search_path = '' as $$
  with gone as (
    select id from public.records
    where user_id = auth.uid() and kind = 'items'
      and ((record_kind = 'items' and id = record_id) or (record_kind = 'areas' and data ->> 'areaId' = record_id))
  )
  delete from public.records r
  where r.user_id = auth.uid() and (
    (r.kind = record_kind and r.id = record_id)
    or (r.kind = 'items' and r.id in (select id from gone))
    or (r.kind = 'logs' and r.data ->> 'itemId' in (select id from gone))
  );
$$;
revoke execute on function public.remove_record(text, text) from public, anon;
grant execute on function public.remove_record(text, text) to authenticated;

-- Tell a person's other devices to reload. Not the realtime publication: Realtime cannot apply row-level
-- security to deletes there, so every subscriber would be sent other people's user ids and record ids.
-- This sends an empty message on a private channel that only its owner may join.
create function public.records_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'change', 'records:' || c.user_id::text, true)
  from (select distinct user_id from changed) c;
  return null;
end $$;
create trigger changed_insert after insert on public.records
  referencing new table as changed for each statement execute function public.records_changed();
create trigger changed_update after update on public.records
  referencing new table as changed for each statement execute function public.records_changed();
create trigger changed_delete after delete on public.records
  referencing old table as changed for each statement execute function public.records_changed();

create policy "hear own record changes" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'records:' || (select auth.uid())::text);
