'use server'

import { redirect } from 'next/navigation'
import { isPublicUrl } from '@attestable/moteur/boundary.ts'
import { requestSurvey } from '@attestable/moteur/store.ts'
import { db } from '../db.ts'
import { startCrawlJob } from '../crawl-job.ts'
import type { Refusal } from '../refusals.ts'

/**
 * The trust boundary of the public scanner, in the order it costs least to
 * refuse in: a malformed demande costs a parse, a private address costs a
 * resolution, and only what got past both spends the day's single analysis.
 *
 * Nothing is crawled here. A relevé is recorded and a job is started on it,
 * because twenty pages in a browser fit in no request/response cycle (ADR-0005).
 */
export async function requestFreeSurvey(form: FormData): Promise<never> {
  const startUrl = String(form.get('url') ?? '').trim()
  const email = String(form.get('email') ?? '').trim()

  const parsed = URL.parse(startUrl)
  if (parsed === null || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
    refuse('url', startUrl)
  }
  // Deliberately not a full grammar: the address is only ever proven by the
  // email that gets sent to it, and a stricter test refuses valid addresses.
  if (!/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(email)) refuse('email', startUrl)
  if (!(await isPublicUrl(startUrl))) refuse('private', startUrl)

  let id
  try {
    id = await requestSurvey(await db(), startUrl, email)
  } catch {
    refuse('failed', startUrl)
  }
  if (id === undefined) refuse('daily', startUrl)

  startCrawlJob()
  redirect(`/releves/${id}`)
}

/** Back to the form, with what to say and what was typed. */
function refuse(reason: Refusal, startUrl: string): never {
  redirect(`/?refus=${reason}&url=${encodeURIComponent(startUrl)}`)
}
