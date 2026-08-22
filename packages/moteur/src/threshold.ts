import { SEVERITY_ORDER, type Severity } from './rgaa.ts'
import type { Survey } from './survey.ts'

/**
 * The seuil de gravité at which a relevé fails a continuous integration.
 *
 * It is absolute: it names a gravité, never a movement. There is no `max_drop`
 * seuil, because comparing a relevé to an earlier one needs a history the v1
 * does not keep — and a site that was already failing must not pass a build
 * merely by not getting worse.
 *
 * `none` is the opt-out, for a relevé one wants rendered without ever failing
 * the build. It is not a gravité, which is why it sits here and not in
 * `Severity`.
 */
export type Threshold = Severity | 'none'

export const THRESHOLDS: Threshold[] = [...SEVERITY_ORDER, 'none']

export function isThreshold(value: string): value is Threshold {
  return THRESHOLDS.includes(value as Threshold)
}

/**
 * The failure decision: a pure function of the relevé and the seuil, and of
 * nothing else. It reads gravités, not counts — one critical non-conformity
 * fails a `critical` seuil, and five hundred minor ones do not — and a seuil
 * fails on its own gravité as well as on every graver one.
 */
export function failsThreshold(survey: Survey, threshold: Threshold): boolean {
  if (threshold === 'none') return false
  const limit = SEVERITY_ORDER.indexOf(threshold)
  return survey.nonConformities.some((n) => SEVERITY_ORDER.indexOf(n.severity) <= limit)
}
