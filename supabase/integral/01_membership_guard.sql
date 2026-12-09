-- Phase 1: retain current paid plans, add strict server-side membership control.
-- No price change and no user deletion. Integral entitlement remains disabled until billing cutover.
begin;
create schema if not exists bp_private;
revoke all on schema bp_private from public, anon, authenticated;
grant usage on schema bp_private to authenticated;
create or replace function bp_private.seat_limit(p_owner uuid)
returns integer language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select case when s.subscription_status='active' and s.plan='team' then 5
 when s.subscription_status='active' and s.plan='integral' then 5 else 1 end
 from public.settings s where s.user_id=p_owner),1);
$$;
revoke all on function bp_private.seat_limit(uuid) from public,anon,authenticated;
-- A serialized owner-scoped check also counts outstanding invitations.
create or replace function bp_private.guard_seats()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare lim integer; n integer;
begin
 if new.status not in ('active','pending') then return new; end if;
 if tg_op='UPDATE' and old.status in ('active','pending') and new.owner_id=old.owner_id and new.status=old.status then return new; end if;
 if new.owner_id is null or new.member_user_id=new.owner_id then raise exception 'Membre invalide' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 9381));
 lim:=bp_private.seat_limit(new.owner_id);
 select count(*) into n from public.team_members m where m.owner_id=new.owner_id and m.status in ('active','pending') and m.id is distinct from new.id;
 if lim<=1 or n>=lim-1 then raise exception 'Places collaborateurs indisponibles pour cet abonnement' using errcode='23514'; end if;
 if new.status='active' and new.member_user_id is null then raise exception 'Compte collaborateur requis' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function bp_private.guard_seats() from public,anon,authenticated;
drop trigger if exists bp_enforce_seats on public.team_members;
create trigger bp_enforce_seats before insert or update on public.team_members for each row execute function bp_private.guard_seats();
create unique index if not exists bp_team_one_active_company on public.team_members(member_user_id) where status='active' and member_user_id is not null;
create unique index if not exists bp_team_email_normalized on public.team_members(owner_id,lower(member_email)) where status in ('pending','active');
-- The obsolete direct assignment path is empty and is closed for client writes.
create policy bp_no_legacy_insert on public.company_users as restrictive for insert to authenticated with check(false);
create policy bp_no_legacy_update on public.company_users as restrictive for update to authenticated using(false) with check(false);
-- Determine membership from the authenticated identity, never from client claims.
create or replace function bp_private.shared_access(p_owner uuid,p_write boolean,p_sensitive boolean)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select auth.uid() is not null and (p_owner=auth.uid() or (
 bp_private.seat_limit(p_owner)>1 and exists(
 select 1 from public.team_members m where m.owner_id=p_owner and m.member_user_id=auth.uid()
 and m.status='active' and (not p_sensitive or m.role='admin')
 and (not p_write or m.role in ('admin','member')))));
$$;
revoke all on function bp_private.shared_access(uuid,boolean,boolean) from public,anon;
grant execute on function bp_private.shared_access(uuid,boolean,boolean) to authenticated;
do $$
declare t text; sensitive boolean;
begin
 foreach t in array array['chantiers','clients','devis_docs','factures','factures_client','stocks','materiaux','mouvements','bl_items','ct_docs','conducteur_pins','notes_chantier','employees','time_entries','activity_log'] loop
 sensitive:=t in ('employees','factures','factures_client','devis_docs','activity_log');
 execute format('create policy bp_scope_read on public.%I as restrictive for select to authenticated using (bp_private.shared_access(user_id,false,%L))',t,sensitive);
 execute format('create policy bp_scope_insert on public.%I as restrictive for insert to authenticated with check (bp_private.shared_access(user_id,true,%L))',t,sensitive);
 execute format('create policy bp_scope_update on public.%I as restrictive for update to authenticated using (bp_private.shared_access(user_id,true,%L)) with check (bp_private.shared_access(user_id,true,%L))',t,sensitive,sensitive);
 execute format('create policy bp_scope_delete on public.%I as restrictive for delete to authenticated using (bp_private.shared_access(user_id,true,%L))',t,sensitive);
 end loop;
end $$;
-- Do not allow owners to erase their settings and restart an expired trial.
create policy bp_no_trial_reset on public.settings as restrictive for delete to authenticated using(false);
-- Owner settings remain visible to active eligible members only.
create policy bp_settings_scope on public.settings as restrictive for select to authenticated using(bp_private.shared_access(user_id,false,false));
commit;
