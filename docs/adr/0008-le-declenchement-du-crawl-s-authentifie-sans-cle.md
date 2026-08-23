# Le déclenchement du crawl s'authentifie sans clé, par fédération d'identité

L'application déclenche le job Cloud Run avec l'identité que Vercel donne au
déploiement lui-même. Le jeton OIDC — posé sur l'en-tête `x-vercel-oidc-token`
de la requête dans une fonction, et dans `VERCEL_OIDC_TOKEN` seulement en build
et en local — est échangé auprès de STS
contre un jeton fédéré, lequel endosse le compte de service `crawl-trigger`, seul
autorisé à exécuter le job `attestable`. Aucune clé n'est stockée nulle part :
ni dans le dépôt, ni dans les variables d'environnement de Vercel.

Le pool s'appelle `vercel` et son provider `vercel-oidc`. L'émetteur est
`https://oidc.vercel.com/<équipe>`, l'audience acceptée est celle que Vercel
place par défaut dans le jeton, `https://vercel.com/<équipe>`, et le sujet est
recopié tel quel (`google.subject=assertion.sub`). Le droit d'endosser le compte
de service n'est accordé qu'à un sujet exact :

```
owner:<équipe>:project:attestable-app:environment:production
```

Le compte de service, lui, ne porte que `roles/run.invoker`, et sur le job et non
sur le projet : il peut déclencher ce relevé-là, pas en créer, pas en modifier,
pas en lire les autres services.

## Considered Options

**Une clé de compte de service dans une variable d'environnement Vercel** est
l'option courte : dix lignes et rien à configurer côté GCP. Elle est écartée
parce qu'une clé privée de longue durée déposée chez un tiers ne s'annule pas
toute seule — sa fuite donne un accès permanent, sa rotation est un geste manuel
qu'on oublie, et le produit vend précisément le sérieux. Le jeton fédéré, lui,
vaut une heure et ne vaut que pour ce compte.

**L'accès direct à la ressource, sans compte de service**, économise un appel :
le jeton fédéré sert directement de jeton d'accès. Écarté parce que rien dans la
documentation de Google ne garantit que l'API Cloud Run l'accepte, et parce que
le compte de service est justement l'endroit unique où retirer le droit sans
toucher au pool.

**Une audience personnalisée**, celle du provider plutôt que celle de Vercel,
est ce que montre l'exemple de Vercel pour GCP. Écartée parce qu'elle impose
`@vercel/oidc` et un échange de plus pour obtenir le jeton, alors que le sujet
épingle déjà le projet et l'environnement : c'est lui qui restreint, pas
l'audience.

## Consequences

Le droit de déclencher dépend du **nom du projet Vercel** et de son
environnement. Renommer `attestable-app` casse le déclenchement, et c'est
voulu : le lien est nominatif, et sa rupture est plus lisible qu'un droit qui
suivrait n'importe quel projet de l'équipe.

Seule la production peut déclencher. Un déploiement de prévisualisation
enregistre une demande qui restera en attente, puis basculera en échec au bout de
quinze minutes. C'est acceptable — une prévisualisation n'a pas à consommer du
calcul — mais il faut le savoir avant de tester une branche.

L'échange coûte deux appels HTTP avant celui qui lance le job, dans la requête
qui enregistre la demande. À cinq à vingt relevés par jour, c'est invisible ; le
jour où ça compte, c'est le jeton fédéré qu'il faudra garder en cache, pas le
mécanisme qu'il faudra changer.

Enfin, une note d'exploitation qui a coûté une demi-heure : toute commande IAM
de `gcloud` s'exécute contre le projet par défaut du poste, et échoue si l'API
IAM y est désactivée. `--billing-project attestable-releve` est nécessaire sur
chacune, même quand `--project` est déjà donné.

Une deuxième note d'exploitation, celle-là payée en production : lire
`process.env.VERCEL_OIDC_TOKEN` dans une fonction ne marche pas. La variable
n'existe qu'en build et en développement local ; dans une fonction, le jeton est
un en-tête de requête. `getVercelOidcTokenSync()` lit l'un puis l'autre, ce qui
est la seule façon d'avoir le même code des deux côtés.
