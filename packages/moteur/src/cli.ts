#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { failsThreshold, isThreshold, THRESHOLDS, type Threshold } from './threshold.ts'
import { score } from './score.ts'
import { survey } from './engine.ts'
import type { Survey } from './survey.ts'
import { SEVERITY_LABELS } from './rgaa.ts'

// The command carries the glossary's word, `releve`; `scan`, which CONTEXT.md
// rejects, stays accepted because ticket 01 words it that way. Both are
// user-facing, hence French (ADR-0007).
const COMMANDS = ['releve', 'scan']

// 0: relevé rendered, seuil not reached. 1: seuil reached. 2: execution error.
// The last two are kept apart on purpose: a continuous integration must be able
// to tell a site that violates the référentiel from a crawl that could not run
// at all, so that a network outage does not block a release.
const THRESHOLD_REACHED = 1
const EXECUTION_ERROR = 2

const THRESHOLD_LABELS: Record<Threshold, string> = { ...SEVERITY_LABELS, none: 'aucun' }

const USAGE = [
  `Usage : attestable releve <url> [--fail-on=${THRESHOLDS.join('|')}]`,
  '',
  'Codes de sortie : 0 relevé rendu et seuil non atteint · 1 seuil atteint ·',
  "2 erreur d'exécution (usage invalide, site injoignable, crawl impossible).",
].join('\n')

// `parseArgs` refuses an option it does not know, and accepts `--fail-on x` as
// well as `--fail-on=x`. Hand-rolled parsing failed open here: a mistyped flag
// disarmed the seuil it was meant to arm, and the build passed without a word.
let parsed
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: { 'fail-on': { type: 'string', default: 'none' } },
  })
} catch {
  quit(USAGE)
}

const [command, url] = parsed.positionals
const failOn = parsed.values['fail-on']

if (command === undefined || !COMMANDS.includes(command) || url === undefined) quit(USAGE)
if (!isThreshold(failOn)) {
  quit(`Seuil inconnu : ${failOn}. Valeurs acceptées : ${THRESHOLDS.join(', ')}.`)
}

try {
  const result = await survey(url)
  console.log(render(result))
  // The block is rendered as the state of the relevé and not as a generic
  // error, but no relevé was produced: a build must not read it as a pass, and
  // must not read it as a seuil reached either.
  if (result.blockedByRobots) process.exit(EXECUTION_ERROR)
  if (failsThreshold(result, failOn)) {
    console.log(`\nSeuil de gravité « ${THRESHOLD_LABELS[failOn]} » atteint.`)
    process.exit(THRESHOLD_REACHED)
  }
} catch (error) {
  console.error(`Relevé impossible : ${error instanceof Error ? error.message : error}`)
  process.exit(EXECUTION_ERROR)
}

/** Refuses to run, on stderr: never a seuil reached, always an execution error. */
function quit(message: string): never {
  console.error(message)
  process.exit(EXECUTION_ERROR)
}

function render(result: Survey): string {
  if (result.blockedByRobots) {
    return [
      `Relevé de ${result.startUrl}`,
      'Relevé bloqué par robots.txt : le site interdit le crawl de cette URL. Aucune',
      "page n'a été relevée, et il n'y a donc pas de score.",
    ].join('\n')
  }

  const pages = sentence(result.pages.length, 'page relevée', 'pages relevées')
  const conformityScore = score(result)
  const lines = [
    `Relevé de ${result.startUrl}`,
    pages,
    '',
    `Score de conformité : ${conformityScore.value}/100`,
    `Critères examinés : ${conformityScore.examinedCriteria} sur les ${conformityScore.referentialCriteria} du référentiel,` +
      ` soit ${conformityScore.unexaminedShare} % non examinés.`,
  ]
  if (!conformityScore.representative) {
    lines.push(
      "Relevé partiel : le périmètre n'a pas pu être chargé en entier. Le score",
      "ne couvre pas les pages manquantes et n'est pas représentatif.",
    )
  }
  lines.push('')

  if (result.nonConformities.length === 0) {
    lines.push('Aucune non-conformité constatée sur les critères examinés.')
  } else {
    for (const n of result.nonConformities) {
      const pageCount = n.pages.length > 1 ? ` sur ${n.pages.length} pages` : ''
      const times = n.occurrences > 1 ? ` (${n.occurrences} occurrences${pageCount})` : ''
      const severity = SEVERITY_LABELS[n.severity]
      lines.push(`  ${severity.padEnd(8)} ${n.criterion.padEnd(5)} ${n.label}${times}`)
      lines.push(`  ${' '.repeat(8)} ${' '.repeat(5)} règle axe : ${n.axeRule}`)
    }
    lines.push(
      '',
      sentence(
        result.nonConformities.length,
        'non-conformité constatée',
        'non-conformités constatées',
      ),
    )
  }

  // ADR-0002: a survey never concludes that a site is conformant.
  lines.push(
    '',
    "Constat automatisé, et non un audit : seul l'examen humain des 106 critères",
    'RGAA peut conclure à la conformité.',
  )
  return lines.join('\n')
}

function sentence(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}.`
}
