-- Development proposal: explicit identity linkage for BatiPilot invoices.
-- Not applied. Never backfill based on client display names.
begin;
alter table public.clients add constraint bp_clients_id_owner_unique unique(id,user_id);
alter table public.factures_client add column client_id uuid;
alter table public.factures_client add constraint bp_invoice_client_owner_fk
 foreign key(client_id,user_id) references public.clients(id,user_id) on delete restrict;
create index bp_invoice_client_owner_idx on public.factures_client(user_id,client_id);
-- New rows may stay unlinked until the user explicitly selects the client.
-- Existing invoice rows stay unchanged; never infer identity by matching names.
-- Before enabling e-invoicing, introduce trusted finalization, immutable snapshots,
-- per-line tax metadata, and a deletion/retention policy. The legacy CRUD workflow
-- must not be used to edit or delete a legally issued invoice.
commit;
