# Reprise au 16 décembre 2026

Version 5.4.0 en ligne le 16 décembre 2026, cache 48. [PR nº 12 fusionnée](https://github.com/Marco-web-cmd/marco-web-cmd.github.io/pull/12), commit applicatif 670b907, fusion c5d2e06. Voir [le journal de livraison](PROGRESS.md#livraison-540). Les deux migrations ont été appliquées. Ne pas les rejouer sur le projet actif. Vérifier les révisions actives des fonctions séparément.

## Après publication

1. Obtenir une cible Supabase de recette distincte, sans option payante implicite. Vérifier la dernière sauvegarde, restaurer en privé la base et séparément les objets, contrôler rôles, fonctions, politiques, pièces, empreintes et comptages. Utiliser des données fictives ou anonymisées. Bloquer les envois et les callbacks de production. Aucun export à déposer sur GitHub.
2. La restauration et les accès concurrents ont été testés sur un schéma synthétique local. Sur la copie hébergée, vérifier les types et droits, les séries et doublons de factures, les acomptes potentiellement aussi saisis en règlement et les devis aux lignes répétées. Faire arbitrer les cas ambigus, sans modifier automatiquement les pièces. Suivre [les deux procédures SQL](AUTORISATIONS.md), y compris le retour arrière, le contrôle des verrous et les tests en concurrence. Le frontend présuppose la RPC de stock et le schéma des bons.
3. Vérifier l’authentification, les invitations, la révocation, la récupération du mot de passe, les droits réels de deux entreprises et quatre rôles en session, les coûts accessibles aux collaborateurs, les liens privés, la suppression d’un chantier et la conservation des données. Reprendre en privé les alertes Supabase. Vérifier le comportement des clients 5.3.9 et 5.4.0-rc.1.
4. Les fonctions de discussion, d’émission et de déclaration conservent leurs révisions antérieures au point de contrôle. Vérifier les autorisations de transfert avant leur éventuelle mise à jour. Comparer les sources Edge et versions en service. Confirmer le typage Deno sur les sources comparées et exercer les contrats de test. Qualifier les flux Stripe de test et les notifications dans un récepteur isolé. Vérifier l’expiration, la résiliation et la restitution.
5. Contrôler sans délai la réception des factures via la PA choisie. Obtenir un bac à sable, valider UBL sur les règles françaises et EN 16931, tester dépôt, rejet, doublon, indisponibilité, réception, statut final et justificatifs. Faire arbitrer les points [fiscaux et juridiques](FACTURATION.md), y compris les situations, avoirs, retenues et l’archivage.
6. Refaire A à F sur le système intégré. Chronométrer un artisan du premier écran au devis, tester le clavier, les aides techniques et la caméra sur iOS et Android. Mesurer l’INP et la consommation en conditions réelles. Comparer les métrés à des relevés indépendants sur plans déformés et multipages. Évaluer les quatre métiers IA avec un jeu de données autorisé et un budget convenu.
7. Pour les prochaines livraisons, contrôler le SHA et les sauvegardes puis suivre [la procédure](REPRISE.md). Vérifier sur le domaine les versions, le renouvellement du cache et les parcours avec les comptes de test. Garder les références et métriques de retour arrière.

## Chantiers de développement indépendants encore ouverts

- Étendre la qualification des avoirs, remises, séries, situations cumulées, retenues et rapprochements. Faire valider les règles de gestion avant de modifier des pièces.
- Étudier la lecture locale de pages PDF, les calques, les annotations et la précision d’autres formats sur un corpus sous licence. Ne pas promettre l’IFC ni la détection automatique de pièces.
- Prolonger la recette mobile sur les données volumineuses, les tableaux et les formulaires secondaires. Rendre explicites les limites temporelles de chargement.
- Inventorier les actifs, licences et contrats pour la cession. Mesurer le coût réel par entreprise avec les factures prestataires et les volumes d’usage.
