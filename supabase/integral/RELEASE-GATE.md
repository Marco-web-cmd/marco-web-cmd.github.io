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
