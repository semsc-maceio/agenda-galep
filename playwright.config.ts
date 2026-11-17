import { defineConfig, devices } from '@playwright/test'

/**
 * Testes E2E (Marco 7). Por padrão roda contra o dev server local na
 * porta 5199 (reuseExistingServer fora do CI). Os testes autenticados
 * exigem um usuário de teste: defina E2E_EMAIL/E2E_PASSWORD no ambiente
 * (ver scripts/qa-e2e-*.sql para criar/remover o usuário no Supabase).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI === 'true' ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:5199',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort',
    url: 'http://localhost:5199/login',
    reuseExistingServer: process.env.CI !== 'true',
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
