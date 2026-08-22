import { criterionForRule } from '@attestable/moteur/rgaa.ts'
import { claimSurvey, recordProgress, requestSurvey, saveSurvey } from '@attestable/moteur/store.ts'
import type { Survey } from '@attestable/moteur/survey.ts'
import { afterEach, expect, test, vi } from 'vitest'
import { EXAMPLE_ID } from '../src/app/releves/[id]/example.ts'
import { closeDatabase, database } from './database.ts'
import { text } from './render.ts'
import { surveyScreen } from './screens.ts'

/**
 * The relevé screen: the progression of a crawl en cours, the gravité filter,
 * and the rapport d'exemple a visitor is shown before being asked for an email.
 */

vi.mock('next/navigation', () => import('./next.ts'))
vi.mock('../src/db.ts', () => ({ db: database }))

afterEach(closeDatabase)

const screen = async (id: string, gravite?: string) => text(await surveyScreen(id, gravite))

/** The axe rules the screen actually lists, in the order it lists them. */
function listedRules(rendered: string): string[] {
  return [...rendered.matchAll(/règle axe (\S+)/g)].map(([, rule]) => rule!)
}

/** A relevé en attente, as a demande leaves it. */
async function requested(): Promise<string> {
  return (await requestSurvey(await database(), 'https://exemple.fr/', 'agence@exemple.fr'))!
}

test('a relevé en cours shows its progression, in pages relevées sur total estimé', async () => {
  const id = await requested()

  // Nothing has been claimed yet: there is no page count to show, and the screen
  // says so rather than showing a zero that reads like a stalled crawl.
  expect(await screen(id)).toContain('En attente du démarrage du crawl')

  await claimSurvey(await database())
  await recordProgress(await database(), id, 3, 12)

  const rendered = await screen(id)
  expect(rendered).toContain('3 pages relevées sur 12 estimées')
  // The total is an estimation, and is said to be one: it grows as the crawl
  // discovers the links of the site.
  expect(rendered).toContain('Le total est une estimation')
  // And the visitor is told the relevé outlives the tab it was launched in.
  expect(rendered).toContain('Vous pouvez fermer cette page')
})

test('one page relevée is announced in the singular', async () => {
  const id = await requested()
  await claimSurvey(await database())
  await recordProgress(await database(), id, 1, 4)

  expect(await screen(id)).toContain('1 page relevée sur 4 estimées')
})

test('the rapport d’exemple says nothing was relevé, and is a relevé all the same', async () => {
  const rendered = await screen(EXAMPLE_ID)

  // The analysis is judged on what it really renders, before an email is asked
  // for — and in the same breath, on a site that is not the visitor's.
  expect(rendered).toContain('Rapport d’exemple, sur un site fictif')
  expect(rendered).toContain('Rien n’a été relevé ici')
  expect(rendered).toContain('Analyser votre site')

  // It is the relevé screen itself: a score, what it leaves out, and the
  // non-conformités constatées (ADR-0002).
  expect(rendered).toContain('Score de conformité')
  expect(rendered).toContain('% du référentiel n’a pas été examiné')
  expect(rendered).toContain('Ce relevé ne conclut pas à la conformité')
  expect(listedRules(rendered).length).toBeGreaterThan(0)
})

test('the critiques filter lists none but critiques, and the announced count follows it', async () => {
  const all = await screen(EXAMPLE_ID)
  const critical = await screen(EXAMPLE_ID, 'critiques')

  const listed = listedRules(critical)
  expect(listed.length).toBeGreaterThan(0)
  expect(listed.length).toBeLessThan(listedRules(all).length)
  for (const rule of listed) expect(criterionForRule(rule)?.severity).toBe('critical')

  // The count announced above the list is the count of what is listed.
  expect(critical).toContain(`${listed.length} non-conformités constatées sur les critiques`)
  expect(all).toContain(`${listedRules(all).length} non-conformités constatées`)
  expect(all).not.toContain('sur les critiques')
})

test('a relevé without a single critique says so under the filter, and offers the way back', async () => {
  const id = await requested()
  await claimSurvey(await database())
  await saveSurvey(await database(), id, WITHOUT_CRITICAL)

  const critical = await screen(id, 'critiques')
  expect(listedRules(critical)).toEqual([])
  expect(critical).toContain('Aucune non-conformité ne correspond à ce filtre')
  // The absence of a critique is not a clean bill of health: what is left to
  // correct is named in the same sentence, with the way back to it.
  expect(critical).toContain('Les majeures et les mineures, elles, restent à corriger')
  expect(critical).toContain('Afficher toutes les non-conformités')

  // Unfiltered, the same relevé lists them.
  expect(listedRules(await screen(id))).toEqual(['color-contrast', 'heading-order'])
})

const WITHOUT_CRITICAL: Survey = {
  startUrl: 'https://exemple.fr/',
  timestamp: '2026-08-22T10:00:00.000Z',
  pages: ['https://exemple.fr/'],
  partial: false,
  blockedByRobots: false,
  nonConformities: [
    {
      criterion: '3.2',
      label: 'Contraste insuffisant entre le texte et son arrière-plan',
      severity: 'major',
      axeRule: 'color-contrast',
      pages: ['https://exemple.fr/'],
      occurrences: 4,
    },
    {
      criterion: '9.1',
      label: 'Hiérarchie des titres rompue',
      severity: 'minor',
      axeRule: 'heading-order',
      pages: ['https://exemple.fr/'],
      occurrences: 2,
    },
  ],
}
