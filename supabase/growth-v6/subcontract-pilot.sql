create table public.bp_subcontract_checks(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 contractor text not null check(length(btrim(contractor)) between 1 and 120 and contractor!~'[<>[:cntrl:]]'),
 doc_type text not null check(doc_type in ('vigilance','registration','insurance','qualification','contract','other')),
 responsible text not null check(responsible in ('dirigeant','administration','conducteur','comptable')),
 due_date date not null check(due_date between date '2000-01-01' and date '2100-12-31'),
 reviewed boolean not null default false,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(user_id,contractor,doc_type)
);
alter table public.bp_subcontract_checks enable row level security;
revoke all on public.bp_subcontract_checks from public,anon,authenticated;
grant select,insert,update,delete on public.bp_subcontract_checks to authenticated;
create policy bp_subcontract_read on public.bp_subcontract_checks for select to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())));
create policy bp_subcontract_insert on public.bp_subcontract_checks for insert to authenticated with check(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));
create policy bp_subcontract_update on public.bp_subcontract_checks for update to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true)) with check(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));
create policy bp_subcontract_delete on public.bp_subcontract_checks for delete to authenticated using(user_id=(select auth.uid()) and public.is_owner((select auth.uid())) and bp_private.shared_access(user_id,true,true));