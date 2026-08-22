# Où exécuter le crawl du relevé

Recherche menée le 2026-08-22. Toutes les figures viennent de sources de premier
rang (documentation officielle, pages de tarifs officielles, code source,
issues du dépôt propriétaire). Les pages qui n'ont pas voulu s'afficher sont
signalées comme telles ; aucune valeur n'a été empruntée à un comparateur, un
agrégateur ou un billet de blog. La liste des figures non vérifiées est en fin
de document, avant le tableau des seuils.

Note de cohérence : l'ADR-0005 décide d'un déployable Node unique hébergé sur
une instance Scaleway. La question posée ici part d'une autre architecture
(Next.js sur Vercel Hobby + Neon Frankfurt + exécution du crawl ailleurs). Le
présent document ne tranche pas cette contradiction et n'écrit pas d'ADR.

## La charge, telle qu'elle est

Un relevé = jusqu'à 20 pages d'un site, crawlées par Playwright avec un vrai
Chromium, `@axe-core/playwright` exécuté sur chacune. 2 à 5 minutes d'horloge,
5 à 20 relevés par jour, jamais deux en même temps.

Unité de calcul retenue partout ci-dessous : **240 s d'horloge** (4 min, milieu
de fourchette), avec deux profils de ressources, parce que le seuil gratuit de
chaque option dépend directement du profil choisi :

| Profil | vCPU | Mémoire | Par relevé |
| --- | --- | --- | --- |
| A (minimum plausible pour Chromium) | 1 | 2 Go | 240 vCPU-s, 480 Go-s |
| B (confortable) | 2 | 4 Go | 480 vCPU-s, 960 Go-s |

Volumes : 5/jour = **150 relevés/mois**, 20/jour = **600 relevés/mois**.

Le moteur existe déjà : `src/analyser.ts` ouvre `chromium.launch()` du paquet
`playwright`, puis `browser.newContext()`, `context.newPage()`, `page.goto()`,
et passe la page à `new AxeBuilder({ page }).withRules(REGLES_EXECUTEES)`.
`src/rgaa.ts` ne fait aucun I/O. Rien dans ce code ne dépend d'un
environnement d'exécution particulier : c'est un processus Node avec un
Chromium local.

## Les options

### Vercel Sandbox, compte Hobby, région `cdg1`

