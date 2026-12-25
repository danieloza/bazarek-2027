import { expect, test } from '@playwright/test'
import { freeDays, isOpen, lastClose, nextOpen, stretch } from '../src/cfd/hours'
import {
  advance,
  firstHit,
  firstTouch,
  fresh,
  isStop,
  levelFor,
  openPosition,
  placeOrder,
  profit,
  roundAt,
  shareAt,
  type Event,
} from '../src/cfd/ledger'
import { assetOf, invented, inventedCandles, travel, type Span } from '../src/cfd/market'
import { crowd } from '../src/cfd/rivals'
import { ema, rsi, sma, strategies, tryOut, type StrategyKind } from '../src/cfd/studies'

// Godziny handlu, luki, zlecenia oczekujące i wskaźniki. Bez przeglądarki, więc wystarczy jedno urządzenie.
test.beforeEach(({ isMobile, browserName }) => test.skip(isMobile || browserName === 'webkit'))

const at = (time: string) => Date.parse(time)
const MINUTE = 60_000,
  DAY = 864e5
const open = (time: string) =>
  ['W20', 'DAX', 'SPX', 'XAU', 'EURPLN', 'BTC'].filter((id) => isOpen(assetOf(id), at(time)))
const days = (list: number[]) => list.map((day) => new Date(day).toISOString().slice(5, 10))

test('w święta i w nocy gra tylko to, co naprawdę jest otwarte', () => {
  // Boże Narodzenie, 21 minut po północy.
  expect(open('2026-12-25T00:21:00+01:00')).toEqual(['BTC'])
  expect(open('2026-12-22T12:00:00+01:00')).toEqual(['W20', 'DAX', 'XAU', 'EURPLN', 'BTC'])
  expect(open('2026-12-22T16:00:00+01:00')).toEqual(['W20', 'DAX', 'SPX', 'XAU', 'EURPLN', 'BTC'])
  expect(open('2026-12-22T17:15:00+01:00')).toEqual(['DAX', 'SPX', 'XAU', 'EURPLN', 'BTC'])
  // Wigilia: Nowy Jork kończy o 19:00 polskiego czasu.
  expect(open('2026-12-24T18:59:00+01:00')).toEqual(['SPX', 'XAU', 'EURPLN', 'BTC'])
  expect(open('2026-12-24T19:01:00+01:00')).toEqual(['XAU', 'EURPLN', 'BTC'])
  // Weekend
  expect(open('2026-12-19T12:00:00+01:00')).toEqual(['BTC'])
  // Codzienna godzina przerwy na surowcach.
  expect(open('2026-12-22T23:30:00+01:00')).toEqual(['EURPLN', 'BTC'])
})

test('dni bez sesji zgadzają się z kalendarzami giełd', () => {
  const year = (market: 'gpw' | 'xetra' | 'usa', y: number) =>
    days(freeDays(market, Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)))
  expect(year('gpw', 2026)).toEqual([
    ...['01-01', '01-06', '04-03', '04-06', '05-01', '06-04', '11-11', '12-24', '12-25', '12-31'],
  ])
  expect(year('xetra', 2026)).toEqual(['01-01', '04-03', '04-06', '05-01', '12-24', '12-25', '12-31'])
  expect(year('xetra', 2027)).toEqual(['01-01', '03-26', '03-29', '12-24', '12-31'])
  expect(year('usa', 2027)).toEqual([
    ...['01-01', '01-18', '02-15', '03-26', '05-31', '06-18', '07-05', '09-06', '11-25', '12-24'],
  ])
})

