-- Sandbox manual connection, one per authenticated BatiPilot account.
create schema bp_einvoice_secret_internal;
revoke all on schema bp_einvoice_secret_internal from public,anon,authenticated;
create table public.bp_einvoice_manual_sandbox (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 company text not null check(company in ('Burger Queen','Tricatel')),
 secret_id uuid unique not null,
 updated_at timestamptz not null default now()
);
alter table public.bp_einvoice_manual_sandbox enable row level security;
revoke all on public.bp_einvoice_manual_sandbox from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.bp_einvoice_manual_sandbox to service_role;
-- Deletion also cleans the associated Vault entry, including account deletion.
create function bp_einvoice_secret_internal.cleanup() returns trigger
language plpgsql security definer set search_path=''
as $$ begin delete from vault.secrets where id=old.secret_id; return old; end $$;
revoke all on function bp_einvoice_secret_internal.cleanup() from public,anon,authenticated;
create trigger bp_einvoice_manual_secret_cleanup after delete on public.bp_einvoice_manual_sandbox
for each row execute function bp_einvoice_secret_internal.cleanup();
create function public.bp_einvoice_sandbox_save(p_owner uuid,p_company text,p_client_id text,p_client_secret text)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare old_secret uuid; new_secret uuid;
begin
 if p_company not in ('Burger Queen','Tricatel') or p_company is null or p_client_id is null or length(p_client_id) not between 1 and 200 or p_client_secret is null or length(p_client_secret) not between 1 and 4096 then raise exception 'invalid sandbox connection'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,0));
 select secret_id into old_secret from public.bp_einvoice_manual_sandbox where owner_id=p_owner;
 select vault.create_secret(pg_catalog.jsonb_build_object('client_id',p_client_id,'client_secret',p_client_secret)::text,null,'BatiPilot sandbox OAuth credentials',null) into new_secret;
 insert into public.bp_einvoice_manual_sandbox(owner_id,company,secret_id) values(p_owner,p_company,new_secret)
 on conflict(owner_id) do update set company=excluded.company,secret_id=excluded.secret_id,updated_at=now();
 if old_secret is not null then delete from vault.secrets where id=old_secret; end if;
 return true;
end $$;
create function public.bp_einvoice_sandbox_load(p_owner uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select pg_catalog.jsonb_build_object('company',c.company,'credentials',v.decrypted_secret::jsonb) from public.bp_einvoice_manual_sandbox c join vault.decrypted_secrets v on v.id=c.secret_id where c.owner_id=p_owner $$;
create function public.bp_einvoice_sandbox_disconnect(p_owner uuid)
returns boolean language plpgsql security invoker set search_path=''
as $$ begin perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,0)); delete from public.bp_einvoice_manual_sandbox where owner_id=p_owner; return true; end $$;
revoke all on function public.bp_einvoice_sandbox_save(uuid,text,text,text),public.bp_einvoice_sandbox_load(uuid),public.bp_einvoice_sandbox_disconnect(uuid) from public,anon,authenticated,service_role;
grant execute on function public.bp_einvoice_sandbox_save(uuid,text,text,text),public.bp_einvoice_sandbox_load(uuid),public.bp_einvoice_sandbox_disconnect(uuid) to service_role;
