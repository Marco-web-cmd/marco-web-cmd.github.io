-- Candidate only. Duplicate numbers or lock contention must abort without rewriting rows.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create unique index bp_invoice_number_per_owner
  on public.factures_client (user_id, btrim(numero))
  where nullif(btrim(numero),'') is not null;
commit;
