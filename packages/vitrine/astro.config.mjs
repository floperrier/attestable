import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'

// A static site, which is the default: the vitrine has nothing to render per
// request. The free analysis form is hosted by the application (ADR-0006) — the
// URL validation, the refusal of private ranges and the one-analysis-per-address
// limit live next to the database, and the vitrine only links to them.
export default defineConfig({
  site: 'https://attestable.fr',
  vite: { plugins: [tailwind()] },
})
