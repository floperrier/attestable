#!/usr/bin/env node
import { analyser, type Releve } from './analyser.ts'

// La commande porte le mot du glossaire, `releve` ; `scan`, que CONTEXT.md
// écarte, reste accepté parce que le ticket 01 l'énonce ainsi.
const COMMANDES = ['releve', 'scan']

// 0 : relevé rendu. 2 : erreur d'exécution. Le code 1 est réservé au contrôle
// échoué (seuil de gravité), qui appartient au ticket 06.
const ERREUR_D_EXECUTION = 2

const [commande, url] = process.argv.slice(2)

if (commande === undefined || !COMMANDES.includes(commande) || url === undefined) {
  console.error('Usage : attestable releve <url>')
  process.exit(ERREUR_D_EXECUTION)
}

try {
  const releve = await analyser(url)
  console.log(rendre(releve))
} catch (erreur) {
  console.error(`Relevé impossible : ${erreur instanceof Error ? erreur.message : erreur}`)
  process.exit(ERREUR_D_EXECUTION)
}

function rendre(releve: Releve): string {
  const lignes = [`Relevé de ${releve.urlDepart}`, '']

  if (releve.nonConformites.length === 0) {
    lignes.push('Aucune non-conformité constatée sur les critères examinés.')
  } else {
    for (const n of releve.nonConformites) {
      const fois = n.occurrences > 1 ? ` (${n.occurrences} occurrences)` : ''
      lignes.push(`  ${n.gravite.padEnd(8)} ${n.critere.padEnd(5)} ${n.intitule}${fois}`)
      lignes.push(`  ${' '.repeat(8)} ${' '.repeat(5)} règle axe : ${n.regleAxe}`)
    }
    lignes.push('', `${releve.nonConformites.length} non-conformités constatées.`)
  }

  // ADR-0002 : un relevé ne conclut jamais à la conformité.
  lignes.push(
    '',
    "Constat automatisé, et non un audit : seul l'examen humain des 106 critères",
    'RGAA peut conclure à la conformité.',
  )
  return lignes.join('\n')
}
