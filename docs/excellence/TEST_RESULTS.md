# Preuves et reproductibilité
Base 94e4d18, 16 décembre 2026. Node 24.22.3, Python 3.12, Playwright 1.62, Chromium système.
- node --test tests/*.test.js einvoicing/*.test.mjs a réussi sur les 15 fichiers initiaux. Les trois scripts tests/*.cjs ont rendu leurs sorties de contrôle.
- BP_TEST_CHROMIUM=/usr/bin/chromium python3 -B tests/browser_ultimate.py -v a réussi 5 tests en 23,867 s. Serveur local, Auth simulée, tiers bloqués et SW désactivé.
- Production limitée aux lectures publiques et métadonnées de configuration. Aucun compte réel testé.
