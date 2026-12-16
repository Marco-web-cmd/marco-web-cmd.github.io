# BatiPilot · Accueil, bureau et terrain

**Proposition conservée pour la prochaine session.** Au 16 décembre 2026, BatiPilot 5.4.0, `main` à `7e1547f`, branche de travail `design/vision-phenix`. La demande porte sur la conservation de la proposition. L’intégration est reportée à la reprise indiquée par le propriétaire. Aucun déploiement, échéancier, changement de marque ou de tarif n’est programmé.

## Intention

En un écran de téléphone, un artisan découvre ce que fait BatiPilot, combien cela coûte et comment essayer. Une fois connecté, il identifie la tâche prioritaire et accède à son chantier. Le même chantier, Maison Bernard, illustre ces trois moments. Les exemples sont fictifs.

La référence est **NovaHub Boutique** (vitrine NovaHub Digital Studio, chemin `/boutique/`). On retient son titre court, le visuel fort, ses deux appels à l’action, les conditions commerciales proches des boutons et la galerie de démonstrations. BatiPilot garde ses propres couleurs, une maison dessinée à partir de lignes de plan et les codes d’un outil de chantier. Aucun fichier de NovaHub n’est nécessaire à la reconstruction.

## Retrouver la maquette

La pièce livrée `BatiPilot-design.html` s’ouvre hors ligne. Dans le dépôt, se placer dans `docs/excellence/design` sur la branche de travail. Utiliser Python 3 et Node avec npm.

```sh
npm ci --ignore-scripts --no-fund --no-audit
python3 -B build.py
```

Ouvrir `concept-final.html`, puis « Voir la démo » et « Mode terrain ». Les ancres sont `#accueil`, `#bureau`, `#terrain`. « Voir la version actuelle » ouvre les captures du 16 décembre 2026, fixes même si le produit évolue. L’accueil de référence est rendu localement et le bureau utilise exclusivement des données fictives. Les fichiers `index*.png` et `app*.png` sont ces quatre références.

- `concept.html` contient le gabarit, les styles et les interactions du prototype. `architecture.py` produit le dessin SVG de la maison.
- `build.py` intègre le logo de la racine, les captures, les polices Space Grotesk et Manrope sous OFL et les icônes Lucide avec leurs notices. Les versions sont verrouillées. L’empreinte SHA-256 de référence de la page produite est `ea62f9972f9ee6787f8d45db805768db02f8da4f2ab184a6d68eedab8be6a42c`.
- `qa.py` utilise Playwright Python et Chromium. Sur un poste équipé, exécuter `python3 -B qa.py`. Pour un Chromium système, renseigner `BP_TEST_CHROMIUM` avec le chemin de son exécutable. Les requêtes sont interceptées localement. Le contrôle écrit les captures et `controls.json`.
- Le prototype comprend les références pour comparaison. Ne pas publier ce fichier autonome à la place du logiciel. Extraire uniquement les composants utiles, alléger l’illustration, servir les ressources localement et conserver les actions réelles.

## Repères graphiques

| Élément | Proposition |
| --- | --- |
| Identité | Phénix et grue, nom écrit BatiPilot. Garder la silhouette et le crochet lisibles. Étudier une version compacte pour l’icône et une signature horizontale pour l’app et les documents. Aucune variante n’est adoptée. |
| Couleurs | Nuit `#09162A`, encre `#0C1A2E`, cuivre clair `#FFAB70`, fonds de travail `#F3F6FA`, texte secondaire `#52647A`, progression `#267761`. Sur fond clair, foncer le cuivre des petits textes. |
| Typographie | Space Grotesk pour les titres et les indicateurs, Manrope pour les textes et commandes. Contrôler les accents, les chiffres et les espaces insécables des montants en français. |
| Composants | Espacements cohérents, pictogrammes au trait, boutons principaux de 46 à 56 px, cartes arrondies. Une seule action principale par bloc. Vérifier la lisibilité en extérieur, le focus et la réduction des animations. |
| Thème | Accueil et navigation bleu nuit, espace de travail clair. Un thème sombre complet reste une piste à étudier après la recette du thème clair. |

## Ordre de réalisation proposé à la reprise

1. **Accueil.** Vérifier les changements depuis la base Git puis créer une branche d’intégration depuis le dernier `main`. Commencer par le premier écran de `index.html`. Titre proposé « Du premier devis au chantier livré. » Prioriser « Démarrer mon essai » et « Voir la démo ». Afficher les 30 jours gratuits sans carte et les 29,90 € HT par mois, après vérification de l’offre active. Conserver l’accès aux guides, à la facturation électronique, à la connexion, aux liens profonds et aux mentions légales. Reprendre le dessin et la galerie devis, terrain, règlements. Préserver le suivi des campagnes et le consentement.
2. **Tableau de bord.** Repérer `pgDashboardPro` dans `app.html`. Remplacer les commandes « Créer » répétées par « Nouveau devis » et une priorité contextualisée. Exemple fictif de 2 400 € échus sur 8 400 € à encaisser. Gérer aussi les cas sans retard, sans données, hors connexion ou sans droit de lecture. Conserver les détails de marge accessibles et l’alerte visible en cas d’incertitude. Ne jamais préparer un montant depuis les valeurs d’exemple. Une relance externe exige un contrôle humain.
3. **Terrain.** Accès et retour explicites en préservant le contexte. Montrer chantier, avancement, tâches du jour, note et photo. Distinguer tâches terminées et avancement du chantier. Afficher l’état réel de sauvegarde et de synchronisation. Tester le clavier, les autorisations photo, le réseau interrompu et la reprise.
4. **Extension progressive.** Décliner les composants sur les devis, factures, planning et métrés. Intégrer les suggestions des quatre assistants au bon endroit, sans masquer les commandes. Conserver les permissions et tous les modules que la maquette abrège. Ne pas réutiliser les simulations pour des opérations métier.
5. **Recette et publication ultérieure.** Tester 320, 360, 375, 390, 412, 430, 768, 1024 et 1440 px, clavier, zoom, contraste, focus, iOS et Android. Refaire les parcours A à F, comparer LCP, CLS, INP et poids, vérifier le cache, les PDF et les modes hors ligne. Utiliser les contrôles de [reprise](../REPRISE.md) et établir la procédure de retour à la version précédente avant toute livraison.

## Limites de la démonstration

Le devis recalcule une ligne HT à prix fictif. La relance et le copilote sont des exemples. Les notes et cases cochées disparaissent au rechargement. Caméra, inscription, stockage, paiement, envoi et appels IA sont absents de la maquette. Les contrôles portent sur ses trois vues sous Chromium. Ils ne qualifient ni les services réels ni l’accessibilité complète du logiciel.

**Première action à la reprise** — relire ce document et [les actions en attente](../NEXT_ACTIONS.md), comparer la dernière branche principale à la référence et faire une capture de l’accueil à 390 × 844 avant de modifier le premier écran. La décision sur le logo est indépendante de cette première étape.
