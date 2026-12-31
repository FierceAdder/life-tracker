-- How many documents each person had read today, so one account cannot use up the shared Gemini key.
-- One row per person: a new day starts the count again. Nothing about the documents is stored.
create table public.document_reads (
  user_id uuid primary key references auth.users (id) on delete cascade,
  day date not null,
  count integer not null
);

alter table public.document_reads enable row level security;

revoke all on public.document_reads from public, anon, authenticated;
grant select, insert, update on public.document_reads to service_role;

-- Counts one read, or answers false when the person already had `most` today. One statement, so two at once cannot both slip in.
create function public.count_read(reader uuid, most integer) returns boolean
language sql security invoker set search_path = '' as $$
  with used as (
    insert into public.document_reads as r values (reader, (now() at time zone 'utc')::date, 1)
    on conflict (user_id) do update
      set day = excluded.day, count = case when r.day = excluded.day then r.count + 1 else 1 end
      where r.day <> excluded.day or r.count < most
    returning 1
  )
  select exists (select 1 from used);
$$;
revoke execute on function public.count_read(uuid, integer) from public, anon, authenticated;
grant execute on function public.count_read(uuid, integer) to service_role;
