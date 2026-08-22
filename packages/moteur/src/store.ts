import type { Severity } from './rgaa.ts'
import { bySeverityThenCriterion, type NonConformity, type Survey } from './survey.ts'

/**
 * The persisted relevé: its state, its progression, and the finding itself once
 * there is one.
 *
 * The three entités of the spec — site, relevé, non-conformité — are the tables
 * `site`, `survey` and `non_conformity`. A table name is an identifier, and
 * ADR-0007 puts identifiers in English, `Survey` for relevé included; the spec
 * spells the three in French because a spec talks about the domain.
 *
 * There is no account, no user and no ownership: the email is a column of the
 * relevé, not an actor pointing at it.
 */

/**
 * What a relevé can be. Beyond the three states of a normal life — en attente,
 * en cours, terminé — a relevé that could not cover its périmètre is `partial`
 * and still carries a score, and a relevé that produced nothing says which of
 * the three qualified failures happened rather than looking like a site without
 * non-conformities.
 */
export const SURVEY_STATUSES = [
  'pending',
  'running',
  'done',
  'partial',
  'blocked_by_robots',
  'auth_required',
  'unreachable',
] as const

export type SurveyStatus = (typeof SURVEY_STATUSES)[number]

/** A relevé read back from the base: a `Survey`, plus what only the base knows. */
export type StoredSurvey = Survey & {
  id: string
  status: SurveyStatus
  email: string
  /** The progression of the crawl, in pages traitées sur total estimé. */
  pagesProcessed: number
  estimatedPages: number
  /** What the qualified failure was, in French, for the states that have one. */
  failure: string | null
}

/** A relevé claimed by a worker, which owns it for the duration of the crawl. */
export type Claim = { id: string; startUrl: string }

/**
 * The little of a Postgres client this needs, which both `pg` and the in-memory
 * Postgres the tests run on satisfy as they are.
 */
export type Db = {
  /** The rows are shaped by the SQL sitting right above each call site. */
  query(text: string, values?: unknown[]): Promise<{ rows: any[] }>
}

/** How long a relevé may stay « en cours » before it is taken to be lost. */
const CRAWL_TIMEOUT = '15 minutes'

const TIMED_OUT = "le crawl n'a pas rendu de relevé dans les temps"

// Statement by statement rather than one script: a Postgres client is only ever
// guaranteed one statement per query.
const SCHEMA = [
  `create table if not exists site (
     id uuid primary key default gen_random_uuid(),
     origin text not null unique
   )`,
  `create table if not exists survey (
     id uuid primary key default gen_random_uuid(),
     site_id uuid not null references site (id),
     start_url text not null,
     -- No crawl starts before an email has been given: a column that cannot be
     -- empty is what makes that a rule rather than a habit of the callers.
     email text not null check (email <> ''),
     status text not null default 'pending'
       check (status in (${SURVEY_STATUSES.map((s) => `'${s}'`).join(', ')})),
     pages text[] not null default '{}',
     pages_processed integer not null default 0,
     estimated_pages integer not null default 0,
     failure text,
     requested_at timestamptz not null default now(),
     started_at timestamptz,
     finished_at timestamptz
   )`,
  `create table if not exists non_conformity (
     survey_id uuid not null references survey (id),
     criterion text not null,
     label text not null,
     severity text not null,
     axe_rule text not null,
     pages text[] not null,
     occurrences integer not null,
     primary key (survey_id, axe_rule)
   )`,
  // One relevé per address per day, held by the base rather than by a read
  // followed by a write: two demandes arriving together would both find the day
  // free. The day is the Paris day, the one the visitor is living and the one
  // the relevé is dated in — a bare cast to `date` would read whatever time zone
  // the session happens to carry.
  //
  // ponytail: a relevé that failed spent the day all the same, which is severe
  // on someone who mistyped their own site. Count only the relevés that produced
  // something the day that costs a real visitor a real analysis.
  `create unique index if not exists survey_daily_limit
     on survey (email, ((requested_at at time zone 'Europe/Paris')::date))`,
  // Immutability is a rule of the base and not a habit of the callers: a relevé
  // that has left « en attente » or « en cours » is a constat, and a constat
  // that can be rewritten afterwards is worth nothing to whoever is shown it.
  `create or replace function refuse_finished_survey() returns trigger as $$
   begin
     raise exception 'relevé % terminé : immuable', old.id;
   end;
   $$ language plpgsql`,
  // A non-conformité is written while the relevé is still en cours, so this one
  // guards the insert as well: appending a constat to a relevé already rendered
  // would rewrite it just as surely as editing one.
  `create or replace function refuse_finished_survey_rows() returns trigger as $$
   declare
     touched uuid := case when tg_op = 'INSERT' then new.survey_id else old.survey_id end;
   begin
     if exists (
       select 1 from survey
       where id = touched and status not in ('pending', 'running')
     ) then
       raise exception 'relevé % terminé : immuable', touched;
     end if;
     return case when tg_op = 'INSERT' then new else old end;
   end;
   $$ language plpgsql`,
  `drop trigger if exists survey_immutable on survey`,
  `create trigger survey_immutable before update or delete on survey
     for each row when (old.status not in ('pending', 'running'))
     execute function refuse_finished_survey()`,
  `drop trigger if exists non_conformity_immutable on non_conformity`,
  `create trigger non_conformity_immutable
     before insert or update or delete on non_conformity
     for each row execute function refuse_finished_survey_rows()`,
]

