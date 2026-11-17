import { expect, test } from '@playwright/test'

const email = process.env['E2E_EMAIL']
const senha = process.env['E2E_PASSWORD']

test.describe('Área autenticada', () => {
  test.skip(email === undefined || senha === undefined,
    'Defina E2E_EMAIL e E2E_PASSWORD (ver scripts/qa-e2e-criar.sql)')

  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('E-mail').fill(email ?? '')
    await page.getByLabel('Senha').fill(senha ?? '')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/(calendario|dashboard)/)
  })

  test('dashboard carrega cartões de resumo e o mapa por bairro', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Visualização: Dashboard' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Próximos 7 dias' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Eventos no mês' })).toBeVisible()
    await expect(page.getByRole('application', { name: /Mapa coroplético/ })).toBeVisible()
    await expect(page.getByText('Eventos por bairro').first()).toBeVisible()
  })

  test('barra de navegação alterna entre as visões', async ({ page }) => {
    await page.goto('/calendario')
    await expect(page.getByRole('heading', { name: 'Visualização: Calendário' })).toBeVisible()
    await page.getByRole('button', { name: 'Tabela' }).click()
    await expect(page).toHaveURL(/\/tabela/)
    await expect(page.getByRole('heading', { name: 'Visualização: Tabela' })).toBeVisible()
    await page.getByRole('button', { name: 'Conflitos' }).click()
    await expect(page).toHaveURL(/\/kanban/)
    await expect(page.getByRole('heading', { name: 'Kanban de conflitos' })).toBeVisible()
    await page.getByRole('button', { name: 'Dashboard' }).click()
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByRole('heading', { name: 'Visualização: Dashboard' })).toBeVisible()
  })

  test('indicador de bairro não mapeado não aparece quando está zerado', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByText('Bairro não mapeado')).toHaveCount(0)
  })
})
