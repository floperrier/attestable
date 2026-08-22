import { afterAll, beforeAll, expect, test } from 'vitest'
import { score } from '../src/score.ts'
import { survey } from '../src/survey.ts'
import { serveFixture } from './fixtures/server.ts'

let fixture: Awaited<ReturnType<typeof serveFixture>>
let sitemapSite: Awaited<ReturnType<typeof serveFixture>>
let largeSite: Awaited<ReturnType<typeof serveFixture>>

beforeAll(async () => {
  ;[fixture, sitemapSite, largeSite] = await Promise.all([
    serveFixture(),
    serveFixture('site-sitemap'),
    serveFixture('site-large'),
  ])
})
afterAll(() => Promise.all([fixture.close(), sitemapSite.close(), largeSite.close()]))

const paths = (urls: string[], origin: string) => urls.map((url) => url.slice(origin.length)).sort()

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

test('the control page produces no non-conformity', async () => {
  const result = await survey(`${fixture.url}/temoin.html`, { maxPages: 1, maxDepth: 0 })

  expect(result.nonConformities).toEqual([])
})

test('a single survey covers the whole site, and each non-conformity knows its pages', async () => {
  const result = await survey(fixture.url)
  const image = result.nonConformities.find((n) => n.criterion === '1.1')

  expect(paths(image?.pages ?? [], fixture.url)).toEqual(['/fautive-2.html', '/fautive.html'])
  expect(image?.occurrences).toBe(2)
  expect(image?.label).toMatch(/alternative/)
})

test('lacking a sitemap, the crawl follows links and stops at depth 3', async () => {
  const result = await survey(fixture.url)

  // `/niveau4.html`, one link further, is out of the périmètre. `/fautive.redirect`
  // lands on a page already surveyed and spends no second slot on it.
  expect(paths(result.pages, fixture.url)).toEqual([
    '/',
    '/fautive-2.html',
    '/fautive.html',
    '/niveau1.html',
    '/niveau2.html',
    '/niveau3.html',
    '/temoin.html',
  ])
})

test('the sitemap serves as the source of pages when the site publishes one', async () => {
  const result = await survey(sitemapSite.url)

  // `/non-liee.html` is declared by the sitemap and by no link: reaching it
  // proves the sitemap, and not the traversal, drew the périmètre.
  expect(paths(result.pages, sitemapSite.url)).toEqual([
    '/',
    '/liee.html',
    '/non-liee.html',
  ])
})

test('a site of more than 20 pages is capped at 20', async () => {
  const result = await survey(largeSite.url)

  expect(result.pages).toHaveLength(20)
})

test('the cap holds whatever the source of the pages, nearest pages first', async () => {
  const result = await survey(fixture.url, { maxPages: 3, maxDepth: 3 })

  // Breadth first: what the cap leaves room for are neighbours of the start URL,
  // and not the head of the deepest branch a traversal in depth would have taken.
  expect(paths(result.pages, fixture.url)).toEqual(['/', '/fautive-2.html', '/fautive.html'])
})

test('the fixture site scores what its violated criteria say it scores', async () => {
  const result = await survey(fixture.url)

  // Le site viole 1.1, 3.2, 9.1 et 11.1 : 4 des 15 critères examinés. Les 11
  // autres tiennent, soit 11 / 15 = 73,33 → 73.
  expect(score(result).value).toBe(73)
  expect(score(result).representative).toBe(true)
})

test('a page declared by the sitemap but missing makes the relevé partial', async () => {
  const result = await survey(sitemapSite.url)

  // `/disparue.html` est déclarée et introuvable : le score reste calculé, mais
  // il ne couvre pas tout le périmètre déclaré.
  expect(result.partial).toBe(true)
  expect(score(result)).toMatchObject({ value: 100, representative: false })
})

test('a start URL that never loads is an error, not an empty relevé', async () => {
  await expect(survey('http://127.0.0.1:1/')).rejects.toThrow(/aucune page/)
})
