create table public.bp_einvoice_reporting (
 owner_id uuid not null references auth.users(id) on delete cascade,
 invoice_id uuid not null,
 siren text not null check(siren ~ '^[0-9]{9}$'),
 invoice_number text not null,
 kind text not null check(kind in ('transaction','payment')),
 source_key integer not null check(source_key>=0),
 payload jsonb not null,
 state text not null check(state in ('submitting','submitted','uncertain')),
 provider_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(owner_id,invoice_id,kind,source_key),
 unique(siren,invoice_number,kind,source_key),
 check((kind='transaction' and source_key=0) or (kind='payment' and source_key>0)),
 check(state<>'submitted' or nullif(provider_id,'') is not null)
);
alter table public.bp_einvoice_reporting enable row level security;
revoke all on public.bp_einvoice_reporting from public,anon,authenticated,service_role;
grant select,insert,update on public.bp_einvoice_reporting to service_role;
create function public.bp_einvoice_reporting_claim(p_owner uuid,p_invoice uuid,p_siren text,p_expected jsonb,p_kind text,p_key int,p_payload jsonb)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare f public.factures_client%rowtype; n int;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_siren,2));
 select * into f from public.factures_client where id=p_invoice and user_id=p_owner for update;
 if not found or pg_catalog.to_jsonb(f) is distinct from p_expected or f.statut not in ('Envoyée','Partiellement payée','Payée') then return false; end if;
 if not exists(select 1 from public.bp_einvoice_connections c where c.owner_id=p_owner and c.siren=p_siren) then return false; end if;
 if exists(select 1 from public.bp_einvoice_issued j where j.owner_id=p_owner and j.invoice_id=p_invoice) then return false; end if;
 if p_kind='payment' and not exists(select 1 from public.bp_einvoice_reporting j where j.owner_id=p_owner and j.invoice_id=p_invoice and j.kind='transaction' and j.state='submitted') then return false; end if;
 if exists(select 1 from public.factures_client other where other.user_id=p_owner and other.numero=f.numero and other.id<>p_invoice) then return false; end if;
 insert into public.bp_einvoice_reporting(owner_id,invoice_id,siren,invoice_number,kind,source_key,payload,state) values(p_owner,p_invoice,p_siren,f.numero,p_kind,p_key,p_payload,'submitting') on conflict do nothing;
 get diagnostics n=row_count;
 return n=1;
end $$;
create function bp_einvoice_secret_internal.protect_reported() returns trigger
language plpgsql security definer set search_path=''
as $$
declare old_len int;
begin
 if exists(select 1 from public.bp_einvoice_reporting j where j.owner_id=old.user_id and j.invoice_id=old.id) then
  if tg_op='DELETE' then
   if coalesce(auth.role(),'') in ('authenticated','anon') or (coalesce(auth.role(),'') <> 'service_role' and session_user not in ('postgres','supabase_admin')) then raise exception 'Facture déclarée verrouillée'; end if;
   return old;
  end if;
  if (pg_catalog.to_jsonb(new)-array['reglements','statut','updated_at']) is distinct from (pg_catalog.to_jsonb(old)-array['reglements','statut','updated_at']) or new.statut in ('Annulée','Brouillon') then raise exception 'Facture déclarée verrouillée'; end if;
  old_len=pg_catalog.jsonb_array_length(coalesce(old.reglements,'[]'::jsonb));
  if pg_catalog.jsonb_array_length(coalesce(new.reglements,'[]'::jsonb))<old_len then raise exception 'Règlements déclarés non modifiables'; end if;
  if old_len>0 then
    for i in 0..old_len-1 loop
     if new.reglements->i is distinct from old.reglements->i then raise exception 'Règlements déclarés non modifiables'; end if;
    end loop;
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function bp_einvoice_secret_internal.protect_reported() from public,anon,authenticated;
create trigger bp_einvoice_protect_reported before update or delete on public.factures_client for each row execute function bp_einvoice_secret_internal.protect_reported();
revoke all on function public.bp_einvoice_reporting_claim(uuid,uuid,text,jsonb,text,int,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.bp_einvoice_reporting_claim(uuid,uuid,text,jsonb,text,int,jsonb) to service_role;
