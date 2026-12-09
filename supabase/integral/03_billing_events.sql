-- Prepared for the single-plan cutover; do not activate until Stripe sandbox tests pass.
begin;
create table if not exists bp_private.billing_events(
 event_id text primary key, owner_id uuid not null references auth.users(id) on delete cascade,
 event_at bigint not null, applied_at timestamptz not null default now()
);
alter table bp_private.billing_events enable row level security;
revoke all on bp_private.billing_events from public,anon,authenticated;
create or replace function public.bp_integral_billing_apply(p_owner uuid,p_customer text,p_subscription text,p_active boolean,p_event text,p_event_at bigint)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if p_owner is null or p_customer is null or p_subscription is null or p_event is null or p_active is null or p_event_at is null then raise exception 'missing billing parameters'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,9383));
 if not exists(select 1 from public.settings where user_id=p_owner and stripe_customer_id=p_customer) then raise exception 'customer mismatch'; end if;
 if exists(select 1 from bp_private.billing_events where event_id=p_event) then return true; end if;
 if exists(select 1 from bp_private.billing_events where owner_id=p_owner and event_at>p_event_at) then return true; end if;
 if not p_active and exists(select 1 from public.settings where user_id=p_owner and stripe_subscription_id is not null and stripe_subscription_id<>p_subscription) then return true; end if;
 update public.settings set plan=case when p_active then 'integral' else 'gratuit' end,
 subscription_status=case when p_active then 'active' else 'expired' end,
 stripe_subscription_id=p_subscription where user_id=p_owner and stripe_customer_id=p_customer;
 insert into bp_private.billing_events(event_id,owner_id,event_at) values(p_event,p_owner,p_event_at);
 return true;
end $$;
revoke all on function public.bp_integral_billing_apply(uuid,text,text,boolean,text,bigint) from public,anon,authenticated;
grant execute on function public.bp_integral_billing_apply(uuid,text,text,boolean,text,bigint) to service_role;
commit;
