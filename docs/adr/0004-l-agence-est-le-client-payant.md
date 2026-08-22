---
status: amended — l'agence est une hypothèse principale, plus un fait acquis
---

# Le segment payant reste indécidé ; l'agence est l'hypothèse principale

Ce projet ne choisit pas encore à qui il vend. Trois segments restent ouverts :
les **agences** qui livrent et maintiennent les sites d'autrui, les **équipes
produit internes** d'entreprises soumises à l'European Accessibility Act, et à
bien plus longue échéance le **secteur public**. La v1 — moteur, analyse
gratuite publique, CLI empaquetée en Action GitHub — est rigoureusement
identique pour les trois : aucune ligne de code ne dépend du segment. Le segment
ne mord qu'au palier payant, où il décide du prix, de la forme du multi-tenant
et de la marque blanche. On le tranchera en lisant qui installe l'Action, pas en
le devinant maintenant.

## Considered Options

**L'agence** a la cadence de déploiement qui justifie une surveillance continue
— la conformité ne dérive que quand quelqu'un déploie — et un risque
contractuel sur ce qu'elle livre. Elle apporte cinq à quinze sites par vente,
ce qui compte pour un fondateur seul, et elle peut refacturer avec marge. Mais
elle n'est pas la partie légalement responsable, donc l'argument le plus fort du
produit ne lui est pas adressé ; et beaucoup d'agences vendent déjà de l'audit
en jours-hommes, ce que l'outil concurrence.

**L'équipe produit interne** domine l'agence sur ces deux mêmes axes : même
cadence de déploiement, *et* elle est la partie responsable qui encourt
l'amende. Elle a donc le besoin et le budget. Elle a été écartée initialement
comme inatteignable sans force de vente — à tort, puisqu'une Action GitHub
installée par un développeur est précisément la façon dont un outil entre dans
ces entreprises.

**Le propriétaire de PME** a une obligation continue en droit — déclaration à
maintenir sincère, schéma pluriannuel étalé sur plusieurs années — mais un besoin
ressenti ponctuel, déclenché par la peur d'un contrôle puis oublié. C'est un
problème de rétention, pas d'absence de besoin.

**Le secteur public** est obligé depuis bien plus longtemps et dispose de
budgets, mais les marchés publics sont incompatibles avec une personne seule
sans références.

## Consequences

**Le portefeuille clients ne se construit pas.** C'est la seule pièce
réellement spécifique à l'agence : une équipe produit interne n'a pas de
portefeuille, elle a un site et vingt déploiements par semaine. La forme du
multi-tenant est la décision la plus coûteuse à défaire du projet, et rien
n'oblige à la prendre avant de savoir qui l'habite.

L'Action CI/CD, en revanche, est commune à tous les segments retenus et sert
aussi de canal de distribution. Elle entre en v1.

La dissymétrie tient dans tous les cas de figure : celui qui paie n'est pas
nécessairement celui qui est responsable. La déclaration d'accessibilité nomme
toujours le propriétaire du site, même lorsqu'un prestataire l'a générée.
