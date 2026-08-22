import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { serveFixture } from './fixtures/server.ts'

const run = promisify(execFile)
const cli = new URL('../src/cli.ts', import.meta.url).pathname

let fixture: Awaited<ReturnType<typeof serveFixture>>
let sitemapSite: Awaited<ReturnType<typeof serveFixture>>
let cleanSite: Awaited<ReturnType<typeof serveFixture>>
let forbiddenSite: Awaited<ReturnType<typeof serveFixture>>

beforeAll(async () => {
  ;[fixture, sitemapSite, cleanSite, forbiddenSite] = await Promise.all([
    serveFixture(),
    serveFixture('site-sitemap'),
    serveFixture('site-large'),
    serveFixture('site-interdit'),
  ])
})
afterAll(() =>
  Promise.all([fixture.close(), sitemapSite.close(), cleanSite.close(), forbiddenSite.close()]),
)

test('the command lists non-conformities with their severity and axe rule', async () => {
  const { stdout } = await run('node', [cli, 'releve', `${fixture.url}/fautive.html`])

  expect(stdout).toContain("critique 1.1   Image porteuse d'information sans alternative textuelle")
  expect(stdout).toContain('règle axe : image-alt')
  expect(stdout).toContain('4 non-conformités constatées.')
})

test('the command says how many pages the relevé covered', async () => {
  const { stdout } = await run('node', [cli, 'releve', sitemapSite.url])

  expect(stdout).toContain('3 pages relevées.')
  expect(stdout).toContain('Aucune non-conformité constatée')
})

test('the command shows the score next to the share of the référentiel it left out', async () => {
  const { stdout } = await run('node', [cli, 'releve', `${fixture.url}/fautive.html`])

  expect(stdout).toContain('Score de conformité : 73/100')
  expect(stdout).toContain(
    'Critères examinés : 15 sur les 106 du référentiel, soit 86 % non examinés.',
  )
})

test('a flawless relevé is rendered as a score, never as a verdict of conformity', async () => {
  const { stdout } = await run('node', [cli, 'releve', cleanSite.url])

  // ADR-0002 : 100/100 sur les critères examinés, et rien qui ressemble à
  // « site conforme » — seul l'audit humain peut le dire.
  expect(stdout).toContain('Score de conformité : 100/100')
  expect(stdout).toContain('peut conclure à la conformité')
  expect(stdout).not.toMatch(/\bconforme\b/)
})

test('a partial relevé says its score is not representative', async () => {
  const { stdout } = await run('node', [cli, 'releve', sitemapSite.url])

  expect(stdout).toContain('Relevé partiel')
  expect(stdout).toContain("n'est pas représentatif")
})

test('`scan`, the word from the ticket, stays accepted', async () => {
  const { stdout } = await run('node', [cli, 'scan', `${sitemapSite.url}/liee.html`])

  expect(stdout).toContain('Aucune non-conformité constatée')
})

test('a relevé blocked by robots.txt is rendered as such, and not as a site in error', async () => {
  await expect(run('node', [cli, 'releve', forbiddenSite.url])).rejects.toMatchObject({
    code: 2,
    stdout: expect.stringContaining('Relevé bloqué par robots.txt'),
  })
})

test('invalid usage exits with the execution-error code', async () => {
  await expect(run('node', [cli, 'releve'])).rejects.toMatchObject({ code: 2 })
})

test('without a seuil, a relevé with non-conformities still exits without failing', async () => {
  const { stdout } = await run('node', [cli, 'releve', `${fixture.url}/fautive.html`])

  expect(stdout).not.toContain('Seuil de gravité')
})

test('a seuil reached fails, and says so after listing the non-conformities', async () => {
  await expect(
    run('node', [cli, 'releve', `${fixture.url}/fautive.html`, '--fail-on=critical']),
  ).rejects.toMatchObject({
    code: 1,
    stdout: expect.stringContaining("critique 1.1   Image porteuse d'information"),
  })
})

test('the seuil reached is named in the output a CI reads', async () => {
  await expect(
    run('node', [cli, 'releve', `${fixture.url}/fautive.html`, '--fail-on=critical']),
  ).rejects.toMatchObject({
    stdout: expect.stringContaining('Seuil de gravité « critique » atteint.'),
  })
})

test('a seuil not reached passes', async () => {
  const { stdout } = await run('node', [cli, 'releve', cleanSite.url, '--fail-on=critical'])

  expect(stdout).not.toContain('Seuil de gravité')
})

test('a seuil reached and an execution error carry distinct exit codes', async () => {
  // A network outage must not read as a seuil reached: a passing outage would
  // otherwise block a release the référentiel has nothing to say about.
  await expect(
    run('node', [cli, 'releve', 'http://127.0.0.1:1/', '--fail-on=critical']),
  ).rejects.toMatchObject({ code: 2 })
})

test('an unknown seuil is a usage error, and not a seuil reached', async () => {
  await expect(
    run('node', [cli, 'releve', cleanSite.url, '--fail-on=bloquant']),
  ).rejects.toMatchObject({ code: 2 })
})

test('the seuil is also read in its spaced form', async () => {
  await expect(
    run('node', [cli, 'releve', `${fixture.url}/fautive.html`, '--fail-on', 'critical']),
  ).rejects.toMatchObject({ code: 1 })
})

test('a mistyped flag is refused, and never silently disarms the seuil', async () => {
  await expect(
    run('node', [cli, 'releve', `${fixture.url}/fautive.html`, '--fail-onn=critical']),
  ).rejects.toMatchObject({ code: 2 })
})
