-- Unify old and new team resolver; expired subscriptions no longer grant membership.
begin;
create or replace function public.get_team_owner_id(p_user_id uuid)
returns uuid language sql stable security definer set search_path=pg_catalog,public as $$
 select case when auth.uid() is not null and auth.uid()=p_user_id then
 coalesce((select m.owner_id from public.team_members m where m.member_user_id=p_user_id and m.status='active' and bp_private.seat_limit(m.owner_id)>1),p_user_id)
 else p_user_id end
$$;
create or replace function public.get_company_owner(uid uuid)
returns uuid language sql stable security definer set search_path=pg_catalog,public as $$select public.get_team_owner_id(uid)$$;
create or replace function public.get_user_role(uid uuid)
returns text language sql stable security definer set search_path=pg_catalog,public as $$
 select case when auth.uid() is not null and auth.uid()=uid then
 coalesce((select m.role from public.team_members m where m.member_user_id=uid and m.status='active' and bp_private.seat_limit(m.owner_id)>1),'owner')
 else 'owner' end
$$;
create or replace function public.get_my_team_info()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare uid uuid:=auth.uid(); own uuid; r text; members jsonb; company text;
begin
 if uid is null then raise exception 'Session requise' using errcode='42501';end if;
 own:=public.get_team_owner_id(uid);r:=public.get_user_role(uid);
 select s.company into company from public.settings s where user_id=own;
 select jsonb_agg(jsonb_build_object('id',id,'email',member_email,'role',role,'status',status,'invited_at',invited_at,'accepted_at',accepted_at))
 into members from public.team_members where owner_id=own and (uid=own or member_user_id=uid);
 return jsonb_build_object('is_member',uid<>own,'owner_id',own,'owner_company',company,'role',r,'members',coalesce(members,'[]'::jsonb),
 'member_count',(select count(*) from public.team_members where owner_id=own and status='active'));
end $$;
create or replace function public.accept_team_invitation(p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare uid uuid:=auth.uid(); verified_email text; n integer;
begin
 if uid is null or uid=p_owner_id then return jsonb_build_object('success',false,'error','Invitation invalide');end if;
 select email into verified_email from auth.users where id=uid and email_confirmed_at is not null;
 if verified_email is null or bp_private.seat_limit(p_owner_id)<=1 then return jsonb_build_object('success',false,'error','Invitation ou abonnement indisponible');end if;
 if exists(select 1 from public.settings where user_id=uid and subscription_status='active' and plan in ('solo','pro','team','integral'))
 or exists(select 1 from public.team_members where member_user_id=uid and status='active') then return jsonb_build_object('success',false,'error','Ce compte possède déjà un espace actif');end if;
 update public.team_members set member_user_id=uid,status='active',accepted_at=now() where owner_id=p_owner_id and lower(member_email)=lower(verified_email) and status='pending';
 get diagnostics n=row_count;
 return jsonb_build_object('success',n=1,'error',case when n=1 then null else 'Invitation introuvable' end);
exception when unique_violation or check_violation then return jsonb_build_object('success',false,'error','Places indisponibles ou compte déjà rattaché');
end $$;
revoke all on function public.get_my_team_info(),public.accept_team_invitation(uuid) from public,anon;
grant execute on function public.get_my_team_info(),public.accept_team_invitation(uuid) to authenticated;
commit;
