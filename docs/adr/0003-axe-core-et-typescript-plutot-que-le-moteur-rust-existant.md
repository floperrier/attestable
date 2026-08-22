# Moteur axe-core + Playwright en TypeScript

Le relevé s'appuie sur axe-core piloté par Playwright, en TypeScript, et les
non-conformités sont indexées sur les règles axe puis rattachées aux critères
RGAA. Un moteur Rust existant et bien plus rapide était disponible
(`accessibility-rs` et son crawler), mais il appartient à l'org A11yWatch —
le produit concurrent dont ce projet s'écarte jusque dans son nom — et à
l'échelle d'un relevé de 20 pages la vitesse de crawl n'est pas le facteur
limitant. Le critère décisif est qu'un développeur seul puisse déboguer son
propre moteur.

## Consequences

La correspondance règle axe → critère RGAA devient un actif du projet à
maintenir à chaque version du RGAA et d'axe-core ; c'est elle qui rend le score
défendable. Si le coût de calcul du crawl devient un poste réel, le crawler est
la pièce à remplacer, pas l'évaluateur.
