create table public.bp_growth_events_daily (
 day date not null, page text not null check (page in ('home','diagnostic','partners','chantier','migration','demo','pricing')), event text not null check (event in ('page_view','diagnostic_complete','download','trial_click','partner_contact','estimate_complete','migration_preview')), source text not null check (source in ('direct','instagram','facebook','tiktok','youtube','search','linkedin','partner','other')), total integer not null default 1 check (total between 1 and 10000), primary key(day,page,event,source)
);
alter table public.bp_growth_events_daily enable row level security;
revoke all on public.bp_growth_events_daily from public,anon,authenticated;
grant select,insert,update on public.bp_growth_events_daily to service_role;
create function public.bp_growth_record(p_page text,p_event text,p_source text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_page not in ('home','diagnostic','partners','chantier','migration','demo','pricing') or p_event not in ('page_view','diagnostic_complete','download','trial_click','partner_contact','estimate_complete','migration_preview') or p_source not in ('direct','instagram','facebook','tiktok','youtube','search','linkedin','partner','other') then return false; end if;
 insert into public.bp_growth_events_daily(day,page,event,source,total) values ((now() at time zone 'UTC')::date,p_page,p_event,p_source,1)
 on conflict (day,page,event,source) do update set total=least(public.bp_growth_events_daily.total+1,10000) where public.bp_growth_events_daily.total<10000;
 return found;
end;
$$;
revoke all on function public.bp_growth_record(text,text,text) from public,anon,authenticated;
grant execute on function public.bp_growth_record(text,text,text) to service_role;
create view bati_growth_private.public_event_summary as select day,page,event,source,total from public.bp_growth_events_daily where day>=((now() at time zone 'UTC')::date-90);
revoke all on bati_growth_private.public_event_summary from public,anon,authenticated;
grant select on bati_growth_private.public_event_summary to bati_growth_reader;