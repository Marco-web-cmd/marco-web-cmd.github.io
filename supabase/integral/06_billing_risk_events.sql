begin;
create table if not exists bp_private.billing_risk_events(
 event_id text primary key, event_type text not null check(event_type in ('charge.dispute.created','charge.refunded','radar.early_fraud_warning.created','checkout.session.async_payment_failed')),
 owner_id uuid not null references auth.users(id) on delete cascade,
 subscription_id text not null, event_at bigint not null,
 created_at timestamptz not null default now(), reviewed_at timestamptz
);
alter table bp_private.billing_risk_events enable row level security;
revoke all on bp_private.billing_risk_events from public,anon,authenticated;
create or replace function public.bp_integral_billing_risk(p_owner uuid,p_customer text,p_subscription text,p_event text,p_type text,p_event_at bigint)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if p_event is null or p_event_at is null or p_subscription is null or p_type not in ('charge.dispute.created','charge.refunded','radar.early_fraud_warning.created','checkout.session.async_payment_failed') then raise exception 'invalid incident'; end if;
 if not exists(select 1 from public.settings where user_id=p_owner and stripe_customer_id=p_customer) then raise exception 'customer mismatch'; end if;
 insert into bp_private.billing_risk_events(event_id,event_type,owner_id,subscription_id,event_at) values(p_event,p_type,p_owner,p_subscription,p_event_at) on conflict(event_id) do nothing;
 return true;
end $$;
revoke all on function public.bp_integral_billing_risk(uuid,text,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.bp_integral_billing_risk(uuid,text,text,text,text,bigint) to service_role;
commit;