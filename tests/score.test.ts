import { expect, test } from 'vitest'
import { EXAMINED_CRITERIA, REFERENTIAL_CRITERIA } from '../src/rgaa.ts'
import { score } from '../src/score.ts'
import type { NonConformity, Survey } from '../src/survey.ts'

const TWENTY_PAGES = Array.from({ length: 20 }, (_, i) => `https://exemple.fr/page-${i}`)

/** A relevé built by hand: only its non-conformities and its pages matter here. */
function surveyOf(criteria: string[], pages = ['https://exemple.fr/'], partial = false): Survey {
  return {
    startUrl: pages[0]!,
    timestamp: '2026-01-01T00:00:00.000Z',
    pages,
    partial,
    blockedByRobots: false,
    // Chaque non-conformité n'est constatée que sur la première page : une seule
    // page fautive suffit à faire échouer le critère.
    nonConformities: criteria.map(
      (criterion) => ({ criterion, pages: [pages[0]!] }) as NonConformity,
    ),
  }
}

test('a relevé violating no examined criterion scores 100', () => {
  expect(score(surveyOf([])).value).toBe(100)
})

test('a relevé violating every examined criterion scores 0', () => {
  expect(score(surveyOf([...EXAMINED_CRITERIA])).value).toBe(0)
})

test('the score counts criteria, and one faulty page out of twenty fails the criterion', () => {
  const one = score(surveyOf(['1.1'], TWENTY_PAGES))

  // Un critère violé sur une seule des vingt pages échoue : 14 des 15 critères
  // examinés tiennent, soit 14 / 15 = 93,33 → 93.
  expect(one.value).toBe(93)
  expect(one.examinedCriteria).toBe(15)
})

test('the score is blind to occurrences and to the number of faulty pages', () => {
  expect(score(surveyOf(['1.1'], TWENTY_PAGES)).value).toBe(score(surveyOf(['1.1'])).value)
})

test('several axe rules on the same criterion fail it once', () => {
  expect(score(surveyOf(['1.1', '1.1', '1.1'])).value).toBe(score(surveyOf(['1.1'])).value)
})

test('the share of the référentiel left unexamined sits next to the score', () => {
  const result = score(surveyOf([]))

  expect(result.referentialCriteria).toBe(REFERENTIAL_CRITERIA)
  // 106 - 15 = 91 critères non examinés, soit 86 % du référentiel.
  expect(result.unexaminedShare).toBe(86)
})

test('a partial relevé scores, but says the score is not representative', () => {
  expect(score(surveyOf(['1.1'], ['https://exemple.fr/'], true))).toMatchObject({
    value: 93,
    representative: false,
  })
})

test('a relevé blocked by robots.txt scores nothing representative', () => {
  // Il ne viole rien parce qu'il n'a rien regardé : ce 100 dit encore moins que
  // celui d'un relevé partiel.
  expect(score({ ...surveyOf([]), pages: [], blockedByRobots: true })).toMatchObject({
    value: 100,
    representative: false,
  })
})

test('a perfect score never means the référentiel was covered', () => {
  // ADR-0002: a 100 says the examined criteria are unviolated, and nothing more;
  // the unexamined share, always there, says the rest.
  expect(score(surveyOf([])).unexaminedShare).toBeGreaterThan(0)
})
