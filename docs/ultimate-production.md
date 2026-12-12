# Suivi BatiPilot Ultimate Production

Ce lot part de `6e67e7e`. Les branches `integral-autonomie-20261209`, `facturation-electronique`, `audit-fiabilite-ux-2026-12-04` et `batipilot-v2` sont des ancêtres de ce point de départ. Le site public a déclaré la version 5.3.6 le 11 décembre 2026. La version candidate locale est 5.3.7.

## Architecture et changements

| Composant | Existant et résultat du lot |
| --- | --- |
| Site public et PWA | `index.html` et les pages de présentation conduisent à `app.html`. Les appels à l’essai ouvrent l’inscription, avec transmission des seules valeurs de campagne autorisées. Les liens de connexion gardent leur destination. La vitrine montre une capture WebP de la démonstration de devis, sur données fictives. Le cache PWA passe à v45. |
| Compte et usage | Supabase Auth et les fonctions d’entreprise alimentent les pages de gestion. Le lot améliore les libellés, le focus et la fermeture clavier des modales. La recherche de stock préserve la saisie et le curseur. Le rendu traite comme texte les données affichées dans le stock, la fiche et les formulaires de chantier, le planning, l’approvisionnement et certains champs des réglages et en-têtes imprimés. |
| IA et plans | `chat-proxy-v2` et `bpAIRequest` relient les assistants au contexte métier. Le lecteur de plans inclut un parseur DXF et un convertisseur DWG dans un worker. Les tests existants couvrent des mesures synthétiques. La qualité métier des quatre agents, les métrés et la couverture des différents formats restent à vérifier sur des plans de recette autorisés. |
| Abonnements | L’entrée de déploiement `supabase/functions/billing-integral/index.ts` reprend la source Checkout v3 consignée dans la recette. Les crédits et paiements de l’instance active n’ont pas été testés lors de ce lot. |
| Facturation électronique | L’entrée `einvoicing/production-edge.ts` reprend la source de connexion versionnée avec action `verify`. Elle distingue une identité vérifiée d’un environnement de production confirmé. L’émission, la réception et l’e-reporting ont besoin d’une recette autorisée séparée. |
| Données | Les migrations et politiques RLS existantes apportent les contrôles d’isolation. Le lot n’applique aucune migration. Un test local vérifie que la route PA utilise l’identité authentifiée même si la requête fournit une autre identité. |

## Validation locale

```sh
node --test tests/*.test.js einvoicing/*.test.mjs
node tests/growth-smoke.cjs
node tests/product-smoke.cjs
node tests/smoke-test.cjs
BP_TEST_CHROMIUM="$(command -v chromium)" python3 -B tests/browser_ultimate.py -v
```

Deux scripts de fumée échouaient sur le point de départ, à cause des anciens prix et du nombre de points d’appel IA. Le contrat porte désormais sur 29,90 € par mois, un essai sans carte et les sept points d’appel via proxy existants. Le navigateur a exercé Android, iPhone, tablette paysage et ordinateur en émulation Chromium, une création de devis dans la démo et une édition de stock et une fiche de chantier sur données fictives. L’inscription est vérifiée jusqu’au formulaire avec session simulée. Les tests des adaptateurs Stripe et PA utilisent des réponses locales. La vérification navigateur ne vaut pas recette Safari ou smartphone physique.

## Mise en service et retour arrière

1. Relever les versions de GitHub Pages et des fonctions Supabase effectivement déployées. Contrôler qu’elles correspondent aux sources à remplacer. Utiliser une copie ou un projet Supabase de recette distinct avant d’appliquer des changements. Sauvegarder la base via les mécanismes Supabase et vérifier la restauration sur une copie.
2. Sur un projet de recette, utiliser deux entreprises distinctes, un propriétaire et un membre, puis vérifier inscription, confirmation, premier client, premier devis, premier chantier et isolation de lecture/écriture des tables, RPC et Storage. Mesurer le temps jusqu’au premier devis. Tester le mode terrain et le passage bureau/terrain sur appareils réels. Utiliser [la recette intégrale existante](../supabase/integral/RELEASE-GATE.md) pour les gardes et configurations.
3. Vérifier Stripe **Test** avec l’offre unique, la franchise, la facture, le renouvellement, le paiement échoué et la résiliation. Utiliser le bac à sable de la PA pour les documents fictifs. Valider séparément l’habilitation, l’état réglementaire et les flux BTP en production. Confirmer l’éditeur et les références fiscales sur une facture de recette avant publication.
4. Mettre à jour le site via le flux GitHub Pages autorisé et contrôler `/version.json`, l’accueil, l’inscription, les liens d’aide et la version du cache. Déployer séparément une fonction Edge seulement si sa version actuelle et sa recette ont été vérifiées. Pour revenir en arrière, publier un revert du lot en incrémentant de nouveau la version du service worker afin d’invalider les caches, et redéployer la révision Edge précédente validée. Conserver données et abonnements pendant l’opération.

