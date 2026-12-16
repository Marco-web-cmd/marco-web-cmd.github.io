# Interface 5.5.0 · 16 décembre 2026

Référence 5.4.0 à `7e1547f`, cache 48. La branche de livraison `design/interface-550` part de cette référence. La direction visuelle étudiée sur `design/vision-phenix` utilise le bleu nuit et le cuivre de BatiPilot. Le propriétaire a demandé de passer à l’intégration. Le logo d’origine reste en place.

## Périmètre

- `index.html`, `assets/bp-design.css`, `assets/maison.svg`, `demo.html`, `assets/bati-growth.js`. Offre et essai visibles, accès directs à trois démos fictives, conservation des liens de campagne, menu, guides et préférences. Space Grotesk et Manrope sont servis localement. Les licences figurent dans `assets/polices-OFL.txt`.
- `app.html` et `assets/bp-work.css`. Le bureau affiche le premier solde échu puis, à défaut, un retard de chantier, une alerte stock, des devis en attente ou le planning. La préparation de relance ouvre un texte modifiable et copiable sans envoi. Le solde reprend les fonctions de facturation existantes. Vérifier tout règlement récent et avoir avant usage. Les données partielles désactivent la synthèse prioritaire.
- Les adresses de devis sont repliables. Les suggestions métier restent dans les rubriques. Une photo prise via le raccourci terrain est jointe au formulaire de note. La validation reste obligatoire. La préférence de thème du bureau est locale à l’appareil. Les documents à imprimer demeurent clairs.
- `version.json` et `sw.js` passent à la version 5.5.0 et au cache 49. Aucun changement de domaine, tarif, droits serveur, paiement ou migration de base de données.

## Recette et reprise

Depuis la racine, exécuter `node tools/check-release.cjs`, les tests Node et les scripts de contrôle du dépôt. Exécuter `python3 -B tests/browser_ultimate.py -v` puis `BP_ENGINES=chromium,firefox,webkit python3 -B tests/viewports.py test-results/interface`. Examiner en particulier accueil, rendez-vous, prise de note, devis, tableau de bord et listes sur les neuf largeurs de référence. Les tests isolent les services externes. Le sélecteur de fichiers simulé ne valide pas la caméra physique. Tester sur appareil au soleil et contrôler les contrastes des modules anciens en mode sombre.

Avant publication, comparer la branche principale, la version effectivement servie et le différentiel de la PR. Consulter les résultats de qualification associés au commit retenu. Après publication, contrôler le domaine, la version, les ressources, le cache et la navigation publique. La reprise des services externes suit le plan existant.

## Retour arrière

Si nécessaire, préparer sur une branche dédiée une annulation du commit de livraison isolé. Si la fusion contient plusieurs parents, vérifier le parent de référence avant l’annulation. Préserver les travaux plus récents. Restaurer les ressources du frontend de référence, utiliser un numéro de cache inédit supérieur à 49 et aligner la version JSON et le test hors ligne. Relancer la qualification, puis republier et vérifier les octets servis ainsi que le renouvellement du cache. Aucune restauration de données n’est nécessaire pour cette livraison graphique.
