import {
  joinKraken,
  krakenDelay,
  krakenStatus,
  learnPairs,
  pairHistory,
  pairPrice,
  pairStats,
} from './kraken'
import { pack, WEEK } from './calendar'
import type { Asset, Candle, Span } from './market'
import { stretch } from './hours'
import type { Hours, Stats, Status } from './net'
import {
  joinQuotes,
  lagSeen,
  lastTick,
  learnShares,
  quotesStatus,
  seenAt,
  shareHistory,
  tickStatus,
} from './quotes'

// Wszystkie kursy w grze są prawdziwe. Krypto idzie prosto z giełdy Kraken, a akcje, indeksy, surowce i waluty
// z Yahoo Finance. Reszta gry pyta o instrument i nie musi wiedzieć, skąd jest jego kurs.
export { keptHours, takeRanges } from './kraken'
export { hurry, openAt } from './quotes'
export { insist, offline, type Hours, type Status } from './net'

export const livePrice = ({ pair, id }: Asset) => (pair ? pairPrice(pair) : lastTick(id)?.price)
export const dayStats = ({ pair, id }: Asset): Stats | undefined => {
  if (pair) return pairStats(pair)
  const tick = lastTick(id)
  return tick && { low: tick.low, high: tick.high, change: tick.day }
}
export const feedStatus = (asset: Asset, now: number) =>
  asset.pair ? krakenStatus() : tickStatus(asset, now)
// Do jakiej chwili gry znamy kurs i jaki czas ma ten kurs na giełdzie.
export const priceTime = (asset: Asset, now: number) => (asset.pair ? now : seenAt(asset, now))
export const stampOf = (asset: Asset, now: number) => (asset.pair ? now : lastTick(asset.id)?.t)
export const sources = { krypto: krakenStatus, reszta: quotesStatus }
export const feedDelay = krakenDelay

// shares mówi, czy poza grą ktoś czeka na kursy inne niż krypto. Każde pytanie o nie obciąża nasz serwer.
export function listen(notify: () => void, shares: () => boolean) {
  const quits = [joinKraken(notify), joinQuotes(notify, shares)]
  return () => quits.forEach((quit) => quit())
}

// Starszych świec krypto nic już nie zmieni, więc gra pyta o nie raz. Bez nich zostają dwa ostatnie lata, a przy
// następnym odświeżeniu wykresu próbuje znowu.
const old = new Map<string, Promise<Candle[]>>()
function older(id: string, step: number) {
  const key = `${id}/${step}`,
    asked = old.get(key) ?? shareHistory(id, step)
  old.set(key, asked)
  return asked.catch((): Candle[] => {
    old.delete(key)
    return []
  })
}
// Kraken oddaje tylko 720 ostatnich dni. Składają się z nich tygodnie, miesiące i lata, a wcześniejsze podaje
// nasz serwer.
async function longHistory(pair: string, id: string, step: number) {
  const [days, past] = await Promise.all([
      pairHistory(pair, 86400, Date.now() - 720 * 864e5),
      older(id, step),
    ]),
    own = pack(days, step * 1000),
    [{ t: first }] = own
  // Pierwszy okres jest zwykle ucięty, chyba że giełda zna monetę od niedawna, a wcześniej nie było jej nigdzie.
  if (own.length > 1 && days[0].t > first && (days.length >= 720 || past.some(({ t }) => t === first)))
    own.shift()
  return [...past.filter(({ t }) => t < own[0].t), ...own]
}
// Świece od chwili from do teraz, a długie od początku. step w sekundach: taki jak w stepFor, doba albo dłuższy.
export const history = ({ pair, id }: Asset, step: number, from: number): Promise<Candle[]> =>
  !pair
    ? shareHistory(id, step)
    : step * 1000 < WEEK
      ? pairHistory(pair, step, from)
      : longHistory(pair, id, step)
// Najdrobniejsze świece, które sięgają tak daleko wstecz.
const stepFor = (gap: number) => [60, 300, 900, 1800, 3600].find((s) => gap / 1000 / s < 715) ?? 14400
// Droga ceny w czasie gry, od chwili seen do until, i ostatni kurs przed until. Po nocy i po weekendzie pierwsza
// świeca zaczyna się od ceny otwarcia, bo po niej wykonuje się wszystko, co cena przeskoczyła.
export async function trail(asset: Asset, seen: number, until: number) {
  const step = stepFor(Date.now() - seen),
    lag = asset.pair ? 0 : lagSeen(asset),
    list = (await history(asset, step, seen)).map((c) => ({ ...c, t: c.t + lag })).filter((c) => c.t < until)
  const spans: Span[] = []
  let before = seen
  for (const { t, o, h, l } of list) {
    const end = t + step * 1000
    if (end <= seen) continue
    const gap = asset.market && stretch(asset.market, end - 1).from > before
    spans.push(gap ? { t, high: h, low: l, open: o } : { t, high: h, low: l })
    before = t
  }
  // Historia bywa o chwilę starsza niż bieżący kurs, więc droga kończy się właśnie nim.
  const now = Date.now(),
    price = livePrice(asset)
  if (asset.market && price && until > now) {
    const gap = stretch(asset.market, seenAt(asset, now)!).from > before
    spans.push({ t: now, high: price, low: price, ...(gap && { open: price }) })
  }
  return { spans, last: list[list.length - 1]?.c }
}

// Dociąga kursy godzin od from do teraz. known to instrumenty znane od samego from, a full mówi, czy są wszystkie.
export async function learnHours(hours: Hours, from: number) {
  const full = await Promise.all([learnPairs(hours, from), learnShares(hours)])
  const known = new Map([...hours].filter(([, { opens }]) => Math.min(...opens.keys()) <= from))
  return { known, full: full.every(Boolean) }
}
