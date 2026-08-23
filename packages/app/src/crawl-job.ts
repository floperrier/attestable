import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * Starts the crawl, outside this process and outside this request: Playwright
 * and twenty pages fit in no serverless function (ADR-0005). The job claims the
 * oldest relevé en attente by itself, so it is told nothing — which is also why
 * a job started twice for two demandes takes one each.
 *
 * Configured, this runs the Cloud Run job; unconfigured, it spawns the worker
 * next door, which is what a development machine has. Nothing in between: a
 * missing configuration is a machine without GCP, not a broken deployment.
 */
export function startCrawlJob(): void {
  const job = process.env.CRAWL_JOB
  if (!job) return startWorkerProcess()

  // Fire and forget, like the child process it replaces. A relevé whose job
  // never started stays « en attente » and is failed after fifteen minutes by
  // the page that reads it — the request that asked for it is not the place to
  // discover that Cloud Run is down.
  void runCloudRunJob(job).catch((error: unknown) => {
    console.error('Le job de crawl n’a pas démarré :', error)
  })
}

function startWorkerProcess(): void {
  const job = resolve(process.cwd(), '../moteur/src/job.ts')
  spawn(process.execPath, [job], { detached: true, stdio: 'ignore' }).unref()
}

/**
 * Executes the job, authenticated by the identity Vercel gives the deployment
 * itself (ADR-0008). No key is stored anywhere: the OIDC token Vercel injects is
 * traded for a federated token, which impersonates the service account allowed
 * to run this one job.
 *
 * ponytail: the token is read from the environment, which is where Vercel puts
 * it for the invocation. Reach for `@vercel/oidc` if a long-lived instance ever
 * hands out a stale one.
 */
async function runCloudRunJob(job: string): Promise<void> {
  const identity = process.env.VERCEL_OIDC_TOKEN
  const audience = process.env.CRAWL_JOB_AUDIENCE
  const account = process.env.CRAWL_JOB_ACCOUNT
  if (!identity || !audience || !account)
    throw new Error('CRAWL_JOB est configuré, mais pas la fédération qui l’autorise.')

  const federated = await post<{ access_token: string }>('https://sts.googleapis.com/v1/token', {
    body: {
      audience,
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      scope: CLOUD_PLATFORM,
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
      subjectToken: identity,
    },
  })

  const impersonated = await post<{ accessToken: string }>(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${account}:generateAccessToken`,
    { token: federated.access_token, body: { scope: [CLOUD_PLATFORM] } },
  )

  await post(`https://run.googleapis.com/v2/${job}:run`, { token: impersonated.accessToken })
}

const CLOUD_PLATFORM = 'https://www.googleapis.com/auth/cloud-platform'

async function post<T>(
  url: string,
  { token, body }: { token?: string; body?: unknown },
): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body ?? {}),
  })
  if (!response.ok) throw new Error(`${url} a répondu ${response.status}`)
  return (await response.json()) as T
}
