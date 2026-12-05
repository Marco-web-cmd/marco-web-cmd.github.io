begin;
create table public.bp_v2_alert_settings (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
 active boolean not null default false,
 quote_days integer not null default 7 check(quote_days between 1 and 90),
 budget_pct integer not null default 80 check(budget_pct between 10 and 200),
 quotes boolean not null default true,
 invoices boolean not null default true,
 stock boolean not null default true,
 budget boolean not null default true,
 completed boolean not null default true,
 appointments boolean not null default true,
 updated_at timestamptz not null default now()
);
create table public.bp_v2_alert_runs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 run_date date not null default current_date,
 counts jsonb not null check(jsonb_typeof(counts)='object' and octet_length(counts::text)<=2000),
 created_at timestamptz not null default now(),
 unique(user_id,run_date)
);
alter table public.bp_v2_alert_settings enable row level security;
alter table public.bp_v2_alert_runs enable row level security;
revoke all on public.bp_v2_alert_settings,public.bp_v2_alert_runs from public,anon,authenticated;
grant select,insert,update,delete on public.bp_v2_alert_settings to authenticated;
grant select,insert,delete on public.bp_v2_alert_runs to authenticated;
create policy bp_v2_alert_settings_owner on public.bp_v2_alert_settings for all to authenticated
using (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()))
with check (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()));
create policy bp_v2_alert_runs_owner on public.bp_v2_alert_runs for all to authenticated
using (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()))
with check (user_id=(select auth.uid()) and (select public.effective_user_id())=(select auth.uid()) and (select public.get_company_owner(auth.uid()))=(select auth.uid()));
alter table public.bp_v2_prospects add constraint bp_v2_prospects_converted_client_fk foreign key(converted_client_id) references public.clients(id) on delete set null;
commit;