test('następne otwarcie uwzględnia święta i zmianę czasu', () => {
  const next = (id: string, time: string) => new Date(nextOpen(assetOf(id).market!, at(time))).toISOString()
  expect(next('W20', '2026-12-25T00:21:00+01:00')).toBe('2026-12-28T08:00:00.000Z')
  expect(next('W20', '2026-12-30T18:00:00+01:00')).toBe('2027-01-04T08:00:00.000Z')
  expect(next('EURPLN', '2026-12-26T12:00:00+01:00')).toBe('2026-12-27T22:00:00.000Z')
  // W Stanach jest już czas letni, a w Polsce jeszcze zimowy: Nowy Jork otwiera się o 14:30.
  expect(next('SPX', '2027-03-15T10:00:00+01:00')).toBe('2027-03-15T13:30:00.000Z')
  expect(next('SPX', '2027-04-12T10:00:00+02:00')).toBe('2027-04-12T13:30:00.000Z')
  // Waluty nie mają nocnej przerwy, więc handel ciągnie się od niedzieli do piątku.
  const week = stretch('money', at('2026-12-16T12:00:00+01:00'))
  expect((week.to - week.from) / DAY).toBe(5)
})

test('poza sesją kurs stoi, a po nocy otwiera się z luką', () => {
  const w20 = assetOf('W20'),
    close = at('2026-12-21T17:00:00+01:00'),
    opening = at('2026-12-22T09:00:00+01:00')
  const last = invented(w20, close)
  for (const hours of [0.1, 3, 9, 15.9]) expect(invented(w20, close + hours * 36e5)).toBe(last)
  expect(invented(w20, opening)).not.toBe(last)
  expect(lastClose('gpw', opening + 1)).toBe(close)
  // W czasie sesji cena rusza się co sekundę.
  const prices = Array.from({ length: 30 }, (_, i) => invented(w20, opening + i * 1000))
  expect(new Set(prices).size).toBe(30)
  // Typowa zmiana dzienna zostaje taka, jak zapisana przy instrumencie.
  const moves: number[] = []
  for (let day = at('2024-01-01T17:00:00+01:00'); day < close; day += DAY)
    if (isOpen(w20, day - MINUTE))
      moves.push(Math.log(invented(w20, day) / invented(w20, lastClose('gpw', day - MINUTE))))
  const typical = Math.sqrt(moves.reduce((sum, n) => sum + n * n, 0) / moves.length)
  expect(typical / w20.swing).toBeGreaterThan(0.7)
  expect(typical / w20.swing).toBeLessThan(1.4)
})

test('świece są tylko w godzinach handlu', () => {
  const now = at('2026-12-25T00:21:00+01:00')
  const list = inventedCandles(assetOf('W20'), 5 * MINUTE, 200, now)
  expect(list).toHaveLength(200)
  // Ostatnia sesja przed świętami była 23 grudnia, a świeca z 16:55 jest ostatnia.
  expect(new Date(list[199].t).toISOString()).toBe('2026-12-23T15:55:00.000Z')
  expect(list.every((c) => isOpen(assetOf('W20'), c.t))).toBe(true)
  expect(list.every((c) => c.h >= Math.max(c.o, c.c) && c.l <= Math.min(c.o, c.c))).toBe(true)
  // Dzień to jedna sesja, bez weekendów i świąt.
  const daily = inventedCandles(assetOf('SPX'), DAY, 6, at('2026-12-28T12:00:00+01:00'))
  expect(days(daily.map((c) => c.t))).toEqual(['12-17', '12-18', '12-21', '12-22', '12-23', '12-24'])
  // Czterogodzinna świeca surowców obejmuje godzinę przerwy i nie dzieli się na dwie.
  const four = inventedCandles(assetOf('XAU'), 4 * 36e5, 60, at('2026-12-17T12:00:00+01:00'))
  expect(new Set(four.map((c) => c.t)).size).toBe(60)
})

const december = roundAt(at('2026-12-10T12:00:00Z'))
const t0 = at('2026-12-22T12:00:00+01:00')
const order = { asset: 'W20', long: true, stake: 1000, lever: 10 }

