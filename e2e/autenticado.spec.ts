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

  test('calendário mantém altura fixa entre um mês de 5 e um de 6 linhas', async ({ page }) => {
    await page.goto('/calendario?ano=2026&mes=11')
    const gradeNovembro = await page.locator('.calendario').boundingBox()
    await page.goto('/calendario?ano=2027&mes=1')
    const gradeJaneiro = await page.locator('.calendario').boundingBox()
    expect(gradeNovembro).not.toBeNull()
    expect(gradeJaneiro).not.toBeNull()
    expect(gradeJaneiro?.height).toBe(gradeNovembro?.height)
  })

  test('maximizar expande o calendário para a viewport e Esc restaura', async ({ page }) => {
    await page.goto('/calendario')
    await page.getByRole('button', { name: 'Maximizar visualização' }).click()
    await expect(page.locator('.cartao--maximizado')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.cartao--maximizado')).toHaveCount(0)
  })

  test('maximizar expande a tabela para a viewport e Esc restaura', async ({ page }) => {
    await page.goto('/tabela')
    await page.getByRole('button', { name: 'Maximizar visualização' }).click()
    await expect(page.locator('.cartao--maximizado')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.cartao--maximizado')).toHaveCount(0)
  })

  test('maximizar expande o mapa para a viewport e Esc restaura', async ({ page }) => {
    await page.goto('/dashboard')
    const canvas = page.locator('.mapa-coropletico__canvas')
    await expect(canvas).toBeVisible()
    const alturaNormal = (await canvas.boundingBox())?.height ?? 0

    await page.getByRole('button', { name: 'Maximizar visualização' }).click()
    await expect(page.locator('.cartao--maximizado')).toBeVisible()

    // Regressão: o mapa colapsava (~0px) ao maximizar porque a cadeia de
    // alturas do cartão era indefinida. Ele precisa ocupar quase toda a tela.
    const alturaMaximizada = (await canvas.boundingBox())?.height ?? 0
    const alturaViewport = page.viewportSize()?.height ?? 0
    expect(alturaMaximizada).toBeGreaterThan(alturaNormal)
    expect(alturaMaximizada).toBeGreaterThan(alturaViewport * 0.75)

    await page.keyboard.press('Escape')
    await expect(page.locator('.cartao--maximizado')).toHaveCount(0)
    const alturaRestaurada = (await canvas.boundingBox())?.height ?? 0
    expect(alturaRestaurada).toBe(alturaNormal)
  })
})