Les clés Stripe Test, les comptes Supabase de recette et les autorisations PA restent nécessaires pour les recettes complètes. Ni paiement réel, ni transmission fiscale, ni déploiement ne sont attestés par ce lot. Les scénarios métier restants incluent les situations, retenues et corrections, ainsi que l’onboarding jusqu’au devis réel, le mode terrain authentifié et les tests multi-rôles de bout en bout.

## Risques et vérifications à reprendre

- **Élevé · rendu de données métier.** Des valeurs provenant de fiches, réglages et mouvements étaient intégrées directement aux chaînes HTML. Le lot encode les champs concernés selon leur contexte et vérifie au navigateur la restitution du texte dans le stock et la fiche chantier. La revue des autres surfaces HTML, imprimés et contenus dynamiques reste à terminer.
- **Élevé · isolation côté serveur.** Les tests locaux sur l’identité d’une connexion PA complètent la recette historique, mais la matrice RLS, Storage et RPC doit être rejouée avec les rôles et deux entreprises de recette dans le projet Supabase autorisé.
- **Mise en service réglementaire.** La consultation du calendrier et du registre DGFiP depuis cette session a retourné HTTP 403. La présence réglementaire de SuperPDP et le calendrier applicable restent à vérifier à la source lors de la recette. [Registre des plateformes agréées](https://www.impots.gouv.fr/je-consulte-la-liste-des-plateformes-agreees) · [Calendrier DGFiP](https://www.impots.gouv.fr/professionnel/questions/partir-de-quand-suis-je-concerne-par-la-reforme-de-la-facturation)

## Vérification DWG

Les deux binaires utilisés par le worker correspondent aux tailles et aux SHA-256 épinglés dans le dépôt. Le verrou Rust de `dwgdxf 2.1.0` pointe sur `acadrust 0.5.5`. L’archive de cette version, contrôlée contre le SHA-256 du verrou, déclare MPL 2.0, malgré la mention MIT dans la notice générique du convertisseur. L’interface indique désormais la licence de chaque composant et donne accès à son code source.

Le WASM épinglé a converti localement le plan public de test `dimassoc-perpendicular.dwg` (AC1027). L’extracteur BatiPilot a lu un objet de cotation linéaire de 77,52 mm bruts. Ce résultat porte sur un fichier témoin. Il faut confirmer l’échelle et le style de cote avant de réutiliser une valeur dans un métré ou un devis. Le test ne valide aucune lecture native de toutes les variantes DWG ou analyse exhaustive des pièces. [Convertisseur](https://github.com/ducflair/dwgdxf/tree/v2.1.0) · [Dépendance exacte](https://crates.io/crates/acadrust/0.5.5)

## V4 · Parcours Instagram et premier devis de démonstration

Le test part de l’accueil avec la cohorte réservée au lien de profil, ouvre directement l’onglet Devis, crée un devis fictif et vérifie l’accès au formulaire d’inscription. Les paramètres de campagne sont conservés sans transmettre de données personnelles à la démo. L’attribution d’une inscription exige toujours le consentement prévu dans le formulaire. Le délai de moins de cinq minutes est vérifié sur l’exercice de démonstration en Chromium mobile. L’inscription réelle et le premier devis authentifié restent à chronométrer dans le projet Supabase de recette.

Lien unique à vérifier dans le profil BatiPilot. [Page d’accueil attribuable à Instagram](https://bati-pilot.fr/?utm_source=instagram&utm_medium=organic_social&utm_campaign=bati_maestro&utm_content=episode_900000001)
