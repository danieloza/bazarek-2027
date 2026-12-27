import { expect, test } from '@playwright/test'
import {
  advance,
  closePosition,
  freeOf,
  fresh,
  levelFor,
  openPosition,
  placeOrder,
  roundAt,
  running,
  sinkLevel,
  START,
  worth,
  type Account,
  type Event,
} from '../src/cfd/ledger'
import { assetOf, type Asset, type Span } from '../src/cfd/market'
import { summaryOf } from '../src/cfd/summary'

// Piramidowanie: zysk z otwartych pozycji można włożyć w następną. W zamian cały rachunek ma wspólny margin call.
test.beforeEach(({ isMobile }) => test.skip(isMobile))

const now = Date.parse('2026-12-15T12:00:00+01:00')
const december = roundAt(now)
const at =
  (prices: Record<string, number>) =>
  ({ id }: Asset) =>
    prices[id]
const btc = (stake: number, more = {}) => ({ asset: 'BTC', long: true, stake, lever: 20, ...more })
// Cały rachunek w Bitcoinie po 50 000, a kurs rośnie do 52 500, czyli o 5%.
const first = openPosition(fresh(december, now), btc(START), 50_000, now)
const up = at({ BTC: 52_500 })
const pyramid = (stake = freeOf(first, up), more = {}) =>
  openPosition(first, btc(stake, more), 52_500, now + 60_000, now + 60_000, up)
const run = (account: Account, path: Span[], prices = up) => {
  const events: Event[] = []
  const after = advance(account, new Map([['BTC', path]]), (event) => events.push(event), prices)
  return { after, events }
}

test('zysk na otwartych pozycjach powiększa wolne środki, a strata ich nie zmniejsza', () => {
  expect(first.cash).toBe(0)
  expect(freeOf(first, at({ BTC: 50_000 }))).toBe(0)
  expect(freeOf(first, up)).toBe(running(first, up))
  expect(freeOf(first, up)).toBeGreaterThan(9_000)
  const half = openPosition(fresh(december, now), btc(4000), 50_000, now)
  expect(freeOf(half, at({ BTC: 49_000 }))).toBe(6000)
  // Strata jednej pozycji zjada zysk drugiej, więc para w dwie strony nic nie daje.
  const pair = openPosition(half, btc(4000, { long: false }), 50_000, now)
  expect(freeOf(pair, up)).toBe(2000)
  // Bez kursu nie wiadomo, czy jest zysk.
  expect(freeOf(first, () => undefined)).toBe(0)
})

test('za zysk na papierze otwiera się następna pozycja, a majątek zmienia tylko spread', () => {
  const both = pyramid()
  expect(both.open).toHaveLength(2)
  expect(both.cash).toBeLessThan(-9_000)
  expect(freeOf(both, up)).toBe(0)
  expect(worth(both, up)).toBeLessThan(worth(first, up))
  expect(worth(both, up)).toBeGreaterThan(worth(first, up) * 0.98)
  // Więcej niż wolne środki się nie da, a bez znajomości kursów liczą się tylko pieniądze poza pozycjami.
  expect(pyramid(freeOf(first, up) + 1)).toBe(first)
  expect(openPosition(first, btc(100), 52_500, now)).toBe(first)
  // Zamknięcie z zyskiem oddaje pożyczony zysk.
  const done = both.open.reduce(
    (account, { id }) => closePosition(account, id, 55_000, now + 9e5, 'hand'),
    both,
  )
  expect(done.cash).toBeCloseTo(worth(both, at({ BTC: 55_000 })), 1)
  expect(done.cash).toBeGreaterThan(START * 3.9)
})

test('gdy zysk znika, margin call zamyka cały rachunek', () => {
  const both = pyramid(),
    level = sinkLevel(both, assetOf('BTC'), up, true)!
  // Druga pozycja straciłaby cały wkład dopiero niżej, a pierwsza dużo niżej.
  expect(level).toBeGreaterThan(levelFor(both.open[0], -1))
  expect(level).toBeGreaterThan(levelFor(both.open[1], -1))
  expect(worth(both, at({ BTC: level }))).toBeCloseTo(0, 0)
  const calm = run(both, [{ t: now + 120_000, high: 52_600, low: level + 5 }])
  expect(calm.after.open).toHaveLength(2)
  const { after, events } = run(both, [{ t: now + 120_000, high: 52_600, low: level - 5 }])
  expect(after).toMatchObject({ open: [], cash: 0, out: now + 120_000 })
  expect(events.map((event) => event.kind === 'close' && event.trade.why)).toEqual(['sunk', 'sunk'])
  // Ruchy sumują się dokładnie do wyzerowania.
  expect(after.closed.reduce((sum, { pnl }) => sum + pnl, 0)).toBeCloseTo(-START, 2)
  // Głęboki spadek w jednym odcinku przechodzi najpierw przez wspólny margin call, a dopiero potem przez własny.
  const deep = run(both, [{ t: now + 120_000, high: 52_600, low: levelFor(both.open[0], -1) - 300 }])
  expect(deep.events.map((event) => event.kind === 'close' && event.trade.why)).toEqual(['sunk', 'sunk'])
  expect(deep.after.cash).toBe(0)
  // Bez piramidy ten sam kurs nie zabrałby nic poza częścią zysku.
  expect(run(first, [{ t: now + 120_000, high: 52_600, low: level - 5 }]).after.open).toHaveLength(1)
})

