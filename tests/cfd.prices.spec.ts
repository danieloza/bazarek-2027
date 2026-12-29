import { amount } from '../src/cfd/format'
import { assetOf } from '../src/cfd/market'
import { expect, test } from './base'
import { choose, comeBack, exchange, join, kept, list, mine, SAVE, ticket } from './cfd.base'
import { lateOf, priceAt, quoteAt, shares } from './cfd.prices'

// Prawdziwe kursy wszystkich instrumentów. Źródło jest podstawione, a jego odpowiedzi zna test.
const at = (time: string) => Date.parse(time)
const buy = (page: Parameters<typeof ticket>[0]) => ticket(page).getByRole('button', { name: /^Kup ×/ })
// Tyle czeka strona gry, zanim znowu zapyta o kursy.
const PACE = 11_000
const DAY = 86_400_000

test('każdy kurs w grze przychodzi ze źródła i żaden nie jest wymyślony', async ({ page, context }) => {
  const { now } = await exchange(context, { still: true })
  await join(page)
  for (const group of ['Akcje', 'Indeksy', 'Surowce', 'Waluty']) {
    await list(page).getByRole('button', { name: group, exact: true }).click()
    const ids = shares.filter((id) => assetOf(id).group === group && !assetOf(id).old)
    const actual = await list(page).locator('.desk-asset .price').allTextContents()
    const expected = ids.map((id) => amount(quoteAt(id, now).price, assetOf(id).digits))
    expect(actual.sort()).toEqual(expected.sort())
  }
  await expect(page.locator('#cfd-gra')).not.toContainText(/kursy? wymyślon/i)
  const head = page.locator('.desk-chart > header')
  await list(page).getByRole('button', { name: 'Wszystkie', exact: true }).click()
  await choose(page, /^NVIDIA/)
  await expect(head.locator('small').first()).toHaveText('Prawdziwy kurs z Yahoo Finance')
  // Darmowe kursy z Warszawy i Frankfurtu są opóźnione i gra mówi o tym wprost. Surowce idą na żywo.
  await choose(page, /^CD Projekt/)
  await expect(head).toContainText('Prawdziwy kurs, opóźniony o 15 min')
  await list(page).getByRole('button', { name: 'Surowce', exact: true }).click()
  await expect(list(page)).not.toContainText('10 min')
  await choose(page, /^Złoto/)
  await expect(head.locator('small').first()).toHaveText('Prawdziwy kurs z Hyperliquid')
})

test('zmiana z tygodnia jest przy każdym instrumencie na liście', async ({ page, context }) => {
  const { now } = await exchange(context, { still: true })
  await join(page)
  await list(page).getByRole('button', { name: 'Personalizuj Market Watch' }).click()
  const box = page.getByRole('dialog', { name: 'Personalizuj Market Watch' })
  await box.getByRole('button', { name: '1W' }).click()
  await box.getByRole('button', { name: 'Potwierdź' }).click()
  const rows = list(page).locator('.desk-asset')
  await expect(rows.filter({ hasText: 'NVIDIA' })).toBeAttached()
  await expect(rows.filter({ hasText: '…' })).toHaveCount(0)
  // Od otwarcia pierwszego dnia, który zaczął się najwyżej tydzień temu.
  const from = Math.ceil((now - 7 * DAY) / DAY) * DAY,
    change = (priceAt('EURPLN', now) / priceAt('EURPLN', from) - 1) * 100
  const text = await rows.filter({ hasText: 'EUR/PLN' }).locator('em').innerText()
  expect(Math.abs(parseFloat(text.replace(',', '.')) - change)).toBeLessThan(0.02)
})

test('kurs ze źródła prowadzi pozycję na akcjach aż do margin call', async ({ page, context }) => {
  const market = await exchange(context)
  market.set('NVDA', 140)
  await join(page)
  await choose(page, /^NVIDIA/)
  await expect(page.locator('.desk-chart > header strong')).toHaveText('140,00 $')
  await buy(page).click()
  const row = mine(page).getByRole('listitem')
  await expect(row).toContainText('NVIDIA')
  // Dwa procent w górę przy dźwigni ×20 to 40% wkładu, bez spreadu.
  market.set('NVDA', 142.8)
  await market.pass(page, PACE)
  await expect(row).toContainText('+383,69 $')
  market.set('NVDA', 132)
  await market.pass(page, PACE)
  await expect(page.getByRole('alert')).toContainText('NVIDIA: strata zjadła cały wkład')
})

test('giełda w Warszawie rusza w grze dopiero z pierwszym kursem sesji', async ({ page, context }) => {
  // Giełda gra od 9:00, ale jej kursy docierają kwadrans później.
  const market = await exchange(context, { now: at('2026-12-22T09:14:30+01:00') })
  await join(page)
  await choose(page, /^CD Projekt/)
  const head = page.locator('.desk-chart > header')
  await expect(head).toContainText('rynek ruszy dziś o 9:15')
  await expect(buy(page)).toBeDisabled()
  // O 9:15 widać jeszcze wczorajszą cenę, więc nikt nie kupi po niej.
  market.quiet = true
  await market.pass(page, 45_000)
  await expect(head).toContainText('Czekam na świeży kurs')
  await expect(buy(page)).toBeDisabled()
  market.quiet = false
  await market.pass(page, PACE)
  await expect(head).toContainText('Prawdziwy kurs, opóźniony o 15 min')
  await expect(buy(page)).toBeEnabled()
})

test('stop loss przeskoczony przez noc wykonuje się po cenie otwarcia', async ({ page, context }) => {
  const { now } = await exchange(context)
  // Pozycja z poniedziałku po południu. We wtorek rano giełda otworzyła się już za stop lossem.
  const bought = at('2026-12-21T16:50:00+01:00'),
    evening = priceAt('DAX', at('2026-12-21T17:30:00+01:00')),
    morning = priceAt('DAX', at('2026-12-22T09:00:00+01:00')),
    long = morning < evening
  const entry = priceAt('DAX', bought - lateOf('DAX')),
    level = (evening + morning) / 2,
    lever = 100
  await comeBack(page, {
    ...{ round: '2026-12', since: bought, cash: 9000, closed: [] },
    open: [
      {
        ...{ id: 'a', asset: 'DAX', long, stake: 1000, lever, entry, at: bought, seen: bought },
        sl: lever * (long ? 1 : -1) * (level / entry - 1),
      },
    ],
  })
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText(/stop loss/i)
  const { exit, end } = (await kept(page, SAVE)).account.closed[0]
  expect(exit / morning).toBeCloseTo(1, 3)
  expect(Math.abs(exit / level - 1)).toBeGreaterThan(0.0005)
  expect(new Date(end).toISOString()).toBe('2026-12-22T08:15:00.000Z')
  expect(end).toBeLessThan(now)
})

test('gdy źródło akcji milczy, gra o tym mówi i nie zmyśla, a krypto działa dalej', async ({
  page,
  context,
}) => {
  const market = await exchange(context, { shares: false })
  await join(page)
  await choose(page, /^NVIDIA/)
  const head = page.locator('.desk-chart > header')
  await market.pass(page, 5000)
  await expect(head).toContainText('Yahoo Finance nie odpowiada')
  await expect(head.locator('strong')).toHaveText('brak kursu')
  await expect(buy(page)).toBeDisabled()
  await choose(page, /^Bitcoin/)
  await expect(buy(page)).toBeEnabled()
  market.shares = true
  await market.pass(page, 60_000)
  await choose(page, /^NVIDIA/)
  await expect(head).toContainText('Prawdziwy kurs z Yahoo Finance')
  await expect(buy(page)).toBeEnabled()
})
