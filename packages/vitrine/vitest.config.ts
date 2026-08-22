import { defineConfig } from 'vitest/config'

export default defineConfig({
  // A real browser on the built site: nothing here is worth testing on a DOM
  // stub, and the built site is what gets deployed.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
})
