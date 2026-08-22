import type { SurveyStatus } from './store.ts'

/**
 * What a relevé says to whoever is shown it, in French (ADR-0007). The web page
 * and the email that announces it read the same words from here, so that the
 * link and the message it travels in never say different things.
 */

/** What a relevé that produced nothing says instead of a score. */
export const SURVEY_FAILURES: Partial<Record<SurveyStatus, { title: string; body: string }>> = {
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
    body: "Aucune page n'a pu être chargée à cette adresse. Vérifiez-la, puis relancez un relevé : l'analyse gratuite est limitée à une par adresse et par jour.",
  },
}

/** A count and the noun it agrees with, French plural included. */
export function counted(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`
}
