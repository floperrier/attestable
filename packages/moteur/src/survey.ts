/**
 * The shape of a relevé, and nothing of the act of producing one: this module is
 * imported by the web application, which has no browser and wants none in its
 * function. What drives Chromium lives in `engine.ts`.
 */
import { SEVERITY_ORDER, type Severity } from './rgaa.ts'

/** A constated violation of an RGAA criterion, attached to the axe rule that produced it. */
export type NonConformity = {
  criterion: string
  label: string
  severity: Severity
  axeRule: string
  pages: string[]
  occurrences: number
}

/** The automated finding made on a site at a given moment. Never an audit. */
export type Survey = {
  startUrl: string
  timestamp: string
  pages: string[]
  nonConformities: NonConformity[]
  /** True when a page of the périmètre could not be loaded: the relevé does not cover it whole. */
  partial: boolean
  /**
   * True when `robots.txt` forbids the start URL itself: nothing was crawled,
   * and the relevé says why rather than reporting a site it could not load.
   */
  blockedByRobots: boolean
}

/** Where a crawl is, in pages traitées sur total estimé. */
export type Progress = { pagesProcessed: number; estimatedPages: number }

/**
 * A crawl that produced no relevé at all, and knows which of it. A site that
 * asks for credentials and a site that does not answer are two different
 * constats, and neither is a site without non-conformities.
 */
export class SurveyFailure extends Error {
  readonly status: 'auth_required' | 'unreachable'

  constructor(status: 'auth_required' | 'unreachable', message: string) {
    super(message)
    this.status = status
  }
}

/** The order a relevé lists its non-conformités in: gravest first. */
export function bySeverityThenCriterion(a: NonConformity, b: NonConformity) {
  const severity = SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  return severity !== 0 ? severity : a.criterion.localeCompare(b.criterion, 'fr', { numeric: true })
}
