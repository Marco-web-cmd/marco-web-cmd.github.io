# Preuves de recette du 16 décembre 2026

Captures locales avec données fictives et services simulés. Référence 94e4d18 et interface candidate c6fa1cd. Les modifications de typage et de contrôle Edge de 9eab9cb ne changent pas le rendu du navigateur. Les dates natives peuvent apparaître au format américain du navigateur de test.

| Écran Chromium, 320 px | 5.3.9 | 5.4.0-rc.1 |
|---|---|---|
| Inscription | [Avant](avant-320-inscription.png) | [Après](apres-320-inscription.png) |
| Connexion | [Avant](avant-320-connexion.png) | [Après](apres-320-connexion.png) |
| Devis | [Avant](avant-320-devis.png) | [Après](apres-320-devis.png) |
| Totaux | [Avant](avant-320-total.png) | [Après](apres-320-total.png) |
| Facture pendant la saisie | [Avant](avant-320-facture.png) | [Après](apres-320-facture.png) |
| Terrain | [Avant](avant-320-terrain.png) | [Après](apres-320-terrain.png) |

### Reproduire un métré

Dans [Plans et métrés](apres-390-metre.png), ouvrir [la pièce en L](piece-L.png) dans le lecteur local puis importer [le relevé](releve-L.json). Cliquer sur « Remplacer la saisie par ce relevé » et relancer le calcul. La ligne horizontale isolée mesure 2,50 m, soit 100 pixels. Le polygone correspond à une pièce de 5 × 4 m diminuée d’un carré de 2 × 2 m. Avec la hauteur initiale de 2,50 m, le sol fait 16 m², le volume 40 m³ et les murs 45 m². [Après correction de la hauteur à 3 m](mesure-apres-reprise.png), le volume atteint 48 m³ et les murs 54 m². Contrôle négatif avec le [rectangle de 20 m²](rectangle.png) à la même échelle, refusé pour la reprise du tracé en L. Conserver les octets originaux du PNG.

### Imprimés de test

[Devis](devis-fictif.pdf) · [Facture brouillon](facture-fictif.pdf) · [Aperçu UBL](apercu-ubl-fictif.pdf) · [Bon de préparation](bon-preparation.pdf) · [Fiche interne](fiche-chantier.pdf)

Ces cinq PDF proviennent de scénarios de démonstration distincts. Aucune émission fiscale, commande ni transmission.

### Mesures brutes

[Avant, Chromium et Firefox](matrice-avant.json) · [Avant, WebKit](matrice-avant-webkit.json) · [Après, trois moteurs](matrice-apres.json) · [Comparaison des performances sur 18 chargements](interaction.json) · [Méthode](../TEST_RESULTS.md)

La matrice mesure les débordements. Utiliser uniquement le dernier fichier de comparaison pour les temps médians. La CI dépose aussi les captures du candidat pendant sept jours.
