import type { Page } from '@playwright/test'
import { ranking } from './cfd.base'
import { HOUR, MINUTE, world } from './serwer.base'
import { expect, start, test, type Stage } from './serwer.strona'
import { quoteAt } from './cfd.prices'
import { fresh, roundAt, worth, type Account, type Position } from '../src/cfd/ledger'
import { partsOf, situationOf } from '../src/cfd/situation'
import { curveOf } from '../src/cfd/summary'

const now = Date.parse('2026-12-30T12:00:00Z')
const position = (part: Partial<Position>): Position => ({
  ...{ id: 'a', asset: 'BTC', long: true, stake: 1000, lever: 10, entry: 100, at: now, seen: now },
  ...part,
})
const account = (part: Partial<Account>): Account => ({ ...fresh(roundAt(now), now), ...part })

test('sytuacja na rachunku zgadza się co do dolara', () => {
  const open = [
      position({}),
      position({ id: 'b', asset: 'ETH', long: false, stake: 500, lever: 4, entry: 50 }),
    ],
    mine = account({ cash: 8500, open }),
    mid = { BTC: 103, ETH: 50 },
    s = situationOf(mine, ({ id }) => mid[id as keyof typeof mid])
  expect(s.value).toBeCloseTo(
    worth(mine, ({ id }) => mid[id as keyof typeof mid]),
    6,
  )
  // Wkłady, pieniądze poza pozycjami i bieżący wynik składają się na cały rachunek.
  expect(mine.cash + s.staked + s.pnl).toBeCloseTo(s.value, 6)
  expect(s.pnl).toBeCloseTo(s.spots[0].pnl + s.spots[1].pnl, 6)
  // 1000 razy 10 razy 1,03 i 500 razy 4.
  expect(s.gross).toBeCloseTo(12_300, 6)
  expect(s.long).toBeCloseTo(10_300 / 12_300, 6)
  expect(s.leverage).toBeCloseTo(12_300 / s.value, 6)
  // Long z dźwignią 10 kupiony po 100 pada tuż nad 90, a short z dźwignią 4 dopiero przy 62,5.
  expect(s.nearest?.asset.id).toBe('BTC')
  expect(s.nearest!.far!).toBeGreaterThan(12)
  expect(s.nearest!.far!).toBeLessThan(13)
  const { free, parts } = partsOf(mine, s.spots)
  expect(free + parts.reduce((sum, { size }) => sum + size, 0)).toBeCloseTo(1, 9)
})

test('sytuacja bez kursu, bez pozycji i przy grze zyskiem niczego nie zmyśla', () => {
  const lost = situationOf(account({ cash: 9000, open: [position({})] }), () => undefined)
  expect(lost).toMatchObject({ value: 10_000, pnl: 0, gross: 10_000, nearest: undefined })
  expect(lost.spots[0]).toMatchObject({ price: undefined, far: undefined, pnl: 0 })
  const idle = account({}),
    none = situationOf(idle, () => 100)
  expect(none).toMatchObject({ value: 10_000, free: 10_000, staked: 0, gross: 0, long: undefined })
  expect(partsOf(idle, none.spots)).toEqual({ free: 1, parts: [] })
  // Bez dźwigni long znika dopiero przy zerze, więc margin call nikomu nie grozi.
  expect(
    situationOf(account({ cash: 9000, open: [position({ lever: 1 })] }), () => 100).nearest,
  ).toBeUndefined()
  // Kto gra zyskiem, ma wspólny margin call, bliżej niż własny.
  const risky = account({
      cash: -2000,
      open: [position({ stake: 10_000 }), position({ id: 'b', stake: 2000 })],
    }),
    shared = situationOf(risky, () => 105)
  expect(shared.nearest?.shared).toBe(true)
  expect(partsOf(risky, shared.spots).free).toBe(0)
  // Wyzerowany rachunek.
  const empty = situationOf(account({ cash: 0, out: now }), () => 100)
  expect(empty).toMatchObject({ value: 0, free: 0, leverage: undefined })
})

