-- Technical rollback. Keep the four nullable columns and their values for forward recovery.
begin;
set local lock_timeout='3s';
drop function public.bp_move_stock(uuid,uuid,numeric,numeric,uuid,text,boolean);
drop trigger bp_guard_site_history on public.chantiers;
drop function bp_private.bp_guard_site_history();
commit;
