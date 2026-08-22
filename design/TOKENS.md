# Tokens de la maquette

Extraits de `A11yWatch FR.dc.html`. **Source de vérité pour toute UI** — ne pas
re-deviner une couleur à partir d'une capture d'écran, la prendre ici.

## Typographie

| Rôle | Famille |
|---|---|
| Interface, titres | `'Instrument Sans', Helvetica, Arial, sans-serif` |
| Chiffres, identifiants de build, code | `'IBM Plex Mono', monospace` |

Titres d'écran : 25px / 600 / `letter-spacing: -0.025em`. Titre héros du site
vitrine : 52px / 600 / `-0.038em`. Le resserrement négatif est systématique sur
les titres.

## Couleurs

| Rôle | Hex |
|---|---|
| Marque (liens, actions primaires) | `#2F5BD0` |
| Marque — survol / actif | `#22459C` |
| Texte principal | `#16191D` |
| Texte secondaire | `#3A4250` |
| Texte tertiaire | `#667080` |
| Texte atténué | `#7B8492` |
| Texte désactivé | `#9AA3B0` |
| Bordure | `#E4E7EB` |
| Bordure appuyée | `#D5DAE1` |
| Surface page | `#FAFBFC` |
| Surface encadré | `#F1F3F6` |
| Surface alternée | `#EDF0F3` |
| Critique — texte/icône | `#BE3A2F` |
| Critique — appuyé | `#9E2E24` |
| Critique — fond | `#FBEAE8` |
| Avertissement — texte | `#C08A14` |
| Avertissement — appuyé | `#8A6410` |
| Avertissement — fond | `#FDF3DF` |
| Conforme | `#1F7A4D` |

Contraste : `#7B8492` et plus clair ne passent pas AA sur fond blanc en corps de
texte — réservés aux libellés ≥ 18px ou aux éléments non textuels. Sur un produit
RGAA, c'est à vérifier avant de figer un composant.