Allocations Hobby, gratuites, par cycle de 30 jours
([Sandbox pricing and quotas](https://vercel.com/docs/sandbox/pricing), lu le
2026-08-22) :

| Ressource | Inclus Hobby |
| --- | --- |
| Sandbox Active CPU | 5 heures/mois |
| Sandbox Provisioned Memory | 420 Go-heures/mois |
| Sandbox Creations | 5 000/mois |
| Sandbox Data Transfer | 20 Go/mois |
| Snapshot Storage | 15 Go (à vie) |
| Sandboxes concurrentes | 10 |
| Durée max d'une session | 45 minutes |
| Débit d'allocation vCPU | 20-40 vCPU/min |
| Plafond machine Hobby | 4 vCPU / 8 Go / 32 Go de disque |

`cdg1` (Paris) fait partie des régions Sandbox disponibles, avec `iad1`
(défaut), `sfo1` et `cle1` — donc la résidence UE est atteignable.

Quelle allocation sature la première ? Pas la mémoire : le profil B consomme
0,267 Go-h par relevé, soit un plafond de ~1 575 relevés/mois. Pas les
créations (5 000). C'est **Active CPU**, et c'est là que la réponse devient
impossible à donner sans mesure : Vercel définit Active CPU comme « the amount
of time your code actively uses the CPU », l'attente d'I/O n'étant pas comptée.
Un crawl Chromium alterne réseau (non compté) et rendu/layout/calcul de
contraste (compté), dans une proportion que personne ne publie.

Bornes, profil B (2 vCPU, 240 s) :

| Utilisation CPU moyenne | Active CPU/relevé | Plafond gratuit |
| --- | --- | --- |
| 100 % | 0,133 CPU-h | ~37 relevés/mois |
| 50 % | 0,067 CPU-h | ~75 relevés/mois |
| 25 % | 0,033 CPU-h | ~150 relevés/mois |

Soit **1 à 5 relevés par jour**. À 20/jour, l'allocation est épuisée entre le
2ᵉ et le 8ᵉ jour, et alors « sandbox creation is paused until 30 days have
passed since you first used the feature ». Il n'y a pas de dépassement
facturable sur Hobby : ça s'arrête.

Deux obstacles supplémentaires, tous deux de premier rang :

**1. Hobby interdit l'usage commercial.**
[Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) (lu le
2026-08-22) : « **Hobby teams** are restricted to non-commercial personal use
only. All commercial usage of the platform requires either a Pro or Enterprise
plan. » La définition donnée est large : « any Deployment that is used for the
purpose of financial gain of **anyone** involved in **any part of the
production** of the project, including a paid employee or consultant writing
the code », avec « Receiving payment to create, update, or host the site »
parmi les exemples. Attestable vend un abonnement à des agences. La contrainte
« rester sur Hobby » et la contrainte « produit payant » sont incompatibles au
regard de ce texte, indépendamment de toute question de volume.

**2. Vercel ne documente Playwright ni Chromium nulle part dans Sandbox.**
Vérifié de quatre manières le 2026-08-22 :
- La page [Vercel Sandbox](https://vercel.com/docs/sandbox) ne mentionne ni
  navigateur, ni Chromium, ni Playwright, ni Puppeteer.
- La page [Images](https://vercel.com/docs/sandbox/concepts/images) énumère les
  cinq Vercel Managed Images (`universal`, `node`, `python`, `arch`, `ubuntu`) :
  aucune ne contient de navigateur.
- Recherche de code dans le dépôt `vercel/sandbox` (API GitHub) :
  `playwright` → 0 résultat, `chromium` → 0 résultat.
- Recherche `"@vercel/sandbox" playwright user:vercel` → 4 résultats, dont deux
  `pnpm-lock.yaml` d'exemples (`vibe-coding-platform`,
  `sandbox-voice-agent`) où Playwright n'apparaît pas dans le `package.json`,
  et surtout `vercel/turborepo`,
  `apps/factory/agent/lib/factory-image.ts` — une image de Sandbox écrite par
  Vercel, qui pose explicitement
  `export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`.

Autrement dit : le seul endroit où Vercel construit une image de Sandbox en
présence de Playwright, c'est pour empêcher le téléchargement du navigateur.
Aucun exemple Vercel ne fait tourner un navigateur dans un Sandbox. La chose
est probablement possible (Firecracker, root, `--with-deps`), mais elle n'est
pas soutenue par la documentation : ce serait le premier utilisateur à le
faire, sans page de doc à opposer en cas de panne.

Pour les Functions plutôt que Sandbox, Vercel documente au contraire
`puppeteer-core` + `@sparticuz/chromium-min` — un Chromium amputé, pas le vrai
Chromium exigé par la charge.

### Cloudflare Browser Run (ex Browser Rendering) + `@cloudflare/playwright`

[Limits](https://developers.cloudflare.com/browser-rendering/platform/limits/) et
[Pricing](https://developers.cloudflare.com/browser-rendering/platform/pricing/)
(lus le 2026-08-22) :

| | Workers Free | Workers Paid |
| --- | --- | --- |
| Browser hours | **10 minutes par jour** | 10 heures/mois incluses, puis 0,09 $/h |
| Navigateurs concurrents | 3 | 10 inclus, puis 2,00 $/navigateur/mois |
| Nouvelles instances | 1 toutes les 20 s | 3/s |
| Timeout d'inactivité | 60 s, extensible à 10 min via `keep_alive` | idem |

Le décompte : secondes sommées chaque jour, totaux journaliers additionnés en
fin de cycle, arrondi à l'heure la plus proche (≥ 1 800 s arrondit vers le
haut). Un dépassement sur le plan gratuit renvoie « Browser time limit exceeded
today » jusqu'au jour UTC suivant.

Seuil gratuit : **10 min/jour = 2 relevés/jour** à 4 min, 5/jour si le relevé
tient en 2 min, 2/jour s'il en prend 5. Le plafond est journalier, pas
mensuel : impossible de rattraper un jour creux.

Coût sur Workers Paid (5 $/mois) : 150 relevés/mois = 10 h = exactement
l'inclus → **5,00 $/mois**. 600 relevés/mois = 40 h → 5 $ + 30 × 0,09 $ =
**7,70 $/mois**.

Deux problèmes plus lourds que le prix :

**Réécriture obligatoire du moteur.**
[Playwright on Browser Run](https://developers.cloudflare.com/browser-rendering/platform/playwright/)
(lu le 2026-08-22) : `@cloudflare/playwright` est un fork ; le point d'entrée
n'est pas `chromium.launch()` mais `launch(env.MYBROWSER)` contre un binding ;
il exige `nodejs_compat` et une compatibility date ≥ 2025-09-15 ; la version
courante est `v1.3.0`, calée sur Playwright upstream `v1.58.2` alors que
`package.json` épingle `playwright@^1.62.1`. Surtout, le crawl doit s'exécuter
*dans un Worker*, pas dans un processus Node : `src/analyser.ts` devient un
second déployable, sur un second runtime, avec un second pipeline CI. C'est
exactement ce que le critère décisif de l'ADR-0003 (« un développeur seul doit
pouvoir déboguer son propre moteur ») écarte.

**Aucune maîtrise de la localisation.** La documentation Browser Run ne dit
rien de la région : les sessions tournent « on Cloudflare's edge network,
opening close to your users ». La
[Data Localization Suite](https://developers.cloudflare.com/data-localization/)
(lue le 2026-08-22), seul mécanisme documenté pour contraindre les centres de
données autorisés à déchiffrer et traiter le trafic, est un « Enterprise-only
paid add-on » et ne liste pas Browser Run parmi les produits couverts. Sur la
foi des sources de premier rang, on ne peut pas affirmer que le navigateur
tourne en UE. C'est disqualifiant pour la contrainte de résidence, même avec un
DPA.

### Browserbase

[Pricing](https://www.browserbase.com/pricing) (lu le 2026-08-22) :

| Plan | Prix | Heures navigateur | Concurrence | Dépassement |
| --- | --- | --- | --- | --- |
| Free | 0 $ | **1 h/mois**, 15 min/session max | 3 | — |
| Developer | 20 $/mois | 100 h | 25 | 0,12 $/h |
| Startup | 99 $/mois | 500 h | 100 | 0,10 $/h |

Régions listées : « Europe: EU Central, UK ». Aucune ville nommée. Le DPA
n'apparaît que sur le plan Scale.

Seuil gratuit : 1 h/mois = **15 relevés/mois** (à 4 min), soit 0,5/jour. Au
volume cible il faut le plan Developer, **20 $/mois** — l'option la plus chère
du lot, pour 40 h consommées sur 100 incluses.

Modification du moteur : une ligne (`chromium.connectOverCDP(url)` au lieu de
`chromium.launch()`), et `playwright` peut céder la place à `playwright-core`.

### Steel.dev

[Pricing](https://steel.dev/pricing) et
[docs.steel.dev/overview/pricinglimits](https://docs.steel.dev/overview/pricinglimits)
(lus le 2026-08-22) :

| Plan | Prix | Crédits | Tarif | Concurrence | Session max | Débit |
| --- | --- | --- | --- | --- | --- | --- |
| Launch | 0 $/mois + usage | 30 $ une fois, valides 90 jours | 0,10 $/h | 10 | 15 min | 60 req/min |
| Scale | 250 $/mois | 100 $/mois | 0,08 $/h | 100 | 1 h | 600 req/min |

Facturation « billed by minute, rounded up ». 150 relevés/mois = 10 h =
**1,00 $/mois** ; 600 relevés/mois = 40 h = **4,00 $/mois**. Les 30 $ de
crédits couvrent ~300 h, soit ~4 500 relevés, mais expirent au bout de 90
jours : gratuit pendant un trimestre à n'importe quel volume de la fourchette,
puis 1 à 4 $/mois.

C'est le moins cher des navigateurs-en-service, et la modification du moteur
est la même ligne de `connectOverCDP`. Mais **la page de tarifs ne nomme aucune
région** et la documentation de tarifs non plus : sur sources de premier rang,
la résidence UE n'est pas démontrable. Même verdict que Cloudflare.

### Google Cloud Run, `europe-west9` (Paris)

`europe-west9` est classé **Tier 1** dans
[Cloud Run locations](https://docs.cloud.google.com/run/docs/locations) (lu le
2026-08-22), avec la mention « Low CO2 ». C'est le seul point pour lequel une
liste explicite existe ; les régions Tier 2 européennes sont `europe-central2`,
`europe-west2`, `europe-west3` (Francfort), `europe-west6`, `europe-west10`,
`europe-west12`.

[Cloud Run pricing](https://cloud.google.com/run/pricing) (lu le 2026-08-22 —
la page ne s'affiche pas via récupération HTML normale ; les figures ci-dessous
ont été extraites du HTML brut de la page, dont le sélecteur de région reste sur
la valeur par défaut `us-central1`, elle-même Tier 1) :

| Modèle | Free tier mensuel | Tarif Tier 1 |
| --- | --- | --- |
| Services, request-based | 180 000 vCPU-s, 360 000 Gio-s, 2 M requêtes | 0,000024 $/vCPU-s, 0,0000025 $/Gio-s, 0,40 $/M requêtes |
| Services, instance-based | 240 000 vCPU-s, 450 000 Gio-s | 0,000018 $/vCPU-s, 0,000002 $/Gio-s |
| **Jobs** | **240 000 vCPU-s, 450 000 Gio-s** | 0,000018 $/vCPU-s, 0,000002 $/Gio-s |
| Worker pools | 384 204 vCPU-s, 728 744 Gio-s | — |

Et la phrase qui compte pour la région : « The free tier usage is aggregated
across projects by billing account and resets every month… The free tier is
applied as a spending based discount using Tier 1 pricing. » Le free tier n'est
donc pas réservé à certaines régions : il est *valorisé* aux tarifs Tier 1.
`europe-west9` étant Tier 1, il s'applique à sa valeur nominale.

Cloud Run **Jobs** est la forme juste : déclenché par API, sans requête HTTP à
maintenir ouverte, pas d'instance minimum, rien à arrêter.

Seuils gratuits, Jobs :

| Profil | vCPU-s/relevé | Go-s/relevé | Plafond CPU | Plafond RAM | **Gratuit jusqu'à** |
| --- | --- | --- | --- | --- | --- |
| A (1 vCPU / 2 Gio) | 240 | 480 | 1 000 | 937 | **~937 relevés/mois** |
| B (2 vCPU / 4 Gio) | 480 | 960 | 500 | 468 | **~468 relevés/mois** |

À 600 relevés/mois : gratuit en profil A. En profil B, 48 000 vCPU-s et
126 000 Gio-s facturables → 0,86 $ + 0,25 $ = **~1,11 $/mois**.

Le moteur tourne **sans modification** : c'est un conteneur Linux normal, avec
un vrai Chromium local. Le coût d'entrée est un Dockerfile et un appel d'API.

Stockage de l'image :
[Artifact Registry pricing](https://cloud.google.com/artifact-registry/pricing)
(lu le 2026-08-22) — 0 à 0,5 Gio-mois gratuit, puis 0,000136986 $/Gio-heure
(≈ 0,10 $/Gio-mois) ; les transferts « within the same location » sont gratuits,
donc un dépôt en `europe-west9` ne facture pas le pull.

### Fly.io, région `cdg`

[Pricing](https://fly.io/docs/about/pricing/) (lu le 2026-08-22). **Aucune
allocation gratuite de calcul** : la page ne cite comme gratuits que les 10
premiers certificats SSL, les 10 premiers Go/mois de snapshots de volumes, et
tout le trafic entrant. Les tables de prix sont sélectionnables par région et
la récupération n'a renvoyé qu'une fourchette bas/haut :
`shared-cpu-1x` 2 Go ≈ 0,00000413 $/s (bas) à 0,00000667 $/s (haut), soit
10,70 $ à 17,28 $/mois en marche continue.

[Autostop/autostart](https://fly.io/docs/launch/autostop-autostart/) (lu le
2026-08-22) : `auto_stop_machines = "stop"` + `auto_start_machines = true` +
`min_machines_running = 0` est le défaut de `fly launch`. Machine arrêtée = « you
don't pay for CPU and RAM ». Deux réserves de la doc elle-même : « Fly Proxy's
stop loop runs every few minutes and stops at most one Machine per region per
pass » — la machine survit donc quelques minutes payées après chaque relevé — et
le proxy « never creates or destroys Machines for you ».

Coût à 600 relevés/mois, borne basse : 144 000 s × 0,00000413 $ = **0,59 $** de
calcul, plus le rootfs des machines arrêtées à 0,15 $/Go/30 jours (une racine
Playwright fait plusieurs Go : compter 0,45 à 0,60 $), plus l'egress UE à
0,02 $/Go. Total **~1 $/mois**, jamais zéro, quel que soit le volume. Moteur
inchangé, `cdg` est Paris.

### Scaleway Serverless Jobs, `fr-par`

[Tarifs Serverless](https://www.scaleway.com/en/pricing/serverless/) (lu le
2026-08-22), Paris :

| | Free tier mensuel/compte | Au-delà |
| --- | --- | --- |
| Mémoire | 400 000 Go-s | 0,000002 €/Go-s |
| vCPU | 200 000 vCPU-s | 0,00001 €/vCPU-s |

Aucun frais par requête sur Jobs ni sur Containers (seules les Functions
facturent 0,15 €/M requêtes).

[Jobs limitations](https://www.scaleway.com/en/docs/serverless-jobs/reference-content/jobs-limitations/)
(revue du 2025-10-23, lue le 2026-08-22) :

| Ressource | Limite | Portée |
| --- | --- | --- |
| Définitions de job | 1 000 | Organisation |
| Runs parallèles | 400 | Organisation |
| Stockage éphémère | 10 Go | Run |
| CPU | 6 vCPU max | Run |
| Mémoire | 16 Go max | Run |
| Timeout | **24 h** | Run |
| Historique des runs | 60 jours | Run |

Défauts : **1 120 mvCPU / 2 048 Mo**. Plateforme imposée `linux/amd64`. Image
recommandée sous **2 Go**.

Seuils gratuits :

| Profil | vCPU-s/relevé | Go-s/relevé | Plafond CPU | Plafond RAM | **Gratuit jusqu'à** |
| --- | --- | --- | --- | --- | --- |
| Défauts (1,12 vCPU / 2 Go) | 268,8 | 480 | 744 | 833 | **~744 relevés/mois** |
| B (2 vCPU / 4 Go) | 480 | 960 | 416 | 416 | **~416 relevés/mois** |

À 600 relevés/mois : gratuit avec les valeurs par défaut (161 280 vCPU-s,
288 000 Go-s). En profil B : 88 000 vCPU-s + 176 000 Go-s facturables =
0,88 € + 0,35 € = **~1,23 €/mois**.

Registre :
[tarifs Container Registry](https://www.scaleway.com/en/pricing/containers/)
(lu le 2026-08-22) — images privées **0,027 €/Go/mois**, transfert sortant
intra-régional **gratuit**, entrant gratuit ; images publiques gratuites jusqu'à
75 Go. Une image Playwright de 1,5 Go coûte donc ~0,04 €/mois.

Moteur **inchangé**. Une réserve technique sérieuse, et elle est documentée :
Jobs isole avec **gVisor**, `/tmp` et `/dev` sont en mémoire (« writing a 100 MB
file to /tmp will increase the container's memory usage by the same amount »,
et ça compte dans la limite mémoire), le conteneur tourne en root mais avec
« privilege escalation disabled » et « all root capabilities dropped ». La page
[Containers sandbox](https://www.scaleway.com/en/docs/serverless-containers/reference-content/containers-sandbox/)
(revue du 2025-11-18) ajoute, pour le même gVisor : « Sandbox v2 currently does
not support copy-on-write when subprocesses are created, which means that the
memory usage of a container is proportional to the number of forked
subprocesses. » Chromium *est* un modèle multi-processus (zygote, un renderer
par page, GPU, réseau). L'empreinte mémoire réelle d'un Chromium sous gVisor
sans copy-on-write est la mesure à faire en premier sur cette option ; si elle
force 4 Go, le seuil gratuit tombe à ~416 relevés/mois et 20/jour coûte ~1,23 €.

### Scaleway Serverless Containers, `fr-par`

Même free tier, mêmes tarifs, et un choix de sandbox que Jobs n'offre pas :
**Sandbox v1** (« slower cold starts, but fully supports Linux system call
interface ») contre **Sandbox v2** (gVisor, démarrage plus rapide, sous-ensemble
de syscalls, pas de copy-on-write sur fork). Pour Chromium, v1 est le choix
défendable — au prix du démarrage à froid.

[Containers limitations](https://www.scaleway.com/en/docs/serverless-containers/reference-content/containers-limitations/)
(revue du 2025-09-17, lue le 2026-08-22), extraits utiles :

| Ressource | Limite |
| --- | --- |
| Durée max d'une requête HTTP | 10 s à **60 min** |
| Temps avant scale to zero | **15 minutes** |
| Temps avant scale down | 30 s |
| CPU | 70 à 6 000 mvCPU |
| Mémoire | 128 à 12 228 Mo |
| Disque temporaire | 24 000 Mio |
| Taille d'image décompressée recommandée | **1 Go** |
| Scale max simultané | 50 |

Défauts : 1 000 mvCPU / 2 048 Mo. Egress et ingress **gratuits**
([FAQ Containers](https://www.scaleway.com/en/docs/serverless-containers/faq/),
revue du 2026-02-17).

C'est le « temps avant scale to zero » qui tue l'option, parce que la
facturation se fait sur la durée de vie de l'instance et non sur celle de la
requête : la FAQ dit « Memory consumption: obtained by multiplying the memory
tier chosen by the container **run duration** », et son exemple chiffré part
d'une durée mensuelle de 30 000 000 s, c'est-à-dire une instance allumée en
permanence. Un relevé isolé fait donc payer ~4 min de travail + jusqu'à 15 min
d'attente = ~19 min, soit ~1 277 vCPU-s aux valeurs par défaut : le seuil
gratuit tombe à **~156 relevés/mois**, cinq fois moins que Jobs. À 20 relevés
étalés sur 12 heures, les intervalles dépassent 15 min et l'attente ne
s'amortit pas.

(La même FAQ affirme aussi « no upfront provisioning costs or charges for idle
capacity ». Les deux phrases ne se réconcilient pas sur sources de premier
rang ; voir la liste des non-vérifiés.)

### Railway

[Plans](https://docs.railway.com/reference/pricing/plans) (lu le 2026-08-22) :
pas de gratuit réel — plan Free avec « $1 free credit per month », Trial avec
un don unique de 5 $, **Hobby à 5 $/mois** incluant 5 $ d'usage. Tarifs :
RAM 10 $/Go/mois (0,000231 $/Go/min), CPU 20 $/vCPU/mois
(0,000463 $/vCPU/min), egress 0,05 $/Go, volume 0,15 $/Go/mois.

600 relevés/mois = 40 h : en profil B, 80 vCPU-h à 0,0278 $ = 2,22 $ et
160 Go-h à 0,0139 $ = 2,22 $, soit 4,44 $ d'usage — dans l'enveloppe des 5 $.
Mais ce calcul suppose une mise à l'échelle à zéro que **la page de tarifs ne
documente pas** ; en marche continue, 1 vCPU + 2 Go coûtent 40 $/mois. La page
ne dit rien non plus des régions. Plancher : 5 $/mois, garanti, ce qui la
place derrière Cloud Run et Scaleway sans compensation.

### Render

[Free instances](https://render.com/docs/free) (lu le 2026-08-22) : les
instances gratuites n'existent que pour Static Sites, Web Services, Postgres et
Key Value — « Other service types don't support Free instances ». Donc **ni
Background Worker, ni Cron Job, ni one-off Job en gratuit**. 750 heures
d'instance/mois, arrêt après 15 min sans trafic entrant, redémarrage « about one
minute », pas de disque persistant, pas de one-off jobs, pas de SSH.

La seule forme gratuite disponible serait donc de faire tourner un crawl de 4
minutes *dans une requête HTTP* d'un service web gratuit : ce n'est pas la forme
de la charge, et le timeout de requête n'est pas documenté sur cette page. La
page [render.com/pricing](https://render.com/pricing) ne s'est pas affichée
(seul le châssis du site est revenu) : les prix payants et la disponibilité de
Francfort restent non vérifiés. Option écartée sur la structure, pas sur le
prix.

### GitHub Actions comme exécuteur de crawl

Techniquement, ça marche.
[Limits](https://docs.github.com/en/actions/reference/limits) (lu le
2026-08-22) : exécution d'un job sur runner GitHub-hosted **6 heures** max,
1 500 événements de déclenchement/10 s/dépôt, 500 runs/10 s, concurrence 20 jobs
sur le plan Free. `workflow_dispatch` se déclenche par l'API REST.

Minutes :
[About billing for GitHub Actions](https://docs.github.com/en/billing/managing-billing-for-your-products/about-billing-for-github-actions)
(lu le 2026-08-22) — dépôts **publics** : runners standard gratuits, sans
plafond de minutes. Dépôts privés : 2 000 min/mois (Free), 3 000 (Pro/Team),
puis 0,006 $/min pour Linux 2 cœurs. Un relevé de 4 min plus le checkout et
l'installation du navigateur tourne autour de 6 min : 600 relevés = 3 600 min
→ dépôt privé Free, 1 600 min facturables = **9,60 $/mois** ; dépôt public,
0 $.

Le vrai disqualifiant n'est pas le prix, c'est le contrat.
[GitHub Terms for Additional Products and Features](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features)
(lu le 2026-08-22), section Actions, interdit sur les runners hébergés « any
other activity unrelated to the production, testing, deployment, or publication
of the software project associated with the repository where GitHub Actions is
used », ainsi que « the provision of a stand-alone or integrated application or
service offering Actions … for commercial purposes ». Crawler les sites des
clients d'une agence n'est pas la production, le test ni le déploiement du
logiciel du dépôt : c'est le produit vendu, exécuté sur l'infrastructure de
GitHub. Les mêmes conditions prévoient explicitement l'arrêt des jobs, la
restriction d'accès et la suspension du compte.

Second disqualifiant, sur la résidence :
[GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
(lu le 2026-08-22) indique seulement que les runners Windows et Ubuntu sont
« hosted in Azure » et n'offre aucun sélecteur de région pour les runners
standard. Aucune affirmation de résidence UE n'est possible.

## Les coûts cachés, chiffrés

### 1. Modification du moteur

Trois niveaux, et l'écart entre le premier et le troisième est le vrai coût de
cette décision.

**Zéro ligne.** Cloud Run Jobs, Scaleway Jobs, Scaleway Containers, Fly.io,
Railway, Render, GitHub Actions, Vercel Sandbox. Dans tous ces cas le crawl est
un processus Node avec un Chromium local, exactement ce que
`src/analyser.ts` fait aujourd'hui. Le coût est un Dockerfile (ou un
`npx playwright install --with-deps chromium` dans le job) et un appel de
déclenchement. Sur Vercel Sandbox il faut en plus une couche d'orchestration
(`Sandbox.create()`, envoi du code, `runCommand`, lecture de stdout) : pas une
réécriture du moteur, mais un composant de plus.

**Deux lignes.** Steel.dev, Browserbase : `chromium.connectOverCDP(endpoint)`
remplace `chromium.launch()`, et la dépendance `playwright` (qui télécharge
~1,5 Go de navigateurs à l'installation) peut céder la place à
`playwright-core`. Le reste de `analyser.ts` — contexte, page, `goto`,
`AxeBuilder` — ne bouge pas.

**Réécriture.** Cloudflare seulement. Pas un découpage en étapes (un Worker
peut tenir un crawl long en attendant des I/O), mais un changement de runtime :
`launch(env.MYBROWSER)` de `@cloudflare/playwright` au lieu de `chromium` de
`playwright`, un binding, `nodejs_compat`, une compatibility date, un second
déployable, un second pipeline, un second runtime à déboguer à 3 h du matin, et
un décalage de version (`@cloudflare/playwright` 1.3.0 suit Playwright 1.58.2
contre `^1.62.1` épinglé ici, avec `@axe-core/playwright` 4.13 au milieu).

### 2. Fiabilité de l'injection axe-core

Vérifié en lisant le paquet installé, `node_modules/@axe-core/playwright/dist/index.mjs`
(version 4.13.0), le 2026-08-22 :

```
310:  async finishRun(partialResults) {
313:    const blankPage = await context.newPage();
318:    await blankPage.evaluate(this.script());
319:    await blankPage.evaluate(await this.axeConfigure());
324:      await blankPage.evaluate(chunkResultString, chunk);
331:    return await blankPage.evaluate(axeFinishRun, {
334:      await blankPage.close();
```

Les besoins réels sur un navigateur distant sont donc : ouvrir une **seconde
page dans le même contexte**, y injecter la source d'axe-core par `evaluate`,
lui repasser les résultats partiels **en morceaux** (`chunkResultString`), et,
pour la collecte, `page.frames()`, `frame.evaluate`, `frame.evaluateHandle` et
`contentFrame`. Rien d'exotique, mais quatre API à la fois, dont deux
inter-frames.

Ce que `setLegacyMode()` abandonne, d'après le README du paquet (lu le
2026-08-22) : « axe will not open a blank page in order to aggregate results »,
et « cross-origin frame testing is disabled. The `frame-tested` rule will
report frames as untested ». Le README ajoute « Use `.setLegacyMode()` as a last
resort ».

Traduit dans le vocabulaire du produit : `frame-tested` n'est pas dans
`RATTACHEMENT` (`src/rgaa.ts`), donc aucune non-conformité ne disparaît de ce
fait. `frame-title` (critère 2.1) s'évalue sur l'élément `<iframe>` du document
parent, donc le critère 2.1 survit. Ce qu'on perd est précis : **toute
non-conformité située à l'intérieur d'un iframe cross-origin** — cartes
embarquées, lecteurs vidéo, widgets de consentement, formulaires de
téléservice. Sur un site de service public français, ce n'est pas anecdotique,
et un relevé qui rate ces pages n'est pas défendable devant un contrôle.

Recherche dans le dépôt propriétaire, `dequelabs/axe-core-npm`, le 2026-08-22 :
`connectOverCDP` → 0 issue, `CDP` → 0 issue, `cross-origin frame` → 0 issue,
`iframe playwright` → 0 issue. `legacyMode` → 2 issues, toutes deux fermées
(#429, erreur WebdriverJS ; #444, type de retour TypeScript), aucune sur les
navigateurs distants. Les issues ouvertes qui ressemblent à des problèmes
d'environnement (#1146 « Timed out receiving message from renderer », #1173
« Server terminated early », #1245 « status 127 ») concernent la CLI et
`web-apis`, pas le pont Playwright distant.

Conclusion honnête : **aucune preuve de premier rang que les environnements de
navigateur distant cassent l'agrégation par page blanche, et aucune preuve
qu'ils la préservent.** C'est la première chose à mesurer sur toute option
Cloudflare/Steel/Browserbase, et c'est un risque qui ne se présente pas du tout
sur les options à Chromium local.

### 3. Démarrage à froid d'une image Playwright d'environ 1,5 Go

Personne ne publie ce nombre. Ce qui existe en premier rang :

- [Playwright — Docker](https://playwright.dev/docs/docker) (lu le 2026-08-22)
  ne donne **aucune taille d'image**, aucune recommandation de pull ni de
  cache, seulement « it is recommended to always pin your Docker image to a
  specific version if possible ». L'image « includes Playwright browsers and
  browser system dependencies ». Alpine et musl sont explicitement non
  supportés, donc pas d'image mince. Variantes : `noble` (24.04), `jammy`
  (22.04), `resolute` (26.04). Aucune image « chromium seul ».
- La même page exige `--ipc=host` en Docker, sans quoi « Chromium can run out
  of memory and crash », et `--init` contre les zombies PID 1. Sur les
  plateformes gVisor (Scaleway Jobs, Scaleway Containers sandbox v2), on ne
  passe pas ce drapeau.
- Scaleway recommande **sous 1 Go** pour Containers (« to ensure faster
  deployment and better cold start performance ») et **sous 2 Go** pour Jobs.
  Une image Playwright officielle est nettement au-dessus du premier seuil.
- Vercel Container Registry impose une **couche compressée ≤ 500 Mo** et une
  image totale ≤ 15 Go
  ([VCR limits and pricing](https://vercel.com/docs/container-registry/limits-and-pricing),
  lu le 2026-08-22). Les navigateurs de Playwright arrivent dans une couche
  unique ; savoir si elle reste sous 500 Mo compressée est une mesure, pas une
  déduction.

**Le nombre doit être mesuré, plateforme par plateforme, avec l'image réelle.**
Aucun chiffre de démarrage à froid n'est inventé ici, et il ne faut pas en
budgéter un. La mesure utile est : temps entre l'appel de déclenchement et le
premier `page.goto()` réussi, répété après 24 h d'inactivité (cache de couches
froid) et immédiatement après (cache chaud). Sur une charge de 2 à 5 minutes,
30 s de démarrage à froid pèsent 10 à 25 % du temps d'horloge et se paient sur
toutes les options facturées à la durée.

### 4. Frais qui n'apparaissent que sur la facture

- **Vercel** : Sandbox Data Transfer — « Data your sandbox sends to the
  internet, plus all traffic to and from exposed ports, is billable » —
  0,15 $/Go après 20 Go (le téléchargement des pages crawlées est entrant,
  donc gratuit ; les écritures vers Neon sont sortantes). **Snapshot
  Storage** : la persistance est le défaut (« Persistence is the default »),
  donc un `Sandbox.create()` naïf par relevé accumule des snapshots contre un
  quota Hobby de 15 Go *à vie*, et 0,08 $/Go-mois sur Pro. Stockage VCR
  0,10 $/Go, sans allocation Hobby publiée.
- **Cloud Run** : stockage Artifact Registry au-delà de 0,5 Gio-mois ; egress
  Internet du job vers Neon Frankfurt, non tarifé sur la page Cloud Run.
- **Scaleway** : registre privé 0,027 €/Go/mois ; pull intra-régional et
  egress des Containers gratuits.
- **Fly.io** : rootfs des machines **arrêtées** à 0,15 $/Go/30 jours — une
  racine Playwright fait plusieurs Go, donc l'état « éteint » n'est pas
  gratuit ; volumes 0,15 $/Go/mois facturés même détachés ; egress UE
  0,02 $/Go.
- **Cloudflare** : concurrence au-delà de 10 à 2,00 $/navigateur/mois, moyennée
  sur les pics journaliers ; un dépassement du plan gratuit bloque le
  navigateur jusqu'au jour UTC suivant.
- **Steel / Browserbase** : bande passante proxy à 10 $/Go et 12 $/Go
  respectivement. Désactivé par défaut, mais une seule mauvaise configuration
  se lit sur la facture.
- **GitHub Actions** : les larger runners sont facturés « even when used by
  public repositories ».

## Figures que je n'ai PAS pu vérifier en source de premier rang

1. **Part d'Active CPU d'un crawl Chromium sur Vercel Sandbox.** Aucune source
   ne publie ce ratio. Le seuil « 37 à 150 relevés/mois » est un encadrement,
   pas une mesure.
2. **Unité d'Active CPU chez Vercel** : la doc dit « the amount of time your
   code actively uses the CPU, measured in hours » sans préciser si le temps est
   multiplié par le nombre de vCPU. Les calculs ci-dessus supposent que oui
   (vCPU-heures) ; si c'est du temps d'horloge CPU-occupé, les seuils Vercel
   doublent.
3. **Tarifs régionaux Sandbox pour `cdg1`.** Le tableau « Regional pricing » de
   la page Sandbox ne s'est pas affiché (contenu interactif), et la page
   [tarifs cdg1](https://vercel.com/docs/pricing/regional-pricing/cdg1) ne
   comporte aucune ligne Sandbox. Le multiplicateur Paris/`iad1` reste inconnu.
   Sans effet sur Hobby, qui est en allocation et non en tarif.
4. **Facturation du stockage VCR sur Hobby** : 0,10 $/Go est publié, aucune
   allocation incluse Hobby ne l'est.
5. **Tarifs Cloud Run propres à `europe-west9`.** La page
   `cloud.google.com/run/pricing` ne s'affiche pas par récupération normale ;
   les tarifs extraits du HTML brut correspondent à la valeur par défaut du
   sélecteur de région (`us-central1`). `europe-west9` est classé Tier 1 dans la
   doc des localisations, donc les tarifs Tier 1 devraient s'appliquer, mais le
   SKU Paris n'a pas été lu directement.
6. **Portée régionale du free tier Cloud Run** : « applied as a spending based
   discount using Tier 1 pricing » est la phrase exacte. Interprétée ici comme
   « s'applique partout, valorisé au tarif Tier 1 ». Ce n'est pas dit plus
   explicitement.
7. **Prix Fly.io de la région `cdg`** : tables sélectionnables par région, seule
   une fourchette bas/haut a été récupérée. Le calcul utilise la borne basse ;
   la borne haute multiplie par 1,6.
8. **Gratuité de l'egress sur Scaleway Serverless Jobs** : documentée pour les
   Containers (« Ingress/Egress: Free of charge »), pas trouvée pour Jobs.
9. **Facturation des 15 minutes d'attente avant scale to zero sur Scaleway
   Containers** : « Time before scale to zero: 15 minutes » (limitations) et
   « multiplying the memory tier chosen by the container run duration » (FAQ)
   impliquent qu'elles sont payées ; la même FAQ dit « no charges for idle
   capacity ». Irréconciliable en source de premier rang. Le seuil de
   ~156 relevés/mois pour Containers dépend de cette lecture.
10. **Railway** : mise à l'échelle à zéro et disponibilité d'une région UE —
    absentes de la page de tarifs.
11. **Render** : prix des instances payantes et disponibilité de Francfort —
    `render.com/pricing` n'a renvoyé que le châssis du site, deux tentatives.
12. **Localisation des navigateurs Cloudflare Browser Run** : non documentée.
    La Data Localization Suite est Enterprise-only et ne mentionne pas Browser
    Run.
13. **Régions Steel.dev** : aucune nommée, ni sur la page de tarifs ni dans la
    doc de tarifs/limites.
14. **Browserbase** : « EU Central » sans ville ; DPA listé uniquement sur le
    plan Scale.
15. **Taille de l'image Playwright** : aucun chiffre de premier rang n'existe,
    ni chez Playwright, ni chez Microsoft Artifact Registry via la doc.
16. **Démarrage à froid avec cette image** sur n'importe laquelle de ces
    plateformes : aucun chiffre de premier rang. À mesurer.
17. **Compatibilité de l'agrégation par page blanche d'`@axe-core/playwright`
    avec Cloudflare / Steel / Browserbase** : aucune déclaration de premier rang
    dans un sens ou dans l'autre, aucune issue dans `dequelabs/axe-core-npm`.
18. **Empreinte mémoire réelle de Chromium sous gVisor sans copy-on-write sur
    fork** (Scaleway Jobs, Containers sandbox v2) : le comportement est
    documenté, sa conséquence chiffrée ne l'est pas.
19. **Géographie des runners GitHub standard** : « hosted in Azure », sans
    région.

## Seuil de volume : où chaque option cesse d'être gratuite

Base : un relevé = 240 s d'horloge. « Gratuit jusqu'à » est en relevés par mois,
au profil indiqué. Rappel des cibles : 150/mois (5/jour) et 600/mois (20/jour).

| Option | Région UE | Moteur | Gratuit jusqu'à | Coût à 150/mois | Coût à 600/mois | Bloquant |
| --- | --- | --- | --- | --- | --- | --- |
| **Scaleway Serverless Jobs** `fr-par` | oui, Paris | inchangé | **~744** (défauts 1,12 vCPU/2 Go) · ~416 (2 vCPU/4 Go) | 0 € | **0 €** (défauts) · ~1,23 € (2 vCPU/4 Go) | mémoire de Chromium sous gVisor sans COW, à mesurer |
| **Cloud Run Jobs** `europe-west9` | oui, Paris | inchangé | **~937** (1 vCPU/2 Gio) · ~468 (2 vCPU/4 Gio) | 0 $ | **0 $** (profil A) · ~1,11 $ (profil B) | aucun identifié |
| Scaleway Serverless Containers `fr-par` | oui, Paris | inchangé | ~156 (attente de 15 min facturée) | ~0 € | ~5 € | 15 min d'attente avant scale to zero ; image recommandée < 1 Go |
| Fly.io `cdg` | oui, Paris | inchangé | **0** (aucune allocation gratuite) | ~0,6 $ | ~1,0 $ | jamais gratuit ; rootfs des machines arrêtées facturé |
| Steel.dev Launch | non documentée | 2 lignes (CDP) | ~4 500 sur 90 jours, puis 0 | 1,00 $ | 4,00 $ | aucune région documentée |
| Cloudflare Browser Run | non documentée | réécriture Worker | **~60** (10 min/jour, plafond journalier de 2) | 5,00 $ | 7,70 $ | localisation non documentée ; DLS Enterprise-only |
| Browserbase | « EU Central » | 2 lignes (CDP) | **~15** (1 h/mois) | 20 $ | 20 $ | le plus cher ; DPA sur Scale seulement |
| Vercel Sandbox Hobby `cdg1` | oui, Paris | inchangé + orchestration | **~37 à 150** (Active CPU non mesurable a priori) | 0 $ puis pause | pause après 2-8 jours | Hobby = usage non commercial uniquement ; Chromium non documenté dans Sandbox |
| Railway Hobby | non documentée | inchangé | **0** | 5 $ | 5 $ | plancher de 5 $/mois ; scale-to-zero non documenté |
| Render | non vérifiée | inchangé | **0** pour cette forme de charge | payant | payant | Background Workers, Cron et one-off Jobs exclus du gratuit |
| GitHub Actions (dépôt public) | non (Azure, sans région) | inchangé | illimité en minutes | 0 $ | 0 $ | **interdit par les Terms for Additional Products** : usage sans lien avec la production/le test/le déploiement du logiciel du dépôt, et offre commerciale bâtie sur Actions |
| GitHub Actions (dépôt privé, Free) | non | inchangé | ~333 (2 000 min à 6 min/relevé) | 0 $ | 9,60 $ | idem |

Lecture : deux options seulement restent à zéro euro à 20 relevés par jour tout
en gardant le moteur inchangé et une région UE nommée — **Scaleway Serverless
Jobs en `fr-par`** et **Cloud Run Jobs en `europe-west9`**. Cloud Run a le
plafond gratuit le plus haut (~937 contre ~744) et pas de réserve technique
identifiée ; Scaleway est français, ce qui prolonge l'argument non technique de
l'ADR-0005, mais impose gVisor à un Chromium multi-processus. Les deux se
déclenchent par un appel d'API depuis une Server Action, ne demandent aucune
VM à maintenir, et ne coûtent qu'un Dockerfile plus une image dans un registre
à quelques centimes par mois.
