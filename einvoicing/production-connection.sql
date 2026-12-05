create table public.bp_einvoice_connections (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 siren text not null check(siren ~ '^[0-9]{9}$' and siren not in ('000000001','000000002')),
 company text not null check(length(company) between 1 and 300),
 secret_id uuid unique not null,
 updated_at timestamptz not null default now()
);
alter table public.bp_einvoice_connections enable row level security;
revoke all on public.bp_einvoice_connections from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.bp_einvoice_connections to service_role;
create trigger bp_einvoice_connection_cleanup after delete on public.bp_einvoice_connections for each row execute function bp_einvoice_secret_internal.cleanup();
create function public.bp_einvoice_connection_save(p_owner uuid,p_siren text,p_company text,p_client_id text,p_client_secret text)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare old_secret uuid; new_secret uuid;
begin
 if p_owner is null or p_siren is null or p_siren !~ '^[0-9]{9}$' or p_siren in ('000000001','000000002') or p_company is null or length(p_company) not between 1 and 300 or p_client_id is null or length(p_client_id) not between 1 and 200 or p_client_secret is null or length(p_client_secret) not between 1 and 4096 then raise exception 'invalid connection'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,1));
 select secret_id into old_secret from public.bp_einvoice_connections where owner_id=p_owner;
 select vault.create_secret(pg_catalog.jsonb_build_object('client_id',p_client_id,'client_secret',p_client_secret)::text,null,'BatiPilot production OAuth credentials',null) into new_secret;
 insert into public.bp_einvoice_connections(owner_id,siren,company,secret_id) values(p_owner,p_siren,p_company,new_secret)
 on conflict(owner_id) do update set siren=excluded.siren,company=excluded.company,secret_id=excluded.secret_id,updated_at=now();
 if old_secret is not null then delete from vault.secrets where id=old_secret; end if;
 return true;
end $$;
create function public.bp_einvoice_connection_load(p_owner uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select pg_catalog.jsonb_build_object('company',c.company,'siren',c.siren,'credentials',v.decrypted_secret::jsonb) from public.bp_einvoice_connections c join vault.decrypted_secrets v on v.id=c.secret_id where c.owner_id=p_owner $$;
create function public.bp_einvoice_connection_disconnect(p_owner uuid)
returns boolean language plpgsql security invoker set search_path=''
as $$ begin perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,1)); delete from public.bp_einvoice_connections where owner_id=p_owner; return true; end $$;
revoke all on function public.bp_einvoice_connection_save(uuid,text,text,text,text),public.bp_einvoice_connection_load(uuid),public.bp_einvoice_connection_disconnect(uuid) from public,anon,authenticated,service_role;
grant execute on function public.bp_einvoice_connection_save(uuid,text,text,text,text),public.bp_einvoice_connection_load(uuid),public.bp_einvoice_connection_disconnect(uuid) to service_role;