export async function migrate(db: Db): Promise<void> {
  for (const statement of SCHEMA) await db.query(statement)
}

/** What Postgres raises when a unique index refuses a row. */
const UNIQUE_VIOLATION = '23505'

/**
 * Records a demande de relevé and returns its identifier, or nothing when the
 * address has already had its relevé today: one analysis per address per day is
 * how abuse is contained without authentication, and the public scanner is the
 * only caller that goes through here.
 *
 * Nothing is crawled here: the relevé is born « en attente » and a worker picks
 * it up, because twenty pages in a browser fit in no request/response cycle.
 */
export async function requestSurvey(
  db: Db,
  startUrl: string,
  email: string,
): Promise<string | undefined> {
  const origin = new URL(startUrl).origin
  const site = await db.query(
    `insert into site (origin) values ($1)
     on conflict (origin) do update set origin = excluded.origin
     returning id`,
    [origin],
  )
  const survey = await db
    .query(
      // The address is lowercased, or the limit of one a day is sidestepped by
      // pressing shift: two spellings of one mailbox are one address.
      `insert into survey (site_id, start_url, email) values ($1, $2, lower($3)) returning id`,
      [site.rows[0].id, startUrl, email],
    )
    .catch((error: { code?: string }) => {
      if (error.code === UNIQUE_VIOLATION) return undefined
      throw error
    })
  return survey?.rows[0].id
}

/**
 * Takes the oldest relevé en attente and marks it en cours, or returns nothing
 * when there is none. The table is the file, and there is no other: at five to
 * twenty relevés a day two crawls never overlap (ADR-0005). `skip locked` is
 * what makes that an assumption rather than a requirement.
 */
export async function claimSurvey(db: Db): Promise<Claim | undefined> {
  const { rows } = await db.query(
    `update survey set status = 'running', started_at = now()
     where id = (
       select id from survey where status = 'pending'
       order by requested_at limit 1 for update skip locked
     )
     returning id, start_url`,
  )
  return rows.length === 0 ? undefined : { id: rows[0].id, startUrl: rows[0].start_url }
}

/** Writes where the crawl is, for the progression page to read. */
export async function recordProgress(
  db: Db,
  id: string,
  pagesProcessed: number,
  estimatedPages: number,
): Promise<void> {
  await db.query(
    `update survey set pages_processed = $2, estimated_pages = $3 where id = $1`,
    [id, pagesProcessed, estimatedPages],
  )
}

