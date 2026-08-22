#!/usr/bin/env node
import { score } from './score.ts'
import { survey, type Survey } from './survey.ts'
import type { Severity } from './rgaa.ts'

// The command carries the glossary's word, `releve`; `scan`, which CONTEXT.md
// rejects, stays accepted because ticket 01 words it that way. Both are
// user-facing, hence French (ADR-0007).
const COMMANDS = ['releve', 'scan']

// 0: survey rendered. 2: execution error. Exit code 1 is reserved for a failed
// check (severity threshold), which belongs to ticket 06.
const EXECUTION_ERROR = 2

const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'critique',
  major: 'majeure',
  minor: 'mineure',
}

const [command, url] = process.argv.slice(2)

if (command === undefined || !COMMANDS.includes(command) || url === undefined) {
  console.error('Usage : attestable releve <url>')
  process.exit(EXECUTION_ERROR)
}

try {
  const result = await survey(url)
  console.log(render(result))
  // The block is rendered as the state of the relevé and not as a generic
  // error, but no relevé was produced: a build must not read it as a pass.
  if (result.blockedByRobots) process.exit(EXECUTION_ERROR)
} catch (error) {
  console.error(`Relevé impossible : ${error instanceof Error ? error.message : error}`)
  process.exit(EXECUTION_ERROR)
}

function render(result: Survey): string {
  if (result.blockedByRobots) {
    return [
      `Relevé de ${result.startUrl}`,
      "Relevé bloqué par robots.txt : le site interdit le crawl de cette URL. Aucune",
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
      'ne couvre pas les pages manquantes et n\'est pas représentatif.',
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
      sentence(result.nonConformities.length, 'non-conformité constatée', 'non-conformités constatées'),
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
