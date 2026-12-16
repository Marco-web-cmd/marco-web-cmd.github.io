# État initial vérifié le 16 décembre 2026

Dépôt public Marco-web-cmd/marco-web-cmd.github.io. 17 branches distantes, aucune PR ouverte, aucun tag ni release GitHub. Les branches cession-final-2026-12-04, integration/batipilot-global et novahub-bati-dev-40 ne sont pas entièrement fusionnées. CNAME bati-pilot.fr. Les SHA-256 de /, /app.html, /sw.js et /version.json servis en HTTPS correspondent aux fichiers de 94e4d18. Pas de chaîne de compilation npm ni de workflow versionné. Front statique, app.html monolithique, scripts assets, PWA, backend Supabase PostgreSQL 17 et Edge. Reprise des preuves historiques de docs/ultimate-production.md et supabase/integral/RELEASE-GATE.md sans extrapoler leur portée.

| Périmètre | Observation initiale | Niveau de preuve |
|---|---|---|
| Accueil, guides, démo devis | Opérationnel et vérifié | Navigation Chromium, données de démonstration simulées |
| Inscription, connexion, entreprise | Partiellement fonctionnel | Formulaires vérifiés, Auth simulée |
| CRM, devis, chantier, stock | Opérationnel mais incomplet | RPC de création simulée, exercices locaux de stock et de fiche |
| Planning, terrain, équipes, photos et documents | Non vérifiable de bout en bout | Recette multi-rôle requise |
| Facturation client et rentabilité | Défectueux | P0 ci-dessous |
| PA, émission, réception, déclaration | Non vérifiable en production | Tests locaux UBL et états, fonctions déployées |
| Plans | Partiellement fonctionnel | DXF synthétique, conversion DWG historique, IFC à qualifier |
| IA | Non vérifiable en service réel | Proxy v2 déployé, appels non facturés pendant la recette |
| Stripe, Resend | Non vérifiable en service réel | Adaptateurs et fonctions, pas d’envoi |
| Base | Opérationnelle mais incomplètement qualifiée | Projet unique actif, aucune branche de recette, RLS activée sur 35 tables publiques, 35 migrations enregistrées, 19 fonctions Edge |

## Registre initial
- P0 FIN1. Les acomptes saisis sont soustraits dans la prévisualisation de création puis ignorés dans le solde de règlement et les indicateurs. Une facture d’acompte peut reprendre les lignes du devis entier.
- P0 FIN2. Arrondis binaires indépendants HT, TVA et TTC, modifications et affichage divergents.
- P0 FIN3. Mise à jour de la liste complète des règlements sans détection de concurrence entre onglets.
- P1 OPS. Écart de couverture des sources Edge et de l’historique SQL local. Contrôler les sauvegardes et la restauration.
- P2 UX. Évaluer les formulaires étroits et les ressources au démarrage.
- P0 FIN4. Doublon possible lors de la génération simultanée d’un numéro. Index unique candidat testé localement, déploiement suspendu à la recette et aux sauvegardes.
- P0 PLAN1. Le dialogue de lecture de plan remplace le formulaire de devis en cours et les lignes importées peuvent prendre une quantité par défaut et un prix estimé. Corriger la conservation du brouillon et exiger une validation explicite.
- P0 FIN5. Reproduction sur 94e4d18 dans Chromium. Éditer une ligne en créait deux en mémoire, une seule visible. La réouverture pouvait doubler le devis à chaque sauvegarde. Corrigé pour les éditions futures. Aucune déduplication automatique de pièces historiques, car plusieurs prestations identiques peuvent être légitimes.
- P0 SESSION. Récupération du mot de passe incompatible avec la détection automatique désactivée. Le démarrage déduisait un espace solo en cas d’erreur de résolution. Les chargements différés pouvaient survivre à un changement de session. Correction locale, vérification Auth réelle encore requise.
- P1 DATA. Pagination incomplète du stock, clients, chantiers et matériaux corrigée au chargement initial. Les fenêtres temporelles des données secondaires restent à signaler aux utilisateurs.
- P2 PERF. Deux attentes systématiques de 400 et 1 000 ms supprimaient la possibilité d’un accès immédiat à l’inscription.
- P0 TERRAIN1. Le bouton de sauvegarde de la note appelait une fonction absente. La commande et plusieurs autres fiches modifiaient l’écran avant confirmation. L’alerte budget perdait le formulaire et le contexte d’exécution. Correction applicative dans la branche.
- P0 TERRAIN2. Métadonnées vérifiées le 16 décembre en lecture seule. La table des bons ne propose pas les trois colonnes demandées par les commandes. Le test simulé de la vue ne peut pas qualifier la persistance réelle. Migration additive à qualifier avant publication.
- P0 STOCK1. Entrées et sorties écrites séparément du mouvement. La fiche de prélèvement terrain consultait une colonne absente dans les matériaux. La sélection recopie désormais la référence du stock et annonce la sortie distincte.
- P0 SITE1. La suppression en cascade d’un chantier peut supprimer les temps, bons et documents. Le dialogue de confirmation ne listait pas ces dépendances. Contrôle serveur à préparer.
- P1 MAT1. Le tableau d’approvisionnement ignorait la main-d’œuvre, mélangeait des bases HT et TTC et masquait une marge négative. Calcul commun appliqué et arrondi au centime.
- P0 FIN6. L’édition d’un brouillon pouvait écraser une version plus récente ou fabriquer un HT et une TVA incompatibles avec le TTC saisi. Le formulaire de modification et les lignes du brouillon contrôlent maintenant la version. Le calcul inverse refuse un TTC impossible à reproduire. Le devis édité est aussi protégé par sa version à l’ouverture.
- P1 UX1. La bulle du copilote recouvrait le rendez-vous à 320 px. Correction dans l’en-tête du mode terrain et test géométrique de non-superposition. La récupération de saisie concerne le nouveau devis dans l’onglet.
- P0 PA1. Ancien défaut de présentation potentiellement trompeur en l’absence de taux unique. Le PDF de gestion indique le taux à vérifier si absent. La vue B2B issue du XML vérifie la ventilation et l’empreinte sur le sous-ensemble supporté. Les autres formats et l’acceptation réglementaire restent à prouver.
- P1 SITE2. Deux fonctions manquaient aux boutons Bon et Fiche. Le contrôle des appels directs des attributs de formulaire les aurait détectées. Nouveau test CI, impression du bon sans coûts et de la fiche de gestion réservée aux responsables. Vérifier les droits réels du backend pour la confidentialité des coûts.