/**
 * Closes the relevé on the finding, after which the base refuses to touch it
 * again. A relevé whose périmètre could not be loaded whole is `partial`: it
 * keeps its score, and its state is what says the score is not representative.
 */
export async function saveSurvey(db: Db, id: string, survey: Survey): Promise<void> {
  // ponytail: the non-conformités land before the state closes the relevé, and
  // not in one transaction — a client pool hands `begin` to whichever connection
  // it likes. A worker dying in between leaves the relevé en cours, which the
  // timeout below turns into a failure. Wrap it when a pool is in front.
  for (const n of survey.nonConformities) {
    await db.query(
      `insert into non_conformity
         (survey_id, criterion, label, severity, axe_rule, pages, occurrences)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, n.criterion, n.label, n.severity, n.axeRule, n.pages, n.occurrences],
    )
  }
  const status: SurveyStatus = survey.blockedByRobots
    ? 'blocked_by_robots'
    : survey.partial
      ? 'partial'
      : 'done'
  await db.query(
    // The total estimé is never brought back down to the pages actually
    // traitées: a relevé partiel closing on « 5 sur 5 » would hide that it was
    // five out of twelve.
    `update survey
     set status = $2, pages = $3, pages_processed = $4,
         estimated_pages = greatest(estimated_pages, $4), finished_at = $5
     where id = $1`,
    [id, status, survey.pages, survey.pages.length, survey.timestamp],
  )
}

/** Closes the relevé on a qualified failure: no finding, and a state saying why. */
export async function failSurvey(
  db: Db,
  id: string,
  status: SurveyStatus,
  failure: string,
): Promise<void> {
  await db.query(
    `update survey set status = $2, failure = $3, finished_at = now() where id = $1`,
    [id, status, failure],
  )
}

/**
 * The relevé as it stands, progression included. A relevé left « en cours » too
 * long is failed here, when it is read: there is no scheduler, and the page that
 * waits for a relevé is the one that notices it will never come (ADR-0005).
 *
 * The clock runs from the claim and not from the demande: time spent waiting in
 * the file is not time a crawl has had.
 */
export async function readSurvey(db: Db, id: string): Promise<StoredSurvey | undefined> {
  await db.query(
    `update survey set status = 'unreachable', failure = $2, finished_at = now()
     where id = $1 and status = 'running'
       and started_at < now() - interval '${CRAWL_TIMEOUT}'`,
    [id, TIMED_OUT],
  )

  const { rows } = await db.query(
    `select id, start_url, email, status, pages, pages_processed, estimated_pages,
            failure, requested_at, finished_at
     from survey where id = $1`,
    [id],
  )
  if (rows.length === 0) return undefined
  const r = rows[0]

  const nonConformities = await db.query(
    `select criterion, label, severity, axe_rule, pages, occurrences
     from non_conformity where survey_id = $1
     order by criterion`,
    [id],
  )

  return {
    id: r.id,
    status: r.status,
    startUrl: r.start_url,
    email: r.email,
    timestamp: new Date(r.finished_at ?? r.requested_at).toISOString(),
    pages: r.pages,
    pagesProcessed: r.pages_processed,
    estimatedPages: r.estimated_pages,
    failure: r.failure,
    // Anything but a relevé terminé has not covered its périmètre, so the score
    // computed from it is not representative — which is the only thing this
    // field is read for, and which must hold for a relevé still en cours or
    // failed just as much as for a relevé partiel (ADR-0002).
    partial: r.status !== 'done',
    blockedByRobots: r.status === 'blocked_by_robots',
    nonConformities: nonConformities.rows
      .map(
        (n): NonConformity => ({
          criterion: n.criterion,
          label: n.label,
          severity: n.severity as Severity,
          axeRule: n.axe_rule,
          pages: n.pages,
          occurrences: n.occurrences,
        }),
      )
      .sort(bySeverityThenCriterion),
  }
}
