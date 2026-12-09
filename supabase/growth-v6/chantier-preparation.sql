alter table public.chantiers add column bp_preparation jsonb check(bp_preparation is null or (jsonb_typeof(bp_preparation)='object' and length(bp_preparation::text)<=30000));
create table public.bp_ouvrage_catalog(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 label text not null check(length(btrim(label)) between 1 and 150 and label!~'[<>":|[:cntrl:]]'),unit text not null check(length(unit)<=20 and unit!~'[<>":|[:cntrl:]]'),
 sale_price numeric not null check(sale_price between 0 and 10000000 and sale_price=round(sale_price,2)),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(user_id,label,unit)
);
alter table public.bp_ouvrage_catalog enable row level security;
revoke all on public.bp_ouvrage_catalog from public,anon,authenticated;
grant select,insert,update,delete on public.bp_ouvrage_catalog to authenticated;
create policy bp_ouvrage_read on public.bp_ouvrage_catalog for select to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())));
create policy bp_ouvrage_insert on public.bp_ouvrage_catalog for insert to authenticated with check(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));
create policy bp_ouvrage_update on public.bp_ouvrage_catalog for update to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true)) with check(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));
create policy bp_ouvrage_delete on public.bp_ouvrage_catalog for delete to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));
create or replace function public.bp_create_chantier_draft(p_payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 actor uuid:=auth.uid(); req uuid; cid uuid; qid uuid; client_row public.clients%rowtype;
 title text; description text; cname text; num text; line jsonb; lines jsonb:='[]'::jsonb;
 qty numeric; price numeric; line_total numeric; ht numeric:=0; vat numeric; vat_total numeric; mat numeric; labor numeric; hours numeric; ds text; unit text; prep jsonb; mrow jsonb; materials jsonb:='[]'::jsonb; material_total numeric:=0; other numeric:=0; overhead numeric:=0; target_margin numeric:=0; start_date date; end_date date; team text:='Non assigné';
begin
 if actor is null or not public.is_owner(actor) or not bp_private.shared_access(actor,true,true) then raise exception 'OWNER_ACTIVE_REQUIRED';end if;
 if jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>40000 or p_payload->>'confirm' is distinct from 'CREATE_DRAFT_ONLY' then raise exception 'INVALID_PAYLOAD';end if;
 req=(p_payload->>'request')::uuid;title=btrim(p_payload->>'title');description=btrim(coalesce(p_payload->>'description',''));cname=btrim(coalesce(p_payload->>'client_name',''));
 if req is null or title is null or length(title) not between 1 and 150 or length(description)>2000 or title~'[<>"[:cntrl:]]' or description~'[<>]' then raise exception 'INVALID_TEXT';end if;
 if jsonb_typeof(p_payload->'lines')<>'array' or jsonb_array_length(p_payload->'lines') not between 1 and 50 then raise exception 'INVALID_LINES';end if;
 vat=(p_payload->>'vat')::numeric;mat=(p_payload->>'budget_mat')::numeric;labor=(p_payload->>'budget_mo')::numeric;hours=(p_payload->>'hours')::numeric;
 if vat is null or vat not in (0,2.1,5.5,10,20) or mat is null or mat not between 0 and 10000000 or labor is null or labor not between 0 and 10000000 or hours is null or hours not between 0 and 100000 then raise exception 'INVALID_AMOUNTS';end if;
 for line in select value from jsonb_array_elements(p_payload->'lines') loop
  ds=btrim(line->>'desc');unit=btrim(coalesce(line->>'u',''));qty=(line->>'qte')::numeric;price=(line->>'pu')::numeric;
  if ds is null or length(ds) not between 1 and 240 or ds~'[<>"[:cntrl:]]' or length(unit)>20 or unit~'[<>"[:cntrl:]]' or qty is null or qty not between 0.001 and 1000000 or price is null or price not between 0 and 10000000 or qty<>round(qty,3) or price<>round(price,2) then raise exception 'INVALID_LINE';end if;
  line_total=round(qty*price,2);ht=ht+line_total;
  if ht>10000000 then raise exception 'TOTAL_LIMIT';end if;
  lines=lines||jsonb_build_array(jsonb_build_object('desc',ds,'u',unit,'qte',qty,'pu',price,'total',line_total));
 end loop;
 prep=p_payload->'preparation';
 if prep is not null then
  if jsonb_typeof(prep)<>'object' or jsonb_typeof(prep->'materials')<>'array' or jsonb_array_length(prep->'materials')>50 then raise exception 'INVALID_PREPARATION';end if;
  other=(prep->>'other')::numeric;overhead=(prep->>'overhead')::numeric;target_margin=(prep->>'target_margin')::numeric;
  if other is null or other not between 0 and 10000000 or overhead is null or overhead not between 0 and 1000 or target_margin is null or target_margin<0 or target_margin>=100 then raise exception 'INVALID_COSTS';end if;
  start_date=nullif(prep->>'start','')::date;end_date=nullif(prep->>'end','')::date;team=coalesce(nullif(btrim(prep->>'team'),''),'Non assigné');
  if (start_date is null)<>(end_date is null) or (start_date is not null and (start_date>end_date or start_date<date '2000-01-01' or end_date>date '2100-12-31')) then raise exception 'INVALID_DATES';end if;
  if team<>'Non assigné' and not exists(select 1 from public.settings s where s.user_id=actor and jsonb_typeof(s.teams)='array' and s.teams ? team) then raise exception 'INVALID_TEAM';end if;
  if length(team)>120 or team~'[<>"[:cntrl:]]' then raise exception 'INVALID_TEAM';end if;
  for mrow in select value from jsonb_array_elements(prep->'materials') loop
   ds=btrim(mrow->>'desc');unit=btrim(coalesce(mrow->>'u',''));qty=(mrow->>'qte')::numeric;price=(mrow->>'pu')::numeric;
   if ds is null or length(ds) not between 1 and 150 or ds~'[<>"[:cntrl:]]' or length(unit)>20 or unit~'[<>"[:cntrl:]]' or qty is null or qty not between .001 and 1000000 or price is null or price not between 0 and 10000000 or qty<>round(qty,3) or price<>round(price,2) then raise exception 'INVALID_MATERIAL';end if;
   line_total=round(qty*price,2);material_total=material_total+line_total;if material_total>10000000 then raise exception 'MATERIAL_TOTAL_LIMIT';end if;
   materials=materials||jsonb_build_array(jsonb_build_object('desc',ds,'u',unit,'qte',qty,'pu',price,'total',line_total));
  end loop;
  prep=jsonb_build_object('materials',materials,'material_total',material_total,'other',round(other,2),'overhead',overhead,'target_margin',target_margin,'source','user_validated_estimate');
 end if;
 vat_total=round(ht*vat/100,2);num='DV-BP-'||upper(replace(req::text,'-',''));
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if exists(select 1 from public.chantiers where id=req and user_id=actor) then
  select id,client_id into qid,cid from public.devis_docs where chantier_id=req and user_id=actor and numero=num limit 1;
  if qid is null then raise exception 'REQUEST_CONFLICT';end if;
  return jsonb_build_object('ok',true,'existing',true,'chantier_id',req,'devis_id',qid,'client_id',cid);
 end if;
 if nullif(p_payload->>'client_id','') is not null then
  select * into client_row from public.clients where id=(p_payload->>'client_id')::uuid and user_id=actor;
  if not found then raise exception 'CLIENT_NOT_AUTHORIZED';end if;
 else
  if length(cname) not between 1 and 150 or cname~'[<>"[:cntrl:]]' then raise exception 'CLIENT_REQUIRED';end if;
  if exists(select 1 from public.clients where user_id=actor and lower(btrim(nom))=lower(cname)) then raise exception 'SELECT_EXISTING_CLIENT';end if;
  insert into public.clients(id,user_id,nom) values(gen_random_uuid(),actor,cname) returning * into client_row;
 end if;
 cid=client_row.id;qid=gen_random_uuid();
 insert into public.chantiers(id,user_id,nom,client,client_id,etat,equipe,devis,devis_ht,budget_mat,budget_mo_prevu,heures_prevues,cout_mat,cout_mo,marge,avancement,metrics,notes,date_debut,date_fin,bp_preparation)
 values(req,actor,title,client_row.nom,cid,'Devis',team,ht+vat_total,ht,round(mat,2),round(labor,2),round(hours,2),0,0,ht,0,'[]'::jsonb,'Préparation chantier : hypothèses à valider. '||description,start_date,end_date,prep);
 insert into public.devis_docs(id,user_id,numero,date,chantier_id,client,client_id,client_adresse,client_ville,ref_chantier,objet,statut,tva_pct,total_ht,total_tva,total_ttc,lignes,validite,acompte)
 values(qid,actor,num,to_char(current_date,'YYYY-MM-DD'),req,client_row.nom,cid,client_row.adresse,client_row.ville,title,title,'Brouillon',vat,ht,vat_total,ht+vat_total,lines,30,0);
 return jsonb_build_object('ok',true,'existing',false,'chantier_id',req,'devis_id',qid,'client_id',cid,'total_ht',ht,'total_tva',vat_total,'total_ttc',ht+vat_total);
end;
$$;

revoke all on function public.bp_create_chantier_draft(jsonb) from public,anon;
grant execute on function public.bp_create_chantier_draft(jsonb) to authenticated;