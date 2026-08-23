import { afterEach, expect, test, vi } from 'vitest'
import { startCrawlJob } from '../src/crawl-job.ts'

/**
 * The identity comes from the library, not from the environment: inside a
 * Function the token is a request header, and reading `VERCEL_OIDC_TOKEN`
 * instead works on a laptop and fails in production. Mocking here is what makes
 * the difference visible — no environment variable is stubbed for the token.
 */
vi.mock('@vercel/oidc', () => ({ getVercelOidcTokenSync: () => 'le-jeton-de-vercel' }))

/**
 * What the deployment does when it asks Cloud Run for a relevé. The interest is
 * not the HTTP shape but what travels: the identity Vercel gives the deployment,
 * never a key, and a call aimed at the one job the service account may run.
 */
const JOB = 'projects/attestable-releve/locations/europe-west9/jobs/attestable'
const AUDIENCE =
  '//iam.googleapis.com/projects/874288337866/locations/global/workloadIdentityPools/vercel/providers/vercel-oidc'
const ACCOUNT = 'crawl-trigger@attestable-releve.iam.gserviceaccount.com'

function configured(): void {
  vi.stubEnv('CRAWL_JOB', JOB)
  vi.stubEnv('CRAWL_JOB_AUDIENCE', AUDIENCE)
  vi.stubEnv('CRAWL_JOB_ACCOUNT', ACCOUNT)
}

/** The three answers Google gives, in the order they are asked for. */
function googleAnswers(): ReturnType<typeof vi.fn> {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })
  return vi
    .fn()
    .mockResolvedValueOnce(answer({ access_token: 'jeton-fédéré' }))
    .mockResolvedValueOnce(answer({ accessToken: 'jeton-du-compte' }))
    .mockResolvedValueOnce(answer({ metadata: { name: 'attestable-9mxrb' } }))
}

/** The bodies and headers of one call, whatever fetch was handed. */
function call(fetched: ReturnType<typeof vi.fn>, nth: number) {
  const [url, options] = fetched.mock.calls[nth] as [string, RequestInit]
  return {
    url,
    body: JSON.parse(String(options.body)),
    authorization: (options.headers as Record<string, string>).authorization,
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('the deployment trades its own identity for the right to run the job', async () => {
  configured()
  const fetched = googleAnswers()
  vi.stubGlobal('fetch', fetched)

  startCrawlJob()
  await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(3))

  // Vercel's token is what gets traded, and the audience names the provider
  // allowed to accept it.
  const exchange = call(fetched, 0)
  expect(exchange.url).toBe('https://sts.googleapis.com/v1/token')
  expect(exchange.body).toMatchObject({ audience: AUDIENCE, subjectToken: 'le-jeton-de-vercel' })

  // Then the service account, impersonated with the federated token, not a key.
  const impersonation = call(fetched, 1)
  expect(impersonation.url).toContain(`${ACCOUNT}:generateAccessToken`)
  expect(impersonation.authorization).toBe('Bearer jeton-fédéré')

  // Finally the job, and only it.
  const run = call(fetched, 2)
  expect(run.url).toBe(`https://run.googleapis.com/v2/${JOB}:run`)
  expect(run.authorization).toBe('Bearer jeton-du-compte')
})

test('no key travels: nothing in the calls looks like a stored secret', async () => {
  configured()
  const fetched = googleAnswers()
  vi.stubGlobal('fetch', fetched)

  startCrawlJob()
  await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(3))

  const sent = JSON.stringify(fetched.mock.calls)
  expect(sent).not.toContain('PRIVATE KEY')
  expect(sent).not.toContain('service_account')
})

test('a refused exchange leaves the relevé en attente rather than failing the request', async () => {
  configured()
  const fetched = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })
  vi.stubGlobal('fetch', fetched)
  const complained = vi.spyOn(console, 'error').mockImplementation(() => {})

  expect(() => startCrawlJob()).not.toThrow()
  await vi.waitFor(() => expect(complained).toHaveBeenCalled())
})

test('a configured job without its federation says so, and does not spawn a worker', async () => {
  vi.stubEnv('CRAWL_JOB', JOB)
  vi.stubEnv('CRAWL_JOB_AUDIENCE', undefined)
  const complained = vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetched = vi.fn()
  vi.stubGlobal('fetch', fetched)

  startCrawlJob()
  await vi.waitFor(() => expect(complained).toHaveBeenCalled())
  expect(fetched).not.toHaveBeenCalled()
})