test('linia rachunku wynika z samych wyników zamknięć i zna nowe podejścia', () => {
  const day = (n: number) => now + n * HOUR
  const { curve, drop } = curveOf(
    [
      { end: day(1), pnl: 500 },
      { end: day(2), pnl: -10_500 },
      { end: day(4), pnl: -1000 },
    ],
    { since: now, again: [day(3)] },
    9100,
    day(5),
  )
  expect(curve.map(({ value }) => value)).toEqual([10_000, 10_500, 0, 10_000, 9000, 9100])
  expect(drop).toBeCloseTo(100, 6)
})

test('karta z serwera ma wszystkie wyniki rundy, a stop lossów i zleceń w niej nie ma', async () => {
  const w = world({ first: { BTC: 100, ETH: 100 } }),
    { player, open, act, account, arena, price, run } = w,
    ada = player('Ada', 'Kick')
  for (let i = 0; i < 45; i++) {
    expect(await open(ada, { stake: 20, lever: 2 })).toBeUndefined()
    price('BTC', i % 3 ? 101 : 100)
    await act(ada, { kind: 'close', id: account(ada).open[0].id })
    price('BTC', 100)
    if (i % 4 === 3) await run(MINUTE)
  }
  await open(ada, { asset: 'ETH', stake: 300, sl: -0.5, tp: 2 })
  await act(ada, {
    kind: 'place',
    price: 90,
    order: { asset: 'BTC', long: true, stake: 700, lever: 5 },
  })
  await run(MINUTE)
  const card = arena.card(ada)!,
    trades = [...account(ada).closed].reverse()
  expect(card).toMatchObject({ nick: 'Ada', platform: 'Kick', done: 45 })
  expect(card.closed).toHaveLength(40)
  expect(card.path).toHaveLength(45)
  expect(card.path.slice(-40)).toEqual([...card.closed].reverse().map(({ end, pnl }) => [end, pnl]))
  expect(card.path.slice(-trades.length)).toEqual(trades.map(({ end, pnl }) => [end, pnl]))
  expect(card.wins).toBe(card.path.filter(([, pnl]) => pnl > 0).length)
  expect(JSON.stringify(card)).not.toMatch(/"(sl|tp|trail|orders|seen)"/)
})

const card = (page: Page) => page.locator('dialog.player')
const shoot = async (page: Page, name: string) => {
  if (process.env.ZDJECIA) await page.screenshot({ path: `${process.env.ZDJECIA}/${name}.png` })
}
// Gracz z trzema otwartymi pozycjami i kilkoma zamkniętymi, raz na plusie, raz na minusie.
async function busy(page: Page, at: Stage, nick: string) {
  const id = at.player(nick, 'Kick')
  for (const [asset, to] of [
    ['BTC', 50_900],
    ['BTC', 49_600],
    ['AAPL', undefined],
    ['BTC', 50_700],
  ] as const) {
    expect(await at.open(id, { asset, stake: 900, lever: 10 })).toBeUndefined()
    if (to) at.price('BTC', to)
    expect(await at.act(id, { kind: 'close', id: at.account(id).open[0].id })).toBeUndefined()
    at.price('BTC', 50_000)
    await at.pass(page, MINUTE)
  }
  at.price('NVDA', quoteAt('NVDA', at.market.now).price)
  await at.pass(page, MINUTE)
  await at.open(id, { asset: 'NVDA', stake: 1200, lever: 10 })
  await at.open(id, { asset: 'AAPL', long: false, stake: 800, lever: 5 })
  await at.open(id, { asset: 'BTC', stake: 3000, lever: 20, sl: -0.5 })
  expect(at.account(id).open).toHaveLength(3)
  return id
}

