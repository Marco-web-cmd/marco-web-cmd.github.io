create table public.bp_partner_accounts(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 code uuid not null unique default gen_random_uuid(),
 company text not null check(length(company) between 2 and 120),
 kind text not null check(kind in ('accountant','trade','network','training','consultant','other')),
 state text not null default 'pending' check(state in ('pending','active','suspended')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.bp_partner_referrals(
 referred_id uuid primary key references auth.users(id) on delete cascade,
 partner_id uuid not null references public.bp_partner_accounts(owner_id) on delete cascade,
 created_at timestamptz not null default now(),
 check(referred_id<>partner_id)
);
create index bp_partner_referrals_partner on public.bp_partner_referrals(partner_id);
alter table public.bp_partner_accounts enable row level security;
alter table public.bp_partner_referrals enable row level security;
revoke all on public.bp_partner_accounts,public.bp_partner_referrals from public,anon,authenticated;
create function public.bp_partner_action(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u auth.users%rowtype; a public.bp_partner_accounts%rowtype; n text; k text; ref uuid; cnt bigint; subs bigint;
begin
 select * into u from auth.users where id=p_actor and email_confirmed_at is not null and not is_anonymous;
 if not found then return jsonb_build_object('ok',false,'error','VERIFIED_ACCOUNT_REQUIRED');end if;
 if p_action='apply' then
  n=btrim(p_payload->>'company');k=p_payload->>'kind';
  if n is null or length(n) not between 2 and 120 or n~'[<>[:cntrl:]]' or k is null or k not in ('accountant','trade','network','training','consultant','other') or p_payload->>'confirm' is distinct from 'PILOT_NO_COMMISSION' then return jsonb_build_object('ok',false,'error','INVALID_APPLICATION');end if;
  insert into public.bp_partner_accounts(owner_id,company,kind) values(p_actor,n,k) on conflict(owner_id) do nothing;
  return jsonb_build_object('ok',true,'state',(select state from public.bp_partner_accounts where owner_id=p_actor));
 elsif p_action='status' then
  select * into a from public.bp_partner_accounts where owner_id=p_actor;
  if not found then return jsonb_build_object('ok',true,'profile',null);end if;
  select count(*) into cnt from public.bp_partner_referrals r join auth.users t on t.id=r.referred_id where r.partner_id=p_actor and t.email_confirmed_at is not null;
  select count(*) into subs from public.bp_partner_referrals r where r.partner_id=p_actor and exists(select 1 from public.settings s where s.user_id=r.referred_id and s.subscription_status='active' and s.stripe_subscription_id is not null);
  return jsonb_build_object('ok',true,'profile',jsonb_build_object('company',a.company,'kind',a.kind,'state',a.state,'code',case when a.state='active' then a.code else null end,'confirmed_accounts',cnt,'linked_active_subscriptions',subs));
 elsif p_action='claim' then
  if u.created_at is null or u.created_at<now()-interval '7 days' or u.raw_user_meta_data->>'bp_partner_optin' is distinct from 'true' or coalesce(u.raw_user_meta_data->>'bp_partner_code','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('ok',true,'attributed',false);end if;
  ref=(u.raw_user_meta_data->>'bp_partner_code')::uuid;
  select * into a from public.bp_partner_accounts where code=ref and state='active' for share;
  if not found or a.owner_id=p_actor then return jsonb_build_object('ok',true,'attributed',false);end if;
  insert into public.bp_partner_referrals(referred_id,partner_id) values(p_actor,a.owner_id) on conflict(referred_id) do nothing;
  return jsonb_build_object('ok',true,'attributed',exists(select 1 from public.bp_partner_referrals where referred_id=p_actor and partner_id=a.owner_id));
 elsif p_action='withdraw_attribution' then
  delete from public.bp_partner_referrals where referred_id=p_actor;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('ok',false,'error','UNKNOWN_ACTION');
end;
$$;
revoke all on function public.bp_partner_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.bp_partner_action(uuid,text,jsonb) to service_role;
create view bati_growth_private.partner_summary as
select a.state,a.kind,count(distinct a.owner_id) as partners,count(distinct r.referred_id) filter(where t.email_confirmed_at is not null) as confirmed_referrals,count(distinct r.referred_id) filter(where s.subscription_status='active' and s.stripe_subscription_id is not null) as linked_active_subscriptions
from public.bp_partner_accounts a left join public.bp_partner_referrals r on r.partner_id=a.owner_id left join auth.users t on t.id=r.referred_id left join public.settings s on s.user_id=r.referred_id group by a.state,a.kind;
revoke all on bati_growth_private.partner_summary from public,anon,authenticated;
grant select on bati_growth_private.partner_summary to bati_growth_reader;