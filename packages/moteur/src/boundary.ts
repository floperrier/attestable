import { lookup } from 'node:dns/promises'
import { BlockList, isIPv4 } from 'node:net'
import type { BrowserContext, Route } from 'playwright'

/**
 * The guards standing between a public scanner and everything it must not
 * crawl: addresses that are not on the open Internet, and pages a site forbids
 * in its `robots.txt`.
 */

// Tests serve their fixture site on 127.0.0.1, so loopback is the one range
// that can be opened — by a variable nothing but the test run sets. Private
// ranges and link-local stay refused whatever the environment.
const ALLOW_LOOPBACK = process.env.ATTESTABLE_ALLOW_LOOPBACK === '1'

// ponytail: the ranges that matter for a relay towards an internal network,
// not every range IANA reserves. Add documentation and benchmark ranges if a
// real site ever resolves into one.
const PRIVATE_V4_RANGES = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const

const PRIVATE_V6_RANGES = [
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  // `::/96` holds the unspecified address and the deprecated IPv4-compatible
  // form of every IPv4 address, loopback included. `64:ff9b::/96` is NAT64: a
  // translated address is the IPv4 address it translates, and this crawler has
  // no business going through a translator.
  ['::', 96],
  ['64:ff9b::', 96],
] as const

const PRIVATE_V4 = subnets('ipv4', PRIVATE_V4_RANGES)
const LOOPBACK_V4 = subnets('ipv4', [['127.0.0.0', 8]])

// A private IPv4 range is reachable again as an IPv4-mapped IPv6 address, in
// dotted or in hexadecimal form (`::ffff:127.0.0.1`, `::ffff:7f00:1`), and
// `dns.lookup` hands those back untouched. So every one of them is blocked in
// IPv6 too.
const PRIVATE_V6 = subnets('ipv6', [
  ...PRIVATE_V6_RANGES,
  ...PRIVATE_V4_RANGES.map(
    ([address, prefix]) => [`::ffff:${hextets(address)}`, prefix + 96] as const,
  ),
])

const HTTP_TIMEOUT = 5_000

/** How far a chain of redirections is walked before it is given up on. */
const MAX_REDIRECTS = 5

/** Resolution is asked once per host: a crawl walks one site, over and over. */
const publicHosts = new Map<string, Promise<boolean | undefined>>()

/** Whether the URL is one this crawler may reach at all: http(s), on a public address. */
export async function isPublicUrl(url: string): Promise<boolean> {
  const parsed = URL.parse(url)
  if (parsed === null || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) return false
  // An IPv6 literal carries its brackets in `hostname`, and `dns.lookup` refuses them.
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '')

  let known = publicHosts.get(hostname)
  if (known === undefined) {
    known = resolvesPublic(hostname)
    publicHosts.set(hostname, known)
  }
  const verdict = await known
  // A host that resolves to nothing is not refused here: the crawl will fail to
  // load it and record it as unreachable, which says what actually happened.
  // Nor is a failed resolution remembered — it settles nothing.
  if (verdict === undefined) publicHosts.delete(hostname)
  return verdict ?? true
}

/** Refuses the URL outright, which is what a caller does before launching anything. */
export async function assertPublicUrl(url: string): Promise<void> {
  if (await isPublicUrl(url)) return
  throw new Error(`${url} n'est pas une adresse http publique`)
}

/**
 * Refuses, at the browser's own network layer, every request leaving towards a
 * non-public address: a redirection into a private range is stopped before it
 * reaches the wire, and not merely dropped from the périmètre afterwards.
 *
 * Returns the first page URL refused this way, so that a crawl can interrupt
 * itself on it rather than record the page as unreachable. Subresources are
 * refused just as silently as the browser refuses anything else it cannot fetch.
 */
export async function refusePrivateAddresses(
  context: BrowserContext,
): Promise<() => string | undefined> {
  let refused: string | undefined

  await context.route('**/*', async (route) => {
    const request = route.request()
    // `data:`, `blob:` and the like never leave the machine, and a page is
    // entitled to them.
    if (!request.url().startsWith('http')) return route.continue()

    // Only the page the crawl asked for can interrupt it. An iframe pointing
    // into a private range is refused like any other subresource, and the site
    // that embeds it is still worth a relevé.
    const isPage = request.isNavigationRequest() && request.frame().parentFrame() === null

    if (!(await isPublicUrl(request.url()))) {
      if (isPage) refused ??= request.url()
      return route.abort('blockedbyclient')
    }

    // Playwright hands a route the first request of a navigation only: the
    // redirections the browser then follows are never intercepted. So the chain
    // is walked here, hop by hop, before the browser is let loose on it — and
    // the redirection itself is handed back untouched, so that the page ends up
    // where the site actually sent it.
    //
    // ponytail: crawled pages only, and only the GET a crawl navigates by. A
    // subresource redirected into a private range still leaves nothing in a
    // relevé, and walking a chain twice is not worth paying for on every image.
    if (!isPage || request.method() !== 'GET') return route.continue()

    let target = request.url()
    for (let hop = 0; ; hop++) {
      const location = await redirection(route, target)
      if (location === undefined) return route.continue()
      target = location
      if (!(await isPublicUrl(target))) {
        refused ??= target
        return route.abort('blockedbyclient')
      }
      // A chain this long is a page we give up on, not a page we refuse: the
      // relevé records it as unreachable.
      if (hop === MAX_REDIRECTS) return route.abort('blockedbyclient')
    }
  })

  return () => refused
}

