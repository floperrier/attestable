import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { extname, join } from 'node:path'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium, type Browser } from 'playwright'
import { afterAll, beforeAll, expect, test } from 'vitest'

/**
 * The vitrine is where the product promises accessibility, so it is held to the
 * same rules it sells: the axe pass that a relevé runs on a client's site runs
 * here, on the built site, and a grey that fails AA fails this test.
 *
 * Keyboard navigation has no axe rule that covers it whole. What is checked is
 * what a broken page loses first: the skip link, and the fact that every control
 * of the vitrine is a link or a button rather than something clickable.
 */

const DIST = new URL('../dist/', import.meta.url).pathname
const PAGES = ['/', '/obligations/']
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
}

let browser: Browser
let server: Server
let origin: string

beforeAll(async () => {
  server = createServer(async (request, response) => {
    const asked = decodeURI((request.url ?? '/').split('?')[0])
    const path = asked.endsWith('/') ? `${asked}index.html` : asked
    try {
      const body = await readFile(join(DIST, path))
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain' })
      response.end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('serveur sans port')
  origin = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch()
}, 60_000)

afterAll(async () => {
  await browser?.close()
  server?.close()
})

test.for(PAGES)('%s passes the axe rules, contrast included', async (path) => {
  const page = await (await browser.newContext()).newPage()
  await page.goto(origin + path)
  const { violations } = await new AxeBuilder({ page }).analyze()

  expect(violations.map((violation) => `${violation.id} (${violation.nodes.length})`)).toEqual([])
})

test.for(PAGES)('%s opens on a skip link, and holds no clickable that is not one', async (path) => {
  const page = await (await browser.newContext()).newPage()
  await page.goto(origin + path)

  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.getAttribute('href'))).toBe('#contenu')
  expect(await page.locator('[onclick], div[role="button"]').count()).toBe(0)
})
