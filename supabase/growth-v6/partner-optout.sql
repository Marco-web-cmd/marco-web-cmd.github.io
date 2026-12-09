create table public.bp_partner_attribution_optouts(user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.bp_partner_attribution_optouts enable row level security;
revoke all on public.bp_partner_attribution_optouts from public,anon,authenticated;
create or replace function public.bp_partner_action(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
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
  if exists(select 1 from public.bp_partner_attribution_optouts where user_id=p_actor) then return jsonb_build_object('ok',true,'attributed',false);end if;
  if u.created_at is null or u.created_at<now()-interval '7 days' or u.raw_user_meta_data->>'bp_partner_optin' is distinct from 'true' or coalesce(u.raw_user_meta_data->>'bp_partner_code','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('ok',true,'attributed',false);end if;
  ref=(u.raw_user_meta_data->>'bp_partner_code')::uuid;
  select * into a from public.bp_partner_accounts where code=ref and state='active' for share;
  if not found or a.owner_id=p_actor then return jsonb_build_object('ok',true,'attributed',false);end if;
  insert into public.bp_partner_referrals(referred_id,partner_id) values(p_actor,a.owner_id) on conflict(referred_id) do nothing;
  return jsonb_build_object('ok',true,'attributed',exists(select 1 from public.bp_partner_referrals where referred_id=p_actor and partner_id=a.owner_id));
 elsif p_action='withdraw_attribution' then
  insert into public.bp_partner_attribution_optouts(user_id) values(p_actor) on conflict(user_id) do nothing;
  delete from public.bp_partner_referrals where referred_id=p_actor;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('ok',false,'error','UNKNOWN_ACTION');
end;
$$;
