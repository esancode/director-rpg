begin;
insert into public.director_studios (owner, state) values
  ('f18632b3-66a3-4aab-a34a-cf545924bc21','{}'),
  ('f18632b3-66a3-4aab-a34a-cf545924bc22','{}');

set local role authenticated;
select set_config('request.jwt.claim.sub','f18632b3-66a3-4aab-a34a-cf545924bc21',true);
select set_config('request.jwt.claims','{"sub":"f18632b3-66a3-4aab-a34a-cf545924bc21"}',true);
do $$
begin
  if (select count(*) from public.director_studios) <> 1 then raise exception 'RLS não isolou a leitura'; end if;
  if exists (select 1 from public.director_studios where owner = 'f18632b3-66a3-4aab-a34a-cf545924bc22') then
    raise exception 'RLS retornou outro mestre';
  end if;
  if has_table_privilege(current_user, 'public.director_studios', 'UPDATE') then raise exception 'Escrita direta permitida'; end if;
  if has_function_privilege(current_user, 'public.director_rate_limit(text,integer,integer)', 'EXECUTE') then raise exception 'RPC de limite pública'; end if;
end $$;
reset role;

set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.director_studios', 'SELECT') then raise exception 'Anon pode ler estúdios'; end if;
end $$;
reset role;

set local role service_role;
do $$
declare now_ms bigint := extract(epoch from statement_timestamp()) * 1000;
begin
  if not public.director_rate_limit('qa-ratelimit',60,2)
     or not public.director_rate_limit('qa-ratelimit',60,2)
     or public.director_rate_limit('qa-ratelimit',60,2) then raise exception 'Contador ou limite incorreto'; end if;
  if public.director_start_session('f18632b3-66a3-4aab-a34a-cf545924bc21',0,'f18632b3-66a3-4aab-a34a-cf545924bc31',
    jsonb_build_object('session',jsonb_build_object('startedAt',now_ms)),1,12) <> 1 then raise exception 'Não abriu a sala'; end if;
  if public.director_start_session('f18632b3-66a3-4aab-a34a-cf545924bc22',0,'f18632b3-66a3-4aab-a34a-cf545924bc32',
    jsonb_build_object('session',jsonb_build_object('startedAt',now_ms)),1,12) <> -2 then raise exception 'Teto de salas não aplicado'; end if;
  if not public.director_reserve_upload('f18632b3-66a3-4aab-a34a-cf545924bc41','f18632b3-66a3-4aab-a34a-cf545924bc21',
    'director-assets','qa.png',100,20971520) then raise exception 'Reserva inicial recusada'; end if;
  if public.director_reserve_upload('f18632b3-66a3-4aab-a34a-cf545924bc42','f18632b3-66a3-4aab-a34a-cf545924bc21',
    'director-assets','qa.png',100,20971520) then raise exception 'Reserva ultrapassou a quota'; end if;
end $$;
reset role;
rollback;
