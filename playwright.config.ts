import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'

const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
// Pierwszy serwer to strona dla graczy, a drugi tryb pokazowy z wymyślonym sezonem (npm run pokaz).
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5277'
process.env.POKAZ_URL ||= 'http://127.0.0.1:5276'

const chromium = {
  browserName: 'chromium' as const,
  launchOptions: {
    executablePath: existsSync(chrome) ? chrome : undefined,
    args: ['--enable-unsafe-swiftshader'],
  },
}
export default defineConfig({
  testDir: './tests',
  reporter: 'line',
  workers: 2,
  timeout: 65000,
  expect: { timeout: 8000 },
  outputDir: './tests/.results',
  webServer: process.env.BASE_URL
    ? undefined
    : [
        { command: 'npm run dev', url: baseURL, reuseExistingServer: true },
        { command: 'npm run pokaz', url: process.env.POKAZ_URL, reuseExistingServer: true },
      ],
  use: {
    baseURL,
    // Bez tego Chromium mówi po angielsku i strona też. Testy angielskiej wersji ustawiają język same.
    locale: 'pl-PL',
    reducedMotion: 'reduce',
    actionTimeout: 12000,
  },
  projects: [
    { name: 'desktop', use: { ...chromium, viewport: { width: 1366, height: 768 } } },
    {
      name: 'mobile',
      use: { ...chromium, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: 'webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
})
