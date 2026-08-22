import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { score } from '../src/score.ts'
import { migrate, readSurvey, requestSurvey } from '../src/store.ts'
import { runNext } from '../src/worker.ts'
import { serveFixture } from './fixtures/server.ts'

let fixture: Awaited<ReturnType<typeof serveFixture>>
let forbidden: Awaited<ReturnType<typeof serveFixture>>
let authenticated: Awaited<ReturnType<typeof serveFixture>>
let db: PGlite

beforeAll(async () => {
  ;[fixture, forbidden, authenticated] = await Promise.all([
    serveFixture(),
    serveFixture('site-interdit'),
    serveFixture('site-authentifie'),
  ])
})
afterAll(() => Promise.all([fixture.close(), forbidden.close(), authenticated.close()]))

beforeEach(async () => {
  db = new PGlite()
  await migrate(db)
  return () => db.close()
})

test('the worker takes a demande and leaves a relevé behind it', async () => {
  const id = (await requestSurvey(db, fixture.url, 'agence@exemple.fr'))!

  expect(await runNext(db)).toBe(id)

  const stored = await readSurvey(db, id)
  expect(stored!.status).toBe('done')
  expect(stored!.pages).toHaveLength(7)
  // The same relevé the engine renders in the CLI, read back out of the base.
  expect(score(stored!)).toMatchObject({ value: 73, representative: true })
  expect(stored!.nonConformities.map((n) => n.criterion)).toEqual(['1.1', '11.1', '3.2', '9.1'])
})

test('the progression is readable from the relevé while the crawl runs', async () => {
  const id = (await requestSurvey(db, fixture.url, 'agence@exemple.fr'))!

  const running = runNext(db)
  // Read the relevé the way the progression page does — every so often, from the
  // base, nothing pushed — and keep the first reading that shows movement.
  let seen
  while (seen === undefined) {
    await new Promise((tick) => setTimeout(tick, 100))
    const stored = await readSurvey(db, id)
    if (stored!.status !== 'running') break
    if (stored!.pagesProcessed > 0) seen = stored
  }
  await running

  expect(seen).toMatchObject({ status: 'running' })
  expect(seen!.pagesProcessed).toBeGreaterThan(0)
  expect(seen!.estimatedPages).toBeGreaterThanOrEqual(seen!.pagesProcessed)
  expect(await readSurvey(db, id)).toMatchObject({ status: 'done', pagesProcessed: 7 })
})

test('a site that forbids the crawl is a relevé bloqué, not a relevé échoué', async () => {
  const id = (await requestSurvey(db, forbidden.url, 'agence@exemple.fr'))!

  await runNext(db)

  const stored = await readSurvey(db, id)
  expect(stored).toMatchObject({ status: 'blocked_by_robots', pages: [], nonConformities: [] })
  expect(score(stored!).representative).toBe(false)
})

test('a site behind a login is a relevé en authentification requise', async () => {
  const id = (await requestSurvey(db, authenticated.url, 'agence@exemple.fr'))!

  await runNext(db)

  expect(await readSurvey(db, id)).toMatchObject({ status: 'auth_required' })
})

test('a site that does not answer is a relevé injoignable, with what happened', async () => {
  const id = (await requestSurvey(db, 'http://127.0.0.1:1/', 'agence@exemple.fr'))!

  await runNext(db)

  expect(await readSurvey(db, id)).toMatchObject({
    status: 'unreachable',
    failure: expect.stringMatching(/aucune page/),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('the relevé is announced by email once the crawl is over', async () => {
  vi.stubEnv('RESEND_API_KEY', 'clé')
  vi.stubEnv('APP_URL', 'https://app.attestable.fr')
  const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'))
  vi.stubGlobal('fetch', fetched)
  const id = (await requestSurvey(db, fixture.url, 'agence@exemple.fr'))!

  await runNext(db)

  // The crawl fetches too — robots.txt among others — so the call to Resend is
  // picked out by where it went rather than by being the first one.
  const call = fetched.mock.calls.find(([url]) => url.includes('resend.com'))
  expect(call).toBeDefined()
  expect(JSON.parse(String(call![1]?.body))).toMatchObject({
    to: 'agence@exemple.fr',
    text: expect.stringContaining(`https://app.attestable.fr/releves/${id}`),
  })
})

test('the worker has nothing to do when no relevé is en attente', async () => {
  expect(await runNext(db)).toBeUndefined()
})
