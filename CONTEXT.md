# Conformité RGAA

Surveillance continue de l'accessibilité numérique de sites web français, et
production des pièces que la loi exige d'eux. Le vocabulaire ci-dessous est
contraint par le RGAA et par le contrôle administratif : les mots ont un sens
juridique avant d'avoir un sens technique, et on ne les redéfinit pas.

## Language

**Crawl** :
Le parcours d'un site pour en découvrir et charger les pages.
_Avoid_: exploration, spider, scan

**Relevé** :
Le résultat d'un crawl complet : l'ensemble des non-conformités constatées à un instant donné. C'est un constat automatisé, jamais un audit.
_Avoid_: scan, audit, rapport, analyse

**Audit** :
L'examen humain des 106 critères RGAA, seul capable de conclure à la conformité. Le produit n'en réalise aucun.
_Avoid_: relevé, contrôle

**Non-conformité** :
Une violation constatée d'un critère RGAA, rattachée à une règle axe et à une ou plusieurs pages.
_Avoid_: erreur, bug, violation, issue, défaut

**Règle axe** :
Un test automatisé d'axe-core, identifié par son slug. Plusieurs règles peuvent concerner un même critère RGAA.
_Avoid_: test, check, contrôle

**Critère RGAA** :
L'un des 106 critères du référentiel, identifié par sa numérotation officielle (« 8.9 »). Environ un tiers est automatisable.
_Avoid_: règle, norme, point

**Gravité** :
Le classement d'une non-conformité en critique, majeure ou mineure, selon l'impact d'usage et non selon la difficulté de correction.
_Avoid_: priorité, sévérité, criticité

**Seuil de gravité** :
La gravité à partir de laquelle un relevé fait échouer un build. Il est absolu : il nomme une gravité, et ne se compare jamais à un relevé antérieur. Un site déjà fautif ne passe donc pas un build au motif qu'il ne s'est pas dégradé.
_Avoid_: seuil de sévérité, contrôle, budget, max_drop

**Score de conformité** :
La part des critères RGAA automatisables qu'un site ne viole sur aucune page, exprimée sur 100. Voir ADR-0001.
_Avoid_: note, indice, pourcentage, taux

**Relevé partiel** :
Un relevé dont le périmètre n'a pas pu être chargé en entier. Il porte un score, explicitement signalé comme non représentatif.
_Avoid_: relevé incomplet, relevé échoué

**Relevé bloqué** :
Un relevé qu'un `robots.txt` interdit dès son URL de départ : rien n'a été crawlé, et l'état le dit. Un site interdit n'est pas un site injoignable.
_Avoid_: relevé échoué, relevé en erreur

**Part non examinée** :
La part du référentiel qu'un relevé ne regarde pas, affichée à côté du score pour qu'un score plein ne se lise pas comme une conformité.
_Avoid_: couverture, taux de couverture

**Périmètre** :
L'ensemble des pages qu'un site autorise au crawl : URL de départ, profondeur, pages prioritaires.
_Avoid_: scope, portée, couverture

**Site** :
Un domaine ou sous-domaine surveillé comme une unité, avec son propre périmètre et son propre score.
_Avoid_: domaine, projet, propriété, client

**Déclaration d'accessibilité** :
Le document que la loi oblige à publier, énonçant le niveau de conformité réel. Le produit n'en génère que des brouillons.
_Avoid_: attestation, certificat, mention légale

**Schéma pluriannuel** :
Le document, également obligatoire, décrivant la trajectoire de mise en conformité sur plusieurs années.
_Avoid_: feuille de route, plan d'action

## Identifiants de code

Le code est en anglais (ADR-0007). Un terme du glossaire n'a qu'un seul
identifiant, celui-ci :

| Terme | Identifiant |
| --- | --- |
| Relevé | `Survey`, `survey()` |
| Non-conformité | `NonConformity` |
| Critère RGAA | `Criterion`, champ `criterion` |
| Règle axe | champ `axeRule`, `EXECUTED_RULES`, `criterionForRule()` |
| Gravité | `Severity`, valeurs `critical` / `major` / `minor`, ordre `SEVERITY_ORDER` |
| Seuil de gravité | `Threshold`, `failsThreshold()`, entrée `fail_on` |
| Crawl | `crawl()` |
| Périmètre | `scope` |
| Site | `Site` |
| Score de conformité | `score`, `Score` |
| Relevé partiel | champ `partial`, `representative` |
| Relevé bloqué | champ `blockedByRobots` |
| Part non examinée | `unexaminedShare` |
| Déclaration d'accessibilité | `AccessibilityStatement` |
| Schéma pluriannuel | `MultiYearPlan` |
| Agence | `Agency` |
| Client | `Client` |
| Portefeuille | `Portfolio` |

Les intitulés des critères, la sortie de la CLI et les verbes de commande
restent en français : ils sont lus par l'utilisateur, pas par le compilateur. Le
site de fixtures relève du même principe : il imite un site français, et ses
pages portent donc des noms français.

## Acteurs

**Agence** :
Un prestataire qui livre et maintient les sites d'organisations tierces, et qui porte le risque contractuel de leur conformité.
_Avoid_: compte, organisation, tenant, revendeur

**Client** :
L'organisation propriétaire d'un site surveillé. C'est elle qui est légalement responsable de sa déclaration, qu'elle exploite le site elle-même ou qu'elle en délègue la maintenance.
_Avoid_: utilisateur, compte, entreprise, tenant

**Portefeuille** :
L'ensemble des clients d'une agence et de leurs sites, vu comme une seule unité de suivi et de facturation.
_Avoid_: espace, organisation, groupe
