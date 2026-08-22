import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { score } from '../src/score.ts'
import {
  claimSurvey,
  failSurvey,
  migrate,
  readSurvey,
  recordProgress,
  requestSurvey,
  saveSurvey,
} from '../src/store.ts'
import type { Survey } from '../src/survey.ts'

// A real Postgres, in memory: the immutability of a relevé and the file the
// workers draw from are rules of the base, and testing them against anything
// else would be testing something else.
let db: PGlite

beforeEach(async () => {
  db = new PGlite()
  await migrate(db)
})
afterEach(() => db.close())

const finding: Survey = {
  startUrl: 'https://exemple.fr/',
  timestamp: '2026-08-22T10:00:00.000Z',
  pages: ['https://exemple.fr/', 'https://exemple.fr/contact'],
  partial: false,
  blockedByRobots: false,
  nonConformities: [
    {
      criterion: '1.1',
      label: 'Image sans alternative textuelle',
      severity: 'critical',
      axeRule: 'image-alt',
      pages: ['https://exemple.fr/'],
      occurrences: 2,
    },
    {
      criterion: '9.1',
      label: 'Hiérarchie de titres rompue',
      severity: 'minor',
      axeRule: 'heading-order',
      pages: ['https://exemple.fr/', 'https://exemple.fr/contact'],
      occurrences: 3,
    },
  ],
}

test('a relevé is born en attente, carrying the email and nothing else about who asked', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/boutique', 'agence@exemple.fr'))!

  const stored = await readSurvey(db, id)
  expect(stored).toMatchObject({
    status: 'pending',
    startUrl: 'https://exemple.fr/boutique',
    email: 'agence@exemple.fr',
    pages: [],
    nonConformities: [],
  })

  // The site is the unit, the relevé is the event: two demandes on one site
  // leave one site behind.
  await requestSurvey(db, 'https://exemple.fr/contact', 'autre@exemple.fr')
  const { rows } = await db.query<{ count: string }>('select count(*) as count from site')
  expect(Number(rows[0]!.count)).toBe(1)
})

test('a finding survives the base, gravest non-conformité first', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await saveSurvey(db, id, finding)

  const stored = await readSurvey(db, id)
  expect(stored).toMatchObject({
    status: 'done',
    pages: finding.pages,
    timestamp: finding.timestamp,
    nonConformities: finding.nonConformities,
  })
  expect(score(stored!)).toMatchObject({ representative: true })
})

test('a relevé terminé cannot be touched again', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await saveSurvey(db, id, finding)

  await expect(
    db.query('update survey set status = $2 where id = $1', [id, 'pending']),
  ).rejects.toThrow(/immuable/)
  await expect(db.query('delete from survey where id = $1', [id])).rejects.toThrow(/immuable/)
  await expect(
    db.query('update non_conformity set occurrences = 99 where survey_id = $1', [id]),
  ).rejects.toThrow(/immuable/)
  await expect(
    db.query('delete from non_conformity where survey_id = $1', [id]),
  ).rejects.toThrow(/immuable/)
  // Appending a constat rewrites the relevé as surely as editing one.
  await expect(
    db.query(
      `insert into non_conformity
         (survey_id, criterion, label, severity, axe_rule, pages, occurrences)
       values ($1, '3.2', 'Contraste insuffisant', 'major', 'color-contrast', '{}', 1)`,
      [id],
    ),
  ).rejects.toThrow(/immuable/)
})

test('the progression of a relevé en cours is readable, in pages sur total estimé', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await recordProgress(db, id, 3, 12)

  expect(await readSurvey(db, id)).toMatchObject({
    status: 'running',
    pagesProcessed: 3,
    estimatedPages: 12,
  })
})

test('a relevé partiel keeps its score and says it is not representative', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await saveSurvey(db, id, { ...finding, partial: true })

  const stored = await readSurvey(db, id)
  expect(stored!.status).toBe('partial')
  // Two criteria violated of the fifteen examined: 13 / 15 = 86,66 → 86. The
  // score is still there, and it is the state that says not to read it as one.
  expect(score(stored!)).toMatchObject({ value: 86, representative: false })
})

test.each([
  ['blocked_by_robots', 'robots.txt interdit le crawl de cette URL'],
  ['auth_required', 'authentification requise'],
  ['unreachable', 'le site ne répond pas'],
] as const)('the qualified failure %s is a state of the relevé', async (status, failure) => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await failSurvey(db, id, status, failure)

  const stored = await readSurvey(db, id)
  expect(stored).toMatchObject({ status, failure, nonConformities: [] })
  // No relevé came of it, so no score may pass for one.
  expect(score(stored!).representative).toBe(false)
})

test('an address gets one relevé a day, and the base is what refuses the second', async () => {
  expect(await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr')).toBeDefined()
  expect(await requestSurvey(db, 'https://autre.fr/', 'agence@exemple.fr')).toBeUndefined()
  // And pressing shift is not a second address.
  expect(await requestSurvey(db, 'https://autre.fr/', 'Agence@Exemple.fr')).toBeUndefined()

  // The day is spent for that address and for no other.
  expect(await requestSurvey(db, 'https://exemple.fr/', 'voisine@exemple.fr')).toBeDefined()

  // And it is spent for a day, not forever.
  await db.query(
    `update survey set requested_at = now() - interval '1 day' where email = $1`,
    ['agence@exemple.fr'],
  )
  expect(await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr')).toBeDefined()
})

test('a demande without an email is refused: nothing is crawled for nobody', async () => {
  await expect(requestSurvey(db, 'https://exemple.fr/', '')).rejects.toThrow()
})

test('a relevé is claimed once, oldest first', async () => {
  const first = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  const second = (await requestSurvey(db, 'https://autre.fr/', 'autre@exemple.fr'))!

  expect(await claimSurvey(db)).toMatchObject({ id: first, startUrl: 'https://exemple.fr/' })
  expect(await claimSurvey(db)).toMatchObject({ id: second })
  expect(await claimSurvey(db)).toBeUndefined()
})

test('a relevé left en cours too long is failed when it is read', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await db.query(`update survey set started_at = now() - interval '20 minutes' where id = $1`, [id])

  expect(await readSurvey(db, id)).toMatchObject({ status: 'unreachable' })
})

test('a relevé that waited a long time in the file still gets its crawl', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await db.query(`update survey set requested_at = now() - interval '2 hours' where id = $1`, [id])
  await claimSurvey(db)

  // The fifteen minutes are the crawl's, not the queue's: a demande that waited
  // must not be declared injoignable the moment its crawl starts.
  expect(await readSurvey(db, id)).toMatchObject({ status: 'running' })
})

test('a relevé partiel closes on what it estimated, not on what it managed', async () => {
  const id = (await requestSurvey(db, 'https://exemple.fr/', 'agence@exemple.fr'))!
  await claimSurvey(db)
  await recordProgress(db, id, 2, 12)
  await saveSurvey(db, id, { ...finding, partial: true })

  expect(await readSurvey(db, id)).toMatchObject({ pagesProcessed: 2, estimatedPages: 12 })
})
