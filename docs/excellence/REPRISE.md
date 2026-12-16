# Reprise technique de BatiPilot

Version 5.4.0 en ligne le 16 décembre 2026, cache 48. [PR nº 12 fusionnée](https://github.com/Marco-web-cmd/marco-web-cmd.github.io/pull/12), commit applicatif 670b907, fusion c5d2e06. Voir [le journal de livraison](PROGRESS.md#livraison-540). Lire [les actions de reprise](NEXT_ACTIONS.md) et [l’inventaire](AUDIT.md).

## Architecture et frontières de confiance

- GitHub Pages et le CNAME servent les pages statiques. L’accueil, les ressources et la démo sont distincts de `app.html`. Le shell, les formulaires et l’état utilisateur sont encore concentrés dans ce fichier. Les modules métier de `assets` sont chargés par scripts. Les fichiers sont directement publiables, sans compilation du frontend. Le dépôt est public.
- Le navigateur utilise Supabase Auth et le SDK local pour PostgREST, les RPC et Storage. Les variables de session JS pilotent la vue. L’autorisation effective demeure de la responsabilité du serveur. L’identité de l’utilisateur connecté et celle du propriétaire de l’entreprise peuvent différer.
- Les règles d’accès se trouvent notamment dans `supabase/integral`. Les fichiers racine `migrations` gèrent notamment les liens client et la création transactionnelle du devis. Les fonctions Edge et routes de facturation sont réparties entre `supabase/functions`, `supabase/integral` et `einvoicing`. L’inventaire des sources ne reconstitue pas encore avec certitude toutes les versions déployées. Les propositions et exemples ne constituent pas une séquence de migrations prête à appliquer.
- `sw.js` précache les ressources statiques prévues. La restauration d’une page déconnectée ne garantit aucun accès aux fiches en ligne. Un nouveau devis garde une copie dans l’onglet suivant [les règles de récupération](DECISIONS.md). Pas de synchronisation automatique d’un engagement financier. L’ancienne file IndexedDB doit faire l’objet de tests complémentaires, notamment en cas de changement de rôle.
- Les traitements réseau nécessitent une session et les droits de l’entreprise. Les intégrations concernent notamment Stripe, Resend, OpenAI et SUPER PDP. Ne jamais déposer d’identifiants privés, pièces client, exports de base ou archives de service dans ce dépôt, y compris les preuves d’interface.

## Relations principales

Diagramme logique simplifié, incluant la migration terrain candidate. Les liens métier ne correspondent pas tous à des contraintes physiques.

```mermaid
flowchart LR
  auth[Utilisateur Auth] --> team[team_members]
  team --> owner[Entreprise du propriétaire]
  owner --> settings[settings]
  owner --> clients
  clients --> devis_docs
  clients --> chantiers
  devis_docs --> chantiers
  devis_docs --> factures_client
  factures_client --> paiements[Règlements et acomptes]
  chantiers --> materiaux
  chantiers --> bl_items
  chantiers --> time_entries
  employees --> time_entries
  chantiers --> ct_docs
  bl_items --> photos[Storage privé]
  stocks --> mouvements
  mouvements -. Débit explicite .-> bl_items
  factures_client --> ubl[UBL et journal de dépôt]
  ubl --> pa[Plateforme agréée]
```

`factures` désigne les achats et `factures_client` les ventes. Ne pas additionner les bons de commande projetés et les matériaux imputés sans rapprochement. Le calcul de marge est indicatif, même quand les coûts directs sont renseignés. Les contrôles et restrictions d’accès sont dans [AUTORISATIONS](AUTORISATIONS.md).

## Exécution locale et dépendances

Depuis la racine du dépôt, utiliser Node 24, Deno 2.9.9, Python 3.12 et un environnement Python isolé. Le serveur statique lancé à la main conserve les destinations réseau configurées dans le frontend. Pour la recette automatique, lancer directement les tests ci-dessous. Playwright démarre son serveur sur la boucle locale, intercepte les appels externes et utilise des identités fictives.

```sh
node tools/check-release.cjs
git ls-files -z '*.ts' | xargs -0 deno check --lock=tests/deno.lock --frozen --no-config
node --test --test-isolation=none tests/*.test.js einvoicing/*.test.mjs
for script in tests/*.cjs; do node "$script" || exit 1; done
npm ci --prefix tests/database --ignore-scripts --no-audit --no-fund
npm --prefix tests/database test
python3 -m pip install lxml==6.1.1 playwright==1.62.0 pypdf==6.21.4
python3 -m playwright install --with-deps chromium firefox webkit
curl -fsSL https://docs.oasis-open.org/ubl/os-UBL-2.1/UBL-2.1.zip -o /tmp/UBL-2.1.zip
python3 -B tests/validate_ubl.py /tmp/UBL-2.1.zip
BP_TEST_PDF=test-results/pdf python3 -B tests/browser_ultimate.py -v
BP_ENGINES=chromium,firefox,webkit python3 -B tests/viewports.py test-results
```

Pour comparer les temps à la référence, extraire le code public dans un dossier vide puis lancer le banc Chromium.

```sh
reference=$(mktemp -d)
git archive 94e4d18 | tar -xf - -C "$reference"
python3 -B tests/interaction.py test-results/mesures "$reference"
```

Pour une simple lecture statique, `python3 -m http.server 8000 --bind 127.0.0.1` sert le site à la racine. Avant une recette connectée, utiliser une copie privée, remplacer toutes les destinations Supabase, fonctions et contrôles d’hôte des URL signées, les redirections Auth et les origines CORS. Configurer les secrets uniquement côté serveur. Vérifier les destinations réseau avant d’ouvrir les écritures. Utiliser uniquement des identités fictives et des environnements de test des prestataires.

## Dépendances et licences

| Composant | Usage et contrôle |
|---|---|
| Supabase JS 2.120.1 UMD | Code distribué localement, empreinte vérifiée, [licence MIT](../../assets/vendor/supabase-LICENSE.txt). Actualiser l’empreinte et le cache avec chaque mise à jour. |
| DXF et DWG | Lecture DXF native limitée aux entités prises en charge. Convertisseur DWG WASM dwgdxf 2.1.0 téléchargé à la demande depuis jsDelivr avec contrôle d’empreinte. Voir [vérification antérieure](../ultimate-production.md), dont acadrust 0.5.5 MPL 2.0. Conserver l’accès au code source et les notices lors d’une redistribution. |
| PostgreSQL et Supabase | PostgreSQL 17 constaté. Le banc de tests utilise PGlite 0.6.3, figé dans tests/database/package-lock.json. Aucun export client requis. |
| Playwright, pypdf, lxml, OASIS | Dépendances de recette. Schéma UBL téléchargé et contrôlé par empreinte. Seuls les résultats nécessaires sont conservés. |
| Polices, illustrations, contenus et services | Avant cession, inventorier les licences des ressources distribuées, les contrats tiers, les droits sur le domaine, la marque et le code propriétaire. Un dépôt consultable publiquement ne prouve pas une licence commerciale. |

## Exploitation et coûts

Offre constatée à 29,90 € HT par mois, 30 jours d’essai sans carte. Aucun prix Stripe modifié. La réservation du proxy Intégral est de 65 000 microeuros par requête. Le modèle versionné est gpt-5.4-mini, avec comptage préalable et réponse bornée. Le budget partagé du code SQL est de 6 € par mois en abonnement Intégral et 0,75 € en essai. Ces enveloppes et la pondération interne des tokens ne constituent pas un relevé de consommation fournisseur.

Pour 100 abonnements payants sur un mois, la recette nominale est de 2 990 € HT. En supposant les 100 enveloppes IA entièrement consommées, le budget IA interne atteint 600 €. Il reste 2 390 € avant les coûts de paiement, hébergement, base, trafic, stockage, e-mails, PA, support, essais et autres charges. Ajouter 0,75 € de budget par essai consommé selon le mécanisme de période. Recalculer le coût réel avec les factures fournisseurs, les volumes, les contrats et la devise. Le bénéfice net, la marge réelle et le coût d’acquisition ne peuvent pas être déduits de ce seul exemple.

## Livraison et retour arrière

1. Vérifier le SHA de main, le dernier workflow Pages, la branche source du domaine, les versions Edge, les migrations et le statut des services. Identifier le dernier point de reprise horodaté et restaurable. Séparer sauvegarde SQL, objets privés, configuration et code des fonctions.
2. Restaurer dans une infrastructure isolée autorisée. Confronter les comptes, les politiques et les volumes, tester les lectures et la restauration des objets. Consigner le temps et la perte maximale observés en privé. Aucune durée garantie sans un essai de restauration.
3. Vérifier l’absence de conflit sur les numéros puis appliquer les deux candidats de `supabase/excellence` sur copie uniquement, selon [la procédure SQL](AUTORISATIONS.md). Tester l’application 5.3.9 et le candidat sur cette même révision. Qualifier les intégrations et les contrats Edge indépendamment. La CI vérifie les types avec Deno. Il reste à qualifier les versions déployées et leur exécution réelle.
4. Si les critères sont satisfaits, publier d’abord le backend compatible et vérifier les RPC avec le rôle attendu. Publier le site par le flux Pages existant, préserver CNAME et contrôler les quatre empreintes publiques, le cache et le passage d’un ancien client au nouveau. Lancer les parcours de contrôle sur des comptes dédiés. La CI de cette PR n’effectue aucune publication.
5. En cas de régression, arrêter les écritures touchées, revenir au frontend antérieur par un commit de rétablissement avec un numéro de cache inédit, puis contrôler le site servi. Republier séparément la version Edge antérieure si nécessaire. Examiner l’impact métier avant tout retrait de contrainte. Les scripts de retour SQL sont distincts. Aucune restauration générale par-dessus des transactions récentes. Rapprocher les mouvements et statuts auprès du prestataire avant toute nouvelle tentative de dépôt ou de paiement.
