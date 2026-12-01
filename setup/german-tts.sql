-- Deutsch Wortstudio: private MP3 cache and server-side synthesis budget.
-- Run once in Supabase SQL Editor before deploying german-tts.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('wortstudio-tts','wortstudio-tts',false,2097152,array['audio/mpeg'])
on conflict(id) do nothing;
create table if not exists private.wortstudio_tts_budget (
  scope text not null, period text not null, chars bigint not null default 0,
  calls bigint not null default 0, primary key(scope,period)
);
alter table private.wortstudio_tts_budget enable row level security;
revoke all on private.wortstudio_tts_budget from public,anon,authenticated;
create or replace function public.wortstudio_reserve_tts(p_user uuid,p_chars integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare d text := to_char(now() at time zone 'UTC','YYYY-MM-DD');
 m text := to_char(now() at time zone 'UTC','YYYY-MM');
 mc bigint; uc bigint; nr bigint;
begin
 if p_user is null or p_chars is null or p_chars < 1 or p_chars > 1000 then return false; end if;
 perform pg_advisory_xact_lock(78102911);
 select chars into mc from private.wortstudio_tts_budget where scope='global' and period=m;
 select chars,calls into uc,nr from private.wortstudio_tts_budget where scope=p_user::text and period=d;
 if coalesce(mc,0)+p_chars>400000 or coalesce(uc,0)+p_chars>15000 or coalesce(nr,0)>=400 then return false; end if;
 insert into private.wortstudio_tts_budget(scope,period,chars,calls) values('global',m,p_chars,1)
 on conflict(scope,period) do update set chars=private.wortstudio_tts_budget.chars+excluded.chars,calls=private.wortstudio_tts_budget.calls+1;
 insert into private.wortstudio_tts_budget(scope,period,chars,calls) values(p_user::text,d,p_chars,1)
 on conflict(scope,period) do update set chars=private.wortstudio_tts_budget.chars+excluded.chars,calls=private.wortstudio_tts_budget.calls+1;
 return true;
end $$;
revoke all on function public.wortstudio_reserve_tts(uuid,integer) from public,anon,authenticated;
grant execute on function public.wortstudio_reserve_tts(uuid,integer) to service_role;
commit;
select id,public from storage.buckets where id='wortstudio-tts';
