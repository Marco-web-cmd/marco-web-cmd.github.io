begin;
create table public.bp_v2_prospects (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 nom text not null check(length(btrim(nom)) between 1 and 250 and nom !~ '[<>]'),
 email text not null default '' check(length(email)<=254 and email !~ '[<>]'),
 tel text not null default '' check(length(tel)<=80 and tel !~ '[<>]'),
 origine text not null default '' check(length(origine)<=200),
 travaux text not null default '' check(length(travaux)<=2000),
 montant numeric(14,2) not null default 0 check(montant>=0),
 probabilite integer not null default 0 check(probabilite between 0 and 100),
 etape text not null default 'Nouveau prospect' check(etape in ('Nouveau prospect','Contact établi','Rendez-vous prévu','Devis à réaliser','Devis envoyé','Négociation','Affaire gagnée','Affaire perdue')),
 dernier_contact date,
 prochaine_action text not null default '' check(length(prochaine_action)<=500),
 prochaine_date date,
 notes text not null default '' check(length(notes)<=4000),
 converted_client_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index bp_v2_prospects_owner_stage_idx on public.bp_v2_prospects(user_id,etape,prochaine_date);
alter table public.bp_v2_prospects enable row level security;
revoke all on public.bp_v2_prospects from public,anon,authenticated;
grant select,insert,update,delete on public.bp_v2_prospects to authenticated;
create policy bp_v2_prospects_owner on public.bp_v2_prospects for all to authenticated
using (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()))
with check (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()) and (converted_client_id is null or exists(select 1 from public.clients c where c.id=converted_client_id and c.user_id=(select auth.uid()))));
create or replace function public.bp_v2_convert_prospect(p_id uuid) returns uuid
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare p public.bp_v2_prospects%rowtype; new_client uuid; owner uuid:=auth.uid();
begin
 if owner is null or public.effective_user_id() is distinct from owner or public.get_company_owner(owner) is distinct from owner then raise exception 'Action réservée au responsable'; end if;
 select * into p from public.bp_v2_prospects where id=p_id and user_id=owner for update;
 if not found then raise exception 'Prospect inaccessible'; end if;
 if p.converted_client_id is not null then return p.converted_client_id; end if;
 if exists(select 1 from public.clients c where c.user_id=owner and (lower(btrim(c.nom))=lower(btrim(p.nom)) or (p.email<>'' and lower(btrim(c.email))=lower(btrim(p.email))))) then raise exception 'Un client correspondant existe déjà. Vérifiez la fiche client.'; end if;
 insert into public.clients(user_id,nom,email,tel) values(owner,p.nom,p.email,p.tel) returning id into new_client;
 update public.bp_v2_prospects set converted_client_id=new_client,etape='Affaire gagnée',updated_at=now() where id=p.id and user_id=owner;
 return new_client;
end; $$;
revoke all on function public.bp_v2_convert_prospect(uuid) from public,anon;
grant execute on function public.bp_v2_convert_prospect(uuid) to authenticated;
commit;