import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
import { assertPublicUrl, robots } from './boundary.ts'
import { crawl, DEFAULT_SCOPE, type Scope } from './crawl.ts'
import { criterionForRule, EXECUTED_RULES, SEVERITY_ORDER } from './rgaa.ts'
import {
  bySeverityThenCriterion,
  SurveyFailure,
  type NonConformity,
  type Progress,
  type Survey,
} from './survey.ts'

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
