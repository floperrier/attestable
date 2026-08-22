import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
}

/**
 * Serves one of the fixture sites on a free port, for the duration of a test.
 *
 * A sitemap declares absolute URLs, which a fixture cannot know before the port
 * is drawn: `%SITE%` in a served file stands for the origin, substituted here.
 * A `.redirect` file is served as a redirection to the URL it holds, and a
 * `.401` file as the page a site behind a login answers with.
 */
export async function serveFixture(site = 'site') {
  const root = new URL(`./${site}/`, import.meta.url)
  let url = ''
  const server = createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0]!
    const file = path.endsWith('/') ? `${path}index.html` : path
    const type = TYPES[file.split('.').pop() ?? ''] ?? 'application/octet-stream'
    readFile(new URL(`.${file}`, root), 'utf8').then(
      (body) =>
        file.endsWith('.redirect')
          ? response.writeHead(302, { location: body.trim().replaceAll('%SITE%', url) }).end()
          : response
              .writeHead(200, { 'content-type': type })
              .end(body.replaceAll('%SITE%', url)),
      () =>
        readFile(new URL(`.${file}.401`, root), 'utf8').then(
          (body) => response.writeHead(401, { 'content-type': TYPES.html! }).end(body),
          () => response.writeHead(404).end(),
        ),
    )
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const { port } = server.address() as AddressInfo
  url = `http://127.0.0.1:${port}`
  return {
    url,
    close: () => new Promise<void>((closed) => server.close(() => closed())),
  }
}
