insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('director-video','director-video',false,52428800,array['video/mp4','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.director_reserve_upload(p_id uuid, p_owner uuid, p_bucket text, p_name text, p_bytes bigint, p_quota bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare used bigint; pending bigint; reservation bigint;
begin
  reservation := case p_bucket when 'director-assets' then 20971520 when 'director-music' then 31457280 when 'director-video' then 52428800 end;
  if reservation is null or p_bytes < 1 or p_bytes > reservation then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 579));
  select coalesce(sum((metadata ->> 'size')::bigint),0) into used from storage.objects
    where bucket_id in ('director-assets','director-music','director-video')
      and name like p_owner::text || '/%' and name not like p_owner::text || '/pending/%';
  select coalesce(sum(case bucket when 'director-assets' then 20971520 when 'director-music' then 31457280 when 'director-video' then 52428800 end),0)
    into pending from public.director_uploads where owner = p_owner;
  if used + pending + reservation > p_quota then return false; end if;
  insert into public.director_uploads(id, owner, bucket, name, max_bytes, expires_at)
    values(p_id, p_owner, p_bucket, p_name, p_bytes, statement_timestamp() + interval '125 minutes');
  return true;
end;
$$;
revoke all on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) to service_role;
