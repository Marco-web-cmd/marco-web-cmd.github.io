# Preuves et reproductibilité
Base 94e4d18, 16 décembre 2026. Node 24.22.3, Python 3.12, Playwright 1.62, Chromium système.
- node --test tests/*.test.js einvoicing/*.test.mjs a réussi sur les 15 fichiers initiaux. Les trois scripts tests/*.cjs ont rendu leurs sorties de contrôle.
- BP_TEST_CHROMIUM=/usr/bin/chromium python3 -B tests/browser_ultimate.py -v a réussi 5 tests en 23,867 s. Serveur local, Auth simulée, tiers bloqués et SW désactivé.
- Production limitée aux lectures publiques et métadonnées de configuration. Aucun compte réel testé.
- Lot finances · node --test --test-isolation=none tests/*.test.js einvoicing/*.test.mjs compte 132 cas réussis dont 5 nouveaux (40 004 couples HT/taux, arrondis, statuts, saisies invalides, double clic, conflit et erreur réseau simulés). smoke-test.cjs réussit 18 contrôles. Le déclencheur updated_at de la table active est présent, aucune écriture de recette sur l’instance active.
- npm ci --prefix tests/database --ignore-scripts puis npm --prefix tests/database test. 20 cas réussis sous PostgreSQL embarqué dont 15 matrices CRUD, stockage, RPC devis complète, index aller-retour, mesure IA et événements de facturation simulés. Aucun paiement, appel fournisseur ou envoi réel.
- tests/takeoff.test.js · rectangle 5 × 4 m, H 2,5 m, 3 m² d’ouvertures, 0,9 m de passage. Murs bruts 45 m², nets 42 m², sol 20 m², plinthes 17,1 m, volume 50 m³. Contour en L étalonné puis pivoté, surface 16 m² et périmètre 18 m. Écart nul sur les références géométriques numériques. Coûts, pertes, temps, contour croisé et données invalides couverts. 136 tests Node réussis.
- Chromium · échec initial de test_edit_quote_once sur 94e4d18 (2 lignes internes au lieu de 1), puis réussite des trois nouveaux parcours en 8,207 s. Saisie et RPC devis simulée en 0,18 s hors ouverture. Aperçu HTML imprimable, facture, acompte et deux règlements fictifs. Retour du métré et obligation de compléter le prix vérifiés. Ce temps automatisé ne mesure pas celui d’un artisan.
- Première matrice locale Playwright. Référence 108 vues, candidat 162 vues (accueil, inscription, connexion, facture, devis et métré), aucun débordement de page, aucune exception remontée sur ces vues. Chromium, Firefox et WebKit de bureau aux largeurs 320, 360, 375, 390, 412, 430, 768, 1024 et 1440. Auth simulée dans la matrice. 10 parcours Chromium en 37,243 s dont aller-retour planning/terrain et rechargement du formulaire hors ligne avec le véritable SDK local et le SW. Aucune session connectée réelle.
- Après corrections Auth, 13 tests Chromium réussis en 14,773 s. Retour valide ou incomplet, déconnexion, réponse tardive et indisponibilité du résolveur simulés. Métadonnées de get_my_team_info vérifiées, contrat JSON avec propriétaire, indicateur de membre et rôle. Vérifier la connexion avec une invitation et un véritable retour de récupération sur un tenant isolé avant toute publication.
- 141 tests Node après adaptation UBL, dont cinq nouveaux contrôles métier. OASIS UBL 2.1 validé sur le seul exemple fictif local, avec contrôle négatif de date. Registre DGFiP et documentation API SUPER PDP consultés. Légifrance HTTP 403. Aucun dépôt PA.
- Copilote · 149 tests Node réussis au total. Huit cas dans assistants.test.js dont quatre routages métier, synthèse restreinte et trois cas du proxy TypeScript avec services simulés. Le navigateur a vérifié le bilan local sans appel, le repli sur 429 et le nettoyage de l’historique. Aucune mesure de qualité rédactionnelle, latence fournisseur ou facturation réelle. Les trois scripts de fumée passent.
- Terrain et approvisionnement · 18 parcours Chromium réussis en 18,780 s, dont saisie automatisée du devis en 0,21 s. Ajout et modification de note, image invalide puis valide, reprise sur refus, rendez-vous sans heure, lien de document, bon de prélèvement, budget dépassé d’un centime, livraison et avancement, double clic, modification et suppression refusées, marge négative. Données fictives, réponses Supabase simulées. Les 149 tests Node passent.
- Stock et historique · 22 tests SQL réussis au total. Nouveaux tests de la protection du chantier et de la RPC de stock, propriétaire et équipe, refus interentreprise, solde périmé, précision, rupture, identifiant déjà utilisé, échec du bon après le mouvement et annulation de toute la transaction. Retour puis réapplication du lot. 19 tests Chromium en 28,317 s dont mouvement avec débit explicite et refus simulé. Le premier essai avait révélé une liste de catégories absente dans les paramètres partiels, désormais traitée.
- 21 parcours Chromium réussis en 31,716 s pendant la recette de largeur. Couverture supplémentaire de l’actualisation, de la séparation des copies par compte, de la non-transmission hors ligne, du prix vide conservé et de la suppression de la copie après succès. Interactions clavier et support du mode terrain à 320 px testées. La capture antérieure montrait une superposition sur Réunion / RDV malgré une largeur correcte.
- FIN6 · 150 tests Node dont 40 000 allers-retours HT vers TTC puis HT et refus de 0,03 € TTC au taux de 20 % avec cette règle d’arrondi. 22 parcours Chromium réussis en 24,052 s dont édition concurrente simulée, refus sans perte de saisie et correction de 12 € à 24 € TTC. Saisie et RPC automatisées du premier devis simple en 0,20 s sur ce passage. Le chronométrage d’un utilisateur humain reste ouvert.
- Imprimés · 24 parcours Chromium réussis en 37,328 s dont deux nouveaux tests. Trois vrais fichiers PDF A4 d’une page générés localement à partir de données fictives, montants et identités de contrôle relus avec pypdf. Vérification des altérations XML et de l’invalidation d’une confirmation après modification. Aucun paiement, aucun message externe. 150 tests JS, 22 tests SQL et XSD réussis.
- 25 tests Chromium réussis en 31,448 s. Sortie PDF du bon sans prix ni note interne, fiche de gestion avec marge, blocage de la fiche pour le rôle membre simulé. Le contrôle des déclarations vise les références directes des attributs onclick, oninput, onchange entre guillemets doubles. Il ne prouve pas le comportement de chaque bouton.
- Métré modifiable · six cas Node réussis dans takeoff.test.js et un parcours Chromium supplémentaire. Tracé en L à 40 px/m, cote connue de 2,50 m, rotation, enregistrement et réouverture. 16 m² et 18 m obtenus. Sans image ou avec un rectangle de même nom et taille en pixels, la restauration est refusée sans perdre la nouvelle saisie. Retour sur le plan original puis hauteur portée à 3 m, résultat 54 m² de murs nets sans ouverture.
- Deno 2.9.9 · 12 diagnostics initiaux corrigés, contrôle statique réussi sur les 15 fichiers TypeScript. Les dépendances directes Stripe et Supabase sont vérifiées par empreinte. Quatre nouveaux cas dans edge-deploy-contract.test.mjs. Aperçu B2C du second règlement à 94,50 €, refus des montants ambigus et des dépassements, absence de choix implicite de paiement, rejet d’un XML manquant ou vide. Environnement Deno et réponses réseau simulés pour les tests fonctionnels, sans aucune transmission.

## Synthèse de la dernière exécution locale

Les nombres ci-dessus suivent les lots et ne s’additionnent pas. Sur 9eab9cb, 157 tests Node réussis, trois scripts de contrôle réussis dont deux comptent respectivement 28 et 18 vérifications, 22 tests sur PostgreSQL embarqué réussis, validation XSD UBL 2.1 et contre-épreuve réussies. 54 scripts analysés, 33 ressources de cache contrôlées et 15 fichiers TypeScript vérifiés sous Deno 2.9.9. Analyse par motifs des fichiers textuels suivis ou candidats, sans garantie d’exhaustivité sur les secrets.

Le dernier rendu frontend c6fa1cd a passé les 26 parcours Chromium en 33,641 s, dont cinq générations et relectures de PDF fictifs. Création automatique simple avec appel simulé en 0,29 s une fois le devis ouvert. Aucun chronométrage humain. Sur 270 vues du candidat, dix écrans × neuf largeurs × trois moteurs, aucun débordement de page, contrôle signalé hors largeur ou exception JS remontée. Les 108 vues de référence ne couvrent que quatre écrans. Les superpositions peuvent échapper à ces mesures. Inspection visuelle d’une sélection, notamment des paires à 320 px. [Captures et mesures](preuves/README.md).

### Performances locales

Banc tests/interaction.py, Chromium, hauteur 844 px, trois répétitions des largeurs 320, 390 et 1440 px, ordre alterné par série. Tiers bloqués et Auth substituée. Médians sur neuf passages par version. Observation après visibilité, polices prêtes et 300 ms d’attente. Utiliser [les données du dernier passage](preuves/interaction.json). Les écarts de quelques millisecondes et les variations d’accueil peuvent relever du bruit de mesure.

| Indicateur | 94e4d18 | c6fa1cd |
|---|---:|---:|
| LCP accueil | 392 ms | 340 ms |
| LCP inscription | 1 536 ms | 148 ms |
| CLS accueil et inscription | 0 | 0 |
| Transfert accueil | 708 980 octets | 708 980 octets |
| Transfert inscription | 1 180 534 octets | 1 191 148 octets |
| Durée maximale des événements observés, médiane des passages | 56 ms | 40 ms |
| Saisie automatisée d’une ligne jusqu’au total, sans enregistrement | 129 ms | 148 ms |

Les transferts de l’inscription augmentent de 10 614 octets. Les événements mesurés à partir de 16 ms ne donnent pas l’INP des utilisateurs. Aucun résultat de performance terrain, d’audit WCAG complet ou de consommation mémoire en charge.

### Scénarios de recette

| Parcours | Partie exercée localement | Reste ouvert |
|---|---|---|
| A · artisan | Découverte, formulaire, client et devis, métrés, PDF, facture, deux règlements | Inscription réelle, configuration, envoi et acceptation avec identité de recette |
| B · rénovation | Création liée, fournitures, stock, photos, progression, coûts directs | Affectations synchronisées, travaux supplémentaires, situations cumulées, réception et résultat net |
| C · conduite | Planning, note, document, rendez-vous, bon imprimé, aller-retour terrain | Aléas, partage sécurisé et caméra physique |
| D · administration | Modification, acomptes, arrondis, paiement partiel et aperçu UBL | Avoir, rapprochement, export comptable complet, relance et archivage probant |
| E · abonnement | Adaptateurs simulés, événements SQL d’essai, échéance, échec, renouvellement, rejeu, résiliation, données conservées | Session Stripe test, webhooks signés et récupération sur service intégré |
| F · dégradation | SW réel hors connexion, saisie récupérée, double clic, conflit de version, rôle non résolu, réponses tardives, média invalide, quota | Perte de réseau intermittente sur appareil, synchronisation simultanée contre deux sessions réelles |

## PostgreSQL natif · 16 décembre 2026

Sur PostgreSQL 17.12 Debian, exécution locale réussie de la répétition de restauration. Deux bases distinctes dans une instance éphémère. Le contrôle compare les contenus ordonnés de 18 tables par empreintes avant migration. Les rôles de cluster sont communs aux deux bases. La base source reste identique après toutes les opérations.

- Un doublon artificiel avec espaces empêche la création de l’index sans modifier les trois factures. Le test retire sa propre ligne fictive et vérifie le retour à l’état initial.
- Deux connexions attendent effectivement l’une sur l’autre, vérification via pg_stat_activity. La seconde facture du même numéro normalisé est refusée avec 23505. Une autre entreprise conserve le droit d’utiliser ce numéro.
- Deux sorties de trois unités depuis un même état initial de huit donnent un solde de cinq, un seul mouvement et un seul bon lié. La seconde tentative est refusée avec STOCK_CHANGED. Le chantier avec historique est protégé.
- Les scripts inverses retirent la fonction et l’index. Les quantités, le prix du bon et les factures sont conservés après retour et réapplication.

Ces essais complètent les 22 cas PGlite. Aucun export réel, objet Storage, jeton Auth ou service Supabase hébergé dans ce banc.
- Paiement · tests/webhook.deno.mjs lance les deux points d’entrée de facturation avec Deno et le vrai vérificateur de signature Stripe sur des messages fictifs. Démarrage, rejet sans signature, corps modifié, signature expirée, mode incompatible, acceptation d’un événement catalogue et traitement sans attribution de droits d’une session impayée. Zéro appel réseau. Reproduction après le typage avec `deno test --no-config --lock=tests/deno.lock --frozen --cached-only tests/webhook.deno.mjs`. Aucun paiement réel vérifié.

## Contrôle du domaine après publication

Le 16 décembre 2026, 35 fichiers sur 35 identiques à la livraison sur les URL publiques, puis nouvelle comparaison avec paramètre de version. Ce lot comprend les 33 ressources du cache, sw.js et version.json. Chromium, 390 px, contexte vierge et requêtes limitées aux lectures du domaine. Accueil, devis de démonstration fictif, ouverture des formulaires d’inscription et de connexion vérifiés sans envoi. Aucun débordement de page ou exception JavaScript observé sur le passage final.

Dans un profil vierge non connecté, le rechargement déconnecté échoue avant installation du service worker. L’application initialise normalement le mode hors connexion après authentification. Sur la recette publique, enregistrement explicite de sw.js dans le profil de test, vérification des 33 entrées du cache 48 et rechargement réussi hors réseau. Ce test ne qualifie ni la session connectée ni la synchronisation.

Les tests de paiement signés restent fictifs. L’activation des fonctions et les contrôles HTTP ne constituent pas une preuve de règlement. Aucune facture émise et aucun envoi à un client pendant ces tests.
