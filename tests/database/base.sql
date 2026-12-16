-- Minimal disposable baseline. No network, production dump or Supabase credentials.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('test.identity',true),'')::uuid
$$;
grant usage on schema auth,storage to authenticated;
create table settings(user_id uuid primary key, plan text, subscription_status text, trial_ends_at date,
  stripe_customer_id text, stripe_subscription_id text);
create table team_members(id uuid primary key default gen_random_uuid(),owner_id uuid,member_user_id uuid,
  status text,role text,member_email text);
create table storage.buckets(id text primary key, public boolean,file_size_limit bigint,allowed_mime_types text[]);
insert into storage.buckets values ('photos',true);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to authenticated;
create policy "Photos read" on storage.objects for select using(false);
create policy "Photos upload" on storage.objects for insert with check(false);
create policy "Photos delete" on storage.objects for delete using(false);
alter table settings enable row level security;
create policy fixture on settings for select to authenticated using (true);
grant select on settings to authenticated;
alter table clients add nom text,add adresse text,add ville text;
alter table chantiers add nom text,add client text,add etat text,add equipe text,add devis numeric,add devis_ht numeric,
 add date_debut date,add date_fin date,add notes text,add metrics jsonb,add cout_mat numeric,add cout_mo numeric,add marge numeric;
alter table devis_docs add numero text,add date text,add chantier_id uuid,add client text,add client_adresse text,
 add client_ville text,add ref_chantier text,add objet text,add statut text,add tva_pct numeric,add total_ht numeric,
 add total_tva numeric,add total_ttc numeric,add lignes jsonb,add validite int,add mentions text,add acompte int,add conditions text;
alter table factures_client add numero text;
alter table stocks add ref text,add libelle text,add unite text,add qte numeric,add prix_achat numeric;
alter table mouvements add date date,add ref text,add libelle text,add type text,add qte numeric,add chantier text;
alter table bl_items add chantier_id uuid references chantiers on delete cascade,add type text,add date date,
  add designation text,add qte numeric(12,3),add unite text,add commentaire text,add statut text,add created_by text;
alter table factures_client add chantier_id uuid;
alter table time_entries add chantier_id uuid references chantiers on delete cascade;
alter table ct_docs add chantier_id uuid references chantiers on delete cascade;
alter table materiaux add chantier_id uuid references chantiers on delete cascade;
alter table notes_chantier add chantier_id uuid;
