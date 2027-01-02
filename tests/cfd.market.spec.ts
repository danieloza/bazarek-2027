import { expect, test } from '@playwright/test'
import { freeDays, isOpen, nextOpen, stretch } from '../src/cfd/hours'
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
import { assetOf, type Span } from '../src/cfd/market'
import { crowd, pulseOf } from '../src/cfd/rivals'
import { ema, rsi, sma, strategies, tryOut, type StrategyKind } from '../src/cfd/studies'
import { candlesAt, hoursOf } from './cfd.prices'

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

test('giełda opóźniona o kwadrans gra o kwadrans później, rano i po południu', () => {
  expect(open('2026-12-22T09:14:59+01:00')).toEqual(['XAU', 'EURPLN', 'BTC'])
  expect(open('2026-12-22T09:15:00+01:00')).toEqual(['W20', 'DAX', 'XAU', 'EURPLN', 'BTC'])
  expect(open('2026-12-22T17:14:59+01:00')).toContain('W20')
  expect(open('2026-12-22T17:44:59+01:00')).toContain('DAX')
  expect(open('2026-12-22T17:45:00+01:00')).not.toContain('DAX')
  // Ceny z Nowego Jorku przychodzą od razu.
  expect(open('2026-12-22T15:30:00+01:00')).toContain('SPX')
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

test('Londyn ma swoje dni wolne i krótszą sesję w Wigilię, a Amsterdam ten sam kalendarz co Paryż', () => {
  const year = (market: 'london' | 'amsterdam' | 'paris', y: number) =>
    days(freeDays(market, Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)))
  // Dni bez notowań FTSE 100 w źródle w 2026 roku i kalendarz giełdy w Londynie na 2027.
  expect(year('london', 2026)).toEqual([
    ...['01-01', '04-03', '04-06', '05-04', '05-25', '08-31', '12-25', '12-28'],
  ])
  expect(year('london', 2027)).toEqual([
    ...['01-01', '03-26', '03-29', '05-03', '05-31', '08-30', '12-27', '12-28'],
  ])
  // W 2028 Nowy Rok wypada w sobotę, a Boże Narodzenie w poniedziałek.
  expect(year('london', 2028)).toEqual([
    ...['01-03', '04-14', '04-17', '05-01', '05-29', '08-28', '12-25', '12-26'],
  ])
  for (const y of [2026, 2027]) expect(year('amsterdam', y)).toEqual(year('paris', y))
  const on = (time: string) => ['FTSE', 'AEX'].filter((id) => isOpen(assetOf(id), at(time)))
  expect(on('2027-01-05T09:14:59+01:00')).toEqual([])
  expect(on('2027-01-05T09:15:00+01:00')).toEqual(['FTSE', 'AEX'])
  expect(on('2027-07-06T17:44:59+02:00')).toEqual(['FTSE', 'AEX'])
  expect(on('2027-07-06T17:45:00+02:00')).toEqual([])
  expect(on('2027-12-24T13:44:59+01:00')).toEqual(['FTSE', 'AEX'])
  expect(on('2027-12-24T13:45:00+01:00')).toEqual(['AEX'])
})
test('indeksy z Paryża, Madrytu, Mediolanu i Hongkongu mają sesje i dni wolne swoich giełd', () => {
  const ids = ['FCHI', 'IBEX', 'FTSEMIB', 'HSI'],
    on = (time: string) => ids.filter((id) => isOpen(assetOf(id), at(time))),
    year = (id: string, y: number) =>
      days(freeDays(assetOf(id).market!, Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)))
  // Dni bez notowań w źródle w 2026 roku i kalendarze giełd na 2027.
  const south = ['01-01', '04-03', '04-06', '05-01', '12-25']
  expect(year('FCHI', 2026)).toEqual(south)
  expect(year('IBEX', 2026)).toEqual(south)
  expect(year('FTSEMIB', 2026)).toEqual([...south.slice(0, 4), '12-24', '12-25', '12-31'])
  for (const id of ids.slice(0, 3)) expect(year(id, 2027)).toEqual(['01-01', '03-26', '03-29'])
  expect(year('HSI', 2026)).toEqual([
    ...['01-01', '02-17', '02-18', '02-19', '04-03', '04-06', '04-07', '05-01', '05-25', '06-19'],
    ...['07-01', '10-01', '10-19', '12-25'],
  ])
  expect(year('HSI', 2027)).toEqual([
    ...['01-01', '02-08', '02-09', '03-26', '03-29', '04-05', '05-13', '06-09', '07-01', '09-16'],
    ...['10-01', '10-08', '12-27'],
  ])
  // Przypomina w styczniu, że trzeba dopisać święta z kalendarza HKEX na nowy rok.
  const own = year('HSI', new Date().getFullYear())
  expect(own.filter((day) => day < '03-01' && day !== '01-01').length).toBeGreaterThan(0)

  // Mediolan ma w źródle 20 minut opóźnienia, a reszta 15.
  expect(on('2027-01-05T09:14:59+01:00')).toEqual(['HSI'])
  expect(on('2027-01-05T09:15:00+01:00')).toEqual(['FCHI', 'IBEX'])
  expect(on('2027-01-05T09:20:00+01:00')).toEqual(['FCHI', 'IBEX', 'FTSEMIB'])
  expect(on('2027-01-05T17:45:00+01:00')).toEqual(['FTSEMIB'])
  expect(on('2027-01-05T17:50:00+01:00')).toEqual([])
  // Wigilia 2027: wszędzie krócej, a w Hongkongu tylko do południa.
  expect(on('2027-12-24T05:14:59+01:00')).toEqual(['HSI'])
  expect(on('2027-12-24T08:00:00+01:00')).toEqual([])
  expect(on('2027-12-24T14:14:59+01:00')).toEqual(['FCHI', 'IBEX', 'FTSEMIB'])
  expect(on('2027-12-24T14:20:00+01:00')).toEqual([])
  // Przerwa na obiad. Hongkong nie zmienia czasu, więc latem otwiera się w Polsce o godzinę później.
  const china = (day: string, zone: string) =>
    [
      '02:44',
      '02:45',
      '03:45',
      '05:14',
      '05:15',
      '06:14',
      '06:15',
      '07:15',
      '09:14',
      '09:15',
      '10:14',
      '10:15',
    ]
      .filter((time) => on(`${day}T${time}:00${zone}`).includes('HSI'))
      .join(' ')
  expect(china('2027-01-05', '+01:00')).toBe('02:45 03:45 05:14 06:15 07:15 09:14')
  expect(china('2027-07-06', '+02:00')).toBe('03:45 05:14 05:15 06:14 07:15 09:14 09:15 10:14')
  expect(new Date(nextOpen('hongkong', at('2027-01-05T05:30:00+01:00'))).toISOString()).toBe(
    '2027-01-05T05:15:00.000Z',
  )
  // Przed chińskim Nowym Rokiem handel kończy się w południe i wraca dopiero w środę.
  expect(new Date(nextOpen('hongkong', at('2027-02-05T05:20:00+01:00'))).toISOString()).toBe(
    '2027-02-10T01:45:00.000Z',
  )
})

