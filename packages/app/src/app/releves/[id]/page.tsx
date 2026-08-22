import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SEVERITY_LABELS, SEVERITY_ORDER, type Severity } from '@attestable/moteur/rgaa.ts'
import { score } from '@attestable/moteur/score.ts'
import { readSurvey, type StoredSurvey } from '@attestable/moteur/store.ts'
import type { NonConformity } from '@attestable/moteur/survey.ts'
import { counted, SURVEY_FAILURES } from '@attestable/moteur/wording.ts'
import { db } from '../../../db.ts'
import { AutoRefresh } from './auto-refresh.tsx'
import { EXAMPLE_ID, EXAMPLE_SURVEY } from './example.ts'

// The progression is read from the relevé at each request: there is nothing
// here to cache, and a cached progression would never move.
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'bg-critical-surface text-critical',
  major: 'bg-warning-surface text-warning',
  minor: 'bg-surface-inset text-text-secondary',
}

export default async function SurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ gravite?: string }>
}) {
  const { id } = await params
  const criticalOnly = (await searchParams).gravite === CRITICAL_ONLY
  if (id === EXAMPLE_ID) return <Example criticalOnly={criticalOnly} />
  if (!UUID.test(id)) notFound()

  const survey = await readSurvey(await db(), id)
  if (survey === undefined) notFound()

  if (survey.status === 'pending' || survey.status === 'running')
    return <Progress survey={survey} />
  const failure = SURVEY_FAILURES[survey.status]
  if (failure !== undefined) return <Failure survey={survey} failure={failure} />
  return <Finding survey={survey} criticalOnly={criticalOnly} />
}

/**
 * The relevé the site vitrine links to, shown by this very screen and said to
 * be an example: a visitor judges the analysis on what it really renders, and
 * is told in the same breath that nothing here was measured on their site.
 */
function Example({ criticalOnly }: { criticalOnly: boolean }) {
  return (
    <>
      <p className="mb-7 rounded-xl border border-line bg-surface-inset px-4 py-3 text-[12.5px] leading-relaxed text-text-secondary">
        Rapport d’exemple, sur un site fictif. Rien n’a été relevé ici : cette page montre ce qu’un
        relevé rend, avant de vous demander quoi que ce soit.{' '}
        <Link href="/" className="text-brand underline decoration-1 underline-offset-2">
          Analyser votre site
        </Link>
      </p>
      <Finding survey={EXAMPLE_SURVEY} criticalOnly={criticalOnly} />
    </>
  )
}

/** The only filter the relevé offers, and the value that arms it in the URL. */
const CRITICAL_ONLY = 'critiques'

/** The crawl advancing, page by page, read from the relevé and nothing pushed. */
function Progress({ survey }: { survey: StoredSurvey }) {
  const total = survey.estimatedPages
  const done = survey.pagesProcessed

  return (
    <div className="max-w-xl">
      <AutoRefresh />
      <Origin survey={survey} />
      <h1 className="mt-2 text-[23px] font-semibold tracking-tight">Relevé en cours</h1>
      <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
        Nous parcourons vos pages une à une. Vous pouvez fermer cette page : le rapport reste
        accessible à cette adresse.
      </p>

      <div className="mt-6 rounded-xl border border-line bg-white px-5 py-4">
        {/* An announced region, because the only thing moving on this screen is
            a counter: without it a screen reader sees nothing advance. */}
        <p aria-live="polite" className="text-[13px] font-medium">
          {total === 0
            ? 'En attente du démarrage du crawl'
            : `${counted(done, 'page relevée', 'pages relevées')} sur ${total} estimées`}
        </p>
        <progress
          value={total === 0 ? undefined : done}
          max={total === 0 ? undefined : total}
          aria-label="Avancement du relevé"
          className="mt-3 h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-inset [&::-webkit-progress-bar]:bg-surface-inset [&::-webkit-progress-value]:bg-brand [&::-moz-progress-bar]:bg-brand"
        />
        <p className="mt-3 text-xs leading-relaxed text-text-tertiary">
          Le total est une estimation : il grandit à mesure que le crawl découvre les liens de votre
          site, jusqu’au plafond du périmètre.
        </p>
      </div>
    </div>
  )
}

