import { Pool } from 'pg'
import { migrate, type Db } from '@attestable/moteur/store.ts'

/**
 * The base, and the schema with it: the application owns it, because it is what
 * needs the tables before it can record a demande at all. The crawl job migrates
 * too, so that it stays runnable on its own.
 */
let pool: Pool | undefined
let migrated: Promise<void> | undefined

export async function db(): Promise<Db> {
  const url = process.env.DATABASE_URL
  // Empty counts as missing: it is what an interrupted setup leaves behind.
  if (!url) throw new Error('DATABASE_URL manquante : le relevé vit en base.')
  pool ??= new Pool({ connectionString: url })
  // ponytail: one migration per process, on first access, which is enough for a
  // schema that only ever changes with the deployed code. Move it to a step of
  // the deployment the day a migration stops being idempotent.
  migrated ??= migrate(pool)
  await migrated
  return pool
}
