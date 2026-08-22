import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The fixture site is served on 127.0.0.1, which the trust boundary refuses
  // everywhere else: the test run is the only place that opens loopback.
  test: { testTimeout: 30_000, env: { ATTESTABLE_ALLOW_LOOPBACK: '1' } },
})
