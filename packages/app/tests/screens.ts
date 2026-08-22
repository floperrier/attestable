import type { ReactNode } from 'react'

/**
 * How a screen of the application is rendered by a test: the page functions are
 * async, and everything they return is synchronous, so awaiting one is enough to
 * get a tree — no browser, no DOM stub, and nothing of Next running.
 */

type FormParams = { refus?: string; url?: string }

export async function formScreen(searchParams: FormParams = {}): Promise<ReactNode> {
  const { default: FreeSurveyForm } = await import('../src/app/page.tsx')
  return await FreeSurveyForm({ searchParams: Promise.resolve(searchParams) })
}

export async function surveyScreen(id: string, gravite?: string): Promise<ReactNode> {
  const { default: SurveyPage } = await import('../src/app/releves/[id]/page.tsx')
  return await SurveyPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({ gravite }),
  })
}
