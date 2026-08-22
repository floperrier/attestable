# Spec v1 — Relevé public et contrôle CI

## Problem Statement

Une organisation française qui exploite un service en ligne grand public est
soumise, depuis le 28 juin 2025, à une obligation d'accessibilité numérique
assortie d'amendes réelles : jusqu'à 50 000 € par service non conforme, 25 000 €
pour l'absence de déclaration d'accessibilité, et des contrôles DGCCRF engagés
sans préavis depuis janvier 2026. Elle n'a aujourd'hui que deux options : ignorer
le sujet, ou commander un audit à 2 000-5 000 € qui devient partiellement obsolète
à la mise en production suivante.

Le problème n'est pas l'absence d'outils de test d'accessibilité — il en existe
beaucoup. C'est qu'aucun ne répond à la question réellement posée : « où en
suis-je, maintenant, et puis-je le prouver ? » Les outils existants produisent
des listes de violations techniques indexées sur leurs propres règles, sans
rattachement au référentiel qui sert de base au contrôle, et sans rien qui
puisse être opposé à une autorité.

## Solution

Un relevé automatisé qui parle la langue du contrôle : des non-conformités
rattachées aux critères RGAA numérotés, un score dont la définition est
défendable ligne à ligne, et un refus assumé de conclure à la conformité — que
seul un audit humain peut établir.

La v1 expose un unique moteur par deux faces :

1. **Une analyse gratuite publique.** On saisit une URL et une adresse email, le
   moteur crawle jusqu'à 20 pages, et un rapport listant les non-conformités par
   critère et par gravité s'affiche puis arrive par email.
2. **Une CLI empaquetée en Action GitHub.** Le même relevé, exécuté dans une
   intégration continue, qui échoue le build au-delà d'un seuil de gravité.

La seconde face est autant un canal de distribution qu'une fonctionnalité :
elle atteint le développeur là où il travaille, dans le fichier de workflow du
site qu'il maintient déjà.

## User Stories

1. En tant que responsable d'un site e-commerce, je veux connaître mon niveau de
   non-conformité RGAA sans commander d'audit, afin d'évaluer mon exposition
   avant un éventuel contrôle.
2. En tant que visiteur du site vitrine, je veux lancer une analyse en saisissant
   seulement une URL et mon email, afin d'obtenir un résultat sans créer de compte.
3. En tant que visiteur, je veux comprendre avant de lancer l'analyse quelles
   pages seront examinées, afin de ne pas croire que l'intégralité de mon site
   est couverte.
4. En tant que visiteur, je veux voir la progression du crawl page par page, afin
   de savoir que le traitement avance plutôt que d'attendre devant un écran figé.
5. En tant que visiteur, je veux recevoir un lien vers mon rapport par email, afin
   de le retrouver et de le transmettre sans avoir gardé l'onglet ouvert.
6. En tant que lecteur d'un rapport, je veux voir chaque non-conformité rattachée
   à son critère RGAA numéroté, afin de pouvoir la retrouver dans le référentiel
   officiel.
7. En tant que lecteur d'un rapport, je veux voir la règle axe qui a produit
   chaque constat, afin de pouvoir le reproduire moi-même dans mon navigateur.
8. En tant que lecteur d'un rapport, je veux voir sur quelles pages précises
   chaque non-conformité apparaît, afin de pouvoir la corriger.
9. En tant que lecteur d'un rapport, je veux voir le nombre d'occurrences par
   non-conformité, afin d'estimer l'ampleur du travail.
10. En tant que lecteur d'un rapport, je veux distinguer les non-conformités
    critiques, majeures et mineures, afin de traiter d'abord ce qui empêche
    réellement l'usage.
11. En tant que lecteur d'un rapport, je veux filtrer la liste sur les seules
    critiques, afin de me concentrer sur l'essentiel du risque.
12. En tant que lecteur d'un rapport, je veux comprendre comment mon score est
    calculé, afin de pouvoir le défendre ou le contester.
13. En tant que lecteur d'un rapport, je veux savoir quelle part du référentiel
    n'a pas été examinée, afin de ne pas prendre un score automatisé pour un
    verdict de conformité.
14. En tant que responsable légal d'un site, je veux que l'outil refuse de me
    déclarer conforme, afin de ne pas publier une déclaration insincère qui
    m'exposerait davantage que le silence.
