begin;

drop policy if exists director_read_own_studio on public.director_studios;
create policy director_read_own_studio on public.director_studios
  for select to authenticated using (owner = (select auth.uid()));
grant select on public.director_studios to authenticated;

create table if not exists public.director_rate_limits (
  key text not null, bucket bigint not null, expires_at timestamptz not null, hits integer not null,
  primary key (key, bucket)
);
alter table public.director_rate_limits enable row level security;
revoke all on public.director_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.director_rate_limits to service_role;
create index if not exists director_rate_expiry on public.director_rate_limits (expires_at);

create or replace function public.director_rate_limit(p_key text, p_window integer, p_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  epoch bigint := floor(extract(epoch from statement_timestamp()));
  slot bigint := epoch / p_window;
  total integer;
begin
  if random() < .02 then
    delete from public.director_rate_limits where expires_at < statement_timestamp();
  end if;
  insert into public.director_rate_limits as limits (key, bucket, hits, expires_at)
  values (p_key, slot, 1, to_timestamp((slot + 2) * p_window))
  on conflict (key, bucket) do update set hits = limits.hits + 1 where limits.hits < p_limit
  returning hits into total;
  return coalesce(total <= p_limit, false);
end;
$$;
revoke all on function public.director_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.director_rate_limit(text, integer, integer) to service_role;

create or replace function public.director_start_session(p_owner uuid, p_revision integer, p_session uuid, p_state jsonb, p_max integer, p_max_hours integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  next_revision integer;
  cutoff double precision := extract(epoch from statement_timestamp() - make_interval(hours => p_max_hours)) * 1000;
begin
  perform pg_advisory_xact_lock(108908014);
  if (select count(*) from public.director_studios where session_id is not null
      and (state #>> '{session,startedAt}')::double precision > cutoff) >= p_max then
    return -2;
  end if;
  update public.director_studios
  set session_id = p_session, revision = revision + 1, state = p_state
  where owner = p_owner and revision = p_revision
  returning revision into next_revision;
  return coalesce(next_revision, -1);
end;
$$;
revoke all on function public.director_start_session(uuid, integer, uuid, jsonb, integer, integer) from public, anon, authenticated;
grant execute on function public.director_start_session(uuid, integer, uuid, jsonb, integer, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('director-music','director-music',false,31457280,array['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/wave','audio/vnd.wave','audio/ogg','application/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.director_uploads (
  id uuid primary key, owner uuid not null, bucket text not null, name text not null,
  max_bytes bigint not null, expires_at timestamptz not null,
  state text not null default 'open' check (state in ('open','validating'))
);
alter table public.director_uploads enable row level security;
revoke all on public.director_uploads from public, anon, authenticated;
grant select, insert, update, delete on public.director_uploads to service_role;
create index if not exists director_uploads_owner on public.director_uploads(owner, expires_at);

create or replace function public.director_reserve_upload(p_id uuid, p_owner uuid, p_bucket text, p_name text, p_bytes bigint, p_quota bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare used bigint; pending bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 579));
  select coalesce(sum((metadata ->> 'size')::bigint),0) into used from storage.objects
    where bucket_id in ('director-assets','director-music')
      and name like p_owner::text || '/%' and name not like p_owner::text || '/pending/%';
  select coalesce(sum(case when bucket = 'director-assets' then 20971520 else 31457280 end),0)
    into pending from public.director_uploads where owner = p_owner;
  if used + pending + (case when p_bucket = 'director-assets' then 20971520 else 31457280 end) > p_quota then return false; end if;
  insert into public.director_uploads(id, owner, bucket, name, max_bytes, expires_at)
    values(p_id, p_owner, p_bucket, p_name, p_bytes, statement_timestamp() + interval '125 minutes');
  return true;
end;
$$;
revoke all on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) to service_role;

commit;
