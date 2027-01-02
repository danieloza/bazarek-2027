import { MONTH, WEEK, YEAR } from '../src/cfd/calendar'
import type { Hours } from '../src/cfd/feed'
import { stretch, type Market } from '../src/cfd/hours'
import { assetOf, assets, type Candle } from '../src/cfd/market'

// Podstawione źródło kursów. Cena zależy tylko od czasu, więc każdy test i każda karta widzi te same liczby.
const MINUTE = 60_000,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR
const levels: Record<string, number> = {
  ...{ CDR: 300, PKN: 120, KGH: 240, NVDA: 140, TSLA: 390, AAPL: 340 },
  ...{ SPX: 7400, W20: 4100, DAX: 26_000, XAU: 3600, XAG: 42, OIL: 80, EURPLN: 4.4, USDPLN: 4.1 },
}
// Waluty dołożone później. Stoją na końcu, żeby reszta zachowała swoje fale.
const later: Record<string, number> = {
  ...{ CHFPLN: 4.8, EURUSD: 1.07, GBPUSD: 1.28, USDJPY: 162, AUDUSD: 0.65, USDCHF: 0.86, USDCAD: 1.43 },
  ...{ NZDUSD: 0.54, EURGBP: 0.84, EURCHF: 0.92, GBPCHF: 1.1, EURAUD: 1.64, EURCAD: 1.53, EURHUF: 365 },
  ...{ EURSEK: 11.2, EURNOK: 10.6, USDMXN: 19.9, USDZAR: 17.6 },
}
const newest: Record<string, number> = { FCHI: 8400, FTSEMIB: 51_700, IBEX: 19_500, HSI: 22_800 }
const coins: Record<string, number> = { BTC: 100_000, ETH: 3400, SOL: 180, XRP: 2.2, DOGE: 0.32, ADA: 0.9 }
for (const asset of assets)
  if (asset.market && !levels[asset.id] && !later[asset.id] && !newest[asset.id])
    later[asset.id] = asset.id === 'HLGOLD' ? 3600 : 100
Object.assign(later, newest)
const first = Object.keys(levels)
export const shares = [...first, ...Object.keys(later)]
const names = [...first, ...Object.keys(coins), ...Object.keys(later)]
// Ile minut po giełdzie źródło podaje kurs.
const late: Record<Market, number> = {
  ...{ gpw: 15, xetra: 15, paris: 15, amsterdam: 15, madrid: 15, milan: 20, london: 15, hongkong: 15 },
  ...{ goods: 10, xyz: 0, usa: 0, money: 0 },
}
export const lateOf = (id: string) => (late[assetOf(id).market!] ?? 0) * MINUTE

// Fale od minuty do dwóch tygodni, tym większe, im dłuższe.
const waves = [47, 610, 5200, 33_000, 270_000, 1_500_000]
export function priceAt(id: string, t: number) {
  const own = names.indexOf(id) + 1
  const sum = waves.reduce(
    (sum, period, i) =>
      sum + Math.sqrt(period / 86_400) * Math.sin(((t / 1000 / period) * 2 + own * (i + 1) * 0.55) * Math.PI),
    0,
  )
  return (levels[id] ?? later[id] ?? coins[id] ?? 1) * Math.exp(0.012 * sum)
}
// Czy na giełdzie trwa wtedy handel. x to czas giełdy, czyli wcześniejszy niż w grze.
function trades(id: string, x: number) {
  const t = x + lateOf(id),
    { from, to } = stretch(assetOf(id).market!, t)
  return t >= from && t < to
}
const candle = (id: string, t: number, end: number): Candle => {
  const list = Array.from({ length: 9 }, (_, i) => priceAt(id, t + ((end - t) * i) / 8))
  return { t, o: list[0], h: Math.max(...list), l: Math.min(...list), c: list[8] }
}
// Od którego dnia zaczyna się długa świeca. Testy liczą to po swojemu, dzień po dniu.
const begins: Record<number, (d: Date) => boolean> = {
  [WEEK]: (d) => d.getUTCDay() === 1,
  [MONTH]: (d) => d.getUTCDate() === 1,
  [YEAR]: (d) => d.getUTCMonth() === 0 && d.getUTCDate() === 1,
}
// Świece tak, jak oddaje je nasz serwer: tylko z godzin handlu, od najstarszej. step w sekundach.
export function candlesAt(id: string, step: number, now: number, count = 720) {
  const gap = step * 1000,
    edge = now - lateOf(id),
    first = begins[gap]
  if (first) {
    const list: Candle[] = []
    let end = edge
    for (let t = Math.floor(edge / DAY) * DAY; t >= Date.UTC(2010, 0) && list.length < count; t -= DAY)
      if (first(new Date(t))) {
        list.push(candle(id, t, end))
        end = t
      }
    return list.reverse()
  }
  const // Nowy Jork zaczyna o wpół, a dzień stoi na osi o północy i liczy się z popołudnia.
    shift = assetOf(id).market === 'usa' && step >= 3600 && gap < DAY ? (14.5 * HOUR) % gap : 0,
    probe = gap === DAY ? 15 * HOUR : 0
  const list: Candle[] = []
  let t = Math.floor((edge - shift) / gap) * gap + shift
  for (; list.length < count && t > edge - 1200 * DAY; t -= gap)
    if (trades(id, t + probe)) list.push(candle(id, t, Math.min(t + gap, edge)))
  return list.reverse()
}
export function quoteAt(id: string, now: number) {
  // Po sesji zostaje jej ostatni kurs.
  const t = Math.min(now, stretch(assetOf(id).market!, now).to) - lateOf(id),
    price = priceAt(id, t)
  return { price, t, low: price * 0.99, high: price * 1.01, day: (price / priceAt(id, t - DAY) - 1) * 100 }
}
// Kursy godzin wszystkich instrumentów od from do now, tak jak zna je gra.
export function hoursOf(from: number, now: number): Hours {
  return new Map(
    assets.map(({ id, pair }) => {
      const list: [number, number][] = []
      if (pair)
        for (let t = Math.floor(from / HOUR) * HOUR; t <= now; t += HOUR) list.push([t, priceAt(id, t)])
      else
        for (const c of candlesAt(id, 3600, now, 2300))
          if (c.t > from - 7 * DAY) list.push([c.t + lateOf(id), c.o])
      const times = list.map(([t]) => t)
      return [pair ?? id, { opens: new Map(list), last: times[times.length - 1], ...(!pair && { times }) }]
    }),
  )
}
// Odpowiedź funkcji /api/market-prices na dane pytanie.
export function answer(query: URLSearchParams, now: number) {
  const id = query.get('id'),
    range = query.get('hours')
  if (id)
    return {
      candles: candlesAt(id, Number(query.get('step')), now).map((c) => [c.t, c.o, c.h, c.l, c.c]),
    }
  if (!range)
    return {
      quotes: Object.fromEntries((query.get('more') ? shares : first).map((id) => [id, quoteAt(id, now)])),
    }
  const since = now - (range === '5d' ? 7 : 92) * DAY
  const hours = (id: string) =>
    candlesAt(id, 3600, now, 2300)
      .filter((c) => c.t > since)
      .map((c) => [c.t, c.o])
  return { hours: Object.fromEntries(first.map((id) => [id, hours(id)])) }
}
