# Le crawl tourne dans un job Cloud Run, déclenché à la demande, sans file

Un relevé est exécuté par un job Cloud Run en `europe-west9`, en environnement
d'exécution de deuxième génération, à partir d'une image contenant Playwright et
son Chromium. Le job exécute `packages/moteur` sans modification : c'est le même
code que la CLI, avec un vrai navigateur local. Il est déclenché à la demande par
l'application web au moment où le relevé est créé, écrit son résultat
directement en base — l'URL Neon lui vient du Secret Manager, voir l'amendement
plus bas — et il n'y a pas de file : à cinq à vingt relevés par jour, il n'existe jamais deux
crawls concurrents, et une file ne découplerait rien puisqu'aucun worker
permanent n'existe. Un relevé resté « en cours » plus de quinze minutes est
basculé en échec au moment où la page de progression le lit, sans ordonnanceur.

Le critère de choix était le coût total à volume nul, à exploitation nulle, et
en UE. Cloud Run et Scaleway Serverless Jobs sont les deux seules options qui
satisfont les trois en faisant tourner le moteur tel quel : environ 937 relevés
par mois dans le palier gratuit pour la première, 744 pour la seconde. Cloud Run
l'emporte parce que Scaleway impose gVisor, dont la documentation admet ne pas
gérer le copy-on-write à la création de sous-processus — la mémoire consommée y
est proportionnelle au nombre de sous-processus, et Chromium est multi-processus.
Les détails chiffrés et les sources sont dans `docs/recherche/execution-du-crawl.md`.

## Considered Options

**Vercel Sandbox en `cdg1`** était le candidat évident, l'application vivant sur
Vercel. Il échoue deux fois. L'allocation contraignante en Hobby n'est pas la
mémoire mais l'Active CPU, cinq heures par mois, soit trente-sept relevés si
Chromium sature le processeur et cent cinquante s'il ne l'utilise qu'au quart ;
au-delà, la création de Sandbox est suspendue pour trente jours. Et Vercel ne
documente le navigateur dans Sandbox nulle part en première partie : aucune
occurrence de Playwright ou de Chromium dans `vercel/sandbox`, aucune image
managée n'en contient, et la seule image Sandbox écrite par Vercel pose
`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`.

**Playwright dans une fonction Vercel** est exclu par les chiffres : le recours
habituel, `playwright-core` avec `@sparticuz/chromium`, tourne quatre à huit fois
plus lentement qu'en local, et les fonctions Hobby plafonnent à trois cents
secondes. Vingt pages n'y tiennent pas.

**Un navigateur distant** — Browserbase en `eu-central-1`, Steel, Browserless —
fonctionne et coûte une vingtaine de dollars par mois, mais impose de réécrire
le moteur autour de `connectOverCDP`, alors que la valeur du projet est que le
même moteur tourne en CLI, en CI et en production.

**Cloudflare Browser Run** est le moins cher en apparence et le plus coûteux en
réalité : dix minutes par jour en gratuit, soit deux relevés, et un runtime
Worker qui impose la seule vraie réécriture, avec un `@cloudflare/playwright`
qui suit une version de Playwright antérieure à celle que le projet épingle.

**GitHub Actions comme exécuteur** est écarté par contrat et non par le prix :
les conditions des produits additionnels interdisent sur les runners hébergés
toute activité sans lien avec la production, le test ou la publication du projet
logiciel du dépôt, et les offres de service commercial bâties sur Actions.

## Consequences

Le déploiement du moteur devient une image conteneur poussée depuis la CI, et
un projet GCP avec facturation activée est nécessaire même pour rester dans le
palier gratuit. C'est le prix de la seule option qui ne touche pas au moteur.

Deux choses restent à mesurer avant de considérer cette décision comme acquise,
parce qu'aucune source primaire ne les donne : le démarrage à froid d'une image
Playwright d'environ 1,5 Go sur Cloud Run, et le bon fonctionnement de
l'injection d'axe-core dans cet environnement — `@axe-core/playwright` ouvre une
page vierge et agrège les résultats de toutes les frames, ce que certains
environnements contraints refusent. Si l'agrégation cross-frame casse,
`setLegacyMode()` la désactive et ne coûte que les non-conformités situées dans
des iframes cross-origin, qu'aucun critère de la table de correspondance
n'utilise aujourd'hui.

Sans file, il n'existe aucun réessai : un relevé qui échoue est un relevé
échoué, et l'utilisateur relance. C'est acceptable pour une analyse gratuite et
ça ne le sera plus quand un client payant attendra un relevé quotidien — c'est
à ce moment-là qu'une orchestration durable devient justifiée, pas avant.

## Amendement : les deux inconnues, mesurées

Le job existe, en `europe-west9`, en deuxième génération, avec 2 Gio et 2 vCPU,
à partir d'une image d'environ 1,5 Gio. Les deux choses que cette décision
laissait à mesurer le sont.

**Le démarrage à froid ne coûte pas ce qu'on craignait.** La première exécution
d'un job neuf — donc image tirée à froid — a duré six secondes et demie de bout
en bout pour un relevé d'une page, l'écriture en base arrivant quatre secondes
après le début de la tâche. Cloud Run diffuse les couches de l'image au lieu de
les attendre, et le poids de l'image ne se paie pas comme un téléchargement.

**L'injection d'axe-core fonctionne telle quelle.** Le relevé produit dans le
conteneur est le même que celui produit en local sur la même cible : même score,
même non-conformité, même critère. L'agrégation cross-frame n'a pas cassé, et
`setLegacyMode()` reste inutile.

**Le plafond de vingt pages tient largement.** Un relevé complet — vingt pages,
le plafond du périmètre — a été produit en quarante-deux secondes, déclenché par
l'application elle-même : huit secondes entre la demande enregistrée et le
démarrage du job. Le plafond de quinze minutes de la tâche n'est donc pas la
contrainte, et rien ne justifie de le relever.

Ce qui n'est toujours pas mesuré : un site lent ou volumineux, où les vingt
pages ne se chargent pas en quelques secondes. C'est là, et pas sur le nombre de
pages, que le plafond de quinze minutes se jouera.

## Amendement : les secrets sous clé, et une identité qui n'a qu'eux

L'URL Neon et la clé Resend ne sont plus des variables en clair sur le job.
Elles vivent dans le Secret Manager, répliquées en `europe-west9` comme le job,
et le conteneur les reçoit par référence de version. `gcloud run jobs describe`
ne montre plus aucun mot de passe, et une rotation devient une nouvelle version
du secret plutôt qu'une modification du job.

Le second geste comptait autant que le premier. Le job tournait sous le compte
de service Compute par défaut, qui porte `roles/editor` sur tout le projet : y
mettre un secret sous clé aurait été cosmétique, puisque la même identité pouvait
lire tous les autres. Le job a désormais la sienne, `crawl-job`, qui ne détient
que `roles/secretmanager.secretAccessor` sur ces deux secrets — et rien d'autre,
nulle part.

Deux identités, deux rôles, et aucune n'est celle de l'autre : `crawl-trigger`
peut lancer le job sans rien lire, `crawl-job` peut lire ses secrets sans rien
lancer.

`APP_URL` reste une variable en clair : c'est une adresse publique, et la mettre
sous clé confondrait la configuration avec le secret.
