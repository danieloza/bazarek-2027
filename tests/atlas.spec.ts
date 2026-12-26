import { expect, pokaz, test, type Page } from './base'
import { cash, empty, percent, type Entry } from '../src/model'
import { mean, simulate } from '../src/simulation'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const atlas = (page: Page) => page.getByRole('dialog', { name: 'Bazarek Atlas' })
const rows = (page: Page) => atlas(page).locator('.atlas-rows button')
async function markets(page: Page) {
  const grip = atlas(page).locator('.atlas-grip')
  if ((await grip.isVisible()) && (await grip.getAttribute('aria-expanded')) === 'false') await grip.click()
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (route) => route.abort())
  await page.route('**/embed-widget-advanced-chart.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
      const script = document.currentScript
      const frame = document.createElement('iframe')
      frame.dataset.symbol = JSON.parse(script.textContent).symbol
      frame.srcdoc = '<p>Wykres</p>'
      script.parentElement.append(frame)
    })()`,
    }),
  )
})

test('Notowania → Atlas → rynek → wykres. Powrót zachowuje oba wyszukiwania', async ({ page }) => {
  await page.goto('/#wykresy')
  const original = page.locator('.stock-search').getByRole('textbox')
  await original.fill('AMD')
  await page.getByRole('link', { name: 'Bazarek Atlas' }).click()
  const modal = atlas(page)
  await expect(modal.locator('.atlas-world')).toBeVisible()
  await markets(page)
  const poland = rows(page).filter({ hasText: 'Polska' }).first()
  await expect(poland.locator('output')).toHaveText('600')
  await poland.click()
  const input = modal.getByRole('textbox')
  await input.fill('PKO')
  await rows(page).filter({ hasText: 'PKO Bank Polski' }).click()
  await expect(modal.locator('.market-chart iframe')).toHaveAttribute('data-symbol', 'GPW:PKO')
  await modal.getByRole('button', { name: 'Wróć do Atlasu' }).click()
  await expect(input).toHaveValue('PKO')
  await expect(modal.getByRole('button', { name: 'Wszystkie rynki' })).toBeVisible()
  await modal.getByRole('button', { name: 'Zamknij Atlas' }).click()
  await expect(page).toHaveURL(/#wykresy$/)
  await expect(original).toHaveValue('AMD')
})

test('Atlas odtwarza tylko dostępne miesiące i waży wynik liczbą typów', async ({ page }) => {
  await page.goto('/?etap=trwa#atlas')
  const modal = atlas(page)
  await expect(modal.locator('.atlas-world')).toBeVisible()
  await modal.getByRole('button', { name: 'Odtwórz sezon' }).click()
  const time = modal.getByRole('slider')
  await expect(time).toHaveAttribute('max', '6')
  await expect(time).not.toHaveValue('0')
  await modal.getByRole('button', { name: 'Pauza' }).click()
  await time.press('End')
  await expect(time).toHaveValue('6')
  await expect(time).toHaveAttribute('aria-valuetext', 'Czerwiec')
  await markets(page)
  const stocks = simulate(null, 6)
    .flatMap((p) => p.stocks)
    .filter((s) => s.country === 'PL')
  const result = percent(mean(stocks.map((s) => s.series[6])))
  await expect(rows(page).filter({ hasText: 'Polska' }).first().locator('output')).toHaveText(result)
  await expect(rows(page).filter({ hasText: 'Japonia' }).first().locator('output')).toHaveText('—')
})

test('Heatmapa filtruje typy graczy po społeczności i branży, a gość ma pusty portfel', async ({ page }) => {
  await page.goto('/#heatmapa')
  const modal = atlas(page)
  const tiles = modal.locator('.atlas-heat-tile')
  await expect(tiles).toHaveCount(36)
  await modal.getByLabel('Społeczność', { exact: true }).selectOption('Franio')
  await modal.getByLabel('Branża', { exact: true }).selectOption({ label: 'Gry' })
  const players = simulate(null).filter((p) => p.team === 'Franio')
  const cdr = players.filter((p) => p.stocks.some((s) => s.country === 'PL' && s.t === 'CDR'))
  const tile = tiles.filter({ hasText: 'CDR' })
  await expect(tile.locator('.atlas-heat-count')).toHaveText(String(cdr.length))
  await expect(tiles.filter({ hasText: 'AAPL' })).toHaveCount(0)
  await tile.click()
  await expect(modal.locator('.market-chart iframe')).toHaveAttribute('data-symbol', 'GPW:CDR')
  await modal.getByRole('button', { name: 'Wróć do Atlasu' }).click()
  await modal.getByRole('button', { name: 'Mój portfel' }).click()
  await expect(modal.locator('.atlas-empty')).toBeVisible()
  await modal.getByRole('button', { name: 'Wyczyść filtry' }).click()
  await expect(tiles).toHaveCount(36)
  await modal.getByRole('button', { name: 'Mapa', exact: true }).click()
  await expect(page).toHaveURL(/#atlas$/)
  await expect(modal.locator('.atlas-world')).toBeVisible()
})

test('Mój portfel pokazuje tylko zatwierdzone spółki, bez gotówki i dzikiej karty', async ({ page }) => {
  const saved: Entry = {
    ...empty,
    nick: 'Atlas27',
    provider: 'Discord',
    team: 'Franio',
    accepted: true,
    wild: 'Srebro',
    picks: [
      { symbol: '11B', country: 'PL', market: 'GPW', name: '11 bit studios' },
      cash(true),
      { symbol: 'NVDA', country: 'US', market: 'Nasdaq', name: 'Nvidia' },
      cash(false),
    ],
  }
  await page.addInitScript((entry) => {
    localStorage.setItem('bazarek.2027.provider', JSON.stringify(entry.provider))
    localStorage.setItem('bazarek.2027.entry', JSON.stringify(entry))
  }, saved)
  await page.goto('/#atlas')
  const modal = atlas(page)
  await modal.getByRole('button', { name: 'Mój portfel' }).click()
  await expect(rows(page)).toHaveCount(2)
  await modal.getByRole('button', { name: 'Heatmapa' }).click()
  await expect(modal.locator('.atlas-heat-tile b')).toHaveText(['11B', 'NVDA'])
})

test('Obrót, zoom i wybór rynku bezpośrednio na mapie 2D', async ({ page, isMobile }) => {
  await page.goto('/#atlas')
  const box = atlas(page)
  const globe = box.locator('.atlas-world')
  await expect(globe).toBeVisible()
  const bounds = (await globe.boundingBox())!
  const before = await globe.locator('path[data-code="PL"]').getAttribute('d')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.58)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * 0.64, bounds.y + bounds.height * 0.6, { steps: 4 })
  await page.mouse.up()
  await expect(globe.locator('path[data-code="PL"]')).not.toHaveAttribute('d', before!)
  await box.getByLabel('Przybliż').click()
  await expect(box.getByLabel('Oddal')).toBeEnabled()
  await box.getByLabel('Pokaż cały świat').click()
  await box.getByRole('button', { name: '2D' }).click()
  const jp = globe.locator('circle[data-code="JP"]')
  await expect(jp).toBeVisible()
  if (isMobile) await jp.tap()
  else await jp.click()
  await expect(rows(page).first()).toBeVisible()
  await expect(rows(page).first()).toContainText('Tokyo')
  await expect(box.locator('.atlas-chart')).toHaveCount(0)
  await box.getByRole('button', { name: 'Wszystkie rynki' }).click()
  await expect(globe.locator('circle[data-code]')).toHaveCount(43)
  await box.getByRole('button', { name: '3D' }).click()
  await box
    .locator('.atlas-tag')
    .filter({ hasText: /PL|Polska/ })
    .click()
  await expect(rows(page).first()).toContainText('GPW')
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})
