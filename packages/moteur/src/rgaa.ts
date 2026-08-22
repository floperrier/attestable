/**
 * The axe-rule → RGAA-criterion mapping, and the severity of each criterion.
 *
 * This is the project's asset (ADR-0003): the only place where what an
 * automated finding means with regard to the référentiel is decided. It is also
 * the closed list of axe rules that get executed — a rule missing from here
 * produces no non-conformity at all, for want of a criterion to attach it to.
 *
 * Severity classifies by impact on use, never by how hard a fix is, and is
 * decided per criterion.
 *
 * To be revisited at every RGAA and axe-core release. RGAA 4.1, axe-core 4.13.
 *
 * Labels stay in French on purpose: they are the référentiel's own wording, and
 * they are shown to the user as-is (ADR-0007).
 */

export type Severity = 'critical' | 'major' | 'minor'

/**
 * The gravités from the gravest down. The single place this order is written:
 * sorting a relevé and arming a threshold both read it from here, so neither can
 * drift from the other.
 */
export const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor']

/** How a gravité is named to whoever reads a relevé, in the CLI as on the web. */
export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'critique',
  major: 'majeure',
  minor: 'mineure',
}

export type Criterion = { number: string; label: string; severity: Severity }

const CRITERIA = {
  '1.1': { label: "Image porteuse d'information sans alternative textuelle", severity: 'critical' },
  '2.1': { label: 'Cadre sans titre', severity: 'major' },
  '3.2': { label: 'Contraste insuffisant entre le texte et son arrière-plan', severity: 'major' },
  '5.7': { label: 'Tableau de données sans en-têtes correctement associés', severity: 'major' },
  '6.1': { label: 'Lien sans intitulé', severity: 'critical' },
  '8.3': { label: 'Langue par défaut de la page non indiquée', severity: 'major' },
  '8.4': { label: 'Code de langue non pertinent', severity: 'minor' },
  '8.5': { label: 'Page sans titre', severity: 'major' },
  '8.7': { label: 'Changement de langue non signalé', severity: 'minor' },
  '9.1': { label: 'Hiérarchie des titres rompue', severity: 'minor' },
  '9.3': { label: 'Liste incorrectement structurée', severity: 'minor' },
  '10.6': { label: 'Lien non visible par rapport au texte environnant', severity: 'minor' },
  '11.1': { label: 'Champ de formulaire sans étiquette', severity: 'critical' },
  '11.9': { label: 'Bouton sans intitulé', severity: 'critical' },
  '12.6': { label: 'Zones de regroupement absentes', severity: 'minor' },
} as const satisfies Record<string, Omit<Criterion, 'number'>>

const RULE_TO_CRITERION: Record<string, keyof typeof CRITERIA> = {
  'area-alt': '1.1',
  'image-alt': '1.1',
  'input-image-alt': '1.1',
  'object-alt': '1.1',
  'role-img-alt': '1.1',
  'svg-img-alt': '1.1',
  'frame-title': '2.1',
  'color-contrast': '3.2',
  'td-headers-attr': '5.7',
  'th-has-data-cells': '5.7',
  'link-name': '6.1',
  'html-has-lang': '8.3',
  'html-lang-valid': '8.4',
  'document-title': '8.5',
  'valid-lang': '8.7',
  'empty-heading': '9.1',
  'heading-order': '9.1',
  'definition-list': '9.3',
  list: '9.3',
  listitem: '9.3',
  'link-in-text-block': '10.6',
  'form-field-multiple-labels': '11.1',
  label: '11.1',
  'select-name': '11.1',
  'button-name': '11.9',
  region: '12.6',
}

/**
 * The criteria a survey examines: the automatable ones this mapping covers, and
 * the denominator of the score (ADR-0001).
 */
export const EXAMINED_CRITERIA = Object.keys(CRITERIA)

/** The 106 criteria of RGAA 4.1, of which a survey examines the automatable share. */
export const REFERENTIAL_CRITERIA = 106

/** The axe rules a survey executes: those, and only those, it can attach to a criterion. */
export const EXECUTED_RULES = Object.keys(RULE_TO_CRITERION)

/** The RGAA criterion an axe rule carries, or `undefined` when the rule is unattached. */
export function criterionForRule(axeRule: string): Criterion | undefined {
  const number = RULE_TO_CRITERION[axeRule]
  return number === undefined ? undefined : { number, ...CRITERIA[number] }
}
