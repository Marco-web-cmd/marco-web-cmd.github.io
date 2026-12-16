# Journal de livraison
- 16 décembre 2026 · Phase zéro. Clone propre de main 94e4d18, branche dédiée. Inventaire public et métadonnées Supabase en lecture seule. Pas de modification distante. Première passe de tests dans TEST_RESULTS. Finances prioritaires.
- c66a8b0 · initialisation de la mémoire.
- Lot finances · app.html, tests/finance.test.js et smoke-test.cjs. Alignement des lignes au centime et de la TVA avec le calcul numérique de la RPC. Acompte appliqué au solde, au statut, à la relance, à l’imprimé et au CSV. Garde de version sur les règlements, verrou de double clic et conservation des saisies. Texte des pièces encodé à l’impression.
- aad8eef · correctifs financiers locaux.
- Lot base · tests/database et supabase/excellence. Banc temporaire A/B et matrice dans AUTORISATIONS.md. Index candidat en attente de recette avant toute mise en service.
- 44558c2 · banc SQL et index réversible candidat.
- Lot devis et métrés · correction FIN5, PLAN1. La lecture PDF/image du devis réutilise BPDocumentRead, consentement et choix des prestations sans prix proposé. Le lecteur CAO et le métré local restent dans le formulaire. Le calcul du coût direct et de la vente HT est facultatif. Ne pas confondre les points manuels calibrés avec des cotes certifiées.
- 0d6ab6f · correctifs de devis et métré publiés sur la branche dédiée.
- Candidat 5.4.0-rc.1, SW 48 · contrôles du formulaire mobile, navigation clavier et libellés, visibilité de l’inscription, aide sans dépendance au décodage Cloudflare. Mise en cache locale du SDK Supabase 2.120.1 strictement identique au code UMD précédemment reçu sur le CDN. Licence MIT jointe. Précache atomique pour conserver le worker précédent en cas d’échec et limiter les entrées aux ressources prévues.