test('stop loss ratuje rachunek, zanim dojdzie do wspólnego margin call', () => {
  const both = pyramid(undefined, { sl: -0.3 })
  const { after, events } = run(both, [{ t: now + 120_000, high: 52_500, low: 51_600 }])
  expect(events.map((event) => event.kind === 'close' && event.trade.why)).toEqual(['sl'])
  expect(after.open).toHaveLength(1)
  expect(after.out).toBeUndefined()
  expect(worth(after, at({ BTC: 51_600 }))).toBeGreaterThan(10_000)
})

test('wspólny margin call widzi wszystkie instrumenty i nie robi długu', () => {
  const prices = at({ BTC: 52_500, ETH: 3000 })
  const both = openPosition(
    first,
    { asset: 'ETH', long: true, stake: freeOf(first, prices), lever: 20 },
    3000,
    now + 60_000,
    now + 60_000,
    prices,
  )
  // Sam spadek Bitcoina wystarcza, choć na Ethereum nic się nie dzieje.
  const slow = run(both, [{ t: now + 120_000, high: 52_500, low: 50_000 }], prices)
  expect(slow.after.open).toHaveLength(2)
  const fall = run(both, [{ t: now + 120_000, high: 52_500, low: 47_545 }], prices)
  expect(fall.after).toMatchObject({ cash: 0, open: [] })
  // Spadają oba naraz: do zera wystarcza mniejszy ruch, a każdy kurs liczy się ze swojej chwili.
  const paths = new Map<string, Span[]>([
    ['BTC', [{ t: now + 120_000, high: 52_500, low: 49_000, close: 49_000 }]],
    ['ETH', [{ t: now + 180_000, high: 3000, low: 2900 }]],
  ])
  const joint = advance(both, paths, () => {}, prices)
  expect(joint).toMatchObject({ cash: 0, out: now + 180_000 })
  // Cena przeskoczyła poziom po przerwie. Straty ponad rachunek nie ma.
  const gap = run(both, [{ t: now + 120_000, high: 41_000, low: 40_000, open: 40_500 }], prices).after
  expect(gap).toMatchObject({ cash: 0, open: [] })
  expect(gap.closed.reduce((sum, { pnl }) => sum + pnl, 0)).toBeCloseTo(-START, 2)
})

test('zlecenie dokłada pozycję z zysku dopiero wtedy, gdy ten zysk jest', () => {
  // Kup stop przy 52 000: w chwili złożenia nie ma na nie środków, więc trzeba je złożyć już na plusie.
  expect(placeOrder(first, btc(5000), 52_000, 50_100, now, now, at({ BTC: 50_100 }))).toBe(first)
  const waiting = placeOrder(first, btc(5000), 53_000, 52_500, now + 60_000, now + 60_000, up)
  expect(waiting.orders).toHaveLength(1)
  const { after } = run(waiting, [{ t: now + 120_000, high: 53_100, low: 52_500 }])
  expect(after.open).toHaveLength(2)
  expect(after.cash).toBe(-5000)
  // Zysk uciekł, zanim cena doszła do zlecenia w dół.
  const lower = placeOrder(first, btc(9000), 50_500, 52_500, now + 60_000, now + 60_000, up)
  const lost = run(lower, [{ t: now + 120_000, high: 52_500, low: 50_400 }])
  expect(lost.events).toMatchObject([{ kind: 'reject' }])
  expect(lost.after).toMatchObject({ cash: 0, orders: [] })
})

test('wykres rachunku w dzienniku zgadza się po piramidzie', () => {
  const both = pyramid()
  const later = closePosition(both, both.open[0].id, 50_500, now + 3e5, 'hand')
  const done = closePosition(later, later.open[0].id, 53_000, now + 6e5, 'hand')
  const { curve } = summaryOf(done, done.cash, now + 7e5)
  expect(curve[curve.length - 2].value).toBeCloseTo(done.cash, 2)
})
