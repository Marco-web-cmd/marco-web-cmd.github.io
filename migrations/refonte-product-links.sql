-- Additive owner-scoped customer links; no guessed historical backfill.
alter table public.clients add constraint bp_clients_id_owner_unique unique(id,user_id);
alter table public.chantiers add column client_id uuid;
alter table public.devis_docs add column client_id uuid;
alter table public.factures_client add column client_id uuid;
alter table public.chantiers add constraint bp_chantiers_client_owner_fk foreign key(client_id,user_id) references public.clients(id,user_id) deferrable initially deferred;
alter table public.devis_docs add constraint bp_devis_client_owner_fk foreign key(client_id,user_id) references public.clients(id,user_id) deferrable initially deferred;
alter table public.factures_client add constraint bp_invoice_client_owner_fk foreign key(client_id,user_id) references public.clients(id,user_id) deferrable initially deferred;
create index bp_chantiers_client_owner_idx on public.chantiers(user_id,client_id);
create index bp_devis_client_owner_idx on public.devis_docs(user_id,client_id);
create index bp_invoice_client_owner_idx on public.factures_client(user_id,client_id);
alter table public.settings add column einvoice_preferences jsonb not null default '{}'::jsonb check(jsonb_typeof(einvoice_preferences)='object');
comment on column public.settings.einvoice_preferences is 'Non-secret electronic invoice preferences; OAuth credentials remain in Vault.';
