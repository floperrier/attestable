import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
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
}

const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor']

/**
 * The main seam: loads the page, runs the axe rules attached to the
 * référentiel, and returns the finding in terms of RGAA criteria.
 */
export async function survey(url: string): Promise<Survey> {
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'load' })
    const results = await new AxeBuilder({ page }).withRules(EXECUTED_RULES).analyze()

    const nonConformities = results.violations.flatMap<NonConformity>((violation) => {
      const criterion = criterionForRule(violation.id)
      if (criterion === undefined) return []
      return [
        {
          criterion: criterion.number,
          label: criterion.label,
          severity: criterion.severity,
          axeRule: violation.id,
          pages: [url],
          occurrences: violation.nodes.length,
        },
      ]
    })

    return {
      startUrl: url,
      timestamp: new Date().toISOString(),
      pages: [url],
      nonConformities: nonConformities.sort(bySeverityThenCriterion),
    }
  } finally {
    await browser.close()
  }
}

function bySeverityThenCriterion(a: NonConformity, b: NonConformity) {
  const severity = SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  return severity !== 0 ? severity : a.criterion.localeCompare(b.criterion, 'fr', { numeric: true })
}
