# Facturation électronique — chantier de développement

Statut : prototype, non connecté à l'interface et non autorisé en production.
Le module preflight.mjs contrôle les données d'une facture B2B française ordinaire.
Il ne constitue pas un validateur réglementaire. Exécuter node --test einvoicing/preflight.test.mjs.

## Contrat cible

- Facture : client_id immuable, numéro alloué atomiquement lors de la finalisation, date, échéance, devise EUR, cadre B1/S1/M1 explicite, conditions de paiement, mentions PMD/PMT/AAB, lignes avec quantité, unité UN/ECE, prix HT, catégorie et taux de TVA, totaux recalculés côté serveur.
- Parties : raison sociale, SIREN/SIRET, adresse structurée, TVA, adresse électronique vérifiée via annuaire; différencier personne physique/professionnel, entreprise française/étrangère.
- Transmission : snapshot immuable, référence de dépôt, statut technique distinct du statut métier, historique des événements; ne jamais assimiler HTTP 200/201 à l'acceptation réglementaire.
- Réception : conserver original, dédupliquer par identifiant fournisseur et flux, importer après vérification, paginer sans perdre les documents.
- OAuth : authorization code + PKCE, state à usage unique, callback strict, rattachement au compte autorisé, identité d'entreprise vérifiée, tokens chiffrés côté serveur, rotation et révocation. Aucune clé globale de test utilisée pour les entreprises clientes.
- Contrôle d'accès : vérifier propriétaire/membre autorisé à chaque action, RLS sur toutes les tables exposées, révocation des droits sur les données techniques, journal d'audit sans tokens ni contenu de facture.
- Idempotence : verrou transactionnel et référence de dépôt unique; en cas de timeout, réconciliation avant toute réémission.
- Cas BTP hors MVP : acomptes (386), solde/situation, avoirs (381), autoliquidation, franchise de TVA, paiements et e-reporting B2C/B2B international. Ne pas les faire passer pour des factures ordinaires.

## Étapes de recette

1. Dans l'outil de test serveur, lister les flux entrants/sortants du compte fictif.
2. Préparer une facture UBL fictive générée par la PA et vérifier les identités de test et la validation.
3. Déposer explicitement la facture fictive, sans rejouer une requête incertaine.
4. Vérifier le cycle de vie jusqu'à acceptation/rejet puis la réception chez le destinataire fictif.
5. Implémenter l'adaptateur BatiPilot -> UBL, confronter les résultats aux schématrons français, puis vérifier les cas limites.
6. Implémenter l'onboarding distinct par entreprise, les flux d'émission/réception et la gestion du cycle de vie dans un environnement isolé.
7. Réaliser les tests multi-entreprises et de non-régression; basculer en production uniquement après recette et accord.

## Références

- https://www.superpdp.tech/documentation/
- https://www.superpdp.tech/openapi/
- https://www.impots.gouv.fr/specifications-externes-b2b

Le contrat exact des endpoints de dépôt et de réception devra être vérifié contre l'OpenAPI de la PA et les tests en sandbox. Ne pas inscrire d'entreprise réelle ni transmettre de données personnelles pour la recette.