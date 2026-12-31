import { history } from './feed'
import { assetOf, type Candle } from './market'
import { deviation, dropOf, LEAST_BARS } from './risk'

const DAY = 864e5
// Dzienne świece z ponad roku. Pytania idą po tę samą historię co wykres, bez kwot i bez rachunku.
const kept = new Map<string, { at: number; bars: Promise<Candle[]> }>()
export function barsOf(id: string) {
  const now = Date.now(),
    old = kept.get(id)
  if (old && now - old.at < 36e5) return old.bars
  const bars = history(assetOf(id), 86400, now - 400 * DAY)
  kept.set(id, { at: now, bars })
  bars.catch(() => kept.delete(id))
  return bars
}

// Jak kurs zachowywał się przez ostatni rok. Same rachunki na cenach, więc działa też tam, gdzie nie ma raportów.
export type Swings = {
  from: number
  low: number
  high: number
  // Gdzie między dołkiem a szczytem jest teraz kurs, od 0 do 1.
  place: number
  month?: number
  // Puste, gdy notowania są krótsze niż rok.
  year?: number
  // Odchylenie z jednego dnia.
  day: number
  drop: { v: number; from: number; to: number }
}
export function swingsOf(bars: Candle[], price: number, now: number): Swings | undefined {
  const own = bars.filter(({ t }) => t >= now - 365 * DAY)
  if (own.length < LEAST_BARS) return
  const low = Math.min(price, ...own.map(({ l }) => l)),
    high = Math.max(price, ...own.map(({ h }) => h)),
    since = (days: number) => {
      const old = own.find(({ t }) => t >= now - days * DAY)!
      return price / old.o - 1
    },
    { v, from, to } = dropOf(own.map(({ t, c }) => ({ t, v: c })))
  return {
    ...{ from: own[0].t, low, high, place: high > low ? (price - low) / (high - low) : 0.5 },
    month: now - own[own.length - 1].t < 30 * DAY ? since(30) : undefined,
    // Weekend, święta i dziury na początku historii mieszczą się w dwóch tygodniach.
    year: own[0].t < now - 351 * DAY ? since(365) : undefined,
    day: deviation(own.slice(1).map(({ c }, i) => c / own[i].c - 1)),
    drop: { v, from, to },
  }
}
