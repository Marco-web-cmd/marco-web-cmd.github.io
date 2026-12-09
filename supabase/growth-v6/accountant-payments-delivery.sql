alter table public.bp_accountant_grants add column scope_version smallint not null default 1 check(scope_version in(1,2));
create or replace function public.bp_accountant_action(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_email text; is_owner boolean; target_email text; g public.bp_accountant_grants%rowtype;
 start_date date; end_date date; outgoing jsonb; incoming jsonb; out_count int; in_count int; owner_uuid uuid; payments jsonb; payment_count int; requested_scope smallint;
begin
 select lower(btrim(email)) into actor_email from auth.users where id=p_actor and email_confirmed_at is not null and not is_anonymous;
 if actor_email is null then return jsonb_build_object('ok',false,'error','VERIFIED_ACCOUNT_REQUIRED'); end if;
 select exists(select 1 from public.settings where user_id=p_actor)
  and not exists(select 1 from public.company_users where user_id=p_actor and owner_id<>p_actor and actif is true) into is_owner;
 if p_action='list' then
  return jsonb_build_object('ok',true,'can_invite',is_owner,
   'owned',coalesce((select jsonb_agg(x) from (select id,invited_email,state,created_at,updated_at,expires_at from public.bp_accountant_grants where owner_id=p_actor and is_owner order by updated_at desc limit 100) x),'[]'::jsonb),
   'received',coalesce((select jsonb_agg(x) from (select a.id,a.owner_id,a.state,a.expires_at,coalesce(s.company,'Entreprise') as company from public.bp_accountant_grants a left join lateral(select company from public.settings where user_id=a.owner_id limit 1)s on true where (a.accountant_id=p_actor and a.state='active' and a.invited_email=actor_email) or (a.invited_email=actor_email and a.state='pending' and a.expires_at>now()) order by a.updated_at desc limit 100)x),'[]'::jsonb));
 elsif p_action='invite' then
  if not is_owner then return jsonb_build_object('ok',false,'error','OWNER_REQUIRED');end if;
  target_email=lower(btrim(p_payload->>'email'));
  requested_scope=case when p_payload->>'confirm'='AUTHORIZE_READ_ONLY_FINANCE_AND_PAYMENTS' then 2 else 1 end;
  if target_email is null or target_email=actor_email or length(target_email)>254 or target_email!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or coalesce(p_payload->>'confirm','') not in ('AUTHORIZE_READ_ONLY_FINANCE','AUTHORIZE_READ_ONLY_FINANCE_AND_PAYMENTS') then
   return jsonb_build_object('ok',false,'error','INVALID_INVITATION');end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,0));
  select * into g from public.bp_accountant_grants where owner_id=p_actor and invited_email=target_email for update;
  if found and (g.state='active' or (g.state='pending' and g.expires_at>now())) then return jsonb_build_object('ok',true,'id',g.id,'existing',true);end if;
  if (select count(*) from public.bp_accountant_grants where owner_id=p_actor and (state='active' or (state='pending' and expires_at>now())))>=10 then return jsonb_build_object('ok',false,'error','LIMIT_REACHED');end if;
  insert into public.bp_accountant_grants(owner_id,invited_email,scope_version) values(p_actor,target_email,requested_scope)
  on conflict(owner_id,invited_email) do update set state='pending',accountant_id=null,scope_version=requested_scope,updated_at=now(),expires_at=now()+interval '7 days' returning * into g;
  insert into public.bp_accountant_audit(grant_id,action,actor_id) values(g.id,'invite',p_actor);
  return jsonb_build_object('ok',true,'id',g.id,'expires_at',g.expires_at);
 elsif p_action in ('accept','revoke','report','audit') then
  begin
   select * into g from public.bp_accountant_grants where id=(p_payload->>'id')::uuid for update;
  exception when invalid_text_representation then return jsonb_build_object('ok',false,'error','INVALID_ID');end;
  if not found then return jsonb_build_object('ok',false,'error','NOT_AUTHORIZED');end if;
  if p_action='accept' then
   if g.owner_id=p_actor or g.invited_email<>actor_email or g.state<>'pending' or g.expires_at<=now() then return jsonb_build_object('ok',false,'error','NOT_AUTHORIZED');end if;
   update public.bp_accountant_grants set accountant_id=p_actor,state='active',updated_at=now() where id=g.id;
   insert into public.bp_accountant_audit(grant_id,action,actor_id) values(g.id,'accept',p_actor);
   return jsonb_build_object('ok',true);
  elsif p_action='revoke' then
   if not (g.owner_id=p_actor and is_owner) and g.accountant_id is distinct from p_actor then return jsonb_build_object('ok',false,'error','NOT_AUTHORIZED');end if;
   if g.state<>'revoked' then update public.bp_accountant_grants set state='revoked',updated_at=now() where id=g.id;
   insert into public.bp_accountant_audit(grant_id,action,actor_id) values(g.id,'revoke',p_actor);end if;
   return jsonb_build_object('ok',true);
  elsif p_action='audit' then
   if g.owner_id<>p_actor or not is_owner then return jsonb_build_object('ok',false,'error','NOT_AUTHORIZED');end if;
   return jsonb_build_object('ok',true,'events',coalesce((select jsonb_agg(x) from (select action,at from public.bp_accountant_audit where grant_id=g.id order by at desc limit 100)x),'[]'::jsonb));
  else
   if g.state<>'active' or g.accountant_id is distinct from p_actor or g.invited_email<>actor_email then return jsonb_build_object('ok',false,'error','NOT_AUTHORIZED');end if;
   begin
    start_date=(p_payload->>'from')::date;end_date=(p_payload->>'to')::date;
   exception when others then return jsonb_build_object('ok',false,'error','INVALID_PERIOD');end;
   if start_date is null or end_date is null or end_date<start_date or end_date-start_date>366 then return jsonb_build_object('ok',false,'error','INVALID_PERIOD');end if;
   owner_uuid=g.owner_id;
   select count(*) into out_count from public.factures_client where user_id=owner_uuid and date between start_date and end_date;
   select count(*) into in_count from public.factures where user_id=owner_uuid and date between to_char(start_date,'YYYY-MM-DD') and to_char(end_date,'YYYY-MM-DD');
   if out_count>1000 or in_count>1000 then return jsonb_build_object('ok',false,'error','NARROW_PERIOD');end if;
   select coalesce(jsonb_agg(x),'[]'::jsonb) into outgoing from (select numero,date,echeance,client,total_ht,total_tva,total_ttc,statut,type_facture from public.factures_client where user_id=owner_uuid and date between start_date and end_date order by date,numero limit 1000)x;
   select coalesce(jsonb_agg(x),'[]'::jsonb) into incoming from (select numero,date,fournisseur,montant,categorie,payee from public.factures where user_id=owner_uuid and date between to_char(start_date,'YYYY-MM-DD') and to_char(end_date,'YYYY-MM-DD') order by date,numero limit 1000)x;
   payments='[]'::jsonb;
   if g.scope_version>=2 then
    select count(*) into payment_count from public.factures_client f cross join lateral jsonb_array_elements(case when jsonb_typeof(f.reglements)='array' then f.reglements else '[]'::jsonb end) r
    where f.user_id=owner_uuid and r->>'date' between to_char(start_date,'YYYY-MM-DD') and to_char(end_date,'YYYY-MM-DD');
    if payment_count>1000 then return jsonb_build_object('ok',false,'error','NARROW_PERIOD');end if;
    select coalesce(jsonb_agg(x),'[]'::jsonb) into payments from (select f.numero as facture,r->>'date' as date,r->'montant' as montant,case when r->>'mode' in ('Virement','Chèque','Espèces','Carte','Prélèvement') then r->>'mode' else 'Autre' end as mode from public.factures_client f cross join lateral jsonb_array_elements(case when jsonb_typeof(f.reglements)='array' then f.reglements else '[]'::jsonb end) r where f.user_id=owner_uuid and r->>'date' between to_char(start_date,'YYYY-MM-DD') and to_char(end_date,'YYYY-MM-DD') and jsonb_typeof(r->'montant')='number' order by r->>'date',f.numero limit 1000)x;
   end if;
   insert into public.bp_accountant_audit(grant_id,action,actor_id) values(g.id,case when p_payload->>'export'='true' then 'export' else 'read' end,p_actor);
   return jsonb_build_object('ok',true,'outgoing',outgoing,'incoming',incoming,'payments',payments,'payments_authorized',g.scope_version>=2,'pa_connected',exists(select 1 from public.bp_einvoice_connections where owner_id=owner_uuid),'scope','read-only management records; not a regulatory FEC');
  end if;
 end if;
 return jsonb_build_object('ok',false,'error','UNKNOWN_ACTION');
