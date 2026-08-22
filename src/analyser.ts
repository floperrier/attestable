import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
import { critereDeLaRegle, REGLES_EXECUTEES, type Gravite } from './rgaa.ts'

/** Une violation constatée d'un critère RGAA, rattachée à la règle axe qui l'a produite. */
export type NonConformite = {
  critere: string
  intitule: string
  gravite: Gravite
  regleAxe: string
  pages: string[]
  occurrences: number
}

/** Le constat automatisé fait sur un site à un instant donné. Jamais un audit. */
export type Releve = {
  urlDepart: string
  horodatage: string
  pages: string[]
  nonConformites: NonConformite[]
}

const ORDRE_DES_GRAVITES: Gravite[] = ['critique', 'majeure', 'mineure']

/**
 * Le seam principal : charge la page, y exécute les règles axe rattachées au
 * référentiel, et rend le constat en critères RGAA.
 */
export async function analyser(url: string): Promise<Releve> {
  const navigateur = await chromium.launch()
  try {
    const contexte = await navigateur.newContext()
    const page = await contexte.newPage()
    await page.goto(url, { waitUntil: 'load' })
    const resultats = await new AxeBuilder({ page }).withRules(REGLES_EXECUTEES).analyze()

    const nonConformites = resultats.violations.flatMap<NonConformite>((violation) => {
      const critere = critereDeLaRegle(violation.id)
      if (critere === undefined) return []
      return [
        {
          critere: critere.numero,
          intitule: critere.intitule,
          gravite: critere.gravite,
          regleAxe: violation.id,
          pages: [url],
          occurrences: violation.nodes.length,
        },
      ]
    })

    return {
      urlDepart: url,
      horodatage: new Date().toISOString(),
      pages: [url],
      nonConformites: nonConformites.sort(parGraviteAlorsParCritere),
    }
  } finally {
    await navigateur.close()
  }
}

function parGraviteAlorsParCritere(a: NonConformite, b: NonConformite) {
  const gravite = ORDRE_DES_GRAVITES.indexOf(a.gravite) - ORDRE_DES_GRAVITES.indexOf(b.gravite)
  return gravite !== 0 ? gravite : a.critere.localeCompare(b.critere, 'fr', { numeric: true })
}
