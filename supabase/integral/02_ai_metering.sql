-- AI metering, shared by a company's seats. Amounts are conservative micro-euro estimates.
begin;
create table if not exists bp_private.ai_usage(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 caller_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 reserved_micro integer not null check(reserved_micro between 1 and 200000),
 actual_micro integer check(actual_micro between 0 and 200000),
 state text not null default 'reserved' check(state in ('reserved','completed','rejected','uncertain')),
 input_tokens integer, output_tokens integer
);
alter table bp_private.ai_usage enable row level security;
revoke all on bp_private.ai_usage from public,anon,authenticated;
create index if not exists bp_ai_usage_owner_date on bp_private.ai_usage(owner_id,created_at);
create or replace function public.bp_ai_reserve(p_caller uuid,p_micro integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare own uuid; s public.settings%rowtype; cap integer; used bigint; rid uuid;
begin
 if p_caller is null or p_micro is null or p_micro<1 or p_micro>100000 then raise exception 'invalid reservation'; end if;
 select m.owner_id into own from public.team_members m where m.member_user_id=p_caller and m.status='active';
 own:=coalesce(own,p_caller);
 perform pg_advisory_xact_lock(hashtextextended(own::text, 9382));
 select * into s from public.settings where user_id=own;
 if not found then return jsonb_build_object('ok',false,'reason','no_account'); end if;
 if own<>p_caller and (bp_private.seat_limit(own)<=1 or exists(select 1 from public.team_members where owner_id=own and member_user_id=p_caller and role='viewer' and status='active')) then
 return jsonb_build_object('ok',false,'reason','membership'); end if;
 if s.subscription_status='trial' and s.trial_ends_at>=current_date then cap:=750000;
 elsif s.subscription_status='active' and s.plan in ('solo','pro','team','integral') then cap:=case s.plan when 'solo' then 2000000 when 'pro' then 6000000 when 'team' then 6000000 else 6000000 end;
 else return jsonb_build_object('ok',false,'reason','subscription'); end if;
 if (select count(*) from bp_private.ai_usage where owner_id=own and created_at>=now()-interval '1 minute')>=5 then return jsonb_build_object('ok',false,'reason','rate'); end if;
 select coalesce(sum(coalesce(actual_micro,reserved_micro)),0) into used from bp_private.ai_usage where owner_id=own and created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC';
 if used+p_micro>cap then return jsonb_build_object('ok',false,'reason','quota'); end if;
 insert into bp_private.ai_usage(owner_id,caller_id,reserved_micro) values(own,p_caller,p_micro) returning id into rid;
 return jsonb_build_object('ok',true,'id',rid,'remaining_micro',cap-used-p_micro);
end $$;
create or replace function public.bp_ai_settle(p_id uuid,p_actual integer,p_state text,p_input integer,p_output integer)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if p_state not in ('completed','rejected','uncertain') or p_actual is null or p_actual<0 or p_actual>200000 or p_input<0 or p_output<0 then raise exception 'invalid settlement'; end if;
 update bp_private.ai_usage set actual_micro=case when p_state='uncertain' then null else p_actual end,state=p_state,input_tokens=p_input,output_tokens=p_output where id=p_id and state='reserved';
 return found;
end $$;
revoke all on function public.bp_ai_reserve(uuid,integer) from public,anon,authenticated;
revoke all on function public.bp_ai_settle(uuid,integer,text,integer,integer) from public,anon,authenticated;
grant execute on function public.bp_ai_reserve(uuid,integer) to service_role;
grant execute on function public.bp_ai_settle(uuid,integer,text,integer,integer) to service_role;
commit;