test('podgląd z rankingu pokazuje pozycje, sytuację i wyniki, a kurs rusza nimi na żywo', async ({
  page,
  stand,
}) => {
  const at = await stand()
  const rival = await busy(page, at, 'Rywal')
  await at.pass(page, MINUTE)
  await start(page, at)
  await ranking(page).getByRole('button', { name: /Rywal/ }).click()
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Rywal')
  const open = card(page).getByRole('region', { name: /Otwarte pozycje/ }),
    now = card(page).getByRole('region', { name: 'Sytuacja na rachunku' })
  await expect(open.getByRole('listitem')).toHaveCount(at.account(rival).open.length)
  const bitcoin = open.getByRole('listitem').filter({ hasText: 'Bitcoin' })
  await expect(bitcoin).toContainText(/Long ×20, wkład 3\s000\s\$/)
  await expect(bitcoin).toContainText('Do margin call brakuje')
  await expect(now).toContainText('Wolne środki')
  await expect(now).toContainText('Najbliżej margin call: Bitcoin')
  await expect(card(page).getByRole('region', { name: 'Wyniki w tej rundzie' })).toContainText('Skuteczność')
  // Stop lossa nikt nie zobaczy.
  await expect(card(page)).not.toContainText(/stop loss:/i)
  await shoot(page, 'karta')
  await card(page)
    .locator('> div')
    .evaluate((node) => node.scrollTo(0, 1e5))
  await shoot(page, 'karta-dol')
  const before = await bitcoin.getByRole('button').textContent()
  at.trade(50_500)
  await expect(bitcoin.getByRole('button')).not.toHaveText(before!)
  await expect(bitcoin.getByRole('button')).toContainText('+')
  // Kliknięta pozycja otwiera swój wykres.
  await open.getByRole('button', { name: /Apple/ }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('#desk-asset')).toHaveText('Apple')
})

test('z czatu widać skrót pozycji, a stamtąd cały podgląd, także gdy ktoś jeszcze nie gra', async ({
  page,
  stand,
}) => {
  const at = await stand()
  const rival = await busy(page, at, 'Rywal'),
    idle = at.player('Widz')
  await at.pass(page, MINUTE)
  await start(page, at)
  at.write('Rywal', 'kto gra dzisiaj?', rival)
  at.write('Widz', 'ja tylko patrzę', idle)
  at.write('Obcy', 'a mnie tu nie ma', 9999)
  const chat = page.locator('#desk-chat')
  if (!(await chat.isVisible())) await page.getByRole('button', { name: /^Czat/ }).click()
  const nick = (name: string) => chat.locator('.chat-nick').filter({ hasText: name })
  await nick('Rywal').click()
  const pop = page.getByRole('dialog', { name: 'Wpis: Rywal' }),
    peek = pop.getByRole('region', { name: 'Pozycje i sytuacja' })
  await expect(peek.getByRole('listitem')).toHaveCount(3)
  await expect(peek).toContainText('Bitcoin Long ×20')
  await expect(peek).toContainText('Wolne środki')
  await shoot(page, 'czat')
  await pop.getByRole('button', { name: 'Podgląd gracza' }).click()
  await expect(
    card(page)
      .getByRole('region', { name: /Otwarte pozycje/ })
      .getByRole('listitem'),
  ).toHaveCount(3)
  await card(page).getByRole('button', { name: 'Zamknij', exact: true }).click()
  await expect(card(page)).toHaveCount(0)
  for (const [name, text] of [
    ['Widz', 'Teraz nic nie jest otwarte.'],
    ['Obcy', 'Ta osoba nie gra w tej rundzie, więc nie ma czego pokazać.'],
  ]) {
    if (!(await chat.isVisible())) await page.getByRole('button', { name: /^Czat/ }).click()
    await nick(name).click()
    await page.getByRole('button', { name: 'Podgląd gracza' }).click()
    await expect(card(page)).toContainText(text)
    await shoot(page, 'karta-' + name)
    await card(page).getByRole('button', { name: 'Zamknij', exact: true }).click()
  }
})

test('własny podgląd mówi, że tak widzą Cię inni', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await page
    .getByRole('button', { name: /^Kup ×/ })
    .first()
    .click()
  await ranking(page)
    .getByRole('button', { name: /\(Ty\)/ })
    .click()
  await expect(card(page)).toContainText('Tak widzą Cię inni.')
  await expect(
    card(page)
      .getByRole('region', { name: /Otwarte pozycje/ })
      .getByRole('listitem'),
  ).toHaveCount(1)
})
