import { DEFAULT_SCOPE } from '@attestable/moteur/crawl.ts'
import { EXAMINED_CRITERIA, REFERENTIAL_CRITERIA } from '@attestable/moteur/rgaa.ts'
import { expect, test, vi } from 'vitest'
import { REFUSALS } from '../src/refusals.ts'
import { control, describedBy, text } from './render.ts'
import { formScreen } from './screens.ts'

/**
 * The form of the analyse gratuite: what it announces about the périmètre before
 * anything is launched, and which field a refusal is attached to. The numbers are
 * read from the crawl and from the référentiel rather than written here, so that
 * an announcement drifting from what is really parcouru reddens this file.
 */

vi.mock('next/navigation', () => import('./next.ts'))

test('the périmètre is announced before the relevé is launched, in the terms it is really crawled', async () => {
  const announced = text(await formScreen())

  // How far the crawl goes, and by which two routes it finds its pages.
  expect(announced).toContain(`${DEFAULT_SCOPE.maxPages} pages`)
  expect(announced).toContain(`${DEFAULT_SCOPE.maxDepth} niveaux de liens`)
  expect(announced).toContain('sitemap.xml')
  // ADR-0002: what is not examined is announced with what is, so that a score is
  // never read as conformity.
  expect(announced).toContain(`${EXAMINED_CRITERIA.length} critères RGAA`)
  expect(announced).toContain(`${REFERENTIAL_CRITERIA} du référentiel`)
  expect(announced).toContain('robots.txt')
  // And the audience data the analysis does not have is denied rather than left
  // to be assumed.
  expect(announced).toContain("aucune donnée d'audience")
})

test('the email is announced as required, and as one analyse a day', async () => {
  const announced = text(await formScreen())

  expect(announced).toContain('une analyse par adresse et par jour')
  expect(announced).toContain('Le crawl ne démarre pas sans elle')
})

test('no refusal is shown to a visitor who has asked for nothing', async () => {
  const announced = text(await formScreen())

  for (const sentence of Object.values(REFUSALS)) expect(announced).not.toContain(sentence)
  // Nor is an unknown reason in the URL a sentence of its own.
  expect(text(await formScreen({ refus: 'inventé' }))).not.toContain('inventé')
})

test.each([
  ['url', 'url'],
  ['private', 'url'],
  ['email', 'email'],
])('the refusal %s is attached to the %s field it is about', async (refus, field) => {
  const attributes = control(await formScreen({ refus }), field)

  expect(attributes['aria-invalid']).toBe('true')
  // The sentence describes the field, and is not only an alert floating above it.
  expect(describedBy(attributes)).toContain('refus')
})

test.each(['daily', 'failed'] as const)(
  'the refusal %s marks no field: the demande was well formed',
  async (refus) => {
    const rendered = await formScreen({ refus })

    expect(text(rendered)).toContain(REFUSALS[refus])
    for (const field of ['url', 'email']) {
      expect(control(rendered, field)['aria-invalid']).toBeUndefined()
      expect(describedBy(control(rendered, field))).not.toContain('refus')
    }
  },
)
