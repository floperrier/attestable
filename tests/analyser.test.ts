import { afterAll, beforeAll, expect, test } from 'vitest'
import { analyser } from '../src/analyser.ts'
import { servirLaFixture } from './fixtures/serveur.ts'

let fixture: Awaited<ReturnType<typeof servirLaFixture>>

beforeAll(async () => {
  fixture = await servirLaFixture()
})
afterAll(() => fixture.fermer())

test('la page fautive donne les non-conformités attendues, rattachées à leur critère', async () => {
  const releve = await analyser(`${fixture.url}/fautive.html`)

  expect(
    releve.nonConformites.map(({ critere, regleAxe, gravite }) => ({ critere, regleAxe, gravite })),
  ).toEqual([
    { critere: '1.1', regleAxe: 'image-alt', gravite: 'critique' },
    { critere: '11.1', regleAxe: 'label', gravite: 'critique' },
    { critere: '3.2', regleAxe: 'color-contrast', gravite: 'majeure' },
    { critere: '9.1', regleAxe: 'heading-order', gravite: 'mineure' },
  ])
})

test('chaque non-conformité porte ses pages et son nombre d’occurrences', async () => {
  const releve = await analyser(`${fixture.url}/fautive.html`)
  const image = releve.nonConformites.find((n) => n.critere === '1.1')

  expect(image).toMatchObject({ pages: [`${fixture.url}/fautive.html`], occurrences: 1 })
  expect(image?.intitule).toMatch(/alternative/)
})

test('la page témoin ne produit aucune non-conformité', async () => {
  const releve = await analyser(`${fixture.url}/temoin.html`)

  expect(releve.nonConformites).toEqual([])
  expect(releve.pages).toEqual([`${fixture.url}/temoin.html`])
})
