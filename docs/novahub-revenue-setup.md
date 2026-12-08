# Revenue Engine — installation contrôlée (pas une migration appliquée)
Le connecteur NovaHub ne doit pas recevoir un accès administrateur ou service_role. Il lit trois vues non exposées de BatiPilot. Les comptes d'essai, comptes internes et utilisateurs invités peuvent figurer dans les comptes globaux ; un compte confirmé n'est pas forcément un artisan actif. Les cohortes correspondent uniquement aux inscriptions email qui acceptent la mesure. L'information dans user_metadata est modifiable par l'utilisateur, donc déclarative et jamais utilisée pour autoriser un accès. Google OAuth n'est pas attribué par cette version. Les paiements Stripe ne sont mesurés que sur les abonnements reliés à settings. Une absence de liaison n'implique pas zéro paiement Stripe.

## Provisionnement en environnement de test, puis production après validation
1. Créer un rôle LOGIN dédié bati_growth_reader avec un mot de passe aléatoire conservé dans un gestionnaire de secrets. Ne pas utiliser postgres, service_role ou les clés publiques. Vérifier qu'il n'hérite pas des rôles anon/authenticated et n'a pas BYPASSRLS, SUPERUSER, CREATEROLE, CREATEDB ni accès aux tables. Le rôle ne doit jamais pouvoir écrire. Vérifier la connexion TLS verify-full (CA et hôte de la base ou pooler officiel).
2. En tant qu'administrateur BatiPilot, revoir et exécuter le SQL de préparation suivant (hors migration automatique ; créer une migration via la CLI si souhaité). Ne pas exposer ce schéma via PostgREST.

~~~sql
begin;
create schema if not exists bati_growth_private;
revoke all on schema bati_growth_private from public, anon, authenticated;
create or replace view bati_growth_private.account_summary
with (security_barrier=true) as
select
 (select count(*) from auth.users where not coalesce(is_anonymous,false)) as registered_accounts,
 (select count(*) from auth.users where not coalesce(is_anonymous,false) and email_confirmed_at is not null) as confirmed_accounts,
 (select count(*) from auth.users where not coalesce(is_anonymous,false) and created_at >= now()-interval '30 days') as registered_30d,
 (select count(*) from auth.users where not coalesce(is_anonymous,false) and created_at >= now()-interval '30 days' and email_confirmed_at is not null) as confirmed_30d,
 (select count(distinct user_id) from public.settings where trial_ends_at >= current_date and subscription_status='trial') as trial_labelled,
 (select count(distinct stripe_subscription_id) from public.settings where stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$') as linked_subscriptions;
create or replace view bati_growth_private.campaign_summary
with (security_barrier=true) as
select raw_user_meta_data->>'bp_campaign_source' as source,
 raw_user_meta_data->>'bp_campaign_episode' as episode,
 count(*) as registered,
 count(*) filter (where email_confirmed_at is not null) as confirmed
from auth.users
where not coalesce(is_anonymous,false)
 and raw_user_meta_data->'bp_campaign_optin'='true'::jsonb
 and raw_user_meta_data->>'bp_campaign_source' in ('instagram','tiktok','youtube','facebook')
 and raw_user_meta_data->>'bp_campaign_episode' ~ '^episode_[1-9][0-9]{0,9}$'
group by 1,2;
create or replace view bati_growth_private.linked_subscriptions
with (security_barrier=true) as
select distinct stripe_subscription_id as subscription_id
from public.settings where stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$';
revoke all on all tables in schema bati_growth_private from public, anon, authenticated;
grant usage on schema bati_growth_private to bati_growth_reader;
grant select on bati_growth_private.account_summary,bati_growth_private.campaign_summary,bati_growth_private.linked_subscriptions to bati_growth_reader;
commit;
~~~

These private views intentionally expose only a bounded projection through their owner; the reader has no grants on underlying auth or settings tables. Confirm access isolation explicitly: set role bati_growth_reader; select * from bati_growth_private.account_summary; select * from auth.users; -- latter must fail. Check privileges with has_table_privilege and advisors; verify anon/authenticated cannot select the views. Check counts against admin aggregate SQL. Do not apply if reader inherits other privileges or if private schema is exposed.

3. Configure the dedicated connection in NovaHub's private .env. Set NOVA_BATI_DB_HOST, NOVA_BATI_DB_PORT, NOVA_BATI_DB_NAME, NOVA_BATI_DB_USER, NOVA_BATI_DB_PASSWORD. Set NOVA_BATI_STRIPE_READ_KEY to a live restricted Stripe key with read access to invoices, never an unrestricted secret or write-enabled key. Validate coverage and scopes before activating NOVA_BATI_REVENUE_AUTO=1. NovaHub only persists aggregate counts, not subscription IDs or raw invoice data.
4. App signup patch is committed on this branch; test signup with and without optional consent, confirmation, campaign metadata removal on request, and links via calculator/demo. Do not count test accounts as commercial success. Confirm privacy notice and deletion process before making the form public.
5. The first release intentionally does not auto-send emails, charge clients, modify subscription plans, or change authorization. No automatic attribution of Stripe invoices to campaigns. A successful invoice can use credit and may later be refunded; the displayed gross amount paid is not bank receipts, net revenue or accounting profit.

2026-12-08: the three private views and NOLOGIN NOINHERIT bati_growth_reader role were provisioned on the BatiPilot production database. Verified: reader may select account_summary, no direct auth/users or settings SELECT, zero other relation grants in public/auth/storage; anon and authenticated cannot select account_summary. Do not rerun creation SQL. Configure a dedicated password privately only after reviewing all role privileges and connection settings. Do not share secrets in chat.
