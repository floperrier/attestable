/**
 * The application, which is where anything that touches a relevé happens
 * (ADR-0006). The vitrine holds no form and no database, only these links.
 */
const APP = import.meta.env.PUBLIC_APP_URL ?? 'https://app.attestable.fr'

/** The free analysis: the only route of the product that asks for anything. */
export const FREE_SURVEY = APP

/** A relevé to read before handing over an email address, served by the relevé screen itself. */
export const EXAMPLE_SURVEY = `${APP}/releves/exemple`
