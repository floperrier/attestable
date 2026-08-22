import { expect, test } from 'vitest'
import { failsThreshold, type Threshold } from '../src/threshold.ts'
import type { NonConformity, Survey } from '../src/survey.ts'
import type { Severity } from '../src/rgaa.ts'

function surveyOf(...severities: Severity[]): Survey {
  return {
    startUrl: 'http://site.example',
    timestamp: '2026-01-01T00:00:00.000Z',
    pages: ['http://site.example/'],
    partial: false,
    blockedByRobots: false,
    nonConformities: severities.map(
      (severity, index): NonConformity => ({
        criterion: `1.${index}`,
        label: 'peu importe',
        severity,
        axeRule: 'image-alt',
        pages: ['http://site.example/'],
        occurrences: 1,
      }),
    ),
  }
}

const CASES: [Threshold, Severity, boolean][] = [
  ['critical', 'critical', true],
  ['critical', 'major', false],
  ['critical', 'minor', false],
  ['major', 'critical', true],
  ['major', 'major', true],
  ['major', 'minor', false],
  ['minor', 'critical', true],
  ['minor', 'major', true],
  ['minor', 'minor', true],
  ['none', 'critical', false],
  ['none', 'major', false],
  ['none', 'minor', false],
]

for (const [threshold, severity, fails] of CASES) {
  test(`the seuil \`${threshold}\` ${fails ? 'fails' : 'passes'} on a ${severity} non-conformity`, () => {
    expect(failsThreshold(surveyOf(severity), threshold)).toBe(fails)
  })
}

test('a relevé without non-conformity passes every seuil', () => {
  for (const threshold of CASES.map(([t]) => t)) {
    expect(failsThreshold(surveyOf(), threshold)).toBe(false)
  }
})

test('the decision reads the gravité, and never a count of occurrences', () => {
  const many = surveyOf('minor', 'minor', 'minor', 'minor', 'minor')
  many.nonConformities[0]!.occurrences = 500

  expect(failsThreshold(many, 'major')).toBe(false)
})