end;
$$;

create table public.bp_accountant_delivery(grant_id uuid not null references public.bp_accountant_grants(id) on delete cascade,expires_at timestamptz not null,owner_id uuid not null references auth.users(id) on delete cascade,state text not null check(state in('reserved','accepted','failed','uncertain')),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),provider_id text,primary key(grant_id,expires_at));
alter table public.bp_accountant_delivery enable row level security;
revoke all on public.bp_accountant_delivery from public,anon,authenticated;
create index bp_accountant_delivery_owner_created on public.bp_accountant_delivery(owner_id,created_at);
create function public.bp_accountant_delivery_action(p_actor uuid,p_grant uuid,p_action text,p_state text default null,p_provider_id text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bp_accountant_grants%rowtype; d public.bp_accountant_delivery%rowtype;
begin
 select * into g from public.bp_accountant_grants where id=p_grant and owner_id=p_actor for update;
 if not found or g.state<>'pending' or g.expires_at<=now() then return jsonb_build_object('ok',false);end if;
 if p_action='reserve' then
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,7));
  select * into d from public.bp_accountant_delivery where grant_id=g.id and expires_at=g.expires_at;
  if found then return jsonb_build_object('ok',true,'send',false,'state',d.state);end if;
  if (select count(*) from public.bp_accountant_delivery where owner_id=p_actor and created_at>=now()-interval '1 day')>=5 then return jsonb_build_object('ok',false,'error','DAILY_LIMIT');end if;
  insert into public.bp_accountant_delivery(grant_id,expires_at,owner_id,state) values(g.id,g.expires_at,p_actor,'reserved');
  return jsonb_build_object('ok',true,'send',true,'email',g.invited_email,'key','accountant-invite/'||g.id||'/'||extract(epoch from g.expires_at)::bigint);
 elsif p_action='finish' and p_state in ('accepted','failed','uncertain') then
  update public.bp_accountant_delivery set state=p_state,provider_id=left(p_provider_id,100),updated_at=now() where grant_id=g.id and expires_at=g.expires_at and owner_id=p_actor and state='reserved';
  return jsonb_build_object('ok',found);
 end if;
 return jsonb_build_object('ok',false);
end;
$$;
revoke all on function public.bp_accountant_delivery_action(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.bp_accountant_delivery_action(uuid,uuid,text,text,text) to service_role;