# Le code est en anglais, le produit reste en français

Les identifiants du code — types, fonctions, variables, noms de fichiers — et
les commentaires sont écrits en anglais. Le français demeure partout où il fait
face à l'utilisateur ou au contrôle : la sortie de la CLI, les intitulés des
critères, les verbes de commande (`attestable releve`), et toute la
documentation du projet — `CONTEXT.md`, les ADR, les issues, les messages de
commit.

La première implémentation portait le glossaire directement dans le code :
`Releve`, `NonConformite`, `urlDepart`, `horodatage`, `critereDeLaRegle`. C'était
cohérent avec le refus de renommer le vocabulaire du référentiel, mais ça
mélangeait deux publics dans une même chaîne de caractères. Les intitulés des
critères sont la lettre du RGAA et se citent telle quelle ; un nom de type
n'est lu que par ceux qui écrivent le code, et l'anglais y est la langue des
bibliothèques que le projet utilise — `page`, `violation`, `nodes`, `severity`
viennent d'axe-core et de Playwright, et une base de code où `gravite` cohabite
avec `severity` fait payer une traduction à chaque ligne de couture.

## Consequences

Chaque terme du glossaire a désormais un identifiant anglais unique, et la
correspondance est écrite dans `CONTEXT.md` plutôt que réinventée fichier par
fichier — sans quoi le même concept apparaîtrait sous trois mots différents.
La traduction doit respecter les exclusions du glossaire : `Survey` a été retenu
pour *relevé* parce que `Audit`, `Scan` et `Report` réintroduiraient en anglais
précisément les sens que le français écarte.

Un nouveau terme du glossaire est donc désormais deux décisions et non une :
le mot français, et son identifiant anglais.

Le coût est réel et assumé : un lecteur francophone du code fait la traduction
de tête, et une revue doit vérifier que la table de `CONTEXT.md` suit le code.
