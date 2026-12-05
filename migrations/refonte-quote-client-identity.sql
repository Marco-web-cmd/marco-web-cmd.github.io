CREATE OR REPLACE FUNCTION public.bp_create_quote(p_quote jsonb, p_chantier uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  quote_row public.devis_docs%rowtype;
  chantier_row public.chantiers%rowtype;
  client_row public.clients%rowtype;
  customer text := btrim(coalesce(p_quote->>'client',''));
  quote_no text := btrim(coalesce(p_quote->>'numero',''));
  site_name text := coalesce(nullif(btrim(p_quote->>'ref_chantier'),''),customer);
  rate numeric := coalesce((p_quote->>'tva_pct')::numeric,20);
  normalized_lines jsonb;
  ht numeric;
  vat numeric;
  gross numeric;
begin
  if actor is null then raise exception 'Session requise' using errcode='42501'; end if;
  if customer='' or quote_no='' or rate<0 or rate>100 or jsonb_typeof(p_quote->'lignes') is distinct from 'array' or jsonb_array_length(p_quote->'lignes')=0 then
    raise exception 'Devis incomplet ou TVA invalide';
  end if;
  if jsonb_array_length(p_quote->'lignes')>1000 then raise exception 'Nombre de lignes trop élevé'; end if;
  if coalesce(p_quote->>'statut','Brouillon') not in ('Brouillon','Envoyé','Accepté','Refusé') then raise exception 'Statut de devis invalide'; end if;
  if exists(select 1 from jsonb_array_elements(p_quote->'lignes') l where nullif(btrim(l->>'desc'),'') is null or (l->>'qte') is null or (l->>'pu') is null) then raise exception 'Ligne de devis incomplète'; end if;
  select jsonb_agg(jsonb_build_object('desc',l->>'desc','qte',(l->>'qte')::numeric,'u',coalesce(l->>'u',''),'pu',(l->>'pu')::numeric,'total',round((l->>'qte')::numeric*(l->>'pu')::numeric,2)) order by n),
    sum(round((l->>'qte')::numeric*(l->>'pu')::numeric,2)) into normalized_lines,ht
    from jsonb_array_elements(p_quote->'lignes') with ordinality as x(l,n);
  if ht<0 then raise exception 'Total HT négatif'; end if;
  vat:=round(ht*rate/100,2);gross:=ht+vat;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if exists(select 1 from public.devis_docs d where d.user_id=actor and d.numero=quote_no) then raise exception 'Ce numéro de devis existe déjà'; end if;
  -- Explicit selection is preferred; old clients retain a unique-name-only fallback.
  if nullif(p_quote->>'client_id','') is not null then
    select * into client_row from public.clients c where c.id=(p_quote->>'client_id')::uuid and c.user_id=actor;
    if not found or client_row.nom<>customer then raise exception 'Le client sélectionné ne correspond pas au devis'; end if;
  else
    if (select count(*) from public.clients c where c.user_id=actor and c.nom=customer)>1 then raise exception 'Plusieurs clients portent ce nom : sélectionnez le client exact'; end if;
    select * into client_row from public.clients c where c.user_id=actor and c.nom=customer;
    if p_quote->>'client_selection'='new' and client_row.id is not null then raise exception 'Ce client existe : sélectionnez-le explicitement'; end if;
    if client_row.id is null then
      insert into public.clients(user_id,nom,adresse,ville) values(actor,customer,coalesce(p_quote->>'client_adresse',''),coalesce(p_quote->>'client_ville','')) returning * into client_row;
    end if;
  end if;
  if p_chantier is not null then
    select * into chantier_row from public.chantiers c where c.id=p_chantier and c.user_id=actor;
    if not found then raise exception 'Chantier non accessible à ce compte'; end if;
    if (chantier_row.client_id is not null and chantier_row.client_id<>client_row.id) or (chantier_row.client_id is null and coalesce(chantier_row.client,'')<>customer) then raise exception 'Le client ne correspond pas au chantier sélectionné'; end if;
    if chantier_row.client_id is null and (p_quote->>'client_selection' in ('selected','new')) then
      update public.chantiers set client_id=client_row.id where id=chantier_row.id and user_id=actor returning * into chantier_row;
    end if;
  elsif p_quote->>'client_selection' is null then
    -- Compatibility path for an older cached frontend; no ambiguous site match.
    if (select count(*) from public.chantiers c where c.user_id=actor and c.client=customer and c.nom=site_name and c.etat in ('Devis','En cours') and (c.client_id is null or c.client_id=client_row.id))=1 then
      select * into chantier_row from public.chantiers c where c.user_id=actor and c.client=customer and c.nom=site_name and c.etat in ('Devis','En cours') and (c.client_id is null or c.client_id=client_row.id);
    end if;
  end if;
  if chantier_row.id is null then
    insert into public.chantiers(user_id,nom,client,client_id,etat,equipe,devis,devis_ht,date_debut,date_fin,notes,metrics,cout_mat,marge)
      values(actor,site_name,customer,client_row.id,'Devis','Non assigné',gross,ht,coalesce(nullif(p_quote->>'date','')::date,current_date),null,'Chantier créé depuis devis '||quote_no,'[]'::jsonb,0,ht) returning * into chantier_row;
  elsif coalesce(chantier_row.devis,0)=0 then
    update public.chantiers set devis=gross,devis_ht=ht,marge=ht-coalesce(cout_mat,0)-coalesce(cout_mo,0) where id=chantier_row.id and user_id=actor returning * into chantier_row;
  end if;
  insert into public.devis_docs(id,user_id,numero,date,chantier_id,client,client_id,client_adresse,client_ville,ref_chantier,objet,statut,tva_pct,total_ht,total_tva,total_ttc,lignes,validite,mentions,acompte,conditions)
    values(coalesce(nullif(p_quote->>'id','')::uuid,gen_random_uuid()),actor,quote_no,coalesce(nullif(p_quote->>'date',''),current_date::text),chantier_row.id,customer,client_row.id,coalesce(p_quote->>'client_adresse',''),coalesce(p_quote->>'client_ville',''),chantier_row.nom,coalesce(p_quote->>'objet',''),coalesce(p_quote->>'statut','Brouillon'),rate,ht,vat,gross,normalized_lines,coalesce((p_quote->>'validite')::int,30),coalesce(p_quote->>'mentions',''),coalesce((p_quote->>'acompte')::int,30),coalesce(p_quote->>'conditions','')) returning * into quote_row;
  return jsonb_build_object('devis',to_jsonb(quote_row),'chantier',to_jsonb(chantier_row),'client',to_jsonb(client_row));
end
$function$
;
