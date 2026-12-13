create table if not exists public.director_studios (
  owner uuid primary key,
  state jsonb not null,
  revision integer not null default 0,
  session_id uuid unique
);

alter table public.director_studios enable row level security;
alter table public.director_studios drop constraint if exists director_studios_owner_fkey;
revoke all on public.director_studios from anon, authenticated;
grant select, insert, update on public.director_studios to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('director-assets', 'director-assets', false, 20971520, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
