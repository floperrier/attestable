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

**Score de conformité** :
La part des critères RGAA automatisables qu'un site ne viole sur aucune page, exprimée sur 100. Voir ADR-0001.
_Avoid_: note, indice, pourcentage, taux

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

## Qui paie, qui est responsable

**Agence** :
Le client payant : un prestataire qui livre et maintient les sites d'organisations tierces, et qui porte le risque contractuel de leur conformité.
_Avoid_: compte, organisation, tenant, revendeur

**Client** :
L'organisation propriétaire d'un site surveillé, cliente de l'agence et jamais du produit. C'est elle qui est légalement responsable de sa déclaration.
_Avoid_: utilisateur, compte, entreprise, tenant

**Portefeuille** :
L'ensemble des clients d'une agence et de leurs sites, vu comme une seule unité de suivi et de facturation.
_Avoid_: espace, organisation, groupe
