-- Tested and applied 2026-12-04. No customer data included.
begin;
CREATE OR REPLACE FUNCTION public.bp_guard_team_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
 if current_user not in ('authenticated','anon') then return new; end if;
 if auth.uid() is null then raise exception 'Session requise' using errcode='42501';end if;
 if tg_op='INSERT' then
   if new.owner_id is distinct from auth.uid() or new.member_user_id is not null or new.status is distinct from 'pending' or new.accepted_at is not null then raise exception 'Invitation invalide' using errcode='42501';end if;
   return new;
 end if;
 if old.owner_id=auth.uid() then
   if new.owner_id is distinct from old.owner_id or new.member_user_id is distinct from old.member_user_id or new.member_email is distinct from old.member_email or new.accepted_at is distinct from old.accepted_at or (new.status is distinct from old.status and new.status is distinct from 'rejected') then raise exception 'Seule une invitation acceptée par son destinataire peut activer un membre' using errcode='42501';end if;
   return new;
 end if;
 if old.member_user_id is distinct from auth.uid() or old.status is distinct from 'active' or new.status is distinct from 'rejected' or (to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') then raise exception 'Seul le départ de son équipe est autorisé' using errcode='42501';end if;
 return new;
end $function$;
drop trigger if exists bp_guard_team_membership on public.team_members;
create trigger bp_guard_team_membership before insert or update on public.team_members for each row execute function public.bp_guard_team_membership();
revoke all on function public.bp_guard_team_membership() from public,anon,authenticated;
drop policy if exists member_update_own_status on public.team_members;
create policy member_update_own_status on public.team_members for update to authenticated using (member_user_id=(select auth.uid()) and status='active') with check (member_user_id=(select auth.uid()) and status='rejected');
drop policy if exists member_see_own_invite on public.team_members;
create policy member_see_own_invite on public.team_members for select to authenticated using (member_user_id=(select auth.uid()) or (status='pending' and lower(member_email)=lower((select auth.jwt()->>'email'))));
commit;
