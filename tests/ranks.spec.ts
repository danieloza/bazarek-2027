import { readFile } from 'node:fs/promises'
import { expect, pokaz, test, type Page } from './base'
import { rankPlayers } from '../src/rank'
import { simulate, type Player } from '../src/simulation'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

async function enter(page: Page, stocks: Player['stocks']) {
  const entry = {
    nick: 'Gracz_Discord',
    provider: 'Discord',
    team: 'Ortis',
    picks: stocks.map(({ t, country }) => ({
      symbol: t,
      country,
      name: t,
      market: country === 'PL' ? 'GPW' : 'Nasdaq',
    })),
    wild: 'Platyna',
    category: 'Kruszce',
    reason: '',
    accepted: true,
  }
  await page.addInitScript((entry) => {
    localStorage.setItem('bazarek.2027.provider', JSON.stringify(entry.provider))
    localStorage.setItem('bazarek.2027.entry', JSON.stringify(entry))
  }, entry)
  await page.goto('/?etap=final#gracze')
}

test('remis do precyzji tabeli zachowuje kolejność 1, 1, 3', () => {
  const [a, b, c] = simulate(null)
  const year = (result: number) => [...Array(12).fill(0), result]
  const players = [
    { ...a, series: year(5.341) },
    { ...b, series: year(5.344) },
    { ...c, series: year(5.33) },
  ]
  expect(rankPlayers(players).map((r) => r.rank)).toEqual([1, 1, 3])
  expect(rankPlayers(players.reverse()).map((r) => r.player.nick)).toEqual(
    rankPlayers(players.slice().reverse()).map((r) => r.player.nick),
  )
})

test('identyczne dzikie karty dzielą miejsce niezależnie od wyniku spółek', async ({ page }) => {
  const all = simulate(null)
  // Wszyscy z Platyną i ja.
  const tied = all.filter((p) => p.wild === 'Platyna').length + 1
  await enter(page, all.at(-1)!.stocks)
  await page.getByRole('button', { name: 'Dzikie karty', exact: true }).click()
  await expect(page.locator('.tools .jump')).toHaveText('Moje miejsce · #1')
  await expect(page.locator('.podium-ties')).toContainText('Pierwsze miejsce ex aequo')
  await page.locator('.podium-ties button').click()
  await expect(page.locator('.podium-card[data-rank="1"]')).toHaveCount(tied)
  await expect(page.locator('.person .rank-row > span:first-child')).toHaveText(Array(10).fill('01'))
  await page.getByLabel('Następna strona', { exact: true }).click()
  await expect(page.locator('.person .rank-row > span:first-child').nth(tied - 10)).toHaveText(
    String(tied + 1),
  )
  await page.locator('.tools .jump').click()
  await expect(page.locator('.my-row .detail')).toContainText('1. miejsce ex aequo')
  await expect(page.locator('.my-row .detail')).toContainText('Platyna')
  await page.getByPlaceholder('Szukaj po nicku').fill('Gracz_Discord')
  await expect(page.locator('.person .rank-row > span:first-child')).toHaveText('01')
  await expect(page.locator('.cmp-you .cmp-wild')).toContainText('#1 ·')
  await page.getByPlaceholder('Szukaj po nicku').fill('Platyna')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Pobierz ranking jako CSV' }).click()
  const csv = await readFile(await (await download).path(), 'utf8')
  const lines = csv.trim().split(/\r?\n/).slice(1)
  expect(lines).toHaveLength(tied)
  expect(lines.every((line) => line.startsWith('1;'))).toBe(true)
})

test('ranking dzikich kart pokazuje obrazki kart i skórek z katalogu', async ({ page }) => {
  const all = simulate(null)
  await page.goto('/?etap=trwa#ranking')
  await page.getByRole('button', { name: 'Dzikie karty', exact: true }).click()
  for (const name of ['Charizard · Base Set 4/102', 'Karambit · Doppler Sapphire', 'Black Lotus · Alpha']) {
    const owners = all.filter((p) => p.wild === name).length
    expect(owners).toBeGreaterThan(0)
    await page.getByPlaceholder('Szukaj po nicku').fill(name)
    await expect(page.locator('.person .rank-row')).toHaveCount(Math.min(owners, 10))
    const mark = page.locator('.person .rank-row img[src^="./dzikie/"]').first()
    await expect(mark).toBeAttached()
    await mark.scrollIntoViewIfNeeded()
    await expect.poll(() => mark.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300)
  }
})

test('remis w rankingu głównym nie podmienia gracza w porównaniach', async ({ page }) => {
  const leader = simulate(null)[0]
  await enter(page, leader.stocks)
  await expect(page.locator('.tools .jump')).toHaveText('Moje miejsce · #1')
  await expect(page.locator('.member-line')).toContainText('#1 /')
  await expect(page.locator('.cmp-you th')).toContainText('#1 Gracz_Discord')
  await expect(page.locator('.podium-card[data-rank="1"]')).toHaveCount(2)
  await page.locator('.cmp-toolbar').getByText('Wyczyść').click()
  const picker = page.getByLabel('Dodaj gracza po nicku')
  await picker.fill('Gracz_Discord')
  await expect(page.getByRole('option', { name: /Gracz_Discord/ })).toContainText('#1')
  await picker.press('Enter')
  await expect(page.locator('.cmp-you th')).toContainText('#1 Gracz_Discord')
})
