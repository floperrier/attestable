import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'

const racine = new URL('./site/', import.meta.url)

/** Sert le site de fixtures sur un port libre, le temps d'un test. */
export async function servirLaFixture() {
  const serveur = createServer((requete, reponse) => {
    const chemin = (requete.url ?? '/').split('?')[0]!
    const fichier = chemin.endsWith('/') ? `${chemin}index.html` : chemin
    readFile(new URL(`.${fichier}`, racine)).then(
      (corps) => reponse.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(corps),
      () => reponse.writeHead(404).end(),
    )
  })
  await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret))
  const { port } = serveur.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    fermer: () => new Promise<void>((ferme) => serveur.close(() => ferme())),
  }
}