test('po luce stop loss wykonuje się po cenie otwarcia, a nie po swojej', () => {
  const [position] = openPosition(fresh(december, t0), { ...order, sl: -0.3, tp: 0.3 }, 3000, t0).open
  const jump = (open: number): Span[] => [{ t: t0 + 5000, high: open, low: open, open }]
  const stop = levelFor(position, -0.3)
  expect(firstHit(position, jump(stop - 60))).toMatchObject({ why: 'sl', mid: stop - 60 })
  expect(profit(position, stop - 60)).toBeLessThan(-300)
  // Luka działa też na korzyść gracza.
  const goal = levelFor(position, 0.3)
  expect(firstHit(position, jump(goal + 60))).toMatchObject({ why: 'tp', mid: goal + 60 })
  // Gdy cena przeskoczy oba poziomy, przepada cały wkład, ale nic więcej.
  const crash = firstHit(position, jump(2000))!
  expect(crash.why).toBe('burn')
  expect(profit(position, crash.mid)).toBe(-1000)
  // Bez luki liczy się sam poziom, także gdy leży po stronie zysku.
  const safe = { ...position, sl: 0.1 }
  expect(firstHit(safe, [{ t: t0 + 1, high: 3100, low: 2900 }])).toMatchObject({
    why: 'sl',
    mid: levelFor(position, 0.1),
  })
  expect(shareAt(position, levelFor(position, 0.1))).toBeCloseTo(0.1, 6)
})

test('zlecenie czeka na swoją cenę i samo zakłada stop loss', () => {
  const start = fresh(december, t0)
  const limit = placeOrder(start, { ...order, sl: -0.5 }, 2950, 3000, t0)
  expect(limit.cash).toBe(start.cash)
  expect(isStop(limit.orders[0])).toBe(false)
  expect(isStop(placeOrder(start, order, 3050, 3000, t0).orders[0])).toBe(true)
  expect(isStop(placeOrder(start, { ...order, long: false }, 2950, 3000, t0).orders[0])).toBe(true)

  const events: Event[] = []
  const span = (s: number, high: number, low: number, open?: number): Span => ({
    ...{ t: t0 + s * 1000, high, low },
    ...(open && { open }),
  })
  const run = (path: Span[]) => advance(limit, new Map([['W20', path]]), (e) => events.push(e))
  expect(run([span(1, 3010, 2960)]).orders).toHaveLength(1)
  const filled = run([span(1, 3010, 2940), span(2, 2945, 2940)])
  expect(filled.orders).toHaveLength(0)
  expect(filled.open[0]).toMatchObject({ entry: expect.closeTo(2950, 6), sl: -0.5, at: t0 + 1001 })
  expect(filled.cash).toBe(start.cash - 1000)
  // Limit po luce wchodzi po lepszej cenie niż zamówiona.
  expect(run([span(1, 2900, 2900, 2900)]).open[0].entry).toBeLessThan(2902)
  // Wejście i stop loss w jednej długiej nieobecności.
  events.length = 0
  const both = run([span(1, 3010, 2940), span(2, 2945, 2700)])
  expect(events.map((e) => e.kind)).toEqual(['fill', 'close'])
  expect(both.closed[0]).toMatchObject({ why: 'sl', pnl: expect.closeTo(-500, 0) })
})

test('zlecenie bez pokrycia przepada, a wcześniejsze zamknięcie zwalnia na nie środki', () => {
  const poor = openPosition(fresh(december, t0), { ...order, stake: 9500, tp: 0.1 }, 3000, t0)
  const waiting = {
    ...placeOrder({ ...poor, cash: 5000 }, { ...order, asset: 'CDR' }, 250, 260, t0),
    cash: 500,
  }
  const path = (s: number, high: number, low: number): Span[] => [{ t: t0 + s * 1000, high, low }]
  const kinds = (w20: Span[], cdr: Span[]) => {
    const seen: string[] = []
    advance(
      waiting,
      new Map([
        ...([
          ['W20', w20],
          ['CDR', cdr],
        ] as const),
      ]),
      (e) => seen.push(e.kind),
    )
    return seen
  }
  expect(kinds([], path(2, 260, 240))).toEqual(['reject'])
  expect(kinds(path(1, 3100, 3000), path(2, 260, 240))).toEqual(['close', 'fill'])
  expect(kinds(path(3, 3100, 3000), path(2, 260, 240))).toEqual(['reject', 'close'])
})

