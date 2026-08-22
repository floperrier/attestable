/**
 * Correspondance règle axe → critère RGAA, et gravité du critère.
 *
 * C'est l'actif du projet (ADR-0003) : le seul endroit où se décide ce qu'un
 * constat automatisé veut dire au regard du référentiel. Elle est aussi la
 * liste close des règles axe exécutées : une règle absente d'ici ne produit
 * aucune non-conformité, faute de pouvoir être rattachée à un critère.
 *
 * La gravité classe selon l'impact d'usage, jamais selon la difficulté de
 * correction, et se décide par critère.
 *
 * À revoir à chaque version du RGAA et d'axe-core. RGAA 4.1, axe-core 4.13.
 */

export type Gravite = 'critique' | 'majeure' | 'mineure'

export type Critere = { numero: string; intitule: string; gravite: Gravite }

const CRITERES = {
  '1.1': { intitule: "Image porteuse d'information sans alternative textuelle", gravite: 'critique' },
  '2.1': { intitule: 'Cadre sans titre', gravite: 'majeure' },
  '3.2': { intitule: 'Contraste insuffisant entre le texte et son arrière-plan', gravite: 'majeure' },
  '5.7': { intitule: 'Tableau de données sans en-têtes correctement associés', gravite: 'majeure' },
  '6.1': { intitule: 'Lien sans intitulé', gravite: 'critique' },
  '8.3': { intitule: 'Langue par défaut de la page non indiquée', gravite: 'majeure' },
  '8.4': { intitule: 'Code de langue non pertinent', gravite: 'mineure' },
  '8.5': { intitule: 'Page sans titre', gravite: 'majeure' },
  '8.7': { intitule: 'Changement de langue non signalé', gravite: 'mineure' },
  '9.1': { intitule: 'Hiérarchie des titres rompue', gravite: 'mineure' },
  '9.3': { intitule: 'Liste incorrectement structurée', gravite: 'mineure' },
  '10.6': { intitule: 'Lien non visible par rapport au texte environnant', gravite: 'mineure' },
  '11.1': { intitule: 'Champ de formulaire sans étiquette', gravite: 'critique' },
  '11.9': { intitule: 'Bouton sans intitulé', gravite: 'critique' },
  '12.6': { intitule: 'Zones de regroupement absentes', gravite: 'mineure' },
} as const satisfies Record<string, Omit<Critere, 'numero'>>

const RATTACHEMENT: Record<string, keyof typeof CRITERES> = {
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

/** Les règles axe que le relevé exécute : celles, et seulement celles, qu'il sait rattacher. */
export const REGLES_EXECUTEES = Object.keys(RATTACHEMENT)

/** Le critère RGAA que porte une règle axe, ou `undefined` si la règle n'est pas rattachée. */
export function critereDeLaRegle(regleAxe: string): Critere | undefined {
  const numero = RATTACHEMENT[regleAxe]
  return numero === undefined ? undefined : { numero, ...CRITERES[numero] }
}
