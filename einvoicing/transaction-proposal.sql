-- Development proposal: execute after schema-proposal.sql in an isolated database.
-- Never run directly in production without integration and concurrency tests.
begin;
alter table bp_einvoice_private.documents
 add column revision bigint not null default 0 check (revision>=0),
 add column validation_ref text,
 add column reconciliation_ref text;
alter table bp_einvoice_private.documents
 add constraint bp_validation_before_submit check
 (transport_state not in ('validated','submitting','submitted','uncertain') or nullif(validation_ref,'') is not null),
 add constraint bp_provider_id_on_submit check
 (transport_state <> 'submitted' or nullif(provider_document_id,'') is not null);
-- Stronger uniqueness across connections of a given owner/environment.
create unique index bp_one_outgoing_per_owner on bp_einvoice_private.documents(owner_id,environment,source_invoice_id) where direction='out';
-- Credentials and existing documents are not mutable by end users.
-- The trusted backend must pass owner derived from an authenticated session.
-- This function provides a compare-and-swap claim, not an actual send.
create function bp_einvoice_private.claim_submission(
 p_document uuid,p_owner uuid,p_connection uuid,p_environment text,
 p_revision bigint,p_hash text,p_deposit uuid
) returns table(document_id uuid,new_revision bigint,deposit_ref uuid)
language sql security invoker
set search_path = ''
as $$
 update bp_einvoice_private.documents d
 set transport_state='submitting', revision=d.revision+1, updated_at=now()
 from bp_einvoice_private.connections c
 where d.id=p_document and d.owner_id=p_owner and d.connection_id=p_connection
 and d.environment=p_environment and d.revision=p_revision
 and d.payload_sha256=p_hash and d.deposit_ref=p_deposit
 and d.direction='out' and d.transport_state='validated' and nullif(d.validation_ref,'') is not null
 and c.id=d.connection_id and c.owner_id=d.owner_id and c.environment=d.environment and c.status='active'
 returning d.id,d.revision,d.deposit_ref
$$;
revoke all on function bp_einvoice_private.claim_submission(uuid,uuid,uuid,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function bp_einvoice_private.claim_submission(uuid,uuid,uuid,text,bigint,text,uuid) to service_role;
-- Mark a lost or uncertain submission. Reconciliation must precede any further send.
create function bp_einvoice_private.mark_uncertain(p_document uuid,p_owner uuid,p_revision bigint)
returns boolean language sql security invoker set search_path=''
as $$
 with changed as (
 update bp_einvoice_private.documents d set transport_state='uncertain',revision=d.revision+1,updated_at=now()
 where d.id=p_document and d.owner_id=p_owner and d.direction='out'
 and d.transport_state='submitting' and d.revision=p_revision returning 1
 ) select exists(select 1 from changed)
$$;
revoke all on function bp_einvoice_private.mark_uncertain(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function bp_einvoice_private.mark_uncertain(uuid,uuid,bigint) to service_role;
-- One-time OAuth state consumption. Token exchange is separate; never reuse state.
create function bp_einvoice_private.consume_oauth_state(p_hash text,p_owner uuid,p_environment text)
returns table(verifier_ref uuid)
language sql security invoker set search_path=''
as $$
 update bp_einvoice_private.oauth_states s set consumed_at=now()
 where s.state_hash=p_hash and s.owner_id=p_owner and s.environment=p_environment
 and s.consumed_at is null and s.expires_at>now() returning s.verifier_ref
$$;
revoke all on function bp_einvoice_private.consume_oauth_state(text,uuid,text) from public,anon,authenticated;
grant execute on function bp_einvoice_private.consume_oauth_state(text,uuid,text) to service_role;
commit;
