import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 3,
  testMatch: process.env.npm_lifecycle_event === 'test:browser-live' ? '**/mainnet.spec.ts' : '**/flow.spec.ts',
  use: { baseURL: 'http://127.0.0.1:4173/timepost/', viewport: { width: 1366, height: 900 } },
  webServer: {
    command: 'npm run preview -- --base /timepost/ --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/timepost/',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
})
