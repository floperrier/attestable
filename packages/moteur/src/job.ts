#!/usr/bin/env node
import { Client } from 'pg'
import { migrate } from './store.ts'
import { runNext } from './worker.ts'

/**
 * The worker as it is deployed: one process, one relevé, then it exits
 * (ADR-0005). No file besides the `releve` table, no scheduler, and no daemon —
 * the web application starts one of these when it records a demande.
 */
const url = process.env.DATABASE_URL
if (url === undefined) {
  console.error('DATABASE_URL manquante : le worker écrit le relevé en base.')
  process.exit(2)
}

const db = new Client({ connectionString: url })
await db.connect()
try {
  // The web application owns the schema — it needs the tables before it can
  // record a demande at all — and this migrates too, so that the job stays
  // runnable on a base the application has never touched. Both are idempotent.
  await migrate(db)
  const id = await runNext(db)
  console.log(id === undefined ? 'Aucun relevé en attente.' : `Relevé ${id} traité.`)
} finally {
  await db.end()
}
