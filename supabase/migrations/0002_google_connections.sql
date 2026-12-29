-- One row per person who has started connecting Google Calendar. Only the edge functions (service role) may
-- touch it: row-level security is on with no policies, and the browser roles have no rights at all.
create table public.google_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text,     -- null until Google has answered
  state_hash text         -- the one connect flow still allowed to finish; cleared when it is used
);

alter table public.google_connections enable row level security;

revoke all on public.google_connections from public, anon, authenticated;
grant select, insert, update, delete on public.google_connections to service_role;
