import type { BrowserContext, Page } from 'playwright'
import { refusePrivateAddresses, type Robots } from './boundary.ts'

/** The pages a site opens to a crawl: from where, how deep, and never more than. */
export type Scope = { maxPages: number; maxDepth: number }

/** The périmètre a survey takes when the caller asks for nothing else (spec v1). */
export const DEFAULT_SCOPE: Scope = { maxPages: 20, maxDepth: 3 }

// Documents that are not pages: axe has nothing to say about them, and Chromium
// does not always render them as a document at all.
const NOT_A_PAGE =
  /\.(pdf|zip|docx?|xlsx?|pptx?|csv|jpe?g|png|gif|svg|webp|ico|mp4|css|js|json|xml)$/i

/**
 * Yields the pages of the périmètre, loaded, one at a time: those the sitemap
 * declares when the site publishes one, otherwise a breadth-first traversal from
 * the start URL. Unreachable pages are skipped rather than failing the crawl,
 * but a redirection towards a private address interrupts it.
 *
 * The same `Page` is reused throughout, so a consumer must be done with it
 * before asking for the next one. Each page comes with the size the périmètre is
 * known to have so far, capped, which is the denominator of the progression:
 * before every page is loaded there is no telling what it links to.
 * `onUnreachable` is called for each page of the périmètre that could not be
 * loaded, with the HTTP status when there was one, which is what makes a relevé
 * partial.
 */
export async function* crawl(
  context: BrowserContext,
  startUrl: string,
  scope: Scope,
  robots: Robots,
  onUnreachable: (status?: number) => void,
): AsyncGenerator<{ page: Page; estimatedPages: number }> {
  const origin = new URL(startUrl).origin
  const refused = await refusePrivateAddresses(context)
  const declared = await sitemapPages(context, origin)
  const seeds = declared.length > 0 ? declared : [inScope(startUrl, origin) ?? startUrl]
  const queue: [url: string, depth: number][] = seeds.map((url) => [url, 0])
  const queued = new Set(queue.map(([url]) => url))
  const surveyed = new Set<string>()
  const followLinks = declared.length === 0
  const page = await context.newPage()
  let estimatedPages = 0

  while (queue.length > 0 && surveyed.size < scope.maxPages) {
    const [url, depth] = queue.shift()!
    // A page the site forbids leaves the périmètre smaller; it is not a page
    // that could not be loaded, and it spends none of the cap.
    if (!robots.allows(url)) continue

    const response = await page.goto(url, { waitUntil: 'load' }).catch(() => null)
    const refusedUrl = refused()
    if (refusedUrl !== undefined) {
      throw new Error(`redirection vers une adresse non publique, crawl interrompu : ${refusedUrl}`)
    }
    if (response === null || !response.ok()) {
      onUnreachable(response?.status())
      continue
    }

    // Where a redirect landed, which is what gets recorded: off the site is out
    // of the périmètre, and onto a page already surveyed would count its
    // non-conformities twice.
    const reached = inScope(page.url(), origin)
    if (reached === undefined || surveyed.has(reached)) continue
    surveyed.add(reached)

    // The frontier this page opens is queued before the page is handed over, so
    // that what it links to counts in the périmètre it is announced with:
    // otherwise the first page of a site is always announced as the only one.
    if (followLinks && depth < scope.maxDepth) {
      for (const link of await links(page, origin)) {
        if (queued.has(link)) continue
        queued.add(link)
        queue.push([link, depth + 1])
      }
    }

    // Never less than what was already announced: a périmètre that shrinks as
    // the queue drains would make a progression walk backwards.
    estimatedPages = Math.max(
      estimatedPages,
      Math.min(scope.maxPages, surveyed.size + queue.length),
    )
    yield { page, estimatedPages }
  }
}

/** The pages `sitemap.xml` declares, or none when the site publishes no sitemap. */
async function sitemapPages(context: BrowserContext, origin: string): Promise<string[]> {
  // ponytail: a `<sitemapindex>` pointing at further sitemaps is read as having
  // declared nothing, and the crawl falls back to the traversal. Follow the
  // index when a real site needs it.
  const response = await context.request.get(`${origin}/sitemap.xml`).catch(() => null)
  if (response === null || !response.ok()) return []
  const body = await response.text()
  const locs = [...body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(([, loc]) => loc!)
  return inScopeUrls(locs, origin)
}

/** The in-scope URLs the loaded page links to. */
async function links(page: Page, origin: string): Promise<string[]> {
  const hrefs = await page.$$eval<string[], HTMLAnchorElement>('a[href]', (anchors) =>
    anchors.map((anchor) => anchor.href),
  )
  return inScopeUrls(hrefs, origin)
}

/** The given URLs as the crawl records them, those leaving the site dropped. */
function inScopeUrls(hrefs: string[], origin: string): string[] {
  return hrefs.flatMap((href) => {
    const url = inScope(href, origin)
    return url === undefined ? [] : [url]
  })
}

/**
 * The URL as the crawl records it — fragment dropped, so that one page is not
 * visited once per anchor — or `undefined` when it leaves the site.
 */
function inScope(href: string, origin: string): string | undefined {
  const url = URL.parse(href)
  if (url === null || url.origin !== origin || NOT_A_PAGE.test(url.pathname)) return undefined
  url.hash = ''
  // ponytail: `/index.html` is taken to be the directory itself, which nearly
  // every server agrees with. Without it a site linking both spends two of its
  // twenty pages on one, and counts its non-conformities twice.
  url.pathname = url.pathname.replace(/\/index\.html?$/, '/')
  return url.href
}
