begin;
set local lock_timeout='3s';
drop index public.bp_invoice_number_per_owner;
commit;
