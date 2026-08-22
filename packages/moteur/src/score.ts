import { EXAMINED_CRITERIA, REFERENTIAL_CRITERIA } from './rgaa.ts'
import type { Survey } from './survey.ts'

/**
 * A score de conformité and what it leaves out. There is no field saying
 * « conforme » here, and there is no adding one: a survey cannot conclude to
 * conformity (ADR-0002), so a full score only ever means the examined criteria
 * are unviolated — which is why the unexamined share travels with it.
 */
export type Score = {
  /** The share of examined criteria no page violates, out of 100. */
  value: number
  examinedCriteria: number
  referentialCriteria: number
  /** The share of the référentiel a survey does not examine, out of 100. */
  unexaminedShare: number
  /** False for a relevé whose score does not cover its périmètre: partial, or blocked. */
  representative: boolean
}

/**
 * The score of a relevé (ADR-0001): the share of the examined RGAA criteria
 * that no page violates. A criterion fails as soon as a single page violates
 * it, whatever the number of occurrences and whatever the number of axe rules
 * that constated it — deliberately severe, and blind to volume.
 *
 * The denominator is what the survey actually examines, not the automatable
 * third of the référentiel: crediting a criterion no rule ever tested would be
 * concluding to its conformity, which ADR-0002 forbids. The criteria left out
 * are not scored, they are counted in `unexaminedShare`.
 */
export function score(survey: Survey): Score {
  const violated = new Set(survey.nonConformities.map((n) => n.criterion))

  return {
    value: percent(EXAMINED_CRITERIA.length - violated.size, EXAMINED_CRITERIA.length),
    examinedCriteria: EXAMINED_CRITERIA.length,
    referentialCriteria: REFERENTIAL_CRITERIA,
    unexaminedShare: UNEXAMINED_SHARE,
    // A relevé blocked by `robots.txt` violates nothing because it looked at
    // nothing: its full score says even less than a partial one's.
    representative: !survey.partial && !survey.blockedByRobots,
  }
}

/** How much of the référentiel a survey leaves out: a property of the mapping, not of a relevé. */
// Rounded to the nearest, and not down: understating what was left unexamined
// would flatter the score it sits next to.
const UNEXAMINED_SHARE = Math.round(
  ((REFERENTIAL_CRITERIA - EXAMINED_CRITERIA.length) / REFERENTIAL_CRITERIA) * 100,
)

// Rounded down, so that a single violated criterion can never be rendered as a
// flawless 100 (ADR-0002).
function percent(part: number, whole: number): number {
  return Math.floor((part / whole) * 100)
}
