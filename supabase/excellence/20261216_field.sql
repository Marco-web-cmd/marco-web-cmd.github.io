-- Candidate for staging only. Existing records keep NULL values (unknown price or delivery).
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
alter table public.bl_items add column if not exists reference text, add column if not exists pu numeric,
  add column if not exists livre boolean, add column if not exists mouvement_id uuid;
-- A helper in the private schema checks all dependencies, including those hidden from members.
create function bp_private.bp_guard_site_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and (
    exists(select 1 from public.bl_items where chantier_id=old.id)
    or exists(select 1 from public.ct_docs where chantier_id=old.id)
    or exists(select 1 from public.notes_chantier where chantier_id=old.id)
    or exists(select 1 from public.time_entries where chantier_id=old.id)
    or exists(select 1 from public.materiaux where chantier_id=old.id)
    or exists(select 1 from public.devis_docs where chantier_id=old.id)
    or exists(select 1 from public.factures_client where chantier_id=old.id)
  ) then raise exception 'SITE_HAS_HISTORY' using errcode='23503'; end if;
  return old;
end $$;
revoke all on function bp_private.bp_guard_site_history() from public,anon,authenticated;
create trigger bp_guard_site_history before delete on public.chantiers
for each row execute function bp_private.bp_guard_site_history();

-- Stock, movement and optional field ticket are committed together under the caller's RLS.
create function public.bp_move_stock(p_stock uuid,p_movement uuid,p_expected numeric,p_delta numeric,
  p_site uuid default null,p_reason text default null,p_ticket boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  s public.stocks%rowtype;
  m public.mouvements%rowtype;
  b public.bl_items%rowtype;
  dest text;
begin
  if auth.uid() is null or p_stock is null or p_movement is null or p_expected is null
    or p_delta is null or p_delta=0 or abs(p_delta)>1000000 or p_delta<>round(p_delta,3)
    or (p_delta<0 and p_site is null) or (p_ticket and p_delta>=0)
    or length(p_reason)>500 then raise exception 'INVALID_MOVEMENT'; end if;
  select * into s from public.stocks where id=p_stock for update;
  if not found or s.qte is distinct from p_expected then raise exception 'STOCK_CHANGED'; end if;
  if p_delta<0 then
    select c.nom into dest from public.chantiers c where c.id=p_site and c.user_id=s.user_id for key share;
    if not found then raise exception 'INVALID_SITE'; end if;
  else
    dest=coalesce(nullif(btrim(p_reason),''),'—');
  end if;
  if s.qte+p_delta<0 then raise exception 'INSUFFICIENT_STOCK'; end if;
  update public.stocks set qte=qte+p_delta where id=p_stock and user_id=s.user_id returning * into s;
  if not found then raise exception 'STOCK_UNAVAILABLE'; end if;
  insert into public.mouvements(id,user_id,date,ref,libelle,type,qte,chantier)
    values(p_movement,s.user_id,(now() at time zone 'Europe/Paris')::date,s.ref,s.libelle,
      case when p_delta>0 then 'Entrée' else 'Sortie' end,abs(p_delta),dest) returning * into m;
  if p_ticket then
    insert into public.bl_items(id,user_id,chantier_id,type,date,designation,qte,unite,pu,reference,
      commentaire,statut,created_by,mouvement_id)
      values(p_movement,s.user_id,p_site,'prelevement',m.date,s.libelle,m.qte,s.unite,s.prix_achat,s.ref,
        p_reason,'Prélevé',auth.uid()::text,m.id) returning * into b;
  end if;
  return jsonb_build_object('stock',to_jsonb(s),'movement',to_jsonb(m),'ticket',to_jsonb(b));
end $$;
revoke all on function public.bp_move_stock(uuid,uuid,numeric,numeric,uuid,text,boolean) from public,anon;
grant execute on function public.bp_move_stock(uuid,uuid,numeric,numeric,uuid,text,boolean) to authenticated;
commit;
