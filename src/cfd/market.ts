import { isOpen, nextOpen, sessionsBack, stretch, tradeTime, type Market } from './hours'

// Instrumenty i kursy. Kryptowaluty mają prawdziwy kurs z giełdy (feed.ts). Cała reszta ma kurs wymyślony:
// wynika wprost z czasu, więc o tej samej sekundzie jest taki sam u każdego i nie trzeba go nigdzie trzymać.
export type Group = 'Krypto' | 'Akcje' | 'Indeksy' | 'Surowce' | 'Waluty'
export const groups: Group[] = ['Krypto', 'Akcje', 'Indeksy', 'Surowce', 'Waluty']
export type Asset = {
  id: string
  name: string
  group: Group
  // „kraj:symbol” z katalogu ikon, „metal:Au” albo kody flag po przecinku.
  icon: string
  unit: string
  digits: number
  // Różnica między ceną kupna i sprzedaży, jako część kursu.
  spread: number
  // Para na giełdzie. Jest tylko przy prawdziwych kursach.
  pair?: string
  // Kurs wymyślony: poziom i typowa zmiana w ciągu dnia.
  base: number
  swing: number
  // Rynek, którego godzin trzyma się kurs wymyślony. Krypto gra bez przerwy.
  market?: Market
}
const crypto = (id: string, name: string, digits: number): Asset => ({
  id,
  name,
  group: 'Krypto',
  icon: 'crypto:' + id,
  unit: '$',
  digits,
  spread: 0.0006,
  pair: id + '/USD',
  base: 0,
  swing: 0,
})
const made =
  (group: Group, spread: number, market: Market) =>
  (
    id: string,
    name: string,
    icon: string,
    unit: string,
    digits: number,
    base: number,
    swing: number,
  ): Asset => ({
    id,
    name,
    group,
    icon,
    unit,
    digits,
    spread,
    base,
    swing,
    market,
  })
const polish = made('Akcje', 0.0008, 'gpw'),
  american = made('Akcje', 0.0008, 'usa'),
  good = made('Surowce', 0.0005, 'goods'),
  money = made('Waluty', 0.0002, 'money')
export const assets: Asset[] = [
  crypto('BTC', 'Bitcoin', 0),
  crypto('ETH', 'Ethereum', 2),
  crypto('SOL', 'Solana', 2),
  crypto('XRP', 'XRP', 4),
  crypto('DOGE', 'Dogecoin', 5),
  crypto('ADA', 'Cardano', 5),
  polish('CDR', 'CD Projekt', 'PL:CDR', 'zł', 2, 260, 0.021),
  polish('PKN', 'Orlen', 'PL:PKN', 'zł', 2, 95, 0.017),
  polish('KGH', 'KGHM', 'PL:KGH', 'zł', 2, 190, 0.023),
  american('NVDA', 'NVIDIA', 'US:NVDA', '$', 2, 185, 0.026),
  american('TSLA', 'Tesla', 'US:TSLA', '$', 2, 420, 0.034),
  american('AAPL', 'Apple', 'US:AAPL', '$', 2, 265, 0.015),
  made('Indeksy', 0.0003, 'usa')('SPX', 'S&P 500', 'US', 'pkt', 1, 6900, 0.009),
  made('Indeksy', 0.0003, 'gpw')('W20', 'WIG20', 'PL', 'pkt', 1, 3150, 0.012),
  made('Indeksy', 0.0003, 'xetra')('DAX', 'DAX', 'DE', 'pkt', 1, 24200, 0.01),
  good('XAU', 'Złoto', 'metal:Au', '$', 1, 4150, 0.011),
  good('XAG', 'Srebro', 'metal:Ag', '$', 3, 52, 0.02),
  good('OIL', 'Ropa', 'oil', '$', 2, 64, 0.022),
  money('EURPLN', 'EUR/PLN', 'EU,PL', 'zł', 4, 4.24, 0.0045),
  money('USDPLN', 'USD/PLN', 'US,PL', 'zł', 4, 3.62, 0.007),
]
const known = new Map(assets.map((a) => [a.id, a]))
export const assetOf = (id: string) => known.get(id)!

