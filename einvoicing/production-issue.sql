-- Electronic invoice transmission journal (standard B2B + reverse charge).
-- Separate from legacy invoice data, only server can insert/update; users cannot edit an archived snapshot.
create table public.bp_einvoice_issued (
 owner_id uuid not null references auth.users(id) on delete cascade,
 invoice_id uuid not null,
 siren text not null check(siren ~ '^[0-9]{9}$'),
 invoice_number text not null check(length(invoice_number) between 1 and 200),
 xml text not null check(length(xml) between 1 and 2000000),
 payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null check(state in ('submitting','submitted','uncertain')),
 provider_document_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(owner_id,invoice_id),
 unique(siren,invoice_number),
 check(state <> 'submitted' or nullif(provider_document_id,'') is not null)
);
alter table public.bp_einvoice_issued enable row level security;
revoke all on public.bp_einvoice_issued from public,anon,authenticated,service_role;
grant select,insert,update on public.bp_einvoice_issued to service_role;
-- Protect only documents that have been claimed; regular drafts are unaffected.
create function bp_einvoice_secret_internal.protect_issued() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
 if exists(select 1 from public.bp_einvoice_issued j where j.owner_id=old.user_id and j.invoice_id=old.id) then
  if tg_op='DELETE' then
   -- Service account deletion remains possible; retained PA archive is separate.
   if coalesce(auth.role(),'') <> 'service_role' and session_user not in ('postgres','supabase_admin') then raise exception 'Facture électronique verrouillée'; end if;
   if coalesce(auth.role(),'') in ('authenticated','anon') then raise exception 'Facture électronique verrouillée'; end if;
   return old;
  end if;
  if (pg_catalog.to_jsonb(new)-array['reglements','statut','updated_at']) is distinct from (pg_catalog.to_jsonb(old)-array['reglements','statut','updated_at'])
   or new.statut in ('Annulée') or (old.statut <> 'Brouillon' and new.statut='Brouillon') then raise exception 'Facture électronique verrouillée : émettre un avoir pour corriger'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function bp_einvoice_secret_internal.protect_issued() from public,anon,authenticated;
create trigger bp_einvoice_protect_issued before update or delete on public.factures_client for each row execute function bp_einvoice_secret_internal.protect_issued();
-- Reserve the exact source row and document together. No network request inside transaction.
create function public.bp_einvoice_claim(p_owner uuid,p_invoice uuid,p_siren text,p_expected jsonb,p_xml text,p_hash text)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare f public.factures_client%rowtype; inserted int;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_siren,2));
 select * into f from public.factures_client where id=p_invoice and user_id=p_owner for update;
 if not found or pg_catalog.to_jsonb(f) is distinct from p_expected or f.statut <> 'Brouillon' then return false; end if;
 if not exists(select 1 from public.bp_einvoice_connections c where c.owner_id=p_owner and c.siren=p_siren) then return false; end if;
 if exists(select 1 from public.factures_client other where other.user_id=p_owner and other.numero=f.numero and other.id<>p_invoice) then return false; end if;
 insert into public.bp_einvoice_issued(owner_id,invoice_id,siren,invoice_number,xml,payload_sha256,state) values(p_owner,p_invoice,p_siren,f.numero,p_xml,p_hash,'submitting') on conflict do nothing;
 get diagnostics inserted=row_count;
 return inserted=1;
end $$;
create function public.bp_einvoice_mark(p_owner uuid,p_invoice uuid,p_hash text,p_state text,p_provider text)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare n int;
begin
 if p_state not in ('submitted','uncertain') or (p_state='submitted' and nullif(p_provider,'') is null) then return false; end if;
 update public.bp_einvoice_issued set state=p_state,provider_document_id=p_provider,updated_at=now() where owner_id=p_owner and invoice_id=p_invoice and payload_sha256=p_hash and state='submitting';
 get diagnostics n=row_count;
 if n<>1 then return false; end if;
 if p_state='submitted' then update public.factures_client set statut='Envoyée' where id=p_invoice and user_id=p_owner and statut='Brouillon'; end if;
 return true;
end $$;
revoke all on function public.bp_einvoice_claim(uuid,uuid,text,jsonb,text,text),public.bp_einvoice_mark(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.bp_einvoice_claim(uuid,uuid,text,jsonb,text,text),public.bp_einvoice_mark(uuid,uuid,text,text,text) to service_role;
