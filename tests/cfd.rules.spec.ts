import { expect, test } from '@playwright/test'
import {
  closePosition,
  firstHit,
  fresh,
  levelFor,
  openPosition,
  profit,
  roundAt,
  START,
  stakeDown,
  stakeUp,
} from '../src/cfd/ledger'
import { crowd, CROWD, rank, rowOf } from '../src/cfd/rivals'
import { hoursOf } from './cfd.prices'

// Zasady gry bez przeglądarki. Nie zależą od urządzenia, więc wystarczy jedno.
test.beforeEach(({ isMobile }) => test.skip(isMobile))

const at = (time: string) => roundAt(Date.parse(time))
const december = at('2026-12-10T12:00:00Z')
const now = december.from + 1000

test('runda trwa miesiąc według czasu w Polsce', () => {
  expect(at('2026-12-31T22:59:59Z').id).toBe('2026-12')
  expect(at('2026-12-31T23:00:00Z').id).toBe('2027-01')
  // W marcu zmienia się czas, więc początek i koniec wypadają o innej godzinie uniwersalnej.
  const march = at('2027-03-15T12:00:00Z')
  expect(new Date(march.from).toISOString()).toBe('2027-02-28T23:00:00.000Z')
  expect(new Date(march.to).toISOString()).toBe('2027-03-31T22:00:00.000Z')
})

test('strata nigdy nie przekracza wkładu', () => {
  const account = openPosition(
    fresh(december, now),
    { asset: 'XAU', long: true, stake: 1000, lever: 100 },
    4000,
    now,
  )
  const [position] = account.open
  expect(account.cash).toBe(START - 1000)
  // Samo wejście kosztuje spread: 0,05% od 100 000 $.
  expect(profit(position, 4000)).toBeCloseTo(-50, 0)
  expect(profit(position, 1)).toBe(-1000)
  const burn = levelFor(position, -1)
  expect(profit(position, burn)).toBeCloseTo(-1000, 1)
  expect(burn / 4000).toBeCloseTo(0.9905, 4)
  const after = closePosition(account, position.id, burn, now + 1, 'burn')
  expect(after.cash).toBe(START - 1000)
  expect(after.out).toBeUndefined()
  // Drugie zamknięcie tej samej pozycji niczego nie zmienia.
  expect(closePosition(after, position.id, burn, now + 2, 'hand')).toBe(after)
})

test('kto straci wszystko, odpada i nie otworzy nowej pozycji', () => {
  const order = { asset: 'BTC', long: false, stake: START, lever: 50 }
  const account = openPosition(fresh(december, now), order, 50_000, now)
  const after = closePosition(account, account.open[0].id, 51_500, now + 5, 'burn')
  expect(after).toMatchObject({ cash: 0, open: [], out: now + 5 })
  expect(openPosition(after, order, 50_000, now + 6)).toBe(after)
})

test('stop loss działa przed margin call, a przy remisie liczy się strata', () => {
  for (const long of [true, false]) {
    const order = { asset: 'BTC', long, stake: 500, lever: 20, sl: -0.5, tp: 1 }
    const [position] = openPosition(fresh(december, now), order, 50_000, now).open
    const span = (high: number, low: number) => [{ t: now + 1, high, low }]
    expect(firstHit(position, span(50_100, 49_900))).toBeNull()
    expect(firstHit(position, span(60_000, 40_000))?.why).toBe('sl')
    expect(firstHit(position, long ? span(53_000, 50_000) : span(50_000, 47_000))?.why).toBe('tp')
    expect(firstHit({ ...position, sl: undefined }, span(60_000, 40_000))?.why).toBe('burn')
    // Cena sprzed otwarcia nie liczy się do tej pozycji.
    expect(firstHit(position, [{ t: now - 1, high: 60_000, low: 40_000 }])).toBeNull()
  }
})

test('ruchy wymyślonych graczy są powtarzalne i trzymają się tych samych zasad', () => {
  const round = at('2026-11-15T12:00:00Z')
  const hours = hoursOf(round.from, round.to)
  const whole = crowd(round, hours)
  whole.advance(round.to)
  // Ta sama historia wychodzi, gdy strona dolicza ją po trochu, a kursy godzin przychodzą spóźnione.
  const known: typeof hours = new Map()
  const learn = (until: number) => {
    for (const [id, { opens, times }] of hours) {
      const list = [...opens].filter(([t]) => t <= until),
        last = Math.max(...list.map(([t]) => t))
      known.set(id, { opens: new Map(list), last, ...(times && { times: list.map(([t]) => t) }) })
    }
  }
  learn(round.from)
  const parts = crowd(round, known)
  for (let t = round.from, i = 0; t < round.to; t += 7.3 * 36e5, i++) {
    learn(t - (i % 4) * 0.7 * 36e5)
    parts.advance(t)
  }
  learn(round.to)
  parts.advance(round.to)
  expect(parts.traders()).toEqual(whole.traders())

  for (const { cash, open, closed, nick } of whole.traders()) {
    expect(cash, nick).toBeGreaterThanOrEqual(0)
    expect(open, nick).toHaveLength(0)
    expect(
      closed.reduce((sum, p) => sum + p.pnl, START),
      nick,
    ).toBeCloseTo(cash, 0)
  }
  const rows = rank(whole.traders().map((trader) => rowOf(trader, () => undefined)))
  const out = rows.filter((row) => row.out)
  expect(rows).toHaveLength(CROWD)
  expect(out.length).toBeGreaterThan(10)
  expect(out.length).toBeLessThan(90)
  expect(rows.slice(-out.length)).toEqual(out)
})

test('plus i minus chodzą po okrągłych kwotach', () => {
  const up = [10, 90, 100, 150, 950, 1000, 4800, 5000].map((n) => stakeUp(n, 10_000))
  expect(up).toEqual([20, 100, 200, 200, 1000, 1500, 5000, 6000])
  const down = [10_000, 5000, 4500, 1000, 100, 15, 10].map((n) => stakeDown(n))
  expect(down).toEqual([9000, 4500, 4000, 900, 90, 10, 10])
  // Wkład nie przekroczy wolnych środków.
  expect(stakeUp(1000, 1234.56)).toBe(1234.56)
  expect(stakeDown(1234.56)).toBe(1000)
})
