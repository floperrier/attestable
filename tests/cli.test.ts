import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { servirLaFixture } from './fixtures/serveur.ts'

const executer = promisify(execFile)
const cli = new URL('../src/cli.ts', import.meta.url).pathname

let fixture: Awaited<ReturnType<typeof servirLaFixture>>

beforeAll(async () => {
  fixture = await servirLaFixture()
})
afterAll(() => fixture.fermer())

test('la commande liste les non-conformités avec leur gravité et leur règle axe', async () => {
  const { stdout } = await executer('node', [cli, 'releve', `${fixture.url}/fautive.html`])

  expect(stdout).toContain("critique 1.1   Image porteuse d'information sans alternative textuelle")
  expect(stdout).toContain('règle axe : image-alt')
  expect(stdout).toContain('4 non-conformités constatées.')
})

test('`scan`, le mot du ticket, reste accepté', async () => {
  const { stdout } = await executer('node', [cli, 'scan', `${fixture.url}/temoin.html`])

  expect(stdout).toContain('Aucune non-conformité constatée')
})

test('un usage invalide sort en erreur d’exécution', async () => {
  await expect(executer('node', [cli, 'releve'])).rejects.toMatchObject({ code: 2 })
})
