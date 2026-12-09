begin;
create or replace function public.bp_pa_may_write(p_owner uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select p_owner is not null and bp_private.workspace_writable(p_owner) and not exists(select 1 from public.team_members where member_user_id=p_owner and status='active');
$$;
revoke all on function public.bp_pa_may_write(uuid) from public,anon,authenticated;
grant execute on function public.bp_pa_may_write(uuid) to service_role;
commit;