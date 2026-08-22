import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SEVERITY_LABELS, SEVERITY_ORDER, type Severity } from '@attestable/moteur/rgaa.ts'
import { score } from '@attestable/moteur/score.ts'
import { readSurvey, type StoredSurvey, type SurveyStatus } from '@attestable/moteur/store.ts'
import type { NonConformity } from '@attestable/moteur/survey.ts'
import { db } from '../../../db.ts'
import { AutoRefresh } from './auto-refresh.tsx'

/** A count and the noun it agrees with, French plural included. */
function counted(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`
}

// The progression is read from the relevé at each request: there is nothing
// here to cache, and a cached progression would never move.
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What a relevé that produced nothing says instead of a score. */
const FAILURES: Partial<Record<SurveyStatus, { title: string; body: string }>> = {
  blocked_by_robots: {
    title: 'Relevé bloqué par robots.txt',
    body: "Le site interdit le crawl de cette adresse. Rien n'a été parcouru, et il n'y a donc pas de score : un site interdit n'est pas un site fautif.",
  },
  auth_required: {
    title: 'Authentification requise',
    body: "Le site demande des identifiants. L'analyse gratuite ne parcourt que des pages publiques.",
  },
  unreachable: {
    title: 'Site injoignable',
    body: "Aucune page n'a pu être chargée à cette adresse. Vérifiez-la, puis relancez le relevé.",
  },
}

const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'bg-critical-surface text-critical',
  major: 'bg-warning-surface text-warning',
  minor: 'bg-surface-inset text-text-secondary',
}

export default async function SurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID.test(id)) notFound()

  const survey = await readSurvey(await db(), id)
  if (survey === undefined) notFound()

  if (survey.status === 'pending' || survey.status === 'running') return <Progress survey={survey} />
  const failure = FAILURES[survey.status]
  if (failure !== undefined) return <Failure survey={survey} failure={failure} />
  return <Finding survey={survey} />
}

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
function Finding({ survey }: { survey: StoredSurvey }) {
  const conformity = score(survey)
  const counts = SEVERITY_ORDER.map((severity) => ({
    severity,
    count: survey.nonConformities.filter((n) => n.severity === severity).length,
  }))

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

      {!conformity.representative && (
        <p className="mt-4 rounded-xl border border-warning bg-warning-surface px-4 py-3 text-[12.5px] leading-relaxed text-warning">
          Relevé partiel : le périmètre n’a pas pu être chargé en entier. Le score ne couvre pas les
          pages manquantes, et n’est pas représentatif du site.
        </p>
      )}

      <h2 className="mt-9 text-lg font-semibold tracking-tight">
        {counted(
          survey.nonConformities.length,
          'non-conformité constatée',
          'non-conformités constatées',
        )}
      </h2>
      {survey.nonConformities.length === 0 ? (
        <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">
          Aucune non-conformité sur les critères examinés. Cela ne dit rien des{' '}
          {conformity.referentialCriteria - conformity.examinedCriteria} autres critères du
          référentiel.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {survey.nonConformities.map((nonConformity) => (
            <NonConformityItem key={nonConformity.axeRule} nonConformity={nonConformity} />
          ))}
        </ul>
      )}

      <NewSurvey />
    </div>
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