test('następne otwarcie uwzględnia święta i zmianę czasu', () => {
  const next = (id: string, time: string) => new Date(nextOpen(assetOf(id).market!, at(time))).toISOString()
  expect(next('W20', '2026-12-25T00:21:00+01:00')).toBe('2026-12-28T08:15:00.000Z')
  expect(next('W20', '2026-12-30T18:00:00+01:00')).toBe('2027-01-04T08:15:00.000Z')
  expect(next('EURPLN', '2026-12-26T12:00:00+01:00')).toBe('2026-12-27T22:00:00.000Z')
  // W Stanach jest już czas letni, a w Polsce jeszcze zimowy: Nowy Jork otwiera się o 14:30.
  expect(next('SPX', '2027-03-15T10:00:00+01:00')).toBe('2027-03-15T13:30:00.000Z')
  expect(next('SPX', '2027-04-12T10:00:00+02:00')).toBe('2027-04-12T13:30:00.000Z')
  // Waluty nie mają nocnej przerwy, więc handel ciągnie się od niedzieli do piątku.
  const week = stretch('money', at('2026-12-16T12:00:00+01:00'))
  expect((week.to - week.from) / DAY).toBe(5)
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
})

test('wymyśleni gracze trzymają się godzin handlu', () => {
  const now = at('2026-12-25T00:21:00+01:00')
  const people = crowd(december, hoursOf(december.from, now))
  people.advance(now)
  const trades = people.traders().flatMap((t) => [...t.closed, ...t.open])
  expect(trades.length).toBeGreaterThan(3000)
  expect(trades.filter((p) => !isOpen(assetOf(p.asset), p.at))).toEqual([])
  const late = trades.filter((p) => 'end' in p && !isOpen(assetOf(p.asset), p.end as number))
  expect(late).toEqual([])
  const pulse = pulseOf(people.traders(), at('2026-12-23T12:00:00+01:00'))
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
      const candles = candlesAt(id, 300, t0)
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
