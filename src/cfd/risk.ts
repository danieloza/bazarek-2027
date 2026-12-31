import type { Candle } from './market'

// Ryzyko otwartych pozycji. Liczy je przeglądarka z rachunku i prawdziwych dziennych świec, więc pozycje gracza nigdzie
// nie wychodzą. Metoda (koncentracja, udział pozycji w ryzyku) za risk_xray z Vibe-Trading (MIT), a definicje zmienności
// i obsunięcia jak w gs-quant (Apache 2.0). Kod jest własny.
const DAY = 864e5
const YEAR = 365.25
// Krótsza historia nie mówi jeszcze nic o ryzyku, a skróciłaby okres wszystkim pozostałym.
export const LEAST_BARS = 60
// Starsze ceny mówią już o innej firmie i innym rynku.
const REACH = 366 * DAY

// value: ile jest teraz warta pozycja razem z dźwignią. Ujemna, gdy gra na spadek.
export type Held = { id: string; sector: string; value: number }
export type Gap = 'short' | 'failed'
export type Row = Held & {
  // Część całej kwoty w grze.
  share: number
  // Zmienność samego instrumentu w skali roku.
  vol?: number
  // Jaką część wahań całego portfela robi ta pozycja. Ujemna tłumi pozostałe.
  risk?: number
  gap?: Gap
}
export type Point = { t: number; v: number }
export type Measured = {
  from: number
  to: number
  // Liczba zmian ceny, z których to policzono, i jaka część kwoty w grze ma historię.
  count: number
  covered: number
  vol: number
  // Odchylenie z jednego dnia, bez przeliczania na rok.
  daily: number
  worst: Point
  drop: { v: number; from: number; to: number; wiped: boolean }
  path: Point[]
}
export type Risk = {
  equity: number
  gross: number
  net: number
  // Kwota w grze do majątku na rachunku.
  leverage: number
  rows: Row[]
  sectors: { key: string; value: number; share: number }[]
  top: number
  top3: number
  // Ilu równym pozycjom odpowiada ten portfel: odwrotność sumy kwadratów udziałów.
  effective: number
  measured?: Measured
}

const sum = (list: number[]) => list.reduce((all, n) => all + n, 0)
const mean = (list: number[]) => sum(list) / list.length
// Kowariancja z próby, więc z dzielnikiem o jeden mniejszym.
function covariance(a: number[], b: number[]) {
  const [ma, mb] = [mean(a), mean(b)]
  return sum(a.map((x, i) => (x - ma) * (b[i] - mb))) / (a.length - 1)
}
export const deviation = (list: number[]) => Math.sqrt(Math.max(0, covariance(list, list)))

// Największy spadek od szczytu. Ścieżka zaczyna się od jedynki, więc strata od pierwszego dnia też się liczy.
export function dropOf(path: Point[]) {
  let peak = path[0],
    drop = { v: 0, from: path[0].t, to: path[0].t, wiped: false }
  for (const point of path) {
    if (point.v > peak.v) peak = point
    const v = point.v / peak.v - 1
    if (v < drop.v) drop = { v, from: peak.t, to: point.t, wiped: point.v <= 0 }
  }
  return drop
}

// Ceny zamknięcia z dni, które mają wszystkie instrumenty. Krypto gra w weekendy, a giełdy mają różne święta, więc
// zmiany liczą się między wspólnymi dniami. Weekend na Bitcoinie trafia wtedy do poniedziałku, zamiast zniknąć.
function shared(series: Candle[][]) {
  const closes = series.map((bars) => new Map(bars.map(({ t, c }) => [Math.floor(t / DAY), c])))
  const days = [...(closes[0]?.keys() ?? [])]
    .filter((day) => closes.every((list) => list.has(day)))
    .sort((a, b) => a - b)
  return { days, prices: closes.map((list) => days.map((day) => list.get(day)!)) }
}

export function riskOf(
  equity: number,
  held: Held[],
  past: Map<string, Candle[] | undefined>,
  now: number,
): Risk {
  // Kilka pozycji na tym samym instrumencie to jedna ekspozycja. Kupno i sprzedaż znoszą się wzajemnie.
  const merged = new Map<string, Held>()
  for (const one of held) {
    const old = merged.get(one.id)
    merged.set(one.id, { ...one, value: one.value + (old?.value ?? 0) })
  }
  // Dzisiejsza świeca jeszcze trwa.
  const today = Math.floor(now / DAY) * DAY,
    history = new Map(
      [...past].map(([id, bars]) => [
        id,
        bars?.filter(({ t, c }) => t < today && t >= today - REACH && c > 0),
      ]),
    )
  const alive = [...merged.values()].filter(({ value }) => Math.abs(value) >= 0.01),
    gross = sum(alive.map(({ value }) => Math.abs(value))),
    gapOf = (id: string): Gap | undefined => {
      const bars = history.get(id)
      return !bars ? 'failed' : bars.length < LEAST_BARS ? 'short' : undefined
    }
  const rows: Row[] = alive
    .map((one) => ({ ...one, share: Math.abs(one.value) / gross, gap: gapOf(one.id) }))
    .sort((a, b) => b.share - a.share)
  const groups = new Map<string, number>()
  for (const { sector, value } of rows) groups.set(sector, (groups.get(sector) ?? 0) + Math.abs(value))
  const base = {
    ...{ equity, gross, rows },
    net: sum(alive.map(({ value }) => value)),
    leverage: equity > 0 ? gross / equity : 0,
    sectors: [...groups]
      .map(([key, value]) => ({ key, value, share: value / gross }))
      .sort((a, b) => b.value - a.value),
    top: rows[0]?.share ?? 0,
    top3: sum(rows.slice(0, 3).map(({ share }) => share)),
    effective: rows.length ? 1 / sum(rows.map(({ share }) => share ** 2)) : 0,
  }

  const known = rows.filter(({ gap }) => !gap)
  if (!known.length || equity <= 0) return base
  const { days, prices } = shared(known.map(({ id }) => history.get(id)!))
  if (days.length < LEAST_BARS) return base
  const changes = prices.map((list) => list.slice(1).map((price, i) => price / list[i] - 1)),
    weights = known.map(({ value }) => value / equity),
    // Zmiana majątku na rachunku przy stałym składzie portfela.
    daily = days.slice(1).map((_, day) => sum(weights.map((w, i) => w * changes[i][day])))
  // Ile zmian wypada w roku: około 252 na giełdach i 365 na samym krypto.
  const pace = Math.sqrt(daily.length / ((days[days.length - 1] - days[0]) / YEAR)),
    spread = deviation(daily)
  known.forEach((row, i) => {
    row.vol = deviation(changes[i]) * pace
    if (spread > 0) row.risk = (weights[i] * covariance(changes[i], daily)) / spread ** 2
  })
  const path: Point[] = [{ t: days[0] * DAY, v: 1 }]
  for (const [i, change] of daily.entries()) {
    const v = Math.max(0, path[path.length - 1].v * (1 + change))
    path.push({ t: days[i + 1] * DAY, v })
    // Rachunek bez pieniędzy już się nie odbije.
    if (!v) break
  }
  const low = daily.reduce((at, v, i) => (v < daily[at] ? i : at), 0)
  return {
    ...base,
    measured: {
      ...{ path, count: daily.length },
      from: days[0] * DAY,
      to: days[days.length - 1] * DAY,
      covered: sum(known.map(({ share }) => share)),
      vol: spread * pace,
      daily: spread,
      worst: { t: days[low + 1] * DAY, v: daily[low] },
      drop: dropOf(path),
    },
  }
}
