import { DEFAULT_SCOPE } from '@attestable/moteur/crawl.ts'
import { EXAMINED_CRITERIA, REFERENTIAL_CRITERIA } from '@attestable/moteur/rgaa.ts'
import { isRefusal, REFUSALS, REFUSED_FIELD } from '../refusals.ts'
import { requestFreeSurvey } from './actions.ts'

/**
 * What the visitor is told will be looked at, before anything is launched. Not
 * `SCOPE`: the périmètre already has an identifier, the `Scope` whose default is
 * imported above, and this is only what is said about it.
 */
const ANNOUNCED_SCOPE = [
  `Jusqu'à ${DEFAULT_SCOPE.maxPages} pages principales de votre site : celles que déclare votre sitemap.xml, sinon celles atteignables depuis l'adresse saisie, jusqu'à ${DEFAULT_SCOPE.maxDepth} niveaux de liens.`,
  "Ce ne sont pas vos pages les plus visitées : l'analyse ne dispose d'aucune donnée d'audience, et ne prétendra pas le contraire.",
  `${EXAMINED_CRITERIA.length} critères RGAA sur les ${REFERENTIAL_CRITERIA} du référentiel, ceux qu'un test automatisé peut constater. Le rapport dit lesquels il n'a pas regardés.`,
  "Votre robots.txt est respecté : s'il interdit le crawl, le relevé le dit et rien n'est parcouru.",
]

export default async function FreeSurveyForm({
  searchParams,
}: {
  searchParams: Promise<{ refus?: string; url?: string }>
}) {
  const { refus, url } = await searchParams
  const refusal = isRefusal(refus) ? REFUSALS[refus] : undefined
  const refused = isRefusal(refus) ? REFUSED_FIELD[refus] : undefined

  return (
    <>
      <h1 className="text-[25px] font-semibold tracking-tight">Analyse RGAA gratuite</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-text-secondary">
        Le relevé automatisé des non-conformités de votre site, rattachées aux critères numérotés du
        référentiel. Résultat à l’écran en quelques minutes.
      </p>

      {refusal !== undefined && (
        <p
          id="refus"
          role="alert"
          className="mt-6 rounded-xl border border-critical bg-critical-surface px-4 py-3 text-[13px] leading-relaxed text-critical"
        >
          {refusal}
        </p>
      )}

      <form action={requestFreeSurvey} className="mt-7 flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="url" className="text-[13px] font-medium">
            Adresse de votre site
          </label>
          <input
            id="url"
            name="url"
            type="url"
            required
            defaultValue={url}
            placeholder="https://exemple.fr"
            aria-invalid={refused === 'url' || undefined}
            aria-describedby={refused === 'url' ? 'refus url-aide' : 'url-aide'}
            className="rounded-lg border border-line-strong bg-white px-3.5 py-2.5 font-mono text-[13px] text-text placeholder:text-text-tertiary"
          />
          <p id="url-aide" className="text-xs leading-relaxed text-text-tertiary">
            L’adresse d’accueil suffit : le périmètre en est déduit.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[13px] font-medium">
            Votre adresse email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="vous@exemple.fr"
            aria-invalid={refused === 'email' || undefined}
            aria-describedby={refused === 'email' ? 'refus email-aide' : 'email-aide'}
            className="rounded-lg border border-line-strong bg-white px-3.5 py-2.5 text-[13.5px] text-text placeholder:text-text-tertiary"
          />
          <p id="email-aide" className="text-xs leading-relaxed text-text-tertiary">
            Le crawl ne démarre pas sans elle, et une analyse par adresse et par jour. Le rapport
            vous y sera envoyé.
          </p>
        </div>

        <section
          aria-labelledby="perimetre"
          className="rounded-xl border border-line bg-white px-5 py-4"
        >
          <h2 id="perimetre" className="text-sm font-semibold tracking-tight">
            Ce qui sera relevé
          </h2>
          <ul className="mt-1">
            {ANNOUNCED_SCOPE.map((line) => (
              <li
                key={line}
                className="border-t border-surface-inset py-2.5 text-[12.5px] leading-relaxed text-text-secondary last:pb-0"
              >
                {line}
              </li>
            ))}
          </ul>
        </section>

        <button
          type="submit"
          className="self-start rounded-lg bg-brand px-4 py-2.5 text-[13px] font-medium text-white hover:bg-brand-strong"
        >
          Lancer le relevé
        </button>
      </form>
    </>
  )
}
