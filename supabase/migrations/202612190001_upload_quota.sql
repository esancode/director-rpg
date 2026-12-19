create or replace function public.director_reserve_upload(p_id uuid, p_owner uuid, p_bucket text, p_name text, p_bytes bigint, p_quota bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  owner_path text := p_owner::text || '/';
  pending_path text := owner_path || 'pending/';
  file_limit bigint;
  allocated bigint;
begin
  file_limit := case p_bucket when 'director-assets' then 20971520 when 'director-music' then 31457280 when 'director-video' then 52428800 end;
  if file_limit is null or p_bytes is null or p_bytes < 1 or p_bytes > file_limit then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 579));

  -- Read files and reservations in one snapshot so a move cannot be missed.
  select
    (select coalesce(sum((metadata ->> 'size')::bigint), 0)
      from storage.objects
      where bucket_id in ('director-assets', 'director-music', 'director-video')
        and name like owner_path || '%' and name not like pending_path || '%')
    +
    (select coalesce(sum(upload.max_bytes), 0)
      from public.director_uploads upload
      where upload.owner = p_owner
        and (
          (upload.expires_at > statement_timestamp() and (
            upload.state = 'open' or not exists (
              select 1 from storage.objects stored
              where stored.bucket_id = upload.bucket and stored.name = owner_path || upload.name
            )
          ))
          -- A validation already in progress can still move a staged file.
          or (upload.state = 'validating' and exists (
            select 1 from storage.objects staged
            where staged.bucket_id = upload.bucket and staged.name = pending_path || upload.id::text || '/' || upload.name
          ))
        ))
    into allocated;

  if allocated + p_bytes > p_quota then return false; end if;
  insert into public.director_uploads(id, owner, bucket, name, max_bytes, expires_at)
    values(p_id, p_owner, p_bucket, p_name, p_bytes, statement_timestamp() + interval '125 minutes');
  return true;
end;
$$;

revoke all on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.director_reserve_upload(uuid, uuid, text, text, bigint, bigint) to service_role;