// Powtarzalne losowanie od -1 do 1 dla kolejnego odcinka czasu.
export function toss(seed: number, n: number) {
  let t = (Math.imul(n, 0x6d2b79f5) + seed) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1
}
export function seedOf(text: string) {
  let seed = 2166136261
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  return seed | 0
}
// Fale od trzech sekund do trzech tygodni. Wielkość rośnie z pierwiastkiem okresu, jak w błądzeniu losowym.
const waves = Array.from({ length: 18 }, (_, i) => {
  const period = 3 * 2.2 ** i
  return { period, size: 1.04 * Math.sqrt(period / 86400) }
})
const seeds = new Map(assets.map((a) => [a.id, waves.map((_, i) => seedOf(a.id + '/' + i))]))
const wave = (seed: number, x: number) => {
  const n = Math.floor(x),
    f = x - n,
    from = toss(seed, n)
  return from + (toss(seed, n + 1) - from) * f * f * (3 - 2 * f)
}
export function invented(asset: Asset, time: number) {
  const s = (asset.market ? tradeTime(asset.market, time) : time) / 1000,
    own = seeds.get(asset.id)!
  // Raz jest spokojnie, a raz nerwowo. Dotyczy tylko ruchów krótszych niż godzina.
  const mood = 1 + 0.6 * wave(own[0] ^ 77, s / 14400)
  let sum = 0
  for (let i = 0; i < waves.length; i++) {
    const { period, size } = waves[i]
    sum += size * wave(own[i], s / period) * (period < 3600 ? mood : 1)
  }
  return asset.base * Math.exp(asset.swing * sum)
}

export type Candle = { t: number; o: number; h: number; l: number; c: number }
const DAY = 864e5
type Slot = { t: number; from: number; to: number }
// Miejsca na kolejne świece. Poza sesją świec nie ma, a świeca dzienna to jedna sesja.
function slots(market: Market, step: number, count: number, now: number) {
  const found: Slot[] = []
  for (const { from, to } of sessionsBack(market, now)) {
    if (step >= DAY) found.push({ t: Math.floor(to / DAY) * DAY, from, to })
    else
      for (let t = Math.floor((Math.min(to, now) - 1) / step) * step; t + step > from; t -= step) {
        const later = found[found.length - 1]
        // Długa świeca potrafi objąć koniec jednej sesji i początek następnej.
        if (later?.t === t) later.from = Math.max(t, from)
        else if (found.length === count) return found.reverse()
        else found.push({ t, from: Math.max(t, from), to: Math.min(t + step, to) })
      }
    if (found.length > count) break
  }
  return found.slice(0, count).reverse()
}
// Skończona świeca już się nie zmieni, więc liczy się tylko raz.
const finished = new Map<string, Map<number, Candle>>()
// Świece kursu wymyślonego. Knoty liczymy z próbek co kilka sekund albo minut, zależnie od świecy.
export function inventedCandles(asset: Asset, step: number, count: number, now: number): Candle[] {
  const key = asset.id + '/' + step
  let kept = finished.get(key)
  if (!kept || kept.size > 4000) finished.set(key, (kept = new Map()))
  return slots(asset.market!, step, count, now).map(({ t, from, to }) => {
    const old = kept.get(t)
    if (old) return old
    const end = Math.min(to, now),
      o = invented(asset, from),
      c = invented(asset, end)
    let h = Math.max(o, c),
      l = Math.min(o, c)
    for (let k = 1; k < 10; k++) {
      const at = from + ((to - from) * k) / 10
      if (at >= end) break
      const v = invented(asset, at)
      if (v > h) h = v
      if (v < l) l = v
    }
    const candle = { t, o, h, l, c }
    if ((step < DAY ? t + step : to) <= now) kept.set(t, candle)
    return candle
  })
}

// Zakres cen w jednym odcinku czasu. open to pierwsza cena po przerwie w handlu: zlecenie, które cena
// przeskoczyła, wykonuje się właśnie po niej.
export type Span = { t: number; high: number; low: number; open?: number }
// Droga kursu wymyślonego między dwiema chwilami. Po długiej nieobecności próbki są rzadsze, najwyżej co minutę.
export function* travel(asset: Asset, from: number, to: number): Generator<Span> {
  const step = Math.min(60_000, Math.max(1000, (to - from) / 20_000))
  let t = from,
    last = invented(asset, t)
  while (t < to) {
    if (!isOpen(asset, t)) {
      t = nextOpen(asset.market!, t)
      if (!(t <= to)) return
      last = invented(asset, t)
      yield { t, high: last, low: last, open: last }
      continue
    }
    t = Math.min(t + step, to, stretch(asset.market!, t).to)
    const price = invented(asset, t)
    yield { t, high: Math.max(last, price), low: Math.min(last, price) }
    last = price
  }
}

// Kupno jest trochę droższe, sprzedaż trochę tańsza. Tę różnicę płaci gracz.
export const entryPrice = (asset: Asset, mid: number, long: boolean) =>
  mid * (1 + ((long ? 1 : -1) * asset.spread) / 2)
export const exitPrice = (asset: Asset, mid: number, long: boolean) =>
  mid * (1 - ((long ? 1 : -1) * asset.spread) / 2)
