import { expect, test } from '@playwright/test'
import { summaryOf } from '../src/cfd/journal'
import { again, closePosition, fresh, openPosition, roundAt, START, type Account } from '../src/cfd/ledger'
import { holdOf, robotOf } from '../src/cfd/marks'
import { assetOf } from '../src/cfd/market'

// Rywale z rynku i dziennik liczą się bez przeglądarki.
test.beforeEach(({ isMobile }) => test.skip(isMobile))

const HOUR = 36e5
const t = (time: string) => Date.parse(time)
const december = roundAt(t('2026-12-15T12:00:00+01:00'))
const from = december.from
const candle = (at: number, o: number, c = o) => ({ t: at, o, h: Math.max(o, c), l: Math.min(o, c), c })

test('kto kupił i trzyma, wchodzi za wszystko pierwszą świecą rundy, bez dźwigni', () => {
  const list = [candle(from - HOUR, 90), candle(from + 9 * HOUR, 100), candle(from + 10 * HOUR, 120)]
  const account = holdOf(assetOf('W20'), list, december)!
  expect(account.cash).toBe(0)
  expect(account.open).toHaveLength(1)
  expect(account.open[0]).toMatchObject({ asset: 'W20', long: true, stake: START, lever: 1, at: from + 9 * HOUR })
  expect(account.open[0].entry).toBeCloseTo(100, 0)
  // Zanim rynek pierwszy raz otworzy się w tej rundzie, nie ma jeszcze czego liczyć.
  expect(holdOf(assetOf('W20'), [candle(from - HOUR, 90)], december)).toBeUndefined()
})

test('robot stoi po stronie średnich od początku rundy i odwraca pozycję po przecięciu', () => {
  const STEP = 4 * HOUR
  // Najpierw 60 świec w górę, od początku rundy 30 w dół, potem 30 w górę.
  const prices = [
    ...Array.from({ length: 60 }, (_, i) => 100 + i),
    ...Array.from({ length: 30 }, (_, i) => 160 - 2 * i),
    ...Array.from({ length: 30 }, (_, i) => 100 + 3 * i),
  ]
  const list = prices.map((p, i) => candle(from + (i - 60) * STEP, p, prices[i + 1] ?? p))
  const account = robotOf(list, december)!
  expect(account.closed.map((c) => c.long)).toEqual([false, true])
  expect(account.open).toHaveLength(1)
  expect(account.open[0]).toMatchObject({ long: true, lever: 1 })
  const first = account.closed[1]
  expect(first.at).toBe(from)
  // Decyzja zapada po zamknięciu świecy, a transakcja idzie po otwarciu następnej.
  expect(first.entry).toBeCloseTo(160, -1)
  expect(account.closed[0].at).toBe(first.end)
  expect(account.closed[0].pnl).toBeGreaterThan(0)
  // Ta sama historia daje zawsze ten sam wynik, a nowa świeca tylko ją przedłuża.
  const shorter = robotOf(list.slice(0, -10), december)!
  expect(shorter.closed).toEqual(account.closed.slice(-shorter.closed.length))
})

const trade = (account: Account, asset: string, from: number, to: number, at: number, stake = 1000) => {
  const opened = openPosition(account, { asset, long: true, stake, lever: 10 }, from, at)
  return closePosition(opened, opened.open[0].id, to, at + 2 * HOUR, 'hand')
}

test('dziennik liczy skuteczność, średnie, obsunięcie i koszty', () => {
  const at = from + 24 * HOUR
  let account = trade(fresh(december, from), 'BTC', 100, 105, at)
  account = trade(account, 'XAU', 100, 96, at + 3 * HOUR)
  account = trade(account, 'BTC', 100, 98, at + 6 * HOUR)
  account = trade(account, 'BTC', 100, 101, at + 9 * HOUR)
  const s = summaryOf(account, account.cash, at + 20 * HOUR)
  expect(s).toMatchObject({ count: 4, wins: 2 })
  expect(s.rate).toBe(50)
  const pnl = account.closed.map((c) => c.pnl)
  expect(s.win).toBeCloseTo((pnl[0] + pnl[3]) / 2, 6)
  expect(s.loss).toBeCloseTo((pnl[1] + pnl[2]) / 2, 6)
  expect(s.best!.pnl).toBe(Math.max(...pnl))
  expect(s.worst!.pnl).toBe(Math.min(...pnl))
  // Szczyt po pierwszym zysku, dołek po dwóch stratach.
  const peak = START + pnl[3],
    low = peak + pnl[2] + pnl[1]
  expect(s.drop).toBeCloseTo((1 - low / peak) * 100, 6)
  expect(s.spread).toBeCloseTo(3 * 10_000 * assetOf('BTC').spread + 10_000 * assetOf('XAU').spread, 6)
  expect(s.nights).toBe(0)
  expect(s.assets.map(({ asset, count, wins }) => [asset, count, wins])).toEqual([
    ['BTC', 3, 2],
    ['XAU', 1, 0],
  ])
  expect(s.curve.map(({ value }) => Math.round(value))).toEqual(
    [START, peak, peak + pnl[2], low, account.cash, account.cash].map(Math.round),
  )
  expect(s.held).toBe(2 * HOUR)
})

test('nowe podejście zaczyna krzywą od nowa, a obsunięcie liczy się osobno w każdym', () => {
  const at = from + HOUR
  const opened = openPosition(fresh(december, from), { asset: 'BTC', long: true, stake: START, lever: 100 }, 100, at)
  const lost = closePosition(opened, opened.open[0].id, 90, at + HOUR, 'burn')
  const second = trade(again(lost, at + 2 * HOUR), 'BTC', 100, 102, at + 3 * HOUR)
  const s = summaryOf(second, second.cash, at + 9 * HOUR)
  expect(s.curve.map(({ value }) => Math.round(value))).toEqual(
    [START, 0, START, second.cash, second.cash].map(Math.round),
  )
  expect(s.drop).toBe(100)
  expect(s.tries).toBe(2)
})

test('pusty rachunek nie udaje statystyk', () => {
  const s = summaryOf(fresh(december, from), START, from + HOUR)
  expect(s).toMatchObject({ count: 0, wins: 0, drop: 0, spread: 0, nights: 0, assets: [] })
  expect(s.rate).toBeUndefined()
  expect(s.best).toBeUndefined()
})
