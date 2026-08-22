---
status: amended — le rapport d'exemple est servi par l'application, non par la vitrine
---

# Next sur Vercel, vitrine Astro séparée, et trois services managés

L'application est une application Next.js en App Router, déployée sur Vercel sur
`app.attestable.fr`, et le site vitrine est un site statique Astro avec son
contenu en Markdown, sur `attestable.fr`. Le formulaire d'analyse gratuite est
hébergé par l'application, pas par la vitrine, qui n'a qu'un lien vers lui :
c'est la route la plus attaquable du produit, et la validation de l'URL, le refus
des plages privées et la limite d'une analyse par adresse et par jour vivent ainsi
au même endroit que la base, sans ouvrir de CORS. Les trois paquets — le moteur,
l'application, la vitrine — vivent dans un monorepo pnpm workspaces, sans
Turborepo. Les styles sont écrits en Tailwind, les valeurs de `design/TOKENS.md`
devenant le thème.

La persistance est Neon en `aws-eu-central-1`, accédée avec Drizzle, dont le
schéma typé est ce qui empêche la représentation d'un relevé de dériver entre le
moteur, le job, l'application et la CLI. L'email transactionnel part par Resend,
avec le domaine créé en `eu-west-1`. La résidence retenue est « UE avec accord de
sous-traitance », pas « prestataire français » : cette dernière ne vend rien à un
développeur qui déploie déjà sur Vercel, et le déménagement reste possible le
jour où un marché public l'exige.

## Considered Options

**Le compte Vercel reste en Hobby, et c'est un sursis daté.** Les Fair Use
Guidelines réservent ce plan à un usage personnel non commercial, et citent
explicitement le fait de recevoir un paiement pour héberger un site. Tant que
l'analyse est gratuite et que rien n'est encaissé, la position est défendable ;
elle cesse de l'être à la première facture client, où le choix sera de passer à
Pro pour vingt dollars par mois ou de déplacer l'application sur Cloud Run, où
l'image conteneur est déjà déployée pour le crawl. La seconde branche est le
vrai plan de repli, parce qu'elle ne dépend des conditions de personne.

**Vitrine séparée plutôt qu'unifiée.** La vitrine change souvent, doit être
indexée et est entièrement statique ; l'application ne l'est pas. Le seul point
de couture entre les deux — le formulaire — est justement celui qu'on refuse de
partager. Le rapport d'exemple exigé par le produit est une page statique de la
vitrine, sans base.

**Amendement : le rapport d'exemple reste dans l'application.** La condition
« sans base » tient — le relevé d'exemple est une valeur écrite en clair, et
aucune requête ne part — mais la page vit à `app.attestable.fr/releves/exemple`,
servie par l'écran de relevé lui-même, et la vitrine n'a qu'un lien vers elle.
En faire une page de la vitrine imposait une seconde implémentation de l'écran
de rapport, dans un autre langage de gabarit : les deux auraient divergé, et
c'est précisément l'écran dont un visiteur juge le produit. Le prix de
l'amendement est que la page d'exemple dépend de la disponibilité de
l'application, et du plan Vercel que cet ADR qualifie de sursis daté.

**Un rapport document plutôt qu'une interface.** L'application est interactive,
mais un relevé reste isolé : pas d'historique, pas de comparaison entre relevés
en v1, ce qui éviterait de trancher la forme du multi-tenant que l'ADR-0004 tient
pour la décision la plus coûteuse à défaire du projet. Le rapport lui-même est
une page HTML avec une feuille d'impression, non un PDF généré et stocké — le
navigateur du crawl permettra de produire le PDF plus tard depuis cette même
page, sans stockage d'objets aujourd'hui.

**Resend plutôt que Brevo ou Scaleway TEM.** La réserve est réelle et assumée :
la région `eu-west-1` de Resend est une région d'envoi, et la documentation de
Resend indique que les données de compte, les métadonnées et les logs restent
aux États-Unis. Brevo est la seule option à résidence UE pleine, au prix d'un
SDK généré, d'IP partagées avec une base d'emailing marketing et de sa marque
dans le pied des messages ; Scaleway TEM offre la meilleure souveraineté avec
une API encore en `v1alpha1`. L'envoi d'email représente quelques dizaines de
lignes : c'est la pièce la moins coûteuse à remplacer de toute la stack.

## Consequences

Le plafond gratuit de Resend est de trois mille messages par mois mais **cent
par jour**, plafond dur : une salve de relances peut l'atteindre. Et la région
d'un domaine Resend n'est pas modifiable — la créer ailleurs qu'en `eu-west-1`
obligerait à supprimer le domaine et à refaire le DNS.

La région Neon n'est pas modifiable non plus après la création du projet, et le
plan gratuit endort la base après cinq minutes : la première écriture d'un job
paie un démarrage à froid.

Tailwind implique de retraduire à la main les quatre-vingt-quinze kilooctets de
`style=` inline de la maquette en utilitaires. Les valeurs de la maquette et
celles du thème pourront diverger sans que rien ne le signale : c'est le
point à surveiller en revue de design.

Le moteur devient `packages/moteur`, ce qui est de toute façon nécessaire pour
l'empaqueter en Action GitHub, et ce déplacement se fait maintenant, avant que
du code s'accumule ailleurs.