15. En tant que développeur, je veux exécuter le même relevé en ligne de
    commande, afin de l'intégrer à mes propres outils.
16. En tant que développeur, je veux ajouter le contrôle à mon workflow CI en
    quelques lignes de YAML, afin de ne pas avoir à construire d'intégration.
17. En tant que développeur, je veux que le build échoue au-delà d'un seuil de
    gravité que je choisis, afin d'empêcher la mise en production d'une
    régression critique.
18. En tant que développeur, je veux voir les non-conformités dans la sortie de
    ma CI, afin de diagnostiquer sans quitter mon terminal.
19. En tant que développeur, je veux un code de sortie fiable et documenté, afin
    de scripter mon propre comportement autour du contrôle.
20. En tant que développeur, je veux distinguer un échec de contrôle d'une erreur
    d'exécution, afin de ne pas bloquer une mise en production sur une panne
    réseau.
21. En tant qu'exploitant du service, je veux qu'aucun crawl ne démarre avant
    qu'une adresse email ait été fournie, afin que ma facture de calcul ne soit
    pas offerte au premier venu.
22. En tant qu'exploitant du service, je veux limiter les analyses à une par
    adresse et par jour, afin de contenir l'abus sans authentification.
23. En tant qu'exploitant du service, je veux que les adresses IP privées et
    locales soient refusées, afin que le scanner public ne serve pas de relais
    vers des réseaux internes.
24. En tant qu'exploitant du service, je veux que `robots.txt` soit respecté et
    que le blocage soit affiché comme tel, afin de ne pas crawler ce qui m'est
    interdit.
25. En tant qu'exploitant du service, je veux conserver chaque relevé, afin de
    pouvoir en montrer un en exemple et de constituer l'historique dont dépendra
    la surveillance continue.
26. En tant que visiteur du site vitrine, je veux comprendre pourquoi une
    surcouche d'accessibilité ne rend pas un site conforme, afin de ne pas
    acheter la mauvaise solution.
27. En tant que visiteur du site vitrine, je veux connaître mes obligations
    légales et les échéances qui me concernent, afin de savoir si le sujet
    s'applique à moi.
28. En tant que visiteur du site vitrine, je veux voir un rapport d'exemple avant
    de fournir mon email, afin de juger de la valeur de l'analyse.

## Implementation Decisions

**Le moteur.** axe-core piloté par Playwright, en TypeScript (ADR-0003). Les
constats bruts sont indexés sur les règles axe puis rattachés aux critères RGAA
par une table de correspondance maintenue dans le projet. Cette correspondance
est un actif à part entière : c'est elle qui rend le score défendable, et elle
devra suivre les versions du RGAA et d'axe-core.

**Le périmètre du crawl.** `sitemap.xml` s'il existe, sinon parcours en largeur
depuis l'URL de départ, profondeur maximale 3, plafond de 20 pages. La promesse
commerciale est « vos 20 pages principales », jamais « les plus visitées » : le
crawler ne dispose d'aucune donnée d'audience et le produit se vend sur la
sincérité du constat.

**Le score.** Part des critères RGAA automatisables qu'aucune page ne viole, sur
100 (ADR-0001). Un critère échoue dès qu'une seule page le viole. Calculé par
une fonction pure prenant un Relevé, isolée du reste pour être testée
exhaustivement.

**Le refus de conclure.** Aucun état « conforme » n'est atteignable par un
relevé (ADR-0002). Le rapport affiche systématiquement la part du référentiel
non examinée.

**La persistance.** Postgres, trois entités : `site`, `releve`,
`non_conformite`. Un relevé est immuable une fois terminé. Aucune notion de
compte, d'utilisateur ni de propriété : l'email captif est stocké sur le relevé,
pas sur un acteur.

**L'exécution du crawl.** Asynchrone, hors du cycle requête/réponse : Playwright
et 20 pages ne tiennent ni dans la durée ni dans le poids d'une fonction
serverless. L'application web publie une demande dans une file ; un worker
conteneurisé la consomme et écrit le relevé. La progression est lue depuis le
relevé en cours, pas poussée par le worker.

**Les états du relevé.** En attente, en cours, terminé, partiel, et les échecs
qualifiés que la maquette a déjà prévus — bloqué par `robots.txt`,
authentification requise, injoignable. Un relevé partiel affiche son score en le
signalant explicitement comme non représentatif.

