import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.integration.spec.ts'],
    setupFiles: ['test/setup-env.ts'],
    environment: 'node',
    globals: true,
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30000,
    hookTimeout: 30000,
  },
})
