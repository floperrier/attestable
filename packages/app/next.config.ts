import type { NextConfig } from 'next'

const config: NextConfig = {
  // The moteur ships as TypeScript sources, so the application compiles them
  // itself — and keeps Playwright and `pg` out of the bundle, both being native
  // enough to break in one. Nothing here ever launches a browser: the crawl
  // runs in a job of its own (ADR-0005).
  transpilePackages: ['@attestable/moteur'],
  serverExternalPackages: ['playwright', '@axe-core/playwright', 'pg'],
}

export default config
