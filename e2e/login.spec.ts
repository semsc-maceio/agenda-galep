import { expect, test } from '@playwright/test'

test.describe('Login', () => {
  test('visitante não autenticado é redirecionado para a tela de login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: /Agenda de Eventos/ })).toBeVisible()
  })

  test('visitante não autenticado não entra em /admin', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/login/)
  })

  test('credenciais inválidas exibem erro acessível', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('E-mail').fill('ninguem@example.com')
    await page.getByLabel('Senha').fill('senha-errada-123')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
  })
})
