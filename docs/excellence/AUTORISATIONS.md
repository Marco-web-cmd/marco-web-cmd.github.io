# Matrice des droits et restauration · 16 décembre 2026

Contrôle des métadonnées de production en lecture seule. Les 35 tables publiques ont RLS activée. Les trois vues publiques recensées utilisent security_invoker. Le compartiment photos est privé. Les 15 tables ci-dessous ont les quatre politiques restrictives bp_scope. Les avertissements du conseiller Supabase sur la configuration Auth, les permissions de fonctions, les politiques multiples, les index et les plans d’exécution nécessitent une revue privée. Ne pas supprimer une politique sur la seule foi du conseiller.

## Résultat des tests locaux
Les quatre opérations sont lecture, création, modification et suppression. Le propriétaire est celui de la société de la ligne. Les rôles d’équipe supposent un contrat collectif actif.

| Ressources | Propriétaire | Admin | Membre | Lecteur | Autre société |
|---|---|---|---|---|---|
| chantiers, clients, stocks, materiaux, mouvements, bl_items, ct_docs, conducteur_pins, notes_chantier, time_entries | Quatre | Quatre | Quatre | Lecture | Aucun |
| employees, factures, factures_client, devis_docs, activity_log | Quatre | Quatre | Aucun | Aucun | Aucun |
| Photos JPEG au chemin v2 de l’entreprise | Écriture selon accès chantier | Idem | Dépôt testé | Lecture | Aucun |
| Réservation IA | Oui | Selon contrat | Oui | Refus | Budget distinct |
| État de facturation Stripe | Traitement par rôle de service uniquement | Aucun | Aucun | Aucun | Aucun |

Le banc PGlite reconstruit un schéma minimal, simule auth.uid() et ajoute un socle permissif pour éprouver l’effet des migrations restrictives 01 et 05. Les modules 02 et 03, les relations client et la RPC de création viennent du dépôt. Le scénario d’expiration conserve la consultation du stock du propriétaire. La recette couvre les règles SQL dans ce modèle, sans authentification GoTrue, API Storage, autres contrôles existants ou appels Stripe. Restent à qualifier en préproduction les rôles réels, la visibilité des coûts et des temps, les invitations, liens signés, CRM, portails, documents fiscaux, révocation, suppression et conservation. Comparer les sources Edge déployées à leurs entrées versionnées avant intervention.

## Numérotation des factures
L’index unique par société et numéro manque dans les métadonnées initiales. Risque P0 de doublons concurrents. Le candidat supabase/excellence/20261216_invoice_number.sql ne modifie aucune ligne. Il crée un index après suppression logique des espaces de bord, en excluant les numéros vides. Son exécution prend un verrou susceptible de différer les écritures. Limites de 3 s pour le verrou et 30 s pour l’instruction.

1. Vérifier la révision, le volume, les séries et le nombre de doublons par couple entreprise et numéro normalisé en environnement privé. Faire arbitrer tout doublon par le responsable comptable sans renumérotation silencieuse. Prévoir une fenêtre d’intervention.
2. Confirmer l’existence d’une sauvegarde horodatée, de la restauration de la base et des objets Storage séparément sur un projet isolé. Vérifier les comptages, rôles, fichiers et empreintes. Ne jamais copier les données client dans les tests de ce dépôt.
3. Sur copie, appliquer le candidat, tester deux écritures concurrentes, le traitement de 23505, l’ancien client et la PA. Vérifier la continuité et la chronologie des séries, que cet index seul ne garantit pas.
4. Si nécessaire, exécuter supabase/excellence/rollback_invoice_number.sql sur le même environnement et contrôler les droits et la reprise des écritures. Si la création échoue, annuler la transaction. L’index a été créé lors de la livraison 5.4.0. Aucun retour arrière effectué en production.

## Chantier, fournitures et stock

Le contrôle du catalogue du 16 décembre a confirmé la présence de quatre relations en cascade vers le chantier et l’écart de schéma des bons. Le lot candidat `supabase/excellence/20261216_field.sql` ne réécrit pas les anciennes lignes. Il ajoute au bon une référence, un prix, un indicateur de livraison et un identifiant de mouvement, tous facultatifs. Il conserve les valeurs historiques inconnues à NULL. Le déclencheur du schéma privé refuse une suppression authentifiée pour sept relations, y compris si l’auteur ne voit pas ces lignes. Il ne couvre pas les purges techniques sans identité utilisateur. Vérifier la suppression de compte et la conservation légale avant déploiement.

La fonction bp_move_stock utilise les droits de l’appelant et verrouille l’article pendant la transaction. L’entreprise et les propriétés du stock proviennent de la ligne. Le chantier doit appartenir à cette entreprise. La quantité précédente est comparée et un identifiant de mouvement réutilisé après erreur empêche un double débit pour la même tentative. La création du bon optionnel, du mouvement et le débit échouent ensemble. Les écritures SQL directes de l’ancienne interface restent possibles selon les politiques en vigueur. Cette RPC seule ne garantit pas l’exhaustivité du journal. Vérifier aussi les rôles, la conservation de la référence et les éditions de stock avec deux vrais clients simultanés.

Appliquer la même préparation de sauvegarde et de restauration que pour les numéros. Vérifier les types de colonnes, droits effectifs, politiques, index de clés étrangères et temps de verrouillage sur la copie restaurée. L’ajout de colonnes prend un verrou exclusif de schéma. Appliquer ce lot avant l’interface, redemander le schéma à PostgREST et tester chaque fonction avec l’ancien et le nouveau client. Pour revenir en arrière, restaurer le client précédent, suspendre les suppressions puis utiliser `rollback_field.sql` si nécessaire. Les colonnes et leurs données restent en place. Retour et réapplication éprouvés localement. Lot livré avec la version 5.4.0. Voir PROGRESS.md pour les vérifications.

## Répéter une restauration logique et la concurrence

Avec Python 3 et les binaires PostgreSQL 17 dans le PATH, sous un compte non privilégié, lancer depuis la racine du dépôt.

```sh
python3 -B tests/database/restore.py
```

Le script crée son propre cluster dans un dossier privé temporaire, désactive TCP, impose son socket Unix et ne reprend aucune variable de connexion PostgreSQL de l’appelant. Il utilise pg_dump et pg_restore sur la fixture du dépôt, avec des rôles et identités Auth simulés. Le répertoire est temporaire et toutes les écritures concernent le banc local. La CI monte le dépôt en lecture seule et coupe le réseau du conteneur de test. Pour une qualification hébergée, restaurer séparément les rôles globaux, les objets, les paramètres et les fonctions selon le plan de reprise.
