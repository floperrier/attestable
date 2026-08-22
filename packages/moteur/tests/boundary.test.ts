import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { survey } from '../src/survey.ts'
import { serveFixture } from './fixtures/server.ts'

let robotsSite: Awaited<ReturnType<typeof serveFixture>>
let forbiddenSite: Awaited<ReturnType<typeof serveFixture>>
let redirectingSite: Awaited<ReturnType<typeof serveFixture>>

beforeAll(async () => {
  ;[robotsSite, forbiddenSite, redirectingSite] = await Promise.all([
    serveFixture('site-robots'),
    serveFixture('site-interdit'),
    serveFixture('site-redirection-interne'),
  ])
})
afterAll(() => Promise.all([robotsSite.close(), forbiddenSite.close(), redirectingSite.close()]))

const run = promisify(execFile)
const cli = new URL('../src/cli.ts', import.meta.url).pathname

const paths = (urls: string[], origin: string) => urls.map((url) => url.slice(origin.length)).sort()

test('an URL on a private range is refused before anything is launched', async () => {
  // Un réseau privé, et l'adresse link-local sur laquelle les hébergeurs
  // servent leurs métadonnées d'instance.
  await expect(survey('http://10.0.0.1/')).rejects.toThrow(/adresse http publique/)
  await expect(survey('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(
    /adresse http publique/,
  )
})

test('an URL that is not http is refused', async () => {
  await expect(survey('file:///etc/passwd')).rejects.toThrow(/adresse http publique/)
})

test('a redirection towards a private range interrupts the crawl', async () => {
  await expect(survey(redirectingSite.url)).rejects.toThrow(/redirection/)
})

test('robots.txt keeps the crawl out of the branch it forbids', async () => {
  const result = await survey(robotsSite.url)

  // `/prive/public.html` est réautorisée nommément, `/ouvert/interdite.html`
  // n'est interdite que par un motif à joker, et le groupe `Bingbot` n'interdit
  // rien à ce crawl.
  expect(paths(result.pages, robotsSite.url)).toEqual([
    '/',
    '/prive/public.html',
    '/publique.html',
  ])
  // Une page interdite n'est pas une page injoignable : elle rétrécit le
  // périmètre, elle ne rend pas le relevé partiel.
  expect(result.partial).toBe(false)
})

test('a start URL forbidden by robots.txt is a qualified state, not a failure to load', async () => {
  const result = await survey(forbiddenSite.url)

  expect(result.blockedByRobots).toBe(true)
  expect(result.pages).toEqual([])
})

test('localhost is refused too, once the hole the test run opens is closed', async () => {
  // Ce garde-fou ne se vérifie qu'en fermant `ATTESTABLE_ALLOW_LOOPBACK`, que le
  // reste de la suite laisse ouvert pour joindre ses sites de fixtures — et que
  // rien d'autre que la suite ne pose.
  const env = { ...process.env, ATTESTABLE_ALLOW_LOOPBACK: '' }

  for (const url of ['http://localhost:9/', 'http://[::1]:9/', robotsSite.url]) {
    await expect(run('node', [cli, 'releve', url], { env })).rejects.toMatchObject({
      code: 2,
      stderr: expect.stringContaining("n'est pas une adresse http publique"),
    })
  }
})
