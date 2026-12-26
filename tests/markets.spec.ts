import { expect, pokaz, test, type Page } from './base'
import { join } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

async function openWorld(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const dialog = page.getByRole('dialog')
  for (const ticker of ['CDR', 'XTB']) {
    await dialog.getByRole('textbox').fill(ticker)
    await dialog.locator('.stock-list button').first().click()
    await dialog.getByRole('button', { name: 'Dalej' }).click()
  }
  return dialog
}

test('trzy różne CDR mają osobne wyniki, wykresy i notowania po odświeżeniu', async ({ page }) => {
  await page.route('**/embed-widget-advanced-chart.js', (route) => route.abort())
  const dialog = await openWorld(page)
  const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  const canada = dialog.getByRole('button', { name: /Condor Energies/ })
  await dialog.getByRole('textbox').fill('CDR')
  await canada.click()
  await click('Dalej')
  await dialog.getByRole('textbox').fill('CDR')
  await expect(canada).toBeDisabled()
  await dialog.getByRole('button', { name: /Codrus Minerals/ }).click()
  await click('Dalej')
  await click('Pomiń')
  await click('Ortis')
  await click('Dalej')
  await join(page, 'Discord')
  await dialog.getByRole('checkbox').check()
  await click('Zatwierdź skład')
  // Własne spółki gracz ogląda w kokpicie. Przed startem pokazuje je przykładowy sezon.
  await dialog.getByRole('button', { name: 'Wejdź do swojego panelu' }).click()
  await page.reload()
  await page
    .locator('#panel')
    .getByRole('button', { name: /Zobacz przykładowy sezon/ })
    .click()
  const holdings = page.locator('.me-squad button.me-stock')
  const returns = new Set<string>()
  for (const [index, market, company] of [
    [0, 'GPW', 'CD Projekt RED'],
    [2, 'TSX', 'Condor Energies'],
    [3, 'ASX', 'Codrus Minerals'],
  ] as const) {
    const stock = holdings.nth(index)
    returns.add(await stock.locator('strong').innerText())
    await stock.click()
    await expect(page.locator('.hold-name')).toContainText(company)
    if (index === 0) await page.getByRole('button', { name: 'TradingView' }).click()
    await expect(page.locator('.market-chart a')).toHaveAttribute('href', new RegExp(market + '%3ACDR$'))
  }
  expect(returns.size).toBe(3)
})

test('glob pokazuje właściwe miasto dla giełd w tym samym kraju', async ({ page }) => {
  const dialog = await openWorld(page)
  const globe = dialog.locator('.listing-globe')
  for (const [ticker, market, city] of [
    ['300750', 'SZSE', 'Shenzhen'],
    ['600519', 'SSE', 'Szanghaj'],
    ['6565', 'Nagoya', 'Nagoja'],
    ['7851', 'Fukuoka', 'Fukuoka'],
    ['1449', 'Sapporo', 'Sapporo'],
    ['7203', 'Tokyo', 'Tokio'],
  ]) {
    await dialog.getByRole('textbox').fill(ticker)
    await dialog
      .locator('.stock-list button[title^="' + market + ' ·"]')
      .first()
      .click()
    await expect(globe).toHaveAttribute('data-place', city)
    await expect(globe.locator('.globe-meta')).toContainText(ticker + ' · ' + market)
  }
})
