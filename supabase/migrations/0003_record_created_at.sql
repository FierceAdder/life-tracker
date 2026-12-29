-- When each row was made, so lists keep their order (ids are random). Saving a row again does not send it, so it stays.
alter table public.records add column created_at timestamptz;
-- The last change is the closest thing to a creation time that older rows have.
-- The triggers are off so that this does not rewrite updated_at.
alter table public.records disable trigger user;
update public.records set created_at = updated_at;
alter table public.records enable trigger user;
alter table public.records alter column created_at set default now();
alter table public.records alter column created_at set not null;