test('alarm odzywa się, gdy kurs dojdzie do ceny z właściwej strony', () => {
  const alert = { id: 'a', asset: 'W20', price: 3050, above: true, at: t0, seen: t0 }
  expect(firstTouch(alert, [{ t: t0 + 1, high: 3049, low: 2900 }])).toBeNull()
  expect(firstTouch(alert, [{ t: t0 + 1, high: 3051, low: 2900 }])).toEqual({ t: t0 + 1, mid: 3050 })
  // Droga kursu omija noc i zaczyna nowy dzień od luki.
  const path = [...travel(assetOf('W20'), at('2026-12-21T16:59:00+01:00'), at('2026-12-22T09:01:00+01:00'))]
  const gaps = path.filter((span) => span.open !== undefined)
  expect(gaps.map((span) => new Date(span.t).toISOString())).toEqual(['2026-12-22T08:00:00.000Z'])
  expect(
    path.every((span) => isOpen(assetOf('W20'), span.t) || span.t === at('2026-12-21T17:00:00+01:00')),
  ).toBe(true)
})

test('wymyśleni gracze trzymają się godzin handlu', () => {
  const people = crowd(december, new Map())
  people.advance(at('2026-12-25T00:21:00+01:00'))
  const trades = people.traders().flatMap((t) => [...t.closed, ...t.open])
  expect(trades.length).toBeGreaterThan(3000)
  expect(trades.filter((p) => !isOpen(assetOf(p.asset), p.at))).toEqual([])
  const late = trades.filter((p) => 'end' in p && !isOpen(assetOf(p.asset), p.end as number))
  expect(late).toEqual([])
  const pulse = people.pulse(at('2026-12-23T12:00:00+01:00'))
  expect([...pulse.values()].some((p) => p.long && p.short)).toBe(true)
})

test('wskaźniki i strategie liczą się z samych świec', () => {
  expect(sma([1, 2, 3, 4, 5], 3)).toEqual([undefined, undefined, 2, 3, 4])
  expect(ema([1, 2, 3, 4, 5], 3)).toEqual([undefined, undefined, 2, 3, 4])
  // Przykład RSI(14) z opisu StockCharts.
  const prices = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
    46.0, 46.03, 46.41, 46.22, 45.64,
  ]
  const list = prices.map((c, i) => ({ t: i * MINUTE, o: c, h: c, l: c, c }))
  const values = rsi(list, 14)
  expect(values[13]).toBeUndefined()
  expect(values[14]).toBeCloseTo(70.46, 1)
  expect(values[19]).toBeCloseTo(57.92, 0)

  for (const kind of Object.keys(strategies) as StrategyKind[]) {
    let all = 0
    for (const id of ['XAU', 'NVDA', 'EURPLN']) {
      const candles = inventedCandles(assetOf(id), 5 * MINUTE, 720, t0)
      const { signals, deals, wins, result, hold } = tryOut(kind, candles, 0.0005)
      all += signals.length
      // Kupno i sprzedaż idą na zmianę, od kupna.
      signals.forEach((signal, i) => expect(signal.buy, kind).toBe(i % 2 === 0))
      expect(deals).toBe(Math.ceil(signals.length / 2))
      expect(wins).toBeLessThanOrEqual(deals)
      expect(Number.isFinite(result) && Number.isFinite(hold)).toBe(true)
      // Świeca, która jeszcze trwa, nie zmienia wcześniejszych sygnałów.
      const shorter = tryOut(kind, candles.slice(0, 600), 0.0005).signals
      expect(signals.slice(0, shorter.length)).toEqual(shorter)
    }
    // Na jednym instrumencie odbicie RSI bywa rzadkie, więc liczymy sygnały z trzech.
    expect(all, kind).toBeGreaterThan(5)
  }
})
