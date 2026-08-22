import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { serveFixture } from './fixtures/server.ts'

const run = promisify(execFile)
const cli = new URL('../src/cli.ts', import.meta.url).pathname

let fixture: Awaited<ReturnType<typeof serveFixture>>
let sitemapSite: Awaited<ReturnType<typeof serveFixture>>

beforeAll(async () => {
  ;[fixture, sitemapSite] = await Promise.all([serveFixture(), serveFixture('site-sitemap')])
})
afterAll(() => Promise.all([fixture.close(), sitemapSite.close()]))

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

test('`scan`, the word from the ticket, stays accepted', async () => {
  const { stdout } = await run('node', [cli, 'scan', `${sitemapSite.url}/liee.html`])

  expect(stdout).toContain('Aucune non-conformité constatée')
})

test('invalid usage exits with the execution-error code', async () => {
  await expect(run('node', [cli, 'releve'])).rejects.toMatchObject({ code: 2 })
})
