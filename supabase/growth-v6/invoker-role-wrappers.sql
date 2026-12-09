alter function public.effective_user_id() security invoker;
alter function public.get_company_owner(uuid) security invoker;
alter function public.is_owner(uuid) security invoker;
create or replace function public.get_user_role(uid uuid) returns text language sql stable security definer set search_path='pg_catalog','public' as $$
 select case when auth.uid() is not null and auth.uid()=uid then
 coalesce((select m.role from public.team_members m where m.member_user_id=uid and m.status='active' and bp_private.seat_limit(m.owner_id)>1),'owner')
 else null end
$$;
revoke all on function public.get_user_role(uuid) from public,anon;
grant execute on function public.get_user_role(uuid) to authenticated;