/** What a site's `robots.txt` opens to this crawl. */
export type Robots = { allows: (url: string) => boolean }

/**
 * The rules `robots.txt` sets for us, read once per site. A site publishing no
 * `robots.txt`, or answering anything but a 200, allows everything: a missing
 * file is a permission, not a refusal.
 *
 * ponytail: that goes for a 5xx too, where RFC 9309 would have us disallow
 * everything. Tighten it when a site's broken robots.txt actually costs us.
 */
export async function robots(origin: string): Promise<Robots> {
  const rules = parseRules(await fetchText(`${origin}/robots.txt`))
  return { allows: (url) => isAllowed(rules, path(url)) }
}

type Rule = { pattern: string; allow: boolean }

/**
 * The rules of the `*` group, in order. The crawler sends no user-agent of its
 * own, so no other group can name it — but a group can be introduced by several
 * `User-agent` lines, and ours counts as soon as one of them is `*`.
 */
function parseRules(body: string): Rule[] {
  const rules: Rule[] = []
  let ours = false
  let inGroup = false

  for (const line of body.split('\n')) {
    const [field, ...rest] = line.split('#')[0]!.split(':')
    const key = field!.trim().toLowerCase()
    const value = rest.join(':').trim()

    if (key === 'user-agent') {
      // The first agent line after a rule opens a new group.
      if (inGroup) ours = false
      inGroup = false
      ours ||= value === '*'
    } else if (key === 'allow' || key === 'disallow') {
      inGroup = true
      if (ours && value !== '') rules.push({ pattern: value, allow: key === 'allow' })
    }
  }
  return rules
}

/**
 * Whether the path is allowed: the longest matching pattern wins, and an
 * `Allow` wins over a `Disallow` of the same length (RFC 9309). An empty
 * `robots.txt` matches nothing, and therefore allows everything.
 */
function isAllowed(rules: Rule[], path: string): boolean {
  let match: Rule | undefined
  for (const rule of rules) {
    if (!matches(rule.pattern, path)) continue
    const longer = match === undefined || rule.pattern.length > match.pattern.length
    if (longer || (rule.pattern.length === match!.pattern.length && rule.allow)) match = rule
  }
  return match === undefined || match.allow
}

/** A `robots.txt` pattern, where `*` stands for anything and a trailing `$` ends the path. */
function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$')
  const source = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path)
}

/** What a `robots.txt` pattern is matched against: the path, and the query it carries. */
function path(url: string): string {
  const { pathname, search } = new URL(url)
  return `${pathname}${search}`
}

/**
 * The body of a public URL, following its redirections one at a time so that
 * none of them takes us somewhere this crawler must not go. Anything but a 200
 * reads as an empty body.
 */
async function fetchText(url: string): Promise<string> {
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isPublicUrl(url))) return ''
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(HTTP_TIMEOUT),
    }).catch(() => null)
    if (response === null) return ''

    const location = response.headers.get('location')
    if (location === null) return response.ok ? await response.text() : ''
    url = new URL(location, url).href
  }
  return ''
}

/** Where the URL redirects to, or nothing when it does not redirect at all. */
async function redirection(route: Route, url: string): Promise<string | undefined> {
  const response = await route.fetch({ url, maxRedirects: 0 }).catch(() => null)
  const location = response?.headers()['location']
  return location === undefined ? undefined : new URL(location, url).href
}

async function resolvesPublic(hostname: string): Promise<boolean | undefined> {
  const addresses = await lookup(hostname, { all: true }).catch(() => null)
  if (addresses === null) return undefined
  return addresses.every(({ address }) => isPublicAddress(address))
}

function isPublicAddress(address: string): boolean {
  if (ALLOW_LOOPBACK && (address === '::1' || LOOPBACK_V4.check(address, 'ipv4'))) return true
  return isIPv4(address) ? !PRIVATE_V4.check(address, 'ipv4') : !PRIVATE_V6.check(address, 'ipv6')
}

/** The two hextets an IPv4 address is written as inside an IPv4-mapped IPv6 address. */
function hextets(address: string): string {
  const [a, b, c, d] = address.split('.').map(Number) as [number, number, number, number]
  return `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
}

function subnets(family: 'ipv4' | 'ipv6', ranges: readonly (readonly [string, number])[]) {
  const list = new BlockList()
  for (const [address, prefix] of ranges) list.addSubnet(address, prefix, family)
  return list
}
