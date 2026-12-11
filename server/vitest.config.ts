import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.ts',
    fileParallelism: false,
    testTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-secret-not-for-production',
      // интеграционные тесты никогда не берут рабочий DATABASE_URL
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://invalid',
    },
  },
})
