import { instant, isOpen, lagOf, stretch } from '../src/cfd/hours'
import type { Asset, Candle, Span } from '../src/cfd/market'
import { API, codeOf, krakenCandles, stepFor } from '../src/cfd/ohlc'

const MINUTE = 60_000
// Odcinek drogi ceny. Zawsze zna pierwszą cenę, więc poziom, który cena przeskoczyła, wykonuje się po niej.
export type Bar = Span & { open: number; close: number }
// Ostatni znany kurs i chwila gry, do której rozliczyliśmy już wszystkie pozycje. minute, high i low opisują świecę,
// w której wtedy skończyliśmy.
export type Price = { price: number; at: number; minute: number; high: number; low: number }
export type Path = { bars: Bar[]; next: Price }
export type Source = (asset: Asset, step: number, from: number) => Promise<Candle[]>
// Środek między najlepszą ofertą kupna i sprzedaży kryptowaluty albo kontraktu, bez czekania na transakcję.
export type Middle = (asset: Asset) => Promise<number>
// Ostatnia transakcja na żywym rynku, jej chwila i minuty, które już się skończyły.
export type Look = { price: number; t: number; candles: Candle[] }
export type Last = (asset: Asset) => Promise<Look>
// Starsza transakcja mogła zostać w tyle za rynkiem, a gracz mógł zobaczyć to gdzie indziej.
const FRESH = 15_000
// Czy po tej cenie wolno teraz handlować. Wczorajsza nie wystarczy, choćby giełda otworzyła się przed sekundą.
export const timely = (asset: Asset, { t }: Look, now: number) =>
  now - t <= FRESH && t >= stretch(asset.market!, now).from

// Droga ceny od ostatniego rozliczenia do teraz. Bez last oddaje sam bieżący kurs. whole to same skończone minuty, jeśli
// serwer dopiero co je dostał.
export async function pathOf(
  source: Source,
  asset: Asset,
  last: Price | undefined,
  clock: () => number,
  whole: Candle[] = [],
) {
  const began = clock(),
    lag = lagOf(asset),
    step = stepFor(began - (last?.at ?? began)),
    size = step * 1000,
    from = (last?.minute ?? began - 2 * MINUTE) - lag,
    ready = step === 60 && whole.length > 0 && whole[0].t <= from,
    found = ready ? whole : await source(asset, step, from),
    now = clock()
  let list = found.map((c) => ({ ...c, t: c.t + lag }))
  // Na giełdach liczą się tylko pełne minuty. Ostatnia z listy bywa jeszcze w trakcie.
  if (!instant(asset))
    list = list.filter(
      ({ t }, i) => t + size <= now && (ready || i + 1 < list.length || t + size + MINUTE < now),
    )
  const tail = list[list.length - 1]
  if (!tail) {
    if (last) return { bars: [], next: last }
    throw Error('Brak kursu ' + asset.id)
  }
  const next: Price = {
    ...{ price: tail.c, minute: tail.t, high: tail.h, low: tail.l },
    at: instant(asset) ? now : tail.t + size,
  }
  if (!last) return { bars: [], next }
  if (next.at <= last.at) return { bars: [], next: last }
  const bars: Bar[] = []
  for (const { t, o, h, l, c } of list) {
    if (t + size <= last.at) continue
    if (t >= last.at) {
      bars.push({ t, open: o, high: h, low: l, close: c })
      continue
    }
    // W tej świecy skończyliśmy ostatnio. Liczy się tylko to, co doszło później: nowy szczyt, nowy dołek
    // i ostatnia cena. Dzięki temu ruch sprzed otwarcia pozycji nigdy jej nie zamknie.
    const { price, high, low, minute } = last,
      same = t === minute && step === 60
    bars.push({
      ...{ t: last.at, open: price, close: c },
      high: same && h > high ? h : Math.max(price, c),
      low: same && l < low ? l : Math.min(price, c),
    })
  }
  return { bars, next }
}

// Czy jest po co pytać o kurs: rynek działa albo przed chwilą skończył.
export const awake = (asset: Asset, now: number) =>
  isOpen(asset, now) || now - stretch(asset.market!, now).to < 6 * MINUTE

// Nasza funkcja na Vercelu.
async function ask(url: string) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(9000) })
  if (!answer.ok) throw Error('Źródło kursów nie odpowiada')
  const { candles, ...rest } = (await answer.json()) as {
    candles: [number, number, number, number, number][]
    middle?: number
    price?: number
    t?: number
  }
  return { ...rest, candles: candles.map(([t, o, h, l, c]) => ({ t, o, h, l, c })) }
}
// Krypto prosto z Krakena. Resztę podaje funkcja na Vercelu, bo Yahoo nie wpuszcza przeglądarek.
export const sourceFrom =
  (kursy: string, kraken?: string): Source =>
  async (asset, step, from) => {
    if (asset.pair) return krakenCandles(asset.pair, step, from, kraken || undefined)
    const past = () => ask(`${kursy}?id=${asset.id}&step=${step}`)
    if (asset.market !== 'xyz' || step !== 60) return (await past()).candles
    // Zwykła historia ma do 20 sekund, a tu liczy się każda. Ostatnie minuty przychodzą więc osobno.
    const { candles: recent } = await ask(`${kursy}?now=${asset.id}`),
      [{ t: start }] = recent
    if (from >= start) return recent
    return [...(await past()).candles.filter(({ t }) => t < start), ...recent]
  }
export const lastFrom =
  (kursy: string): Last =>
  async ({ id }) => {
    const { price = 0, t = 0, candles } = await ask(`${kursy}?now=${id}`)
    if (!(price > 0 && t > 0)) throw Error('Giełda nie podała kursu.')
    return { price, t, candles }
  }
export const middleFrom =
  (kursy: string, kraken?: string): Middle =>
  async ({ id, pair }) => {
    if (!pair) {
      const { middle } = await ask(`${kursy}?now=${id}`)
      if (!(middle! > 0)) throw Error('Giełda nie podała ofert.')
      return middle!
    }
    const answer = await fetch(`${kraken || API}Ticker?pair=${codeOf(pair)}`, {
        signal: AbortSignal.timeout(9000),
      }),
      { result = {} } = (await answer.json()) as { result?: Record<string, { a: [string]; b: [string] }> },
      [offers] = Object.values(result),
      middle = (Number(offers?.a[0]) + Number(offers?.b[0])) / 2
    if (!(middle > 0)) throw Error('Giełda nie podała ofert.')
    return middle
  }
