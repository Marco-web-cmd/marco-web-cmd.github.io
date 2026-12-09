create table bp_private.stock_import_batches(
 id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,
 payload_hash text not null,status text not null default 'imported' check(status in ('imported','undone')),
 created_at timestamptz not null default now(),undone_at timestamptz
);
create table bp_private.stock_import_rows(
 batch_id uuid not null references bp_private.stock_import_batches(id) on delete cascade,
 stock_id uuid not null,snapshot jsonb not null,primary key(batch_id,stock_id)
);
alter table bp_private.stock_import_batches enable row level security;
alter table bp_private.stock_import_rows enable row level security;
revoke all on bp_private.stock_import_batches,bp_private.stock_import_rows from public,anon,authenticated;
create function bp_private.stock_import_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); b bp_private.stock_import_batches%rowtype; i uuid; r jsonb; s public.stocks%rowtype;
 refv text; labelv text; cat text; unit text; supplier text; q numeric; price numeric; threshold numeric; n int; h text; rowids jsonb:='[]'::jsonb; rr record;
begin
 if a is null or public.is_owner(a) is not true then raise exception 'OWNER_REQUIRED' using errcode='42501';end if;
 if jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>100000 then raise exception 'INVALID_PAYLOAD';end if;
 if p_action='list' then
  return jsonb_build_object('ok',true,'batches',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select z.id,z.status,z.created_at,z.undone_at,(select count(*) from bp_private.stock_import_rows l where l.batch_id=z.id) as count from bp_private.stock_import_batches z where z.user_id=a order by created_at desc limit 30)x));
 end if;
 if not bp_private.shared_access(a,true,true) then raise exception 'ACTIVE_OWNER_REQUIRED' using errcode='42501';end if;
 i=(p_payload->>'batch')::uuid;if i is null then raise exception 'BATCH_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text,83));
 select * into b from bp_private.stock_import_batches where id=i and user_id=a for update;
 if p_action='import' then
  if p_payload->>'confirm' is distinct from 'IMPORT_NEW_STOCK_ONLY' or jsonb_typeof(p_payload->'rows')<>'array' or jsonb_array_length(p_payload->'rows') not between 1 and 100 then raise exception 'INVALID_IMPORT';end if;
  h=md5((p_payload->'rows')::text);
  if b.id is not null then
   if b.payload_hash<>h or b.status<>'imported' then raise exception 'BATCH_CONFLICT';end if;
   return jsonb_build_object('ok',true,'existing',true,'count',(select count(*) from bp_private.stock_import_rows where batch_id=i));
  end if;
  insert into bp_private.stock_import_batches(id,user_id,payload_hash) values(i,a,h);
  for r in select value from jsonb_array_elements(p_payload->'rows') loop
   if jsonb_typeof(r)<>'object' or exists(select 1 from jsonb_object_keys(r) k where k not in ('ref','libelle','categorie','unite','qte','prix_achat','seuil','fournisseur')) then raise exception 'INVALID_FIELDS';end if;
   refv=btrim(r->>'ref');labelv=btrim(r->>'libelle');cat=btrim(coalesce(r->>'categorie',''));unit=btrim(coalesce(r->>'unite',''));supplier=btrim(coalesce(r->>'fournisseur',''));
   q=(r->>'qte')::numeric;price=(r->>'prix_achat')::numeric;threshold=(r->>'seuil')::numeric;
   if refv is null or labelv is null or length(refv) not between 1 and 80 or length(labelv) not between 1 and 150 or length(cat)>80 or length(unit)>20 or length(supplier)>120 or (refv||labelv||cat||unit||supplier)~'[<>"[:cntrl:]]' or q is null or q not between 0 and 1000000 or q<>round(q,3) or price is null or price not between 0 and 10000000 or price<>round(price,2) or threshold is null or threshold not between 0 and 1000000 or threshold<>round(threshold,3) then raise exception 'INVALID_STOCK_ROW';end if;
   if exists(select 1 from public.stocks where user_id=a and lower(btrim(ref))=lower(refv)) then raise exception 'DUPLICATE_REFERENCE';end if;
   insert into public.stocks(user_id,ref,libelle,categorie,unite,qte,prix_achat,seuil,fournisseur) values(a,refv,labelv,cat,unit,q,price,threshold,supplier) returning * into s;
   insert into bp_private.stock_import_rows(batch_id,stock_id,snapshot) values(i,s.id,to_jsonb(s));
   rowids=rowids||to_jsonb(s.id);
  end loop;
  return jsonb_build_object('ok',true,'existing',false,'count',jsonb_array_length(rowids),'ids',rowids);
 elsif p_action='undo' then
  if b.id is null or p_payload->>'confirm' is distinct from 'UNDO_UNCHANGED_IMPORT_ONLY' then raise exception 'BATCH_NOT_FOUND';end if;
  if b.status='undone' then return jsonb_build_object('ok',true,'existing',true,'count',0);end if;
  -- Short-lived transaction: all rows must be unchanged and have no existing movement/material reference.
  for rr in select * from bp_private.stock_import_rows where batch_id=i order by stock_id loop
   select * into s from public.stocks where id=rr.stock_id and user_id=a for update;
   if not found or to_jsonb(s)<>rr.snapshot then raise exception 'IMPORT_USED_OR_CHANGED';end if;
   if exists(select 1 from public.mouvements where user_id=a and (lower(btrim(ref))=lower(s.ref) or lower(btrim(libelle))=lower(s.libelle)))
   or exists(select 1 from public.materiaux where user_id=a and (lower(btrim(ref))=lower(s.ref) or lower(btrim(designation))=lower(s.libelle))) then raise exception 'IMPORT_USED_OR_CHANGED';end if;
  end loop;
  delete from public.stocks where user_id=a and id in(select stock_id from bp_private.stock_import_rows where batch_id=i);get diagnostics n=row_count;
  update bp_private.stock_import_batches set status='undone',undone_at=now() where id=i and user_id=a;
  return jsonb_build_object('ok',true,'existing',false,'count',n);
 end if;
 raise exception 'UNKNOWN_ACTION';
end $$;
revoke all on function bp_private.stock_import_action(text,jsonb) from public,anon;
grant execute on function bp_private.stock_import_action(text,jsonb) to authenticated;
create function public.bp_stock_import(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select bp_private.stock_import_action(p_action,p_payload)$$;
revoke all on function public.bp_stock_import(text,jsonb) from public,anon;
grant execute on function public.bp_stock_import(text,jsonb) to authenticated;