**La CLI et l'Action.** La CLI enveloppe le moteur sans logique propre. La
décision d'échec est une fonction pure de `(Relevé, seuil)`, où le seuil est une
gravité absolue (`fail_on: critical`) et non un delta. Codes de sortie
distincts pour « contrôle échoué » et « erreur d'exécution », afin qu'une panne
réseau ne bloque pas une mise en production.

**Les limites d'abus, au niveau de la frontière de confiance.** Email exigé avant
que le crawl ne démarre ; une analyse par adresse et par jour ; refus des plages
privées, de `localhost` et des redirections vers celles-ci ; respect de
`robots.txt`.

## Testing Decisions

Un bon test ici décrit un comportement observable de l'extérieur : « ce site a
tel score », « ce relevé fait échouer le build ». Aucun test ne doit connaître
la structure interne du moteur, la forme des objets axe, ni l'ordre du parcours.

**Site de fixtures.** Un petit site statique servi en local, aux violations
délibérées et connues à l'avance : image sans alternative, contraste
insuffisant, champ sans étiquette, hiérarchie de titres rompue, page conforme
témoin. Il porte aussi les cas de périmètre — `sitemap.xml` présent ou absent,
`robots.txt` interdisant une branche, profondeur supérieure à 3, plus de 20
pages.

**Le seam principal**, `analyser(url, options) → Relevé`, est exercé contre ce
site. Assertions sur le contenu du relevé : quels critères RGAA sont en échec,
sur quelles pages, avec quel score exact calculé à la main dans le test. C'est le
test qui rougit si la correspondance règle-critère ou la formule de score se
brise, et c'est le plus important du projet.

**Le calcul du score** est testé séparément sur des relevés construits à la
main, y compris les cas limites : aucun critère violé, tous violés, une seule
page fautive sur vingt, relevé partiel.

**La décision d'échec de la CLI** est testée comme une fonction pure sur des
relevés construits à la main, pour chaque seuil.

**Les protections de la frontière de confiance** sont testées explicitement :
URL pointant vers une adresse privée, redirection vers `localhost`, deuxième
analyse le même jour pour la même adresse, `robots.txt` interdisant l'URL de
départ.

Pas de framework, pas de fixtures partagées au-delà du site statique. Aucun test
n'appelle un site réel sur Internet.

## Out of Scope

Comptes et authentification. Facturation, plans et quotas. Surveillance
périodique et relevés récurrents. Historique de score et deltas entre relevés.
La notion de déploiement, le `max_drop` de la maquette, et les alertes de
régression par email — tous exigent un historique que la v1 ne constitue pas
encore. Génération de la déclaration d'accessibilité et du schéma pluriannuel.
Rapport PDF mensuel. Portefeuille clients, multi-tenant et marque blanche : la
forme du multi-tenant est la décision la plus coûteuse à défaire du projet et
l'ADR-0004 la diffère jusqu'à ce que le segment payant soit connu. Grille
tarifaire affichée sur le site vitrine : sans segment, il n'y a pas de prix à
afficher.

## Further Notes

**Le nom du produit n'est pas arrêté.** `A11yWatch` est le nom d'un produit
concurrent existant et de son org GitHub, ce qui interdit notamment de publier
l'Action sous ce namespace. `attestable.fr` est libre et candidat, sans
antériorité INPI visible — à vérifier sur `data.inpi.fr` avant dépôt. Le nom
apparaît dans les en-têtes des maquettes, l'expéditeur des alertes et le pied de
page des documents : à trancher avant la première ligne de code d'interface.

**Les maquettes sont dans `design/`** et font foi pour l'apparence. Elles
décrivent douze écrans dont la v1 n'en réalise que trois — l'analyse gratuite,
le rapport, le site vitrine — plus l'écran de progression du premier crawl. Les
tokens de couleur et de typographie sont extraits dans `design/TOKENS.md`.

**Une réserve d'accessibilité sur les maquettes elles-mêmes** : plusieurs gris
de la palette ne passent pas le AA en corps de texte sur fond blanc. Sur un
produit qui vend la conformité, l'interface doit être exemplaire ; à traiter
lors de l'implémentation des écrans, pas après.
