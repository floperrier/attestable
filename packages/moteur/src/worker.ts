import { DEFAULT_SCOPE, type Scope } from './crawl.ts'
import { sendSurveyEmail } from './email.ts'
import {
  claimSurvey,
  failSurvey,
  readSurvey,
  recordProgress,
  saveSurvey,
  type Db,
  type SurveyStatus,
} from './store.ts'
import { survey } from './engine.ts'
import { SurveyFailure } from './survey.ts'

/**
 * Runs the oldest relevé en attente to its end, and returns its identifier, or
 * nothing when there is none to run. This is what happens outside the
 * request/response cycle: Playwright and twenty pages fit in no serverless
 * function, so the web application only records the demande and this consumes
 * it — one process per relevé, from the base to the base.
 *
 * The progression is written to the relevé as the crawl goes, and read from
 * there: nothing is pushed anywhere.
 */
export async function runNext(db: Db, scope: Scope = DEFAULT_SCOPE): Promise<string | undefined> {
  const claim = await claimSurvey(db)
  if (claim === undefined) return undefined

  try {
    const result = await survey(claim.startUrl, scope, (progress) =>
      recordProgress(db, claim.id, progress.pagesProcessed, progress.estimatedPages),
    )
    await saveSurvey(db, claim.id, result)
  } catch (error) {
    // ponytail: anything that is not a qualified failure is recorded as
    // « injoignable », which is what it looks like from outside — no relevé came
    // of it. The message is kept so that a bug of ours is not read as a bug of
    // the site. Give it its own state if the two ever need telling apart.
    const status: SurveyStatus = error instanceof SurveyFailure ? error.status : 'unreachable'
    // A crawl that overran its timeout has already been failed by whoever read
    // the relevé, and the base then refuses to hear about it — rightly, and this
    // process has nothing left to say either.
    await failSurvey(db, claim.id, status, message(error)).catch(() => {})
  }

  // ponytail: a worker that dies mid-crawl announces nothing — the relevé is
  // failed much later, by whoever reads it, and this process is gone by then.
  // Move the send behind that reaper the day a crawl dies often enough to
  // notice.
  //
  // The relevé is announced as it was written, failure included: the base is
  // read back rather than the result reused, so that the email says exactly
  // what the link it carries will show. An address that cannot be written to
  // does not undo a relevé that exists.
  const stored = await readSurvey(db, claim.id)
  if (stored !== undefined) {
    await sendSurveyEmail(stored).catch((error) =>
      console.error(`Email non envoyé : ${message(error)}`),
    )
  }
  return claim.id
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
