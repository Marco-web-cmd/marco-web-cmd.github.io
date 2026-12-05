# BatiPilot V2 — 5 décembre 2026

## Périmètre livré
- Vitrine originale, identité cuivre/anthracite, tarifs conservés, démo et mentions légales accessibles. Illustration de tableau de bord identifiée comme illustrative.
- Copilote à routage automatique par mots-clés, modes spécialisés existants, raccourcis vers formulaires métier, dictée navigateur.
- CRM prospects et conversion transactionnelle vers clients, réservé au propriétaire. Import CSV clients avec aperçu, doublons et confirmation; pas de XLSX natif.
- Priorités configurables et journal quotidien à l'ouverture du tableau de bord (option désactivée par défaut); aucune tâche cron ni transmission externe automatique.
- Analyse de documents texte/CSV avec sélection des lignes et validation des quantités/prix. Compte rendu de chantier modifiable, export texte et impression PDF.
- Export rendez-vous ICS et ouverture Google Agenda préremplie, sans synchronisation bidirectionnelle.
- Brouillons marketing, analyse de photos choisies par l'utilisateur via le proxy IA existant; recherche BOAMP avec lien officiel de secours. Les API externes restent à tester de bout en bout.
- PWA : manifest physique, deux icônes PNG monogramme BP, cache v25, logo original conservé.

## Base de données
Migrations additives appliquées : 20261205133827_bp_v2_prospects_crm et 20261205134314_bp_v2_priority_preferences_journal.
RLS activée sur les trois nouvelles tables; aucun SELECT anonyme. Conversion RPC SECURITY INVOKER, sans EXECUTE anonyme. Vérifications de métadonnées réalisées; tests croisés avec deux vrais comptes non réalisés. Aucun changement de droits sur les tables historiques.

## Activation Google
Le bouton est volontairement masqué (BP_GOOGLE_OAUTH_READY=false). Créer/configurer un client OAuth Web Google Cloud, renseigner ses identifiants dans Supabase Auth > Providers > Google (ne jamais mettre le secret dans le frontend), autoriser https://zewyecoxpmycqdziuqzc.supabase.co/auth/v1/callback côté Google et https://bati-pilot.fr/app.html côté Supabase. Vérifier création de compte, rattachement d'identité existante, consentement, session et déconnexion avant activation du flag. L'authentification classique est conservée.
Référence : https://supabase.com/docs/guides/auth/social-login/auth-google

## Téléphonie
Non activée : nécessite un fournisseur de numéro et téléphonie, webhooks signés, transcription/voix, consentement et rétention, limites budgétaires. Architecture conseillée : adaptateur fournisseur côté serveur, création de prospect en brouillon puis validation utilisateur. Aucun abonnement ni numéro acheté.

## Validation
Compilation syntaxique des scripts intégrés index.html, app.html, demo.html, sw.js; parsing manifest JSON; liens d'ancrage de la vitrine; tests isolés CSV (guillemets, multiligne, doublons, invalides), validation des champs document, ICS (journée entière, passage minuit). Pas de test navigateur authentifié, microphone, IA payante, Google OAuth ou API BOAMP réel. Pas de nouvelle dépense engagée. Les transmissions de facturation électronique, envois d'e-mails et paiements ne sont pas déclenchés pour tester.

## Retour arrière
Base avant V2 : 490fa086fdf53c3401a611b5e3eb216dae660753. Revenir au frontend précédent via un revert du merge, et publier un nouveau numéro de cache SW. Les migrations sont additives : conserver les données V2; ne pas supprimer les tables pour revenir au frontend antérieur.

## Restant
Captures réelles anonymisées, pages SEO dédiées, XLSX et imports d'autres objets, orchestration multi-agent avec outils contrôlés, automatisations serveur, synchronisation Google Agenda, téléphonie et tests réels en navigateur. Ne pas annoncer ces fonctions comme opérationnelles avant validation.
