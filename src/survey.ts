import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
import { assertPublicUrl, robots } from './boundary.ts'
import { crawl, DEFAULT_SCOPE, type Scope } from './crawl.ts'
import { criterionForRule, EXECUTED_RULES, type Severity } from './rgaa.ts'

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

const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor']

/**
 * The main seam: crawls the site within its périmètre, runs the axe rules
 * attached to the référentiel on every page, and returns a single finding
 * expressed in RGAA criteria. A non-conformity found on several pages stays one
 * non-conformity, and remembers where it appears.
 */
export async function survey(url: string, scope: Scope = DEFAULT_SCOPE): Promise<Survey> {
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

    for await (const page of crawl(context, url, scope, permission, () => unreachable++)) {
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
    }

    // A link going nowhere mid-crawl is skipped and the crawl carries on, but a
    // start URL that never loads leaves nothing constated: that is an error, not
    // a site without non-conformities.
    if (pages.length === 0) throw new Error(`aucune page n'a pu être chargée depuis ${url}`)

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

function bySeverityThenCriterion(a: NonConformity, b: NonConformity) {
  const severity = SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  return severity !== 0 ? severity : a.criterion.localeCompare(b.criterion, 'fr', { numeric: true })
}
