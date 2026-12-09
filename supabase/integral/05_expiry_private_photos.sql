begin;
-- Keep expired customers' data readable/exportable, but prohibit business writes.
create or replace function bp_private.workspace_writable(p_owner uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce((select (subscription_status='active' and plan in ('solo','pro','team','integral'))
 or (subscription_status='trial' and trial_ends_at>=current_date) from public.settings where user_id=p_owner),false)
$$;
revoke all on function bp_private.workspace_writable(uuid) from public,anon;
grant execute on function bp_private.workspace_writable(uuid) to authenticated;
create or replace function bp_private.shared_access(p_owner uuid,p_write boolean,p_sensitive boolean)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select auth.uid() is not null and
 (not p_write or bp_private.workspace_writable(p_owner)) and
 (p_owner=auth.uid() or (
 bp_private.seat_limit(p_owner)>1 and exists(
 select 1 from public.team_members m where m.owner_id=p_owner and m.member_user_id=auth.uid()
 and m.status='active' and (not p_sensitive or m.role='admin')
 and (not p_write or m.role in ('admin','member')))));
$$;
-- Owner-only CRM tables also respect subscription expiry.
do $$
declare t text;
begin
 foreach t in array array['bp_v2_prospects','bp_v2_alert_settings','bp_v2_alert_runs'] loop
 execute format('create policy bp_paid_insert on public.%I as restrictive for insert to authenticated with check (bp_private.workspace_writable(user_id))',t);
 execute format('create policy bp_paid_update on public.%I as restrictive for update to authenticated using (bp_private.workspace_writable(user_id)) with check (bp_private.workspace_writable(user_id))',t);
 execute format('create policy bp_paid_delete on public.%I as restrictive for delete to authenticated using (bp_private.workspace_writable(user_id))',t);
 end loop;
end $$;
-- Storage: previously public and empty. Old clients retain their data-URL
-- fallback because legacy (owner/file.jpg) uploads are no longer permitted.
-- The new client uses v2/owner/file.jpg and short-lived signed URLs.
create or replace function bp_private.photo_access(p_name text,p_write boolean)
returns boolean language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare parts text[];
begin
 if auth.uid() is null or p_name is null then return false;end if;
 parts:=string_to_array(p_name,'/');
 if cardinality(parts)<>3 or parts[1]<>'v2' or parts[2]!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or parts[3]!~'^[A-Za-z0-9_-]{1,100}[.]jpg$' then return false;end if;
 return bp_private.shared_access(parts[2]::uuid,p_write,false);
end $$;
revoke all on function bp_private.photo_access(text,boolean) from public,anon;
grant execute on function bp_private.photo_access(text,boolean) to authenticated;
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='photos') then raise exception 'Photo bucket no longer empty; migration needs review';end if;
end $$;
update storage.buckets set public=false,file_size_limit=2097152,allowed_mime_types=array['image/jpeg'] where id='photos';
alter policy "Photos read" on storage.objects to authenticated using (bucket_id='photos' and bp_private.photo_access(name,false));
alter policy "Photos upload" on storage.objects to authenticated with check (bucket_id='photos' and bp_private.photo_access(name,true));
alter policy "Photos delete" on storage.objects to authenticated using (bucket_id='photos' and bp_private.photo_access(name,true));
create policy "Photos update" on storage.objects for update to authenticated using (bucket_id='photos' and bp_private.photo_access(name,true)) with check (bucket_id='photos' and bp_private.photo_access(name,true));
commit;