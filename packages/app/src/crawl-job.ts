import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * Starts the crawl, outside this process and outside this request: Playwright
 * and twenty pages fit in no serverless function (ADR-0005). The job claims the
 * oldest relevé en attente by itself, so it is told nothing — which is also why
 * a job started twice for two demandes takes one each.
 *
 * ponytail: a local child process, which is what a development machine has. In
 * production this is one call to the Cloud Run Jobs API, and the file it is
 * replaced in is this one.
 */
export function startCrawlJob(): void {
  const job = resolve(process.cwd(), '../moteur/src/job.ts')
  spawn(process.execPath, [job], { detached: true, stdio: 'ignore' }).unref()
}
