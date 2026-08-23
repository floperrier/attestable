import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from 'vitest'

/**
 * The web application has no browser, and must not carry one. Playwright landed
 * in its serverless function once already — through `store.ts`, which imported
 * the module that drove Chromium — and the only symptom was a 500 in production
 * on a missing `browsers.json`. Nothing in development says it.
 *
 * So the module graph is walked here rather than trusted: from what the app
 * imports, following every import that survives type stripping.
 */
const APP = resolve(import.meta.dirname, '../src')
const MOTEUR = resolve(import.meta.dirname, '../../moteur/src')

const ENTRIES = [
  'db.ts',
  'crawl-job.ts',
  'app/actions.ts',
  'app/page.tsx',
  'app/releves/[id]/page.tsx',
  'app/releves/[id]/example.ts',
]

/**
 * The modules a file loads at runtime. `import type { X } from 'm'` disappears
 * with the types; `import { type X } from 'm'` does not — the specifier goes,
 * the import stays, and the module is loaded. That difference is the whole bug.
 */
function loaded(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const imports = [...source.matchAll(/^import\s+(type\s+)?[\s\S]*?from\s+'([^']+)'/gm)]
  return imports.filter(([, type]) => type === undefined).map(([, , from]) => from!)
}

function graph(entries: string[], from = APP): Set<string> {
  const seen = new Set<string>()
  const queue = entries.map((entry) => join(from, entry))
  while (queue.length > 0) {
    const file = queue.shift()!
    for (const from of loaded(file)) {
      if (seen.has(from)) continue
      seen.add(from)
      if (from.startsWith('@attestable/moteur/')) {
        queue.push(join(MOTEUR, from.replace('@attestable/moteur/', '')))
      } else if (from.startsWith('.') && file.startsWith(MOTEUR)) {
        queue.push(resolve(dirname(file), from))
      }
    }
  }
  return seen
}

test('the application loads no browser: Playwright stays in the engine', () => {
  const modules = graph(ENTRIES)

  expect([...modules].filter((m) => m.includes('playwright'))).toEqual([])
  // The engine stays reachable for the shape of a relevé, or this test would
  // prove nothing: it is the application's own graph that is walked.
  expect([...modules]).toContain('@attestable/moteur/store.ts')
})

test('the walk does see a browser where there is one, or it would prove nothing', () => {
  const modules = graph(['engine.ts'], MOTEUR)

  expect([...modules]).toContain('playwright')
  expect([...modules]).toContain('@axe-core/playwright')
})