/** A relevé that produced nothing, saying which of the qualified failures happened. */
function Failure({
  survey,
  failure,
}: {
  survey: StoredSurvey
  failure: { title: string; body: string }
}) {
  return (
    <div className="max-w-xl">
      <Origin survey={survey} />
      <h1 className="mt-2 text-[23px] font-semibold tracking-tight">{failure.title}</h1>
      <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">{failure.body}</p>
      {survey.failure !== null && (
        <p className="mt-4 rounded-xl border border-line bg-white px-4 py-3 font-mono text-xs leading-relaxed text-text-secondary">
          {survey.failure}
        </p>
      )}
      <NewSurvey />
    </div>
  )
}

/**
 * The finding itself: the score, what it leaves out, and every non-conformité
 * constatée. `Report` would have been the name, and ADR-0007 refuses it — it
 * reintroduces in English the sense the glossary keeps out of « relevé ».
 */
function Finding({ survey, criticalOnly }: { survey: StoredSurvey; criticalOnly: boolean }) {
  const conformity = score(survey)
  const counts = SEVERITY_ORDER.map((severity) => ({
    severity,
    count: survey.nonConformities.filter((n) => n.severity === severity).length,
  }))
  // The filter lives in the URL rather than in a client component: the list is
  // rendered on the server, and a filtered relevé stays a link one can send.
  const shown = criticalOnly
    ? survey.nonConformities.filter((n) => n.severity === 'critical')
    : survey.nonConformities
  const groups = counts
    .map(({ severity }) => ({
      severity,
      items: shown.filter((n) => n.severity === severity),
    }))
    .filter((group) => group.items.length > 0)

  return (
    <div>
      <Origin survey={survey} />
      <h1 className="mt-2 text-[25px] font-semibold tracking-tight">Relevé RGAA</h1>

      <div className="mt-6 flex flex-wrap items-start gap-x-12 gap-y-6 rounded-xl border border-line bg-white px-5 py-5">
        <div>
          <p className="font-mono text-[10.5px] tracking-widest text-text-tertiary uppercase">
            Score de conformité
          </p>
          <p className="mt-1 text-4xl font-semibold tracking-tighter">
            {conformity.value}
            <span className="text-xl text-text-tertiary">/100</span>
          </p>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-text-tertiary">
            La part des {conformity.examinedCriteria} critères examinés qu’aucune page ne viole. Un
            critère échoue dès qu’une seule page le viole.
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {counts.map(({ severity, count }) => (
            <li key={severity} className="flex items-center gap-2.5">
              <span className="w-7 font-mono text-sm font-medium">{count}</span>
              <span className="text-[12.5px] text-text-secondary">
                {count > 1
                  ? `non-conformités ${SEVERITY_LABELS[severity]}s`
                  : `non-conformité ${SEVERITY_LABELS[severity]}`}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* ADR-0002: a full score does not read as conformity, so the unexamined
          share travels with the score, always. */}
      <p className="mt-3 text-[12.5px] leading-relaxed text-text-secondary">
        {conformity.unexaminedShare} % du référentiel n’a pas été examiné :{' '}
        {conformity.examinedCriteria} critères sur {conformity.referentialCriteria} sont vérifiables
        automatiquement, le reste relève d’un audit humain.
      </p>

      {/* ADR-0002: the refusal is on the screen, not in terms nobody reads. */}
      <p className="mt-2 text-[12.5px] leading-relaxed text-text-secondary">
        Ce relevé ne conclut pas à la conformité et ne peut pas le faire : seul un audit humain des{' '}
        {conformity.referentialCriteria} critères en est capable. Un score plein signifie que les
        critères examinés ne sont violés sur aucune page, rien de plus.
      </p>

      {!conformity.representative && (
        <p className="mt-4 rounded-xl border border-warning bg-warning-surface px-4 py-3 text-[12.5px] leading-relaxed text-warning">
          Relevé partiel : le périmètre n’a pas pu être chargé en entier. Le score ne couvre pas les
          pages manquantes, et n’est pas représentatif du site.
        </p>
      )}

      <div className="mt-9 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        {/* The count follows the filter: what is announced is what is listed. */}
        <h2 className="text-lg font-semibold tracking-tight">
          {counted(shown.length, 'non-conformité constatée', 'non-conformités constatées')}
          {criticalOnly && ' sur les critiques'}
        </h2>
        {survey.nonConformities.length > 0 && (
          <nav aria-label="Filtrer par gravité" className="flex gap-2">
            <FilterLink id={survey.id} active={!criticalOnly}>
              Toutes
            </FilterLink>
            <FilterLink id={survey.id} critical active={criticalOnly}>
              Critiques uniquement
            </FilterLink>
          </nav>
        )}
      </div>

      {survey.nonConformities.length === 0 ? (
        <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">
          Aucune non-conformité sur les critères examinés. Cela ne dit rien des{' '}
          {conformity.referentialCriteria - conformity.examinedCriteria} autres critères du
          référentiel.
        </p>
      ) : shown.length === 0 ? (
        <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-white px-6 py-10 text-center">
          <p className="font-mono text-[10px] tracking-widest text-text-tertiary uppercase">
            Aucun résultat
          </p>
          <h3 className="mt-2.5 text-[17px] font-semibold tracking-tight">
            Aucune non-conformité ne correspond à ce filtre
          </h3>
          <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-text-secondary">
            Aucune non-conformité critique n’a été constatée. Les majeures et les mineures, elles,
            restent à corriger.
          </p>
          <FilterLink id={survey.id} active={false} className="mt-4">
            Afficher toutes les non-conformités
          </FilterLink>
        </div>
      ) : (
        groups.map(({ severity, items }) => (
          <section key={severity} aria-labelledby={`gravite-${severity}`} className="mt-6">
            <h3
              id={`gravite-${severity}`}
              className="font-mono text-[10.5px] tracking-widest text-text-secondary uppercase"
            >
              {items.length > 1
                ? `${items.length} non-conformités ${SEVERITY_LABELS[severity]}s`
                : `1 non-conformité ${SEVERITY_LABELS[severity]}`}
            </h3>
            <ul className="mt-2.5 flex flex-col gap-2.5">
              {items.map((nonConformity) => (
                <NonConformityItem key={nonConformity.axeRule} nonConformity={nonConformity} />
              ))}
            </ul>
          </section>
        ))
      )}

      <NewSurvey />
    </div>
  )
}

/** One state of the gravité filter, as a link: a filtered relevé stays shareable. */
function FilterLink({
  id,
  critical = false,
  active,
  className = '',
  children,
}: {
  id: string
  critical?: boolean
  active: boolean
  className?: string
  children: string
}) {
  return (
    <Link
      href={critical ? `/releves/${id}?gravite=${CRITICAL_ONLY}` : `/releves/${id}`}
      aria-current={active ? 'true' : undefined}
      className={`rounded-lg border px-3 py-1.5 text-[12.5px] ${
        active
          ? 'border-text bg-text text-white'
          : 'border-line-strong bg-white text-text-secondary hover:border-text-tertiary'
      } ${className}`}
    >
      {children}
    </Link>
  )
}

function NonConformityItem({ nonConformity }: { nonConformity: NonConformity }) {
  const { severity, criterion, label, axeRule, occurrences, pages } = nonConformity

  return (
    <li className="rounded-xl border border-line bg-white px-4 py-4">
      <div className="flex flex-wrap items-baseline gap-2.5">
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider uppercase ${SEVERITY_STYLES[severity]}`}
        >
          {SEVERITY_LABELS[severity]}
        </span>
        <span className="font-mono text-[11px] text-text-tertiary">Critère RGAA {criterion}</span>
      </div>
      <p className="mt-2 text-sm font-medium">{label}</p>
      <p className="mt-1.5 text-[12.5px] text-text-secondary">
        {counted(occurrences, 'occurrence', 'occurrences')} · règle axe{' '}
        <span className="font-mono">{axeRule}</span>
      </p>
      <details className="mt-2.5">
        <summary className="w-fit cursor-pointer text-[12.5px] text-brand">
          {counted(pages.length, 'page concernée', 'pages concernées')}
        </summary>
        <ul className="mt-1.5 flex flex-col gap-1">
          {pages.map((page) => (
            <li key={page} className="font-mono text-[11.5px] break-all text-text-secondary">
              {page}
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

/** Where the relevé was made, and when. */
function Origin({ survey }: { survey: StoredSurvey }) {
  const pages =
    survey.pages.length > 0
      ? ` · ${counted(survey.pages.length, 'page relevée', 'pages relevées')}`
      : ''

  return (
    <p className="font-mono text-[11px] text-text-tertiary">
      {survey.startUrl} · {DATE.format(new Date(survey.timestamp))}
      {pages}
    </p>
  )
}

function NewSurvey() {
  return (
    <p className="mt-8 text-[13px]">
      <Link href="/" className="text-brand underline decoration-1 underline-offset-2">
        Relever un autre site
      </Link>
    </p>
  )
}

const DATE = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})
