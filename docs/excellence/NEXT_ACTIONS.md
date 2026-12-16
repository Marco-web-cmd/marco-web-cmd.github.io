# Reprise au 16 décembre 2026

Branche `excellence/fiabilite-20261216`, [PR nº 12 en brouillon](https://github.com/Marco-web-cmd/marco-web-cmd.github.io/pull/12). Candidat 5.4.0-rc.1, SW 48. Dernier lot applicatif 9eab9cb, complété par la répétition PostgreSQL native. La production contrôlée reste sur 5.3.9, SW 47, base 94e4d18. Vérifier le dernier HEAD et la CI de la PR avant de reprendre. Lire [les tests](TEST_RESULTS.md), [les décisions](DECISIONS.md) et [la procédure de reprise](REPRISE.md). Ne pas rejouer en production les scénarios locaux.

## Priorité immédiate, avant toute mise en ligne

1. Obtenir une cible Supabase de recette distincte, sans option payante implicite. Vérifier la dernière sauvegarde, restaurer en privé la base et séparément les objets, contrôler rôles, fonctions, politiques, pièces, empreintes et comptages. Utiliser des données fictives ou anonymisées. Bloquer les envois et les callbacks de production. Aucun export à déposer sur GitHub.
2. La restauration et les accès concurrents ont été testés sur un schéma synthétique local. Sur la copie hébergée, vérifier les types et droits, les séries et doublons de factures, les acomptes potentiellement aussi saisis en règlement et les devis aux lignes répétées. Faire arbitrer les cas ambigus, sans modifier automatiquement les pièces. Suivre [les deux procédures SQL](AUTORISATIONS.md), y compris le retour arrière, le contrôle des verrous et les tests en concurrence. Le frontend présuppose la RPC de stock et le schéma des bons.
3. Vérifier l’authentification, les invitations, la révocation, la récupération du mot de passe, les droits réels de deux entreprises et quatre rôles en session, les coûts accessibles aux collaborateurs, les liens privés, la suppression d’un chantier et la conservation des données. Reprendre en privé les alertes Supabase. Vérifier le comportement des clients 5.3.9 et 5.4.0-rc.1.
4. Comparer les sources Edge et versions en service. Confirmer le typage Deno sur les sources comparées et exercer les contrats de test. Qualifier les flux Stripe de test et les notifications dans un récepteur isolé. Vérifier l’expiration, la résiliation et la restitution.
5. Contrôler sans délai la réception des factures via la PA choisie. Obtenir un bac à sable, valider UBL sur les règles françaises et EN 16931, tester dépôt, rejet, doublon, indisponibilité, réception, statut final et justificatifs. Faire arbitrer les points [fiscaux et juridiques](FACTURATION.md), y compris les situations, avoirs, retenues et l’archivage.
6. Refaire A à F sur le système intégré. Chronométrer un artisan du premier écran au devis, tester le clavier, les aides techniques et la caméra sur iOS et Android. Mesurer l’INP et la consommation en conditions réelles. Comparer les métrés à des relevés indépendants sur plans déformés et multipages. Évaluer les quatre métiers IA avec un jeu de données autorisé et un budget convenu.
7. Si la recette est concluante, contrôler le SHA et les sauvegardes, déployer les prérequis, revalider la PR et livrer selon [la procédure](REPRISE.md). Vérifier sur le domaine les versions, le renouvellement du cache et les parcours avec les comptes de test. Garder les références et métriques de retour arrière.

## Chantiers de développement indépendants encore ouverts

- Étendre la qualification des avoirs, remises, séries, situations cumulées, retenues et rapprochements. Faire valider les règles de gestion avant de modifier des pièces.
- Étudier la lecture locale de pages PDF, les calques, les annotations et la précision d’autres formats sur un corpus sous licence. Ne pas promettre l’IFC ni la détection automatique de pièces.
- Prolonger la recette mobile sur les données volumineuses, les tableaux et les formulaires secondaires. Rendre explicites les limites temporelles de chargement.
- Inventorier les actifs, licences et contrats pour la cession. Mesurer le coût réel par entreprise avec les factures prestataires et les volumes d’usage.
