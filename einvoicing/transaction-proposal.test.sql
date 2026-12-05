-- ISOLATED TEST DATABASE ONLY. Apply both proposal files first. All fixture data rolled back.
begin;
do $$
declare
 o uuid:=gen_random_uuid(); other_owner uuid:=gen_random_uuid();
 conn uuid:=gen_random_uuid(); inv uuid:=gen_random_uuid();
 doc uuid:=gen_random_uuid(); dep uuid:=gen_random_uuid(); verifier uuid:=gen_random_uuid();
 h text:=repeat('a',64); n int;
begin
 insert into bp_einvoice_private.connections(id,owner_id,provider,environment,siren,provider_company_id,credential_ref,status)
 values(conn,o,'superpdp','sandbox','000000002','fictional-test',gen_random_uuid(),'active');
 insert into bp_einvoice_private.documents(id,owner_id,environment,connection_id,direction,source_invoice_id,deposit_ref,document_number,payload_sha256,payload_ref,transport_state,validation_ref)
 values(doc,o,'sandbox',conn,'out',inv,dep,'TEST-ONLY',h,'fixture','validated','test-validation');
 select count(*) into n from bp_einvoice_private.claim_submission(doc,other_owner,conn,'sandbox',0,h,dep);
 if n<>0 then raise exception 'cross-owner claim'; end if;
 select count(*) into n from bp_einvoice_private.claim_submission(doc,o,conn,'production',0,h,dep);
 if n<>0 then raise exception 'cross-environment claim'; end if;
 select count(*) into n from bp_einvoice_private.claim_submission(doc,o,conn,'sandbox',0,repeat('b',64),dep);
 if n<>0 then raise exception 'changed payload claim'; end if;
 select count(*) into n from bp_einvoice_private.claim_submission(doc,o,conn,'sandbox',0,h,dep);
 if n<>1 then raise exception 'valid claim failed'; end if;
 select count(*) into n from bp_einvoice_private.claim_submission(doc,o,conn,'sandbox',0,h,dep);
 if n<>0 then raise exception 'double claim'; end if;
 if not bp_einvoice_private.mark_uncertain(doc,o,1) then raise exception 'uncertainty failed'; end if;
 select count(*) into n from bp_einvoice_private.claim_submission(doc,o,conn,'sandbox',2,h,dep);
 if n<>0 then raise exception 'uncertain claim replay'; end if;
 insert into bp_einvoice_private.oauth_states(state_hash,owner_id,environment,verifier_ref,expires_at)
 values(h,o,'sandbox',verifier,now()+interval '5 minutes');
 select count(*) into n from bp_einvoice_private.consume_oauth_state(h,other_owner,'sandbox');
 if n<>0 then raise exception 'cross-owner state consumption'; end if;
 select count(*) into n from bp_einvoice_private.consume_oauth_state(h,o,'sandbox');
 if n<>1 then raise exception 'state consumption failed'; end if;
 select count(*) into n from bp_einvoice_private.consume_oauth_state(h,o,'sandbox');
 if n<>0 then raise exception 'state replay'; end if;
 if has_schema_privilege('authenticated','bp_einvoice_private','USAGE') or has_schema_privilege('anon','bp_einvoice_private','USAGE') then raise exception 'schema exposed'; end if;
 if has_function_privilege('authenticated','bp_einvoice_private.claim_submission(uuid,uuid,uuid,text,bigint,text,uuid)','EXECUTE') then raise exception 'claim exposed'; end if;
end $$;
rollback;
