import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
import { assertPublicUrl, robots } from './boundary.ts'
import { crawl, DEFAULT_SCOPE, type Scope } from './crawl.ts'
import { criterionForRule, EXECUTED_RULES, SEVERITY_ORDER, type Severity } from './rgaa.ts'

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

/**
 * The main seam: crawls the site within its périmètre, runs the axe rules
 * attached to the référentiel on every page, and returns a single finding
 * expressed in RGAA criteria. A non-conformity found on several pages stays one
 * non-conformity, and remembers where it appears.
 *
 * `onProgress` is called once per page traitée, which is how a caller that
 * persists the relevé makes the crawl observable from outside.
 */
export async function survey(
  url: string,
  scope: Scope = DEFAULT_SCOPE,
  onProgress: (progress: Progress) => void | Promise<void> = () => {},
): Promise<Survey> {
  // The trust boundary comes first: nothing is launched towards an address this
  // crawler must not reach, nor towards a site that forbids it.
  await assertPublicUrl(url)
  const permission = await robots(new URL(url).origin)
  if (!permission.allows(url)) {
    return {
      startUrl: url,
      timestamp: new Date().toISOString(),
      pages: [],
      nonConformities: [],
      partial: false,
      blockedByRobots: true,
    }
  }

  const browser = await chromium.launch()
  try {
    const context = await browser.newContext()
    const pages: string[] = []
    const nonConformities = new Map<string, NonConformity>()
    let unreachable = 0
    let authRequired = false
    // 401 only: a 403 is a refusal, and a site that refuses a crawler outright
    // is not a site behind a login. It stays injoignable, which is what it is.
    const onUnreachable = (status?: number) => {
      unreachable++
      authRequired ||= status === 401
    }

    for await (const { page, estimatedPages } of crawl(
      context,
      url,
      scope,
      permission,
      onUnreachable,
    )) {
      const pageUrl = page.url()
      pages.push(pageUrl)
      const results = await new AxeBuilder({ page }).withRules(EXECUTED_RULES).analyze()

      for (const violation of results.violations) {
        const criterion = criterionForRule(violation.id)
        if (criterion === undefined) continue
        const known = nonConformities.get(violation.id)
        if (known === undefined) {
          nonConformities.set(violation.id, {
            criterion: criterion.number,
            label: criterion.label,
            severity: criterion.severity,
            axeRule: violation.id,
            pages: [pageUrl],
            occurrences: violation.nodes.length,
          })
        } else {
          known.pages.push(pageUrl)
          known.occurrences += violation.nodes.length
        }
      }

      await onProgress({ pagesProcessed: pages.length, estimatedPages })
    }

    // A link going nowhere mid-crawl is skipped and the crawl carries on, but a
    // start URL that never loads leaves nothing constated: that is an error, not
    // a site without non-conformities.
    if (pages.length === 0) {
      throw authRequired
        ? new SurveyFailure('auth_required', `authentification requise sur ${url}`)
        : new SurveyFailure('unreachable', `aucune page n'a pu être chargée depuis ${url}`)
    }

    return {
      startUrl: url,
      timestamp: new Date().toISOString(),
      pages,
      partial: unreachable > 0,
      blockedByRobots: false,
      nonConformities: [...nonConformities.values()].sort(bySeverityThenCriterion),
    }
  } finally {
    await browser.close()
  }
}

/** The order a relevé lists its non-conformités in: gravest first. */
export function bySeverityThenCriterion(a: NonConformity, b: NonConformity) {
  const severity = SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  return severity !== 0 ? severity : a.criterion.localeCompare(b.criterion, 'fr', { numeric: true })
}
