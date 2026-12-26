import { expect, pokaz, test } from './base'
import { unfold, country } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('cztery kroki, logo GPW, mapa giełdy i poprawa wyboru', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const modal = page.getByRole('dialog')
  const rows = modal.locator('.stock-list button')
  const next = modal.getByRole('button', { name: 'Dalej' })
  await expect(modal.locator('.listing-globe')).toContainText('Warszawa')
  await expect
    .poll(() =>
      rows
        .first()
        .locator('img')
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0)
  await rows.first().click()
  await next.click()
  await expect(rows.first()).toBeDisabled()
  await rows.nth(2).click()
  await next.click()
  await expect(modal.getByRole('heading')).toContainText('1. spółkę ze świata')
  await country(page, 'JP')
  await expect(modal.locator('.listing-globe')).toContainText('Tokio')
  await rows.first().click()
  await next.click()
  await rows.first().click()
  await modal.getByRole('button', { name: 'Wstecz' }).click()
  await expect(modal.locator('.listing-globe')).toContainText('7203')
  await rows.nth(2).click()
  await next.click()
  await expect(modal.locator('.listing-globe')).toContainText('NVDA')
  await expect(modal.locator('.pick-slots .filled')).toHaveCount(4)
  expect(await modal.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBeTruthy()
})
test('gracz spoza pierwszej strony, dodanie do porównań i rozkład', async ({ page }) => {
  await page.goto('/#gracze')
  await expect(page.locator('.paging')).toContainText('300 graczy')
  await page.getByLabel('Następna strona', { exact: true }).click()
  const nick = await page.locator('.person b span').first().innerText()
  await page.getByPlaceholder('Szukaj po nicku').fill(nick.toLowerCase())
  const row = page.locator('.person').first()
  await expect(row.locator('.rank-row > span').first()).toHaveText('11')
  await row.locator('button').click()
  await row.getByRole('link', { name: 'Porównaj' }).click()
  await expect(page).toHaveURL(/#porownania$/)
  await expect(page.locator('.cmp-picks')).toContainText(nick)
  await page.locator('.cmp-toolbar').getByText('Wyczyść').click()
  await expect(page.locator('.cmp-player')).toHaveCount(0)
  const input = page.getByLabel('Dodaj gracza po nicku')
  await input.fill(nick)
  await input.press('Enter')
  await expect(page.locator('.cmp-player')).toHaveCount(1)
  await expect(page.locator('.cmp-picks tbody tr td b')).toHaveCount(4)
  await page.getByRole('button', { name: 'Indeks w porównaniach' }).click()
  await page.getByRole('option', { name: 'Nasdaq-100' }).click()
  await expect(page.locator('.cmp-picks')).toContainText('Nasdaq-100')
  await expect(page.locator('.cmp-stats')).toContainText('300 graczy')
  await unfold(page, '.cmp-distribution')
  await page.locator('.cmp-switch button').last().click()
  await expect(page.locator('.cmp-stats')).toContainText('108 graczy')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})
test('widget włącza się na żądanie, po błędzie zostaje symulacja', async ({ page }) => {
  let count = 0
  await page.route('**/embed-widget-advanced-chart.js', (route) => {
    count++
    return route.abort()
  })
  await page.goto('/#ranking')
  await expect(page.locator('#wykresy .asset-quote')).toBeVisible()
  expect(count).toBe(0)
  await page.locator('.hold-controls').getByRole('button', { name: 'TradingView' }).click()
  await expect(page.locator('.market-chart [role=status]')).toBeVisible()
  expect(count).toBe(1)
  await expect(page.locator('.market-chart a')).toHaveAttribute('href', /%3A/)
  await page.locator('.hold-controls').getByRole('button', { name: 'Symulacja' }).click()
  await expect(page.locator('.stock-history')).toBeVisible()
})
