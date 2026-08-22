import { criterionForRule } from '@attestable/moteur/rgaa.ts'
import type { StoredSurvey } from '@attestable/moteur/store.ts'
import type { NonConformity } from '@attestable/moteur/survey.ts'

/**
 * The relevé the site vitrine links to, so that a visitor judges the analysis
 * before handing over an email address. It is served by the relevé screen
 * itself, at `/releves/exemple`, rather than by a second rendering of the
 * report on the vitrine: the example is only worth showing if it is exactly
 * what a real relevé looks like, and one implementation is the only way to keep
 * that true.
 */
export const EXAMPLE_ID = 'exemple'

const SITE = 'https://www.papeterie-lumen.fr'

/**
 * The findings, written as a real crawl hands them over: an axe rule, its
 * occurrences, and the pages it appeared on. The criterion, its wording and its
 * gravité are read from the mapping rather than copied here, so that an example
 * report cannot go on showing a criterion the référentiel no longer attaches to
 * that rule.
 */
const FINDINGS: { axeRule: string; occurrences: number; pages: Page[] }[] = [
  { axeRule: 'label', occurrences: 9, pages: ['/panier', '/compte/connexion', '/contact'] },
  {
    axeRule: 'button-name',
    occurrences: 14,
    pages: ['/', '/carnets', '/stylos', '/panier'],
  },
  {
    axeRule: 'image-alt',
    occurrences: 31,
    pages: ['/', '/carnets', '/carnets/carnet-lumen-a5', '/stylos/plume-atelier', '/nouveautes'],
  },
  {
    axeRule: 'color-contrast',
    occurrences: 47,
    pages: ['/', '/carnets', '/stylos', '/nouveautes', '/livraison', '/contact'],
  },
  { axeRule: 'document-title', occurrences: 2, pages: ['/panier', '/compte/connexion'] },
  {
    axeRule: 'heading-order',
    occurrences: 6,
    pages: ['/carnets/carnet-lumen-a5', '/stylos/plume-atelier', '/livraison'],
  },
  {
    axeRule: 'region',
    occurrences: 12,
    pages: ['/', '/carnets', '/stylos', '/nouveautes', '/mentions-legales'],
  },
]

const PAGES = [
  '/',
  '/carnets',
  '/carnets/carnet-lumen-a5',
  '/stylos',
  '/stylos/plume-atelier',
  '/nouveautes',
  '/panier',
  '/compte/connexion',
  '/livraison',
  '/contact',
  '/mentions-legales',
  '/accessibilite',
] as const

/** A page of the example périmètre: a finding cannot name one that was not crawled. */
type Page = (typeof PAGES)[number]

/**
 * A fictitious site, borrowed from the maquette's demo scope, with findings
 * hand-written to cover the three gravités. Nothing here is measured: the
 * screen that shows it says so.
 */
export const EXAMPLE_SURVEY: StoredSurvey = {
  id: EXAMPLE_ID,
  status: 'done',
  email: '',
  startUrl: SITE,
  timestamp: '2026-02-11T09:24:00.000Z',
  pagesProcessed: PAGES.length,
  estimatedPages: PAGES.length,
  failure: null,
  partial: false,
  blockedByRobots: false,
  pages: PAGES.map((path) => SITE + path),
  // A rule the mapping no longer attaches to a criterion drops out of the
  // example rather than throwing: this page is the one a visitor judges the
  // product on, and it is better one finding short than unavailable.
  nonConformities: FINDINGS.flatMap(({ axeRule, occurrences, pages }): NonConformity[] => {
    const criterion = criterionForRule(axeRule)
    if (criterion === undefined) return []

    return [
      {
        criterion: criterion.number,
        label: criterion.label,
        severity: criterion.severity,
        axeRule,
        occurrences,
        pages: pages.map((path) => SITE + path),
      },
    ]
  }),
}
