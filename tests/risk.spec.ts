import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { assets, type Candle } from '../src/cfd/market'
import { deviation, dropOf, LEAST_BARS, riskOf, type Held } from '../src/cfd/risk'
import { kinds, sectorName, sectorOf } from '../src/cfd/sectors'

// Ryzyko portfela na zmyślonych świecach, których wynik da się policzyć na kartce.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const DAY = 864e5
const now = Date.parse('2026-12-22T15:00:00Z'),
  today = Date.parse('2026-12-22')
const bar = (t: number, c: number): Candle => ({ t, o: c, h: c, l: c, c })
// Ceny dzień po dniu, ostatnia z wczoraj. skip pomija dni, na przykład weekendy.
function bars(prices: number[], skip = (_: number) => false) {
  const list: Candle[] = []
  for (let t = today - DAY, i = prices.length; i > 0; t -= DAY)
    if (!skip(t)) list.unshift(bar(t, prices[--i]))
  return list
}
const weekend = (t: number) => [0, 6].includes(new Date(t).getUTCDay())
// Cena, która na zmianę rośnie i spada o tyle samo.
const wave = (count: number, up: number, down: number) => {
  const list = [100]
  while (list.length < count) list.push(list[list.length - 1] * (1 + (list.length % 2 ? up : down)))
  return list
}
const held = (id: string, value: number, sector = 'Krypto'): Held => ({ id, value, sector })
const risk = (equity: number, list: Held[], history: Record<string, Candle[] | undefined>) =>
  riskOf(equity, list, new Map(Object.entries(history)), now)

test('koncentracja: cztery równe pozycje to cztery, a jedna wielka to prawie jedna', () => {
  const even = risk(
    1000,
    ['A', 'B', 'C', 'D'].map((id) => held(id, 500)),
    {},
  )
  expect(even.effective).toBeCloseTo(4, 10)
  expect([even.top, even.top3]).toEqual([0.25, 0.75])
  const heavy = risk(1000, [held('A', 970), held('B', 10), held('C', 10), held('D', 10)], {})
  expect(heavy.effective).toBeCloseTo(1 / (0.97 ** 2 + 3 * 0.01 ** 2), 10)
  expect(heavy.rows[0]).toMatchObject({ id: 'A', share: 0.97 })
})
test('kupno i sprzedaż: w grze liczy się suma, a kierunek osobno', () => {
  const { gross, net, leverage } = risk(1000, [held('A', 3000), held('B', -1000)], {})
  expect([gross, net, leverage]).toEqual([4000, 2000, 4])
  // Ten sam instrument w obie strony znosi się wzajemnie.
  const hedged = risk(1000, [held('A', 3000), held('A', -1000), held('B', 500), held('B', -500)], {})
  expect(hedged.rows.map(({ id, value }) => [id, value])).toEqual([['A', 2000]])
  expect(hedged.gross).toBe(2000)
})
test('branże sumują się do całości', () => {
  const { sectors } = risk(1000, [held('A', 600, '1'), held('B', -300, '3'), held('C', 100, '1')], {})
  expect(sectors).toEqual([
    { key: '1', value: 700, share: 0.7 },
    { key: '3', value: 300, share: 0.3 },
  ])
})

