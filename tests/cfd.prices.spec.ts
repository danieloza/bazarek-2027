import { amount } from '../src/cfd/format'
import { assetOf } from '../src/cfd/market'
import { expect, test } from './base'
import { choose, comeBack, exchange, join, kept, list, mine, notes, SAVE, ticket } from './cfd.base'
import { lateOf, priceAt, quoteAt, shares } from './cfd.prices'

// Prawdziwe kursy wszystkich instrumentów. Źródło jest podstawione, a jego odpowiedzi zna test.
const at = (time: string) => Date.parse(time)
const buy = (page: Parameters<typeof ticket>[0]) => ticket(page).getByRole('button', { name: /^Kup ×/ })
// Tyle czeka strona gry, zanim znowu zapyta o kursy.
const PACE = 11_000

test('każdy kurs w grze przychodzi ze źródła i żaden nie jest wymyślony', async ({ page, context }) => {
  const { now } = await exchange(context, { still: true })
  await join(page)
  for (const id of shares) {
    const { name, digits } = assetOf(id)
    const row = list(page).getByRole('listitem').filter({ hasText: name })
    await expect(row, name).toContainText(amount(quoteAt(id, now).price, digits))
  }
  await expect(page.locator('#cfd-gra')).not.toContainText(/kursy? wymyślon/i)
  const head = page.locator('.desk-chart > header')
  await choose(page, /^NVIDIA/)
  await expect(head.locator('small').first()).toHaveText('Prawdziwy kurs z Yahoo Finance')
  // Darmowe kursy z Warszawy, Frankfurtu i surowców są opóźnione i gra mówi o tym wprost.
  await choose(page, /^CD Projekt/)
  await expect(head).toContainText('Prawdziwy kurs, opóźniony o 15 min')
  await choose(page, /^Złoto/)
  await expect(head).toContainText('Prawdziwy kurs, opóźniony o 30 min')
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
  await comeBack(
    page,
    {
      ...{ round: '2026-12', since: bought, cash: 9000, closed: [] },
      open: [
        {
          ...{ id: 'a', asset: 'DAX', long, stake: 1000, lever, entry, at: bought, seen: bought },
          sl: lever * (long ? 1 : -1) * (level / entry - 1),
        },
      ],
    },
    { real: true },
  )
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText(/stop loss/i)
  const { exit, end } = (await kept(page, SAVE)).account.closed[0]
  expect(exit / morning).toBeCloseTo(1, 3)
  expect(Math.abs(exit / level - 1)).toBeGreaterThan(0.0005)
  expect(new Date(end).toISOString()).toBe('2026-12-22T08:15:00.000Z')
  expect(end).toBeLessThan(now)
})

test('pozycje sprzed prawdziwych kursów znikają, a wkład wraca na rachunek', async ({ page, context }) => {
  await exchange(context)
  const seen = at('2026-12-22T15:59:30+01:00')
  const position = { long: true, stake: 1000, lever: 20, at: seen, seen }
  await comeBack(
    page,
    {
      ...{ round: '2026-12', since: seen, cash: 7000, closed: [] },
      open: [
        { ...position, id: 'a', asset: 'CDR', entry: 271.79 },
        { ...position, id: 'b', asset: 'BTC', entry: 50_000 },
        { ...position, id: 'c', asset: 'XAU', entry: 4150 },
      ],
      orders: [{ ...position, id: 'd', asset: 'W20', price: 3100, above: false }],
    },
    { alerts: [{ id: 'e', asset: 'DAX', price: 24_000, above: true, at: seen, seen }] },
  )
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(mine(page).getByRole('listitem')).toContainText('Bitcoin')
  await expect(notes(page)).toContainText('Od teraz wszystkie kursy są prawdziwe')
  await expect(page.locator('.desk-top')).toContainText('Wolne środki9 000 $')
  const saved = await kept(page, SAVE)
  expect(saved.account).toMatchObject({ cash: 9000, orders: [], closed: [] })
  expect(saved.alerts).toEqual([])
  // Drugi raz nic się już nie zwraca.
  await page.reload()
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(page.locator('.desk-top')).toContainText('Wolne środki9 000 $')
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
