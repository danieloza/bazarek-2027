import { expect, test } from '@playwright/test'
import { keptHours, learnHours, type Hours } from '../src/cfd/feed'
import { roundAt } from '../src/cfd/ledger'
import { crowd } from '../src/cfd/rivals'

// Kursy godzin, na których liczą się gracze. Giełda pamięta je tylko z 30 dni, a ranking ma się nie zmieniać.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const HOUR = 36e5
const DAY = 24 * HOUR
const december = roundAt(Date.parse('2026-12-15T12:00:00Z'))
// Cena zależy tylko od czasu, więc ta sama świeca zawsze wygląda tak samo.
const price = (t: number) =>
  100 * (1 + 0.04 * Math.sin(t / 4e7) + 0.02 * Math.sin(t / 7e6) + 0.01 * Math.sin(t / 1.9e6))

let now = 0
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
    const query = new URL(String(url)).searchParams,
      step = Number(query.get('interval')) * 60,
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
