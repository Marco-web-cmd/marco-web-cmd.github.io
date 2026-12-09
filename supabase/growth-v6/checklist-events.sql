alter table public.bp_growth_events_daily drop constraint bp_growth_events_daily_page_check,drop constraint bp_growth_events_daily_event_check;
alter table public.bp_growth_events_daily add constraint bp_growth_events_daily_page_check check(page in ('home','diagnostic','partners','chantier','migration','demo','pricing','checklist')),add constraint bp_growth_events_daily_event_check check(event in ('page_view','diagnostic_complete','download','trial_click','partner_contact','estimate_complete','migration_preview','checklist_export','diagnostic_click'));
create or replace function public.bp_growth_record(p_page text,p_event text,p_source text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_page not in ('home','diagnostic','partners','chantier','migration','demo','pricing','checklist') or p_event not in ('page_view','diagnostic_complete','download','trial_click','partner_contact','estimate_complete','migration_preview','checklist_export','diagnostic_click') or p_source not in ('direct','instagram','facebook','tiktok','youtube','search','linkedin','partner','other') then return false; end if;
 insert into public.bp_growth_events_daily(day,page,event,source,total) values ((now() at time zone 'UTC')::date,p_page,p_event,p_source,1)
 on conflict (day,page,event,source) do update set total=least(public.bp_growth_events_daily.total+1,10000) where public.bp_growth_events_daily.total<10000;
 return found;
end;
$$;