test('zmienność: odchylenie z próby razy pierwiastek z liczby zmian w roku', () => {
  expect(deviation([1, 2, 3, 4])).toBeCloseTo(Math.sqrt(5 / 3), 12)
  const prices = wave(101, 0.02, -0.01),
    changes = prices.slice(1).map((p, i) => p / prices[i] - 1)
  const { measured, rows } = risk(1000, [held('A', 1000)], { A: bars(prices) })
  // Codziennie, bo to krypto: 365,25 zmian w roku.
  expect(measured!.vol).toBeCloseTo(deviation(changes) * Math.sqrt(365.25), 10)
  expect(rows[0].vol).toBeCloseTo(measured!.vol, 10)
  expect(measured!.daily).toBeCloseTo(deviation(changes), 12)
  expect(measured!.count).toBe(100)
  // Trzykrotna dźwignia to trzykrotne wahania rachunku, a instrument waha się tak samo.
  const levered = risk(1000, [held('A', 3000)], { A: bars(prices) })
  expect(levered.measured!.vol).toBeCloseTo(3 * measured!.vol, 10)
  expect(levered.rows[0].vol).toBeCloseTo(measured!.vol, 10)
})
test('na giełdzie bez weekendów rok ma około 261 dni, a nie 365', () => {
  const prices = wave(261, 0.02, -0.01),
    changes = prices.slice(1).map((p, i) => p / prices[i] - 1)
  const { measured } = risk(1000, [held('A', 1000)], { A: bars(prices, weekend) })
  expect((measured!.vol / deviation(changes)) ** 2).toBeCloseTo(261, 0)
})

test('obsunięcie: od szczytu do dna, z datami', () => {
  const path = [1, 1.2, 0.9, 1.1, 0.6, 1.3].map((v, t) => ({ t, v }))
  expect(dropOf(path)).toEqual({ v: 0.6 / 1.2 - 1, from: 1, to: 4, wiped: false })
  expect(dropOf([1, 1.1, 1.2].map((v, t) => ({ t, v })))).toMatchObject({ v: 0, wiped: false })
  // Spadek od pierwszego dnia też się liczy.
  expect(dropOf([1, 0.8].map((v, t) => ({ t, v }))).v).toBeCloseTo(-0.2, 12)
})
test('gra na spadek: wzrost ceny jest stratą', () => {
  const flat = Array(70).fill(100),
    { measured } = risk(1000, [held('A', -1000)], { A: bars([...flat, 110]) })
  expect(measured!.drop.v).toBeCloseTo(-0.1, 10)
  expect(measured!.worst).toEqual({ t: today - DAY, v: expect.closeTo(-0.1, 10) })
})
test('przy dużej dźwigni rachunek spada do zera i już nie wraca', () => {
  const prices = [...Array(70).fill(100), 80, 200, 400],
    { measured } = risk(1000, [held('A', 10_000)], { A: bars(prices) })
  expect(measured!.drop).toMatchObject({ v: -1, wiped: true })
  expect(measured!.path.at(-1)).toEqual({ t: today - 3 * DAY, v: 0 })
})

test('udziały w ryzyku sumują się do jedynki, a pozycja przeciwna jest ujemna', () => {
  const a = wave(120, 0.03, -0.02),
    b = wave(120, 0.01, -0.008)
  const { rows } = risk(1000, [held('A', 2000), held('B', -500)], { A: bars(a), B: bars(b) })
  expect(rows.reduce((all, { risk }) => all + risk!, 0)).toBeCloseTo(1, 10)
  expect(rows.find(({ id }) => id === 'B')!.risk).toBeLessThan(0)
})

