import { expect, test } from '@playwright/test'
import { keptHours, learnHours, trail, type Hours } from '../src/cfd/feed'
import { isOpen } from '../src/cfd/hours'
import { roundAt } from '../src/cfd/ledger'
import { assetOf } from '../src/cfd/market'
import { crowd } from '../src/cfd/rivals'
import { answer, lateOf, priceAt } from './cfd.prices'

// Kursy godzin, na których liczą się gracze. Giełda pamięta je tylko z 30 dni, a ranking ma się nie zmieniać.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const HOUR = 36e5
const DAY = 24 * HOUR
const december = roundAt(Date.parse('2026-12-15T12:00:00Z'))
// Cena zależy tylko od czasu, więc ta sama świeca zawsze wygląda tak samo.
const price = (t: number) =>
  100 * (1 + 0.04 * Math.sin(t / 4e7) + 0.02 * Math.sin(t / 7e6) + 0.01 * Math.sin(t / 1.9e6))

let now = 0,
  // Ile razy gra pytała o godziny akcji, indeksów, surowców i walut.
  asked = 0
async function at<T>(time: number, job: () => Promise<T>) {
  const clock = Date.now
  Date.now = () => time
  now = time
  try {
    return await job()
  } finally {
    Date.now = clock
  }
}
test.beforeEach(() => {
  const kept = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    },
  })
  // Jak prawdziwa giełda: świece po since, ale najwyżej 720 ostatnich i ta, która trwa.
  globalThis.fetch = async (url) => {
    const { pathname, searchParams: query } = new URL(String(url), 'http://localhost')
    if (pathname === '/api/market-prices') {
      asked++
      return Response.json(answer(query, now))
    }
    const step = Number(query.get('interval')) * 60,
      last = Math.floor(now / 1000 / step) * step,
      first = Math.max((Math.floor(Number(query.get('since')) / step) + 1) * step, last - 720 * step)
    const list = Array.from({ length: (last - first) / step + 1 }, (_, i) => {
      const t = first + i * step
      return [t, ...Array(4).fill(String(price(t * 1000)))]
    })
    return Response.json({ error: [], result: { para: list, last } })
  }
})
const standings = (hours: Hours, until: number) => {
  const people = crowd(december, hours)
  people.advance(until)
  return people.traders().map(({ nick, cash, out, closed }) => ({ nick, cash, out, trades: closed.length }))
}

// Ten test musi być pierwszy, bo kursy akcji poznane w następnych sięgają dalej w przyszłość.
test('gdy przychodzą nowe godziny, rywale grają dalej, bez liczenia od początku', async () => {
  const noon = Date.parse('2026-12-16T12:00:00+01:00'),
    evening = noon + 6 * HOUR
  const hours: Hours = new Map()
  const { known } = await at(noon, () => learnHours(hours, december.from))
  expect(known.get('CDR')!.last).toBeLessThan(noon)
  const people = crowd(december, known)
  people.advance(noon)
  const later = await at(evening, () => learnHours(hours, december.from))
  people.advance(evening)
  const anew = crowd(december, later.known)
  anew.advance(evening)
  expect(people.traders()).toEqual(anew.traders())
})

test('gdy wszystkie giełdy są zamknięte, nie pytamy ich o kursy w kółko', async () => {
  const christmas = Date.parse('2026-12-25T12:00:00+01:00')
  const hours: Hours = new Map()
  asked = 0
  expect((await at(christmas, () => learnHours(hours, december.from))).full).toBe(true)
  expect(asked).toBe(1)
  expect((await at(christmas + HOUR, () => learnHours(hours, december.from))).full).toBe(true)
  expect(asked).toBe(1)
})

test('kto wchodzi w ostatnim dniu miesiąca, widzi ten sam ranking co stali gracze', async () => {
  const day = december.from + 20 * DAY
  const early = await at(day, () => learnHours(new Map(), december.from))
  const late = await at(december.to - HOUR / 2, () => learnHours(new Map(), december.from))
  expect([early.full, late.full]).toEqual([true, true])
  // Pierwszego dnia rundy giełda zna już wtedy tylko co czwartą godzinę.
  const knows = ({ known }: typeof late) => [...known.values()][0].opens.has(december.from + 2 * HOUR)
  expect([knows(early), knows(late)]).toEqual([true, false])
  expect(standings(late.known, day)).toEqual(standings(early.known, day))
})

test('ranking zakończonej rundy się nie zmienia, choć giełda zapomniała już jej początek', async () => {
  const visit = (time: number) => at(time, () => learnHours(keptHours(), december.from))
  await visit(december.from + 12 * DAY)
  const end = await visit(december.to + HOUR / 2)
  const later = await visit(december.to + 20 * DAY)
  expect(later.full).toBe(true)
  expect(standings(later.known, december.to)).toEqual(standings(end.known, december.to))
})

test('nowy gracz zobaczy pełny ranking poprzedniej rundy', async () => {
  const { known, full } = await at(december.to + 20 * DAY, () => learnHours(new Map(), december.from))
  expect(full).toBe(true)
  const people = crowd(december, known)
  people.advance(december.to)
  // Każdy, kto nie odpadł, grał do końca, czyli nikt nie utknął na brakującym kursie.
  const stuck = people
    .traders()
    .filter((t) => !t.out && (t.open.length || t.closed[0].end < december.to - 3 * DAY))
  expect(stuck.map((t) => t.nick)).toEqual([])
})

test('po nocy droga ceny zaczyna się od kursu otwarcia, w czasie gry', async () => {
  const time = (text: string) => Date.parse(text)
  const seen = time('2026-12-21T17:01:00+01:00'),
    w20 = assetOf('W20')
  const { spans, last } = await at(time('2026-12-22T09:30:00+01:00'), () => trail(w20, seen, Infinity))
  // Kursy z Warszawy docierają kwadrans po giełdzie, więc jej otwarcie o 9:00 wypada w grze o 9:15.
  const gaps = spans.filter((span) => span.open !== undefined)
  expect(gaps.map((span) => new Date(span.t).toISOString())).toEqual(['2026-12-22T08:15:00.000Z'])
  expect(gaps[0].open).toBe(priceAt('W20', time('2026-12-22T09:00:00+01:00')))
  expect(spans.every((span) => isOpen(w20, span.t))).toBe(true)
  // Nic sprzed ostatniego sprawdzenia nie liczy się drugi raz.
  expect(spans[0].t).toBeGreaterThan(seen - 5 * 60_000)
  expect(last).toBeCloseTo(priceAt('W20', time('2026-12-22T09:30:00+01:00') - lateOf('W20')), 6)
})
