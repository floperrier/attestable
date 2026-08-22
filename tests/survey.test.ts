import { afterAll, beforeAll, expect, test } from 'vitest'
import { survey } from '../src/survey.ts'
import { serveFixture } from './fixtures/server.ts'

let fixture: Awaited<ReturnType<typeof serveFixture>>

beforeAll(async () => {
  fixture = await serveFixture()
})
afterAll(() => fixture.close())

test('the faulty page yields the expected non-conformities, attached to their criterion', async () => {
  const result = await survey(`${fixture.url}/fautive.html`)

  expect(
    result.nonConformities.map(({ criterion, axeRule, severity }) => ({
      criterion,
      axeRule,
      severity,
    })),
  ).toEqual([
    { criterion: '1.1', axeRule: 'image-alt', severity: 'critical' },
    { criterion: '11.1', axeRule: 'label', severity: 'critical' },
    { criterion: '3.2', axeRule: 'color-contrast', severity: 'major' },
    { criterion: '9.1', axeRule: 'heading-order', severity: 'minor' },
  ])
})

test('each non-conformity carries its pages and its occurrence count', async () => {
  const result = await survey(`${fixture.url}/fautive.html`)
  const image = result.nonConformities.find((n) => n.criterion === '1.1')

  expect(image).toMatchObject({ pages: [`${fixture.url}/fautive.html`], occurrences: 1 })
  expect(image?.label).toMatch(/alternative/)
})

test('the control page produces no non-conformity', async () => {
  const result = await survey(`${fixture.url}/temoin.html`)

  expect(result.nonConformities).toEqual([])
  expect(result.pages).toEqual([`${fixture.url}/temoin.html`])
})
