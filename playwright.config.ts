import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  timeout: 60_000,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:4321',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      testMatch: /(cuenta|fase4)\.spec\.ts/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: /(cuenta|fase4)\.spec\.ts/,
      use: { ...devices['Desktop Safari'] },
    },
  ],
  webServer: process.env.PW_EXTERNAL_SERVER
    ? undefined
    : {
        command: 'node --env-file-if-exists=.env ./dist/server/entry.mjs',
        url: 'http://127.0.0.1:4321',
        env: {
          HOST: '127.0.0.1',
          PORT: '4321',
        },
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
