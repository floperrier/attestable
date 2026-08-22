import { PGlite } from '@electric-sql/pglite'
import { migrate } from '@attestable/moteur/store.ts'

/**
 * A real Postgres, in memory, opened on first use: the daily limit and the
 * immutabilité of a relevé are rules of the base, and a test that stubbed them
 * away would be testing something else. Opening it lazily is what keeps the
 * tests that never reach the base from paying for one.
 */
let opened: Promise<PGlite> | undefined

export function database(): Promise<PGlite> {
  return (opened ??= open())
}

/** Closes the base, if the test that just ran opened one. */
export async function closeDatabase(): Promise<void> {
  await (await opened)?.close()
  opened = undefined
}

async function open(): Promise<PGlite> {
  const db = new PGlite()
  await migrate(db)
  return db
}
