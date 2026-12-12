# Pilote BatiPilot Field

Les trois vues utilisent la même page et le calculateur horaire existant. Les liens de recette sont `global/field/?lang=ro`, `global/field/?lang=pl` et `global/field/?lang=pt`. Le pilote propose une estimation du coût horaire, un taux de marge et un calcul de surface rectangulaire en mètres carrés.

La configuration distingue langue et format d’affichage, pays de l’entreprise, pays du chantier, devise du projet, unités et fuseau horaire. La devise d’abonnement est un champ séparé, sans valeur dans ce pilote. La France figure dans les sélecteurs de contexte pour les équipes multilingues. Les calculs ne dépendent d’aucun service distant. Les montants ne sont ni stockés ni envoyés. La devise affichée ne convertit pas les valeurs.

Les abonnements et paiements ne sont pas activés. Aucun connecteur fiscal, devis réglementaire, justificatif comptable ou connecteur de facturation électronique n’est exposé. La page est exclue de l’indexation et dédiée à la recette de la branche.

Validation locale avec `node --test tests/batipilot-global-field.test.js` et un serveur statique lancé à la racine du dépôt. Le navigateur doit charger les deux scripts du pilote, la feuille de style locale et le calculateur partagé.
