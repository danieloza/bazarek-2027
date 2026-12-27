import { expect, test, type Page } from './base'
import { DAY, exchange, kept, MINUTE, mine, quick, visit } from './cfd.base'

const HOUR = 60 * MINUTE
const notice = (id: string, ago: number, more: object = {}) => ({
  ...{ id, t: DAY - ago, got: DAY - ago, topic: 'trade', tone: 'plain', asset: 'BTC', long: true },
  ...{ title: 'Bitcoin: pozycja otwarta', text: 'Long ×20 za 1 000 $, wejście po 50 183 $' },
  ...more,
})
// Dwa nowe, dwa z dzisiaj, jedno z wczoraj i jedno sprzed tygodnia.
const list = [
  notice('nowe', 3 * MINUTE),
  notice('alarm', 20 * MINUTE, {
    ...{ topic: 'alert', tone: 'good', asset: 'XAU', long: undefined },
    ...{ title: 'Złoto: alarm cenowy', text: 'Kurs urósł do 4 510,00 $' },
  }),
  notice('zysk', 3 * HOUR, {
    ...{ tone: 'good', title: 'Bitcoin: pozycja zamknięta', text: 'Long ×20', pnl: 1387.5 },
  }),
  notice('lider', 4 * HOUR, {
    ...{ topic: 'rank', tone: 'good', asset: undefined, long: undefined },
    ...{ title: 'Prowadzisz w rankingu', text: '1. miejsce z wynikiem +3,56%' },
  }),
  notice('strata', 20 * HOUR, {
    ...{ tone: 'bad', long: false, asset: 'NVDA' },
    ...{ title: 'Nvidia: margin call', text: 'Short ×100', pnl: -500 },
  }),
  notice('dawno', 7 * 24 * HOUR, {
    ...{ topic: 'market', asset: undefined, long: undefined },
    ...{ title: 'GPW zamknięta', text: 'Otwarcie jutro o 9:15' },
  }),
]
const saved = { 'powiadomienia.Gracz_Discord': { on: true, off: [], list, read: DAY - HOUR } }
const panel = (page: Page) => page.getByRole('dialog', { name: 'Powiadomienia' })
const show = (page: Page) =>
  page
    .locator('.desk-status')
    .getByRole('button', { name: /^Powiadomienia/ })
    .click()
const group = (page: Page, name: string) => panel(page).getByRole('list', { name })

test('tekst powiadomienia stoi zaraz za symbolem, a znaczek w jego rogu jest okrągły', async ({
  page,
  context,
}) => {
  await exchange(context)
  const check = async (where: string) => {
    const rows = await page.locator('.desk-news li').evaluateAll((rows) =>
      rows.map((row) => {
        const box = (css: string) => row.querySelector(css)?.getBoundingClientRect()
        const [sign, words, badge] = [
          box('.news-sign, .topic-tile')!,
          box('.news-words')!,
          box('.news-sign > b'),
        ]
        return {
          square: Math.abs(sign.width - sign.height) < 1,
          gap: words.left - sign.right,
          round: !badge || Math.abs(badge.width - badge.height) < 1,
          spill: row.scrollWidth - row.clientWidth,
        }
      }),
    )
    expect(rows, where).toHaveLength(list.length)
    for (const row of rows) {
      expect(row.square, where).toBe(true)
      expect(row.round, where).toBe(true)
      expect(row.spill, where).toBeLessThanOrEqual(0)
      expect(row.gap, where).toBeGreaterThan(5)
      expect(row.gap, where).toBeLessThan(20)
    }
  }
  await visit(page, '/#cfd-gra', {}, saved)
  await show(page)
  await check('w grze')
  await page.goto('/#start')
  await page
    .locator('.mast')
    .getByRole('button', { name: /^Powiadomienia z CFD/ })
    .click()
  await check('w dzwonku na stronie')
})

test('okno powiadomień zaczyna się od zdarzeń, a ustawienia są pod przyciskiem', async ({
  page,
  context,
}) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', {}, saved)
  await show(page)
  await expect(panel(page).getByRole('listitem')).toHaveCount(list.length)
  await expect(panel(page).getByRole('switch')).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Ustawienia powiadomień' }).click()
  await expect(panel(page).getByRole('listitem')).toHaveCount(0)
  const trades = panel(page).getByRole('switch', { name: 'Zlecenia i pozycje' })
  await expect(trades).toHaveAttribute('aria-checked', 'true')
  await trades.click()
  await expect(trades).toHaveAttribute('aria-checked', 'false')
  // Klawiatura zostaje na tym samym przycisku, więc drugi raz wraca do listy.
  const back = panel(page).getByRole('button', { name: 'Wróć do powiadomień' })
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(panel(page).getByRole('listitem')).toHaveCount(list.length)
  await expect(panel(page).getByRole('button', { name: 'Ustawienia powiadomień' })).toBeFocused()
})

test('zdarzenia są podzielone na nowe i na dni, a przy zamkniętej pozycji widać wynik', async ({
  page,
  context,
}) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', {}, saved)
  await show(page)
  await expect(group(page, 'Nowe').getByRole('listitem')).toHaveCount(2)
  await expect(group(page, 'Nowe').getByRole('listitem').first()).toContainText('3 min')
  await expect(group(page, 'Dzisiaj').getByRole('listitem')).toHaveCount(2)
  const win = group(page, 'Dzisiaj').getByRole('listitem').first()
  await expect(win).toContainText('13:00')
  await expect(win.locator('.plus')).toHaveText(/^\+1\s387,50\s\$$/)
  await expect(group(page, 'Wczoraj').getByRole('listitem').locator('.minus')).toHaveText(/^-500,00\s\$$/)
  await expect(group(page, '15 grudnia').getByRole('listitem')).toContainText('GPW zamknięta')
  // Po ponownym otwarciu nic już nie jest nowe.
  await page.keyboard.press('Escape')
  await show(page)
  await expect(group(page, 'Nowe')).toHaveCount(0)
  await expect(group(page, 'Dzisiaj').getByRole('listitem')).toHaveCount(4)
})

test('wynik zamkniętej pozycji jest w dymku i na liście', async ({ page, context }) => {
  const market = await exchange(context)
  await visit(page, '/#cfd-gra')
  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(mine(page).getByRole('button', { name: 'Otwarte (1)' })).toBeVisible()
  market.trade(50_500)
  await mine(page)
    .getByRole('button', { name: /^Zamknij/ })
    .first()
    .click()
  await expect(page.locator('.watch-stack')).toContainText(/Long ×\d+, wynik \+/)
  await show(page)
  await expect(panel(page).getByRole('listitem').first().locator('.plus')).toHaveText(/^\+[\d\s,]+\$$/)
  const { list } = (await kept(page, 'powiadomienia.Gracz_Discord')) as { list: { pnl?: number }[] }
  expect(list[0].pnl).toBeGreaterThan(0)
})

test('wyczyszczona lista mówi, co tu trafi', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', {}, saved)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await show(page)
  await panel(page).getByRole('button', { name: 'Wyczyść' }).click()
  await expect(panel(page).getByRole('listitem')).toHaveCount(0)
  await expect(panel(page)).toContainText('Tu trafi wszystko, co stanie się na Twoim rachunku.')
  await expect(panel(page).getByRole('button', { name: 'Wyczyść' })).toHaveCount(0)
  expect((await kept(page, 'powiadomienia.Gracz_Discord')).list).toEqual([])
})
