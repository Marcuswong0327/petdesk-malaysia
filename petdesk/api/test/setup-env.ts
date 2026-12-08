// Integration tests MUST run against a dedicated INTEGRATION_DATABASE_URL
// and NEVER touch live Neon dev/prod URLs.
if (!process.env.INTEGRATION_DATABASE_URL) {
  throw new Error(
    'INTEGRATION_DATABASE_URL is required for integration tests. See AGENTS.md Section 1.4.',
  )
}

process.env.DATABASE_URL = process.env.INTEGRATION_DATABASE_URL
process.env.NODE_ENV = 'test'
process.env.DEV_AUTH_BYPASS = 'true'
