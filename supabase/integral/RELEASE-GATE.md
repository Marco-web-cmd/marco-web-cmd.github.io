# BatiPilot Intégral — release candidate, 9 décembre 2026

## Décision tarifaire
29,90 € HT/mois, 5 utilisateurs par entreprise, toutes les fonctions métier, essai 30 jours sans carte. Enveloppe IA partagée, sans dépassement facturé automatiquement. L'accès à la plateforme agréée reste soumis à la souscription/validation et aux frais tiers éventuels. Anciennes offres conservées sur main jusqu'à la recette de bout en bout.

## Déployé sur Supabase (production)
- 01_membership_guard.sql : contrôle des places, restrictions de lecture/écriture et blocage de l'ancien chemin d'affectation.
- 02_ai_metering.sql : réservations atomiques par société, contrôle statut/essai, quota conservateur de 6 EUR/mois pour Intégral (0,75 EUR pour l'essai).
- 03_billing_events.sql : reconciliation idempotente et protection contre les événements obsolètes.
- 04_team_resolver.sql : résolution canonique de l'entreprise, rôle réel, acceptation avec email vérifié.
- Fonctions nouvelles chat-proxy-v2, billing-integral, billing-integral-webhook : déployées séparément des anciennes routes, sans bascule frontend.

## Vérifié le 09/12/2026
- Tests SQL avec transactions annulées : plafonds de membres, rôle, expiration, invitation et résolution d'entreprise ; quota et droits d'exécution ; activation/répétition/annulation/événement obsolète Stripe simulés.
- 60 tests unitaires existants de facturation électronique réussis dans un harnais JS isolé ; UBL fictive générée, API validation_reports HTTP 200, is_valid=true, aucune facture transmise.
- 7 tests de normalisation IA (texte, historique, image, PDF, limite, rôle invalide, URL externe rejetée).
- Analyse syntaxique des scripts intégrés à index.html et app.html réussie. Aucun ancien montant 39/69/99 annoncé dans app.html.
- Requête anonyme chat-proxy-v2 HTTP 401, preflight 204 ; billing-integral 401 ; webhook sans signature 400.
- Stripe live : trois prix historiques, aucun abonnement non résilié retourné, aucun endpoint webhook retourné.
- NovaHub : moniteur serveur toutes les 15 minutes, neuf contrôles publics réussis ; revue qualité hebdomadaire, gel des publications et de la prospection intensive.

## Non validé — ne pas fusionner / activer avant recette
- Configurer une clé BatiPilot dédiée BP_OPENAI_API_KEY dans les secrets Supabase, jamais dans le navigateur ou dans Git. Tester les quatre assistants, plans, CCTP, devis, justificatifs et erreurs/quota sur compte de recette. Ne pas désactiver l'ancien proxy tant que le nouveau n'est pas prouvé.
- Configurer Stripe sandbox/test dans un environnement de recette isolé. Les variables BP_STRIPE_SECRET_KEY, BP_STRIPE_MODE, BP_STRIPE_INTEGRAL_PRICE_ID, BP_STRIPE_WEBHOOK_SECRET et BP_BILLING_ENABLED doivent correspondre à cet environnement. Ne jamais utiliser un mode test contre des comptes clients réels. Vérifier statut TVA avant création du prix réel, vérifier le portail client et le webhook signé, puis tester inscription, paiement, annulation et refus de paiement. Ne pas supprimer les produits/prix historiques avant la bascule contrôlée.
- Vérifier les droits de chaque rôle avec plusieurs comptes de recette, y compris settings/justificatifs, ressources de stockage, CRM et fonctions historiques. Les protections ajoutées ne constituent pas une recette exhaustive. Tester les permissions de lecture/écriture après expiration sur chaque module; renforcer les règles de droits d'écriture du titulaire après expiration si nécessaire.
- SUPER PDP : connecter un compte de recette autorisé, tester dépôt fictif dans le bac à sable, statut, réception, e-reporting et cas spécifiques (acomptes/situations/avoirs/autoliquidation, franchise TVA, selon périmètre réellement supporté). Aucune connexion de production enregistrée au moment de l'audit. Ne jamais envoyer de facture fictive sur le flux fiscal réel.
- Recette navigateur Android et desktop, inscription/confirmation/connexion, acceptation des invitations, restauration après actualisation, vérification CGV et tarifs. Pas de prospection intensive avant les feux verts.
- Avant publication : revue de sécurité, sauvegarde, plan de retour arrière, validation des données et configuration, vérification qu'une seule offre est vendable.

## Reprise du 09/12/2026 — contrôle du matin
- Migration 05_expiry_private_photos.sql testée avec des identités fictives dans une transaction annulée et déployée en production. Tests sous le rôle authenticated : lecture par lecteur, interdiction d'écriture/insert pour lecteur, écriture membre, isolation interentreprises, lecture/export du propriétaire expiré, interdiction d'écriture/CRM après expiration, politique de chemin photo.
- Bucket photos vérifié vide avant migration puis rendu privé ; 9 règles CRM restrictives supplémentaires. Les 4 comptes préexistants sont inchangés par les fixtures. Les anciens clients utilisent le fallback image encodée en base si le stockage rejette le chemin historique.
- Interface de la branche Intégral : références privées stables, URL signées 5 minutes à l'affichage, refus d'URL externes et de schémas non autorisés, 6 tests de validation de chemin/format réussis, syntaxe JavaScript vérifiée. Le parcours upload/affichage depuis deux navigateurs authentifiés reste à recetter.
- NovaHub : 40/40 cycles groupés de supervision réussis. Les deux revues qualité et l'analyse finance sont terminées. Le plan du directeur est réparé (12 lots au lieu de 13), en attente de validation de lancement et de budget. Routage BatiPilot vers OpenAI, exclusion de Qwen pour éviter les timeouts CPU ; 10 tests déterministes et vérification après redémarrage réussis. Autres projets inchangés, plafond général 6,50 EUR conservé.
- Conseiller Supabase : 5 avis (dont 4 avertissements) restent à traiter/revoir ; exposition de schéma GraphQL, fonctions SECURITY DEFINER appelables et protection contre mots de passe compromis. Ne pas interpréter le résultat comme un audit de sécurité exhaustif.
- Toujours bloquant : clé dédiée OpenAI et appels réels ; Stripe sandbox et webhook ; compte SUPER PDP autorisé et flux réels ; recette navigateur et validation complète. Pas de nouvelle offre publiée, aucun prélèvement, aucune prospection.

## Recette IA authentifiée — 09/12/2026 17h
- Clé BP_OPENAI_API_KEY configurée par le titulaire. Quatre appels fictifs authentifiés réussis sur recette-ia.html : devis 300, PDF 48, TVA 120, image 37. Confirmés par quatre HTTP 200 et quatre réservations complétées (202 tokens entrée, 21 sortie, estimation interne 307 micro-EUR).
- Route historique chat-proxy v14 remplacée par le code exact de chat-proxy-v2 validé, JWT obligatoire. Les deux routes refusent POST anonyme (401), OPTIONS 204. Métadonnées modèle corrigées dans main et branche Intégral, syntaxe JS vérifiée. Aucune modification du prix ni de Stripe.
- Reste à tester les écrans métier complets, quota en usage réel, documents complexes, parcours multi-utilisateurs navigateur, Stripe sandbox et PA émission/réception/e-reporting. Pas de prospection intensive.

## Stripe réel — configuration du 09/12/2026
- Le titulaire a demandé de poursuivre directement sur le compte réel sans sandbox. Aucun paiement, abonnement ni facture réelle créé. Le risque de recette financière non effectuée reste explicite.
- Portail client par défaut créé et actif : bpc_1UknUOHHIMLvYWLQ56f4uzsp ; historique factures, modification du moyen de paiement, résiliation à la fin de la période, pas de changement de plan ni de prorata. Accès par session authentifiée, pas de lien de login public.
- Endpoint webhook créé : we_1UknUcHHIMLvYWLQXVi6u0yX ; URL billing-integral-webhook, version événement 2023-10-16 correspondant au code actuel. Sept événements de cycle de vie traités. Secret de signature à configurer dans Supabase sans l'exposer. Avant activation, compléter traitement des paiements asynchrones échoués et alertes de litige/remboursement/fraude, vérification des événements et contrôle de non-régression.
- Stripe Tax pending (head_office manquant), aucune inscription active, aucun abonnement retrouvé. Régime TVA du vendeur à confirmer avant création du produit/prix 29,90 EUR HT. Aucune modification fiscale, aucun ancien prix désactivé. BP_BILLING_ENABLED ne doit pas être activé avant configuration complète.

## Offre Stripe créée — franchise TVA confirmée le 09/12/2026
- Titulaire confirme bénéficier de la franchise en base de TVA. Produit réel prod_VmMqRAqXs5xfMX, prix price_1Uko6oHHIMLvYWLQ7TbdDWNe (2990 EUR cents, mensuel, actif, tax_behavior exclusive), sans collecte de TVA pour les ventes nationales relevant de la franchise. Stripe Tax non activé. Affichage de l’offre ajusté dans la branche, non publiée.
- Mention de facture à configurer dans Stripe : TVA non applicable, art. L. 223 et s. du code des impositions sur les biens et services (CIBS), applicable depuis le 01/09/2026. Vérifier également l’identité légale du vendeur et les autres mentions obligatoires. Ne pas modifier le régime fiscal des entreprises clientes dans BatiPilot.
- Secrets Supabase BP_STRIPE_SECRET_KEY, BP_STRIPE_WEBHOOK_SECRET, BP_STRIPE_INTEGRAL_PRICE_ID, BP_STRIPE_MODE à configurer. BP_BILLING_ENABLED reste à 0 jusqu’à validation de la configuration et traitement des incidents de paiement. Aucun client ni prélèvement créé. Les anciennes offres restent intactes jusqu’à la bascule contrôlée.

## Recette Stripe réelle — 09/12/2026 19h47
- Vérification authentifiée HTTP 200 : clé API réelle fonctionnelle, tarif 29,90 EUR mensuel, portail client et résiliation, présence secret, paiements désactivés.
- Livraison réelle non financière evt_1UkptNHHIMLvYWLQhgbk6cHe (price.updated) confirmée par Stripe delivery_success=true et Supabase HTTP 200 / log signature vérifiée à 18:47:05 UTC. Aucun montant ni abonnement modifié. Abonnement temporaire à price.updated retiré ; 11 événements métier conservés.
- Journal d'incidents privé et protection activation sur facture payée déployés. Aucun client lié, événement de facturation appliqué ni incident en base. Pas de paiement ou cycle de souscription réel testé. Anciennes offres et liens encore présents sur main ; l'offre Intégral reste dans la branche. Avant ouverture : bascule interface, retrait anciens liens, mentions légales des factures, contrôle inscription et droits multi-utilisateurs, activation explicite de BP_BILLING_ENABLED. Pas de prospection intensive.

## Activation réelle de la facturation — 09/12/2026
- V5.1 publiée, anciens liens Stripe désactivés. Titulaire a configuré BP_BILLING_ENABLED=1. Événement Stripe signé product.updated evt_1Ukq99HHIMLvYWLQMj9TOr2v accepté HTTP 200 à 19:03:24 UTC après la barrière d’activation (contrairement à price.updated, exempté). Métadonnée produit non financière, aucun montant modifié. Abonnement temporaire à product.updated retiré. Contrôle de recette Stripe mis à jour pour afficher activation réelle.
- Ouverture de Checkout depuis compte propriétaire avec SIRET et identité légale à tester sans valider de paiement ; cycle de paiement/renouvellement/résiliation et facture réelle non recettés. PA production non connectée. Pas de prospection intensive.


## Durcissement des accès — 09/12/2026, reprise V5.1
- Migrations Supabase `bp_revoke_anonymous_business_table_grants` et `bp_revoke_internal_trigger_execution` appliquées en production après tests annulés. Suppression des droits anon sur activity_log, bl_items, chantiers, clients, company_users, conducteur_pins, ct_docs, devis_docs, employees, factures, factures_client, materiaux, mouvements, notes_chantier, settings, stocks, team_members, time_entries. RLS et lecture authenticated conservées (18/18); lecture/écriture anon : 0/18. Les fonctions de déclenchement fn_cu_immutable_ids() et fn_set_trial_end() restent attachées; EXECUTE authenticated retiré.
- Fixture SQL authentifiée annulée : tentative de création/extension d'abonnement actif refusée par le garde de facturation, plan gratuit et essai de 30 jours préservés (3/3 assertions). Aucun compte de fixture conservé. Conseiller sécurité : avertissement GraphQL anon supprimé; 8 fonctions SECURITY DEFINER authentifiées restent à examiner (contre 10). Les accès GraphQL authentifiés, protections des mots de passe et recette navigateur restent à vérifier.
- SQL exact de reprise : `REVOKE ALL PRIVILEGES ON TABLE public.activity_log, public.bl_items, public.chantiers, public.clients, public.company_users, public.conducteur_pins, public.ct_docs, public.devis_docs, public.employees, public.factures, public.factures_client, public.materiaux, public.mouvements, public.notes_chantier, public.settings, public.stocks, public.team_members, public.time_entries FROM anon;` puis `REVOKE EXECUTE ON FUNCTION public.fn_cu_immutable_ids(), public.fn_set_trial_end() FROM authenticated;`.
- Aucun changement de prix, de paiement, de données métier ou d'interface.

## Retrait du webhook Stripe historique — 09/12/2026
- Vérification Stripe live : zéro abonnement (tous statuts), zéro session Checkout ouverte, un seul endpoint actif, billing-integral-webhook, avec 11 événements. Vérification Supabase agrégée : quatre comptes existants, zéro liaison client ou abonnement Stripe.
- Ancienne fonction stripe-webhook v19 remplacée par une réponse HTTP 410 sans accès DB ni Stripe ; code versionné dans supabase/integral/stripe-webhook-retired.ts. Le webhook Intégral n'a pas été modifié. Contrôles HTTP depuis le serveur : ancien webhook 410, webhook Intégral sans signature 400, billing-integral anonyme 401, app.html 200.
- Aucun paiement, abonnement ou client créé. Recette authentifiée de Checkout et cycle financier complet restent non validés. Connexion PA de production non validée.

## V5.1.2 — passage à la préparation commerciale (09/12/2026)
- Checkout Stripe corrigé : les champs de facture SIRET client et franchise TVA sont appliqués à invoice_settings du client Stripe vérifié avant création de la session ; paramètres Checkout pris en charge par l'API, version Stripe 2023-10-16 conservée. Fonction billing-integral v11 en production, source versionnée dans billing-integral-checkout-v3.ts. Vérification HTTP : 401 anonyme, 204 preflight, webhook 400 sans signature. Aucun paiement initié et aucun cycle réel validé.
- Connecteur SUPER PDP v10 : nouvelle action verify en lecture seule, distinction entre identité et environnement de production confirmé. Interface avec bouton Vérifier la connexion et erreurs contextualisées ; aucune émission ou déclaration fictive. Vérification 401 anonyme et 204 preflight ; émission et e-reporting anonymes rejetés 401. Avant cette intervention, 0 connexion PA, 0 émission et 0 déclaration en base. Recette avec habilitation de production reste requise.
- GitHub Pages : V5.1.2 et cache v34 effectivement servis sur bati-pilot.fr ; bouton Vérifier la connexion visible dans le HTML public, deux scripts intégrés analysés syntaxiquement avec succès. Accueil, recette-stripe.html et recette-ia.html répondent 200.
- NovaHub : timer novahub-batipilot-health.timer actif toutes les 15 minutes ; dernière exécution observée à 20:30:19 CET, Result=success et ExecMainStatus=0. Préparation commerciale possible, mais pas de lancement intensif ni de promesse de conformité exhaustive. Accès journal et répertoire applicatif NovaHub refusés au compte SentinelX courant ; aucun changement direct de sa configuration serveur. Restent à valider : ouverture réelle de Checkout depuis compte propriétaire, première facture/activation/renouvellement/résiliation, connexion PA habilitée et parcours métier navigateur. Avertissements de sécurité résiduels à examiner. Ne pas traiter ces étapes comme réussies.