## Lecture transversale du candidat

Les identifiants P0 du registre décrivent 13 risques ou défauts distincts. Les changements de code et les essais isolés sont dans le [journal](PROGRESS.md). Les migrations FIN4, TERRAIN2, STOCK1 et SITE1 ont été appliquées le 16 décembre. Le catalogue est vérifié, les écritures concurrentes ont été exercées uniquement en environnement isolé. Les pièces historiques ne sont pas corrigées automatiquement. Réévaluer les droits de lecture des coûts indépendamment des contrôles d’affichage.

| Perspective de revue | Contrôle du candidat | Preuve ou limite déterminante |
|---|---|---|
| Artisan débutant | Accès à l’essai, premier devis, reprise de saisie | Chronométrage humain et configuration complète de l’entreprise à faire |
| Artisan expérimenté | Calculs, peinture, relevé avec échelle et reprise locale | Géométrie connue et images synthétiques, vérification sur site indispensable |
| Conducteur | Planning, note, progression, PDF, retour bureau | Recette de synchronisation entre deux téléphones à faire |
| Dirigeant de PME | Budget, main-d’œuvre, marge sur coûts directs | Rentabilité nette et frais indirects à rapprocher en comptabilité |
| Assistante administrative | Acomptes, soldes, impression et règlements partiels | Avoirs, envoi et archivage à valider |
| Expert-comptable | Cohérence XML et lisible sur une pièce fictive | Continuité des séries, TVA, réception et conformité à instruire |
| Responsable informatique | Tests d’accès, cache, sauvegarde et retour SQL local | Restauration réelle et inventaire Edge à terminer |
| Distributeur | Préparation et suivi des fournitures | Aucun engagement ni disponibilité fournisseur déduits d’un bon interne |
| Acquéreur | CI, composants, architecture et exemple économique | Droits et contrats tiers, coûts réels et déploiement à documenter en privé |

Ces angles de revue ne remplacent ni des entretiens utilisateurs ni la validation d’un professionnel.

## Contrôle des fonctions Edge

- P1 EDGE1. Six diagnostics de type sur les fonctions de facturation et six sur les deux copies identiques de souscription. La conversion numérique de valeurs ambiguës pouvait aussi sélectionner le premier règlement ou interpréter un booléen comme une somme. Le candidat refuse ces entrées avant soumission. Les fonctions publiées restent à comparer et à tester séparément.
