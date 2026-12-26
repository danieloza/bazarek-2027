import { expect, pokaz, test, type Page } from './base'
import { cash, empty, percent, delta, type Entry } from '../src/model'
import { growth, months, simulate } from '../src/simulation'
import { rankPlayers } from '../src/rank'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })
const date = new Date('2026-12-22T12:00:00+01:00')
const season = simulate(null)
function example(type: 'stocks' | 'loss' | 'cash', captain = false): Entry {
  const p = season.find((p) => (type === 'loss' ? p.series[12] < -5 : p.series[12] > 0))!
  return {
    ...empty,
    nick: captain ? 'Patiro' : 'Gracz_Discord',
    team: 'Patiro',
    streamer: captain,
    provider: captain ? 'E-mail' : 'Discord',
    accepted: true,
    lockedAt: date.toISOString(),
    picks:
      type === 'cash'
        ? [cash(true), cash(true), cash(false), cash(false)]
        : p.stocks.map((s) => ({
            symbol: s.t,
            country: s.country,
            name: s.t,
            market: s.country === 'PL' ? 'GPW' : 'Nasdaq',
          })),
  }
}
const story = (page: Page) => page.getByRole('dialog', { name: 'Twój rok' })
const trigger = (page: Page) => page.getByRole('button', { name: 'Twój rok' })
async function setup(page: Page, entry: Entry) {
  await page.clock.install({ time: date })
  await page.addInitScript(
    (saved) => {
      for (const [k, v] of Object.entries(saved)) localStorage.setItem('bazarek.2027.' + k, JSON.stringify(v))
    },
    { entry, provider: entry.provider, streamer: entry.streamer ? entry.nick : '' },
  )
  await page.goto('/?etap=final#panel')
  await trigger(page).click()
  await expect(story(page)).toBeVisible()
}
test('pełna historia z klawiatury, poprawne liczby i powrót fokusu', async ({ page }) => {
  const entry = example('stocks')
  const players = simulate(entry),
    own = players.find((p) => p.self)!
  const dialog = story(page)
  await setup(page, entry)
  await expect(dialog).toContainText('Symulacja')
  await expect(dialog.locator('h2')).toHaveText(percent(own.series[12]))
  await expect(dialog.getByLabel('Pauza')).toHaveCount(0)
  await page.clock.runFor(7200)
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  await page.keyboard.press('ArrowRight')
  const gains = months.map((_, i) => growth(own.series, i + 1)),
    top = Math.max(...gains)
  await expect(dialog.locator('h2')).toHaveText(months[gains.indexOf(top)])
  await expect(dialog).toContainText(percent(top))
  await page.keyboard.press('ArrowRight')
  const best = own.stocks.toSorted((a, b) => b.series[12] - a.series[12])[0]
  await expect(dialog.locator('h2')).toHaveText(best.label)
  await expect(dialog).toContainText(delta(best.series[12] / 4))
  await page.keyboard.press('ArrowRight')
  const ranks = months.map((_, i) => rankPlayers(players, false, i + 1).find((r) => r.player === own)!.rank)
  await expect(dialog.locator('h2')).toHaveText('#' + Math.min(...ranks))
  await expect(dialog).toContainText(months[ranks.indexOf(Math.min(...ranks))])
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '5')
  await expect(dialog).toContainText('Symulacja')
  await expect(dialog.locator('.share-preview')).toHaveAttribute(
    'alt',
    new RegExp('miejsce ' + ranks[11] + ', symulacja'),
  )
  await expect(dialog.getByRole('button', { name: 'Pobierz PNG' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger(page)).toBeFocused()
  await page.locator('#panel input[type=range]').fill('11')
  await expect(trigger(page)).toHaveCount(0)
})
test('cały rok z pustymi polami i przejście dotykiem', async ({ page }) => {
  await setup(page, example('cash'))
  const d = story(page)
  await expect(d).toContainText('Cztery puste pola przez cały rok')
  await d.locator('.year-slide').click()
  await expect(d).toContainText('0,00%')
  await d.getByLabel('Następna plansza').click()
  await expect(d.locator('h2')).toHaveText('Puste')
  await expect(d).not.toContainText(/undefined|NaN|Infinity|zyskał/)
  await d.getByLabel('Zamknij').click()
  await expect(trigger(page)).toBeFocused()
})
test('ujemny rok streamera mówi o stracie i pokazuje jego prywatny wynik', async ({ page }) => {
  const entry = example('loss', true)
  const value = simulate(entry).find((p) => p.self)!.series[12]
  expect(value).toBeLessThan(0)
  await setup(page, entry)
  await expect(story(page)).toContainText('Rok na minusie')
  await expect(story(page).locator('h2')).toHaveText(percent(value))
})
test('odtwarzanie samo zmienia plansze, pauza i wznowienie nie gubią czasu', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await setup(page, example('stocks'))
  const d = story(page)
  const step = d.getByRole('progressbar')
  await page.clock.runFor(2400)
  await d.getByLabel('Pauza').click()
  await page.clock.runFor(7200)
  await expect(step).toHaveAttribute('aria-valuenow', '1')
  await d.getByLabel('Wznów').click()
  await page.clock.runFor(4700)
  await expect(step).toHaveAttribute('aria-valuenow', '2')
  await page.clock.runFor(6700)
  await expect(step).toHaveAttribute('aria-valuenow', '3')
})
