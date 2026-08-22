import { readSurvey, type Db } from '@attestable/moteur/store.ts'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { REFUSALS } from '../src/refusals.ts'
import { closeDatabase, database } from './database.ts'
import { Redirection } from './next.ts'
import { text } from './render.ts'
import { formScreen } from './screens.ts'

/**
 * The trust boundary of the analyse gratuite, exercised where a visitor meets
 * it: a FormData goes in, and what comes out is the address the browser is sent
 * to. A refused demande is followed to the form it lands on, because the refusal
 * is only done once the visitor has read a sentence about it.
 */

vi.mock('next/navigation', () => import('./next.ts'))

const { base, startCrawlJob } = vi.hoisted(() => ({
  base: { broken: false },
  startCrawlJob: vi.fn(),
}))

vi.mock('../src/db.ts', () => ({ db: () => (base.broken ? BROKEN : database()) }))
// Nothing is crawled by a test, and no process is spawned by one either.
vi.mock('../src/crawl-job.ts', () => ({ startCrawlJob }))

/** A base that answers nothing: for the demande, one refusal among the others. */
const BROKEN: Db = { query: () => Promise.reject(new Error('base injoignable')) }

beforeEach(() => {
  base.broken = false
  startCrawlJob.mockClear()
})
afterEach(closeDatabase)

// A domain that resolves to nothing is not refused: the crawl is what finds out
// whether it answers. So a well-formed demande needs no network here.
const SITE = 'https://exemple.fr/boutique'
const RELEVE = /^\/releves\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Submits the demande, and gives back where the visitor is sent. */
async function submit(url: string, email: string): Promise<URL> {
  const { requestFreeSurvey } = await import('../src/app/actions.ts')
  const form = new FormData()
  form.set('url', url)
  form.set('email', email)

  const outcome = await requestFreeSurvey(form).catch((error: unknown) => error)
  if (!(outcome instanceof Redirection)) throw new Error(`la demande n'a pas redirigé : ${outcome}`)
  return new URL(outcome.target, 'https://attestable.fr')
}

/** Submits a demande, and reads back the form the refusal sends the visitor to. */
async function refusalShown(url: string, email: string): Promise<string> {
  const target = await submit(url, email)
  expect(target.pathname).toBe('/')

  return text(await formScreen(Object.fromEntries(target.searchParams)))
}

test('an URL and an email are all it takes: no account, and a relevé en attente', async () => {
  const target = await submit(SITE, 'agence@exemple.fr')

  expect(target.pathname).toMatch(RELEVE)
  // The email is the only thing the base is told about who asked.
  expect(
    await readSurvey(await database(), target.pathname.replace('/releves/', '')),
  ).toMatchObject({
    status: 'pending',
    startUrl: SITE,
    email: 'agence@exemple.fr',
    nonConformities: [],
  })
  // The crawl happens outside the request, and is started rather than awaited.
  expect(startCrawlJob).toHaveBeenCalled()
})

test('what the visitor typed comes back in the form, to be corrected and not retyped', async () => {
  const target = await submit('pas-une-url', 'agence@exemple.fr')

  expect(target.searchParams.get('url')).toBe('pas-une-url')
})

test.each([
  ['pas-une-url', 'agence@exemple.fr', REFUSALS.url],
  ['ftp://exemple.fr/', 'agence@exemple.fr', REFUSALS.url],
  [SITE, '', REFUSALS.email],
  [SITE, 'agence', REFUSALS.email],
  [SITE, 'agence@exemple', REFUSALS.email],
  // A private range, and the link-local address hosts serve their instance
  // metadata on.
  ['http://10.0.0.1/', 'agence@exemple.fr', REFUSALS.private],
  ['http://169.254.169.254/latest/meta-data/', 'agence@exemple.fr', REFUSALS.private],
])('« %s » with « %s » sends the visitor back with the sentence', async (url, email, sentence) => {
  expect(await refusalShown(url, email)).toContain(sentence)
})

test('an email gets one analyse a day, and reads why the second is refused', async () => {
  await submit(SITE, 'agence@exemple.fr')

  expect(await refusalShown('https://autre.fr/', 'agence@exemple.fr')).toContain(REFUSALS.daily)
  // And pressing shift is not a second address.
  expect(await refusalShown('https://autre.fr/', 'Agence@Exemple.fr')).toContain(REFUSALS.daily)
  // The day is spent for that address and for no other.
  expect((await submit('https://autre.fr/', 'voisine@exemple.fr')).pathname).toMatch(RELEVE)
  expect(startCrawlJob).toHaveBeenCalledTimes(2)
})

test('a base that cannot record the demande is a sentence to read, not a stack trace', async () => {
  base.broken = true

  expect(await refusalShown(SITE, 'agence@exemple.fr')).toContain(REFUSALS.failed)
  expect(startCrawlJob).not.toHaveBeenCalled()
})
