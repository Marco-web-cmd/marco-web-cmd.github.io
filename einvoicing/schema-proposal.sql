-- PROPOSITION NON APPLIQUEE. Tester dans un projet de développement avant migration.
-- Pas de changement des tables métier ni du parcours de suppression des comptes.
begin;
create schema bp_einvoice_private;
revoke all on schema bp_einvoice_private from public, anon, authenticated;
grant usage on schema bp_einvoice_private to service_role;

-- Credentials are references to encrypted secrets, not raw OAuth tokens.
-- A trusted backend must manage encryption/rotation and bind the provider identity.
create table bp_einvoice_private.connections (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 provider text not null check (provider in ('superpdp')),
 environment text not null check (environment in ('sandbox','production')),
 siren text not null check (siren ~ '^[0-9]{9}$'),
 provider_company_id text not null check (length(provider_company_id)>0),
 credential_ref uuid not null,
 status text not null default 'pending' check (status in ('pending','active','revoked','expired')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id, provider, environment, provider_company_id),
 unique(id, owner_id, environment)
);
create table bp_einvoice_private.oauth_states (
 state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
 owner_id uuid not null,
 environment text not null check (environment in ('sandbox','production')),
 verifier_ref uuid not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 created_at timestamptz not null default now(),
 check (expires_at > created_at)
);
create table bp_einvoice_private.documents (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 environment text not null check (environment in ('sandbox','production')),
 connection_id uuid not null,
 direction text not null check (direction in ('in','out')),
 source_invoice_id uuid,
 provider_document_id text,
 deposit_ref uuid not null default gen_random_uuid(),
 document_number text not null check (length(document_number)>0),
 payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
 -- Storage reference only: encrypted/private storage and integrity verification required.
 payload_ref text not null check (length(payload_ref)>0),
 transport_state text not null default 'prepared' check (transport_state in ('prepared','validated','submitting','submitted','uncertain','rejected','received')),
 regulatory_status text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(connection_id,owner_id,environment) references bp_einvoice_private.connections(id,owner_id,environment),
 unique(id,owner_id),
 unique(deposit_ref),
 unique(connection_id,direction,provider_document_id),
 check ((direction='out' and source_invoice_id is not null) or (direction='in' and source_invoice_id is null))
);
create unique index bp_einvoice_one_outgoing on bp_einvoice_private.documents(connection_id,source_invoice_id) where direction='out';
create table bp_einvoice_private.events (
 id bigint generated always as identity primary key,
 document_id uuid not null,
 owner_id uuid not null,
 provider_event_id text not null,
 event_type text not null,
 occurred_at timestamptz not null,
 recorded_at timestamptz not null default now(),
 foreign key(document_id,owner_id) references bp_einvoice_private.documents(id,owner_id),
 unique(document_id,provider_event_id)
);
-- Defense in depth: no user policy in this private schema. Access via trusted backend only.
alter table bp_einvoice_private.connections enable row level security;
alter table bp_einvoice_private.oauth_states enable row level security;
alter table bp_einvoice_private.documents enable row level security;
alter table bp_einvoice_private.events enable row level security;
revoke all on all tables in schema bp_einvoice_private from public, anon, authenticated;
revoke all on all sequences in schema bp_einvoice_private from public, anon, authenticated;
grant select,insert,update on bp_einvoice_private.connections,bp_einvoice_private.oauth_states,bp_einvoice_private.documents to service_role;
grant select,insert on bp_einvoice_private.events to service_role;
grant usage,select on all sequences in schema bp_einvoice_private to service_role;
-- Do not expose this schema via PostgREST.
-- Release gates: implement trusted storage and token lifecycle, transactional state machine,
-- invoice finalization & retention/deletion policy; enforce invariants in backend and tests.
commit;
