import { SEVERITY_LABELS, SEVERITY_ORDER } from './rgaa.ts'
import { score } from './score.ts'
import type { StoredSurvey } from './store.ts'
import { counted, SURVEY_FAILURES } from './wording.ts'

/**
 * The email that closes a relevé: a link to the report, so that it is found
 * again without having kept the tab open, and without an account — the link is
 * the only key there is, because there is no actor to authenticate (ADR-0004).
 *
 * Resend over HTTP, without its SDK: this is the few dozen lines ADR-0006 says
 * it is, and the piece of the stack that is cheapest to replace.
 */
const RESEND = 'https://api.resend.com/emails'

/** The one address the product writes from. */
const SENDER = 'Attestable <alertes@attestable.fr>'

/**
 * Sends the relevé to the address that asked for it. Missing configuration is
 * silence rather than a failure: a development machine has no Resend key, and a
 * relevé is worth writing whether or not it can be announced. An empty variable
 * counts as missing — it is what a half-finished setup leaves behind, and
 * writing to Resend with an empty key would fail rather than stay silent.
 */
export async function sendSurveyEmail(survey: StoredSurvey): Promise<void> {
  const key = process.env.RESEND_API_KEY
  const appUrl = process.env.APP_URL
  if (!key || !appUrl) {
    console.error('RESEND_API_KEY ou APP_URL manquante : le relevé ne sera pas annoncé par email.')
    return
  }

  const response = await fetch(RESEND, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: SENDER,
      to: survey.email,
      ...surveyEmail(survey, `${appUrl.replace(/\/$/, '')}/releves/${survey.id}`),
    }),
  })
  if (!response.ok) throw new Error(`Resend a refusé l'envoi : ${response.status}`)
}

/**
 * What is written to whoever asked for the relevé. Plain text, because the
 * message is three facts and a link, and because no email client renders text
 * badly.
 *
 * A relevé en échec qualifié carries no score: it examined nothing, and a
 * number next to that would be read as a verdict (ADR-0002).
 */
export function surveyEmail(
  survey: StoredSurvey,
  reportUrl: string,
): { subject: string; text: string } {
  const site = new URL(survey.startUrl).host
  const failure = SURVEY_FAILURES[survey.status]

  if (failure !== undefined) {
    return {
      subject: `Relevé RGAA de ${site} : ${failure.title.toLowerCase()}`,
      text: lines([
        `Votre relevé de ${survey.startUrl} n'a pas abouti.`,
        `${failure.title}\n${failure.body}`,
        // Only the block carries its own detail, which is the robots rule that
        // refused us. An « injoignable » carries whatever was thrown, ours
        // included, and a stack of ours read outside the app would be taken for
        // a fault of the site.
        survey.status === 'blocked_by_robots' ? (survey.failure ?? undefined) : undefined,
        `Détail : ${reportUrl}`,
      ]),
    }
  }

  const conformity = score(survey)
  const counts = SEVERITY_ORDER.map((severity) => {
    const label = SEVERITY_LABELS[severity]
    const count = survey.nonConformities.filter((n) => n.severity === severity).length
    return counted(count, label, `${label}s`)
  })

  return {
    subject: `Relevé RGAA de ${site} : ${conformity.value}/100`,
    text: lines([
      `Votre relevé de ${survey.startUrl} est terminé.`,
      `Score de conformité : ${conformity.value}/100 — la part des ${conformity.examinedCriteria} critères examinés qu'aucune page ne viole.`,
      `${counted(survey.nonConformities.length, 'non-conformité constatée', 'non-conformités constatées')} sur ${counted(survey.pages.length, 'page relevée', 'pages relevées')} : ${counts.join(', ')}.`,
      conformity.representative
        ? undefined
        : "Relevé partiel : le périmètre n'a pas pu être chargé en entier, et le score ne couvre pas les pages manquantes. Il n'est pas représentatif du site.",
      `Rapport complet : ${reportUrl}\nCe lien ne demande aucun compte.`,
      // ADR-0002: the refusal to conclude travels with the score, here as on the
      // page. An email is forwarded further than a page is.
      `${conformity.unexaminedShare} % du référentiel n'a pas été examiné. Ce relevé ne conclut pas à la conformité et ne peut pas le faire : seul un audit humain des ${conformity.referentialCriteria} critères en est capable.`,
    ]),
  }
}

function lines(paragraphs: (string | undefined)[]): string {
  return paragraphs.filter((p) => p !== undefined).join('\n\n')
}
