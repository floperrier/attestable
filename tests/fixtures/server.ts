import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'

const root = new URL('./site/', import.meta.url)

/** Serves the fixture site on a free port, for the duration of a test. */
export async function serveFixture() {
  const server = createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0]!
    const file = path.endsWith('/') ? `${path}index.html` : path
    readFile(new URL(`.${file}`, root)).then(
      (body) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body),
      () => response.writeHead(404).end(),
    )
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((closed) => server.close(() => closed())),
  }
}