test('różne kalendarze: ruch z weekendu trafia do poniedziałku', () => {
  // Krypto rośnie o 1% dziennie, a akcja stoi.
  const coin = bars(Array.from({ length: 200 }, (_, i) => 1.01 ** i)),
    stock = bars(Array(140).fill(50), weekend)
  const { measured } = risk(1000, [held('C', 1000), held('S', 1000, '1')], { C: coin, S: stock })
  const { path, from, to } = measured!
  expect([from, to].some(weekend)).toBe(false)
  // Przy pełnym wkładzie w krypto rachunek zarabia tyle co ono, razem z weekendami.
  expect(path.at(-1)!.v).toBeCloseTo(1.01 ** ((to - from) / DAY), 6)
})
test('próg dotyczy wspólnych dni, a nie historii każdego instrumentu osobno', () => {
  const a = bars(wave(100, 0.02, -0.01)),
    // Druga historia jest tak samo długa, ale urywa się wcześniej.
    until = (gap: number) => a.map(({ t, c }) => bar(t - gap * DAY, c)),
    both = (gap: number) => risk(1000, [held('A', 1000), held('B', 1000)], { A: a, B: until(gap) })
  const few = both(100 - LEAST_BARS + 1)
  expect(few.measured).toBeUndefined()
  // Żaden instrument z osobna nie jest winny.
  expect(few.rows.map(({ gap }) => gap)).toEqual([undefined, undefined])
  expect(both(100 - LEAST_BARS).measured).toBeDefined()
})
test('liczy się tylko ostatni rok', () => {
  // Trzy lata temu cena spadła o połowę.
  const prices = [200, ...Array(1100).fill(100)],
    { measured } = risk(1000, [held('A', 1000)], { A: bars(prices) })
  expect(measured!.drop.v).toBe(0)
  expect(measured!.from).toBe(today - 366 * DAY)
})
test('dzisiejsza świeca jeszcze trwa, więc się nie liczy', () => {
  const list = [...bars(Array(80).fill(100)), bar(today, 10)]
  const { measured } = risk(1000, [held('A', 1000)], { A: list })
  expect(measured!.to).toBe(today - DAY)
  expect(measured!.drop.v).toBe(0)
})

test('instrument bez historii jest pominięty i widać, ile portfela ma dane', () => {
  const good = bars(wave(100, 0.01, -0.01)),
    { rows, measured } = risk(1000, [held('A', 600), held('B', 300), held('C', 100)], {
      A: good,
      B: good.slice(-(LEAST_BARS - 1)),
      C: undefined,
    })
  expect(rows.map(({ id, gap }) => [id, gap])).toEqual([
    ['A', undefined],
    ['B', 'short'],
    ['C', 'failed'],
  ])
  expect(measured!.covered).toBeCloseTo(0.6, 10)
  expect(measured!.count).toBe(99)
  expect(rows[1].vol).toBeUndefined()
})
test('bez danych, bez wspólnych dni i bez pieniędzy nie ma zmyślonego ryzyka', () => {
  const a = bars(Array(80).fill(100)),
    old = a.map((candle) => ({ ...candle, t: candle.t - 200 * DAY }))
  expect(risk(1000, [held('A', 500)], {}).measured).toBeUndefined()
  expect(risk(1000, [held('A', 500), held('B', 500)], { A: a, B: old }).measured).toBeUndefined()
  expect(risk(0, [held('A', 500)], { A: a })).toMatchObject({ leverage: 0 })
  expect(risk(0, [held('A', 500)], { A: a }).measured).toBeUndefined()
  expect(risk(1000, [], {})).toMatchObject({ gross: 0, effective: 0, rows: [], sectors: [] })
})
test('cena, która stoi, ma zerową zmienność, a nie błąd', () => {
  const { measured, rows } = risk(1000, [held('A', 500)], { A: bars(Array(80).fill(100)) })
  expect([measured!.vol, measured!.drop.v, rows[0].risk]).toEqual([0, 0, undefined])
})

test('branże akcji w grze są takie jak w katalogu spółek', () => {
  const {
    markets,
    stocks,
    kinds: marks,
  } = JSON.parse(readFileSync('public/stocks.json', 'utf8')) as {
    markets: [string, string][]
    stocks: [number, string][]
    kinds: string
  }
  const listed = new Map(
    stocks.map(([market, symbol], i) => [`${markets[market][0]}:${symbol}`, String(parseInt(marks[i], 36))]),
  )
  const shares = assets.filter(({ group }) => group === 'Akcje'),
    known = new Set(Object.values(kinds).flatMap((ids) => ids.split(' ')))
  expect(shares.filter(({ id }) => !known.has(id)).map(({ id }) => id)).toEqual([])
  expect(known.size).toBe(shares.length)
  for (const asset of shares) {
    expect(sectorOf(asset), asset.id).toBe(listed.get(asset.icon))
    expect(sectorName(sectorOf(asset))).not.toBe('Inne')
  }
})
