import { afterEach, expect, test, vi } from 'vitest'
import { sendSurveyEmail, surveyEmail } from '../src/email.ts'
import type { StoredSurvey, SurveyStatus } from '../src/store.ts'

const REPORT = 'https://app.attestable.fr/releves/2a1d9c66-0f4e-4a3f-9c1e-4b2d7f0e6a55'

function stored(overrides: Partial<StoredSurvey> = {}): StoredSurvey {
  return {
    id: '2a1d9c66-0f4e-4a3f-9c1e-4b2d7f0e6a55',
    status: 'done' as SurveyStatus,
    email: 'agence@exemple.fr',
    startUrl: 'https://exemple.fr/',
    timestamp: '2026-03-04T09:00:00.000Z',
    pages: ['https://exemple.fr/', 'https://exemple.fr/contact'],
    pagesProcessed: 2,
    estimatedPages: 2,
    failure: null,
    partial: false,
    blockedByRobots: false,
    nonConformities: [
      {
        criterion: '1.1',
        label: 'Image sans alternative textuelle',
        severity: 'critical',
        axeRule: 'image-alt',
        pages: ['https://exemple.fr/'],
        occurrences: 3,
      },
    ],
    ...overrides,
  }
}

test('a relevé terminé carries its score and a link that needs no account', () => {
  const { subject, text } = surveyEmail(stored(), REPORT)

  expect(subject).toBe('Relevé RGAA de exemple.fr : 93/100')
  expect(text).toContain('Score de conformité : 93/100')
  expect(text).toContain('1 non-conformité constatée sur 2 pages relevées : 1 critique, 0 majeure')
  expect(text).toContain(REPORT)
  expect(text).toContain('aucun compte')
  // ADR-0002: the refusal to conclude travels with the score, email included.
  expect(text).toContain('ne conclut pas à la conformité')
})

test('a relevé partiel says its score does not represent the site', () => {
  const { text } = surveyEmail(stored({ status: 'partial', partial: true }), REPORT)

  expect(text).toContain('Relevé partiel')
  expect(text).toContain("n'est pas représentatif")
})

test('a relevé en échec qualifié explains itself, and carries no score', () => {
  const { subject, text } = surveyEmail(
    stored({
      status: 'blocked_by_robots',
      blockedByRobots: true,
      partial: true,
      pages: [],
      nonConformities: [],
      failure: 'robots.txt interdit /',
    }),
    REPORT,
  )

  expect(subject).toBe('Relevé RGAA de exemple.fr : relevé bloqué par robots.txt')
  expect(text).toContain('robots.txt interdit /')
  expect(text).toContain(REPORT)
  expect(text).not.toMatch(/\d+\/100/)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test('the email goes out from alertes@attestable.fr, to the address that asked', async () => {
  vi.stubEnv('RESEND_API_KEY', 'clé')
  vi.stubEnv('APP_URL', 'https://app.attestable.fr/')
  const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'))
  vi.stubGlobal('fetch', fetched)

  await sendSurveyEmail(stored())

  expect(JSON.parse(String(fetched.mock.calls[0][1]?.body))).toMatchObject({
    from: 'Attestable <alertes@attestable.fr>',
    to: 'agence@exemple.fr',
    text: expect.stringContaining('https://app.attestable.fr/releves/'),
  })
})

test.for([undefined, ''])(
  'unconfigured Resend (%s) is silence, not a failure: a relevé is worth writing anyway',
  async (value) => {
    vi.stubEnv('RESEND_API_KEY', value)
    vi.stubEnv('APP_URL', value)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetched = vi.fn()
    vi.stubGlobal('fetch', fetched)

    await expect(sendSurveyEmail(stored())).resolves.toBeUndefined()
    expect(fetched).not.toHaveBeenCalled()
  },
)
