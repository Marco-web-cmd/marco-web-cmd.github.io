create table public.bp_einvoice_sandbox_deposits (
 fixture_id text primary key check (fixture_id = 'BP-SANDBOX-2026-001'),
 payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
 state text not null check (state in ('submitting','submitted','uncertain')),
 provider_document_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (state <> 'submitted' or nullif(provider_document_id,'') is not null)
);
alter table public.bp_einvoice_sandbox_deposits enable row level security;
revoke all on table public.bp_einvoice_sandbox_deposits from public, anon, authenticated, service_role;
grant select,insert,update on table public.bp_einvoice_sandbox_deposits to service_role;
comment on table public.bp_einvoice_sandbox_deposits is 'Single fictional BatiPilot test deposit only. Never store real client information here.';
