import { useState } from 'react'
import { orderName, type Desk, type View } from './engine'
import { offline } from './feed'
import { dollars, quote, when } from './format'
import { instant, lagOf, markets, nextOpen } from './hours'
import { burnOf, entryFor, freeOf, levelFor, leversOf, type Mid, type Order } from './ledger'
import { assetOf, type Asset } from './market'
import { point, tr } from '../lang'

// To, czego wykres, zlecenie i lista pozycji potrzebują od gry. Trening na historii daje im to samo, tylko bez
// alarmów cenowych.
export type Scene = Pick<View, 'account' | 'quotes' | 'waiting' | 'alerts' | 'now'> &
  Partial<Pick<View, 'server' | 'line'>>
export type Acts = Pick<Desk, 'open' | 'place' | 'close' | 'guard' | 'shift' | 'cancel'> &
  Partial<Pick<Desk, 'ring' | 'unring'>>

// Zlecenie w przygotowaniu. Formularz, przyciski na wykresie i przeciągane linie zmieniają to samo.
export type Draft = Omit<Order, 'asset'>
export type Deal = {
  asset: Asset
  price?: number
  // Czy na tym instrumencie da się teraz handlować, a jeśli nie, to dlaczego. asleep: rynek jest zamknięty.
  live: boolean
  closed: string
  asleep: boolean
  // Kiedy serwer wykona zlecenie, jeśli nie od razu.
  later: string
  // Wolne środki razem z zyskiem na papierze i to, co z nich jest naprawdę poza pozycjami.
  cash: number
  own: number
  // Poziom margin call po wejściu tym zleceniem. shared: zamknie cały rachunek, a nie tylko tę pozycję.
  burnAt: (entry: number, long?: boolean) => { level: number; shared: boolean }
  out: boolean
  draft: Draft
  change: (part: Partial<Draft>) => void
  // Cena zlecenia stop albo limit. null: zwykłe zlecenie po bieżącym kursie.
  aim: number | null
  target: (price: number | null) => void
  open: (long: boolean) => void
  place: () => void
}
export const midIn =
  ({ quotes }: Pick<Scene, 'quotes'>): Mid =>
  ({ id }) =>
    quotes.get(id)?.price
// Wolne środki do pokazania. Zysk na papierze zmienia się co chwilę, więc liczy się w pełnych dolarach.
export function moneyOf(view: Pick<Scene, 'account' | 'quotes'>) {
  const own = Math.max(0, view.account.cash),
    free = freeOf(view.account, midIn(view))
  return { own, free: free > own ? Math.max(own, Math.floor(free)) : free }
}
export const part = (n?: number) =>
  n === undefined ? tr('Brak') : (n > 0 ? '+' : '') + point(Math.round(n * 1000) / 10) + '%'
// Kwota wkładu bez groszy, gdy jest okrągła.
export const whole = (n: number) => dollars(n, n % 1 ? 2 : 0)

const opening = ({ market }: Asset, { now }: Scene) => when(nextOpen(market!, now), now)
// Co jest nie tak ze źródłem kursu. Krypto idzie z innego miejsca niż reszta.
const trouble = ({ pair, market }: Asset, off: boolean) =>
  offline
    ? tr('Kopia bez internetu nie zna kursów')
    : pair
      ? off
        ? tr('Giełda Kraken nie odpowiada')
        : tr('Łączę się z giełdą Kraken')
      : off
        ? market === 'xyz'
          ? tr('Hyperliquid nie odpowiada')
          : tr('Yahoo Finance nie odpowiada')
        : tr('Czekam na świeży kurs z giełdy')
// Jednym zdaniem, dlaczego nie da się teraz kupić ani sprzedać.
export function whyClosed(asset: Asset, view: Scene) {
  const { open, feed } = view.quotes.get(asset.id)!
  if (!open && !offline) return tr`${markets[asset.market!].shut}. Otwarcie ${opening(asset, view)}.`
  return feed === 'on' ? '' : trouble(asset, feed === 'off') + '.'
}
export const sourceOf = ({ pair, market }: Pick<Asset, 'pair' | 'market'>) =>
  market === 'xyz' ? tr('Hyperliquid') : pair ? tr('giełdy Kraken') : tr('Yahoo Finance')
// Skąd jest kurs, który gracz widzi nad wykresem.
export function originOf(asset: Asset, view: View) {
  const { price, open, feed } = view.quotes.get(asset.id)!,
    lag = lagOf(asset) / 60_000
  if (feed === 'off' || (open && feed === 'wait')) return trouble(asset, feed === 'off')
  if (!price) return tr`Czekam na pierwszy kurs z ${sourceOf(asset)}`
  if (!open) return tr`Prawdziwy kurs, rynek ruszy ${opening(asset, view)}`
  if (lag) return tr`Prawdziwy kurs, opóźniony o ${lag} min`
  return tr`Prawdziwy kurs z ${sourceOf(asset)}`
}
// Rodzaj zlecenia wynika z tego, czy cena jest nad kursem, czy pod nim.
export const kindOf = (asset: Asset, long: boolean, aim: number, price: number) =>
  orderName({ long, above: aim > entryFor({ asset: asset.id, long }, price) })
// Cena, przy której zlecenie w przygotowaniu wejdzie.
export const entryOf = ({ asset, draft, aim, price }: Deal, long = draft.long) =>
  aim ?? (price && entryFor({ asset: asset.id, long }, price))
export const atPart = ({ asset, draft }: Deal, entry: number, share: number, long = draft.long) =>
  levelFor({ asset: asset.id, long, lever: draft.lever, entry }, share)
// O ile przesuwa cenę jedno kliknięcie plusa.
export const tickOf = ({ digits }: Asset, price: number) => {
  const raw = price * 0.0005,
    power = 10 ** Math.floor(Math.log10(raw))
  return Math.max(10 ** -digits, [1, 2, 5, 10].find((k) => k * power >= raw)! * power)
}
export const nudge = (asset: Asset, price: number, way: number) => {
  const tick = tickOf(asset, price)
  return Number(((Math.round(price / tick) + way) * tick).toFixed(asset.digits))
}
export const at = (asset: Asset, price: number) => quote(price, asset)

// Kursy z giełd docierają z opóźnieniem, więc serwer czeka na pierwszą cenę, która powstała po kliknięciu. Dzięki
// temu nikt nie zagra po cenie, którą zna już z innego źródła.
const laterOf = (asset: Asset) => {
  const lag = lagOf(asset) / 60_000
  return tr`Wejdzie po pierwszej cenie po kliknięciu, ${lag ? tr`czyli za około ${lag} min` : tr('zwykle w ciągu minuty')}.`
}

// Zlecenie w przygotowaniu na każdym instrumencie. placed: gracz właśnie złożył zlecenie stop albo limit.
export function useDeals(view: Scene, desk: Acts, placed: () => void) {
  const [draft, setDraft] = useState<Draft>({ long: true, stake: 1000, lever: 20 })
  // Zlecenie stop albo limit, które gracz właśnie ustawia na wykresie.
  const [aim, setAim] = useState<{ asset: string; price: number } | null>(null)
  const dealOf = (id: string): Deal => {
    const asset = assetOf(id),
      // Wybrana dźwignia zostaje w pamięci, a tu działa najwyższa dozwolona na tym instrumencie.
      own = { ...draft, lever: Math.min(draft.lever, Math.max(...leversOf(asset))) },
      { account } = view,
      { free, own: cash } = moneyOf(view),
      { price, open } = view.quotes.get(id)!,
      closed = whyClosed(asset, view)
    return {
      ...{ asset, price, closed, draft: own },
      asleep: !open,
      later: view.server && !instant(asset) ? laterOf(asset) : '',
      live: !closed && !view.waiting.has(id),
      cash: free,
      own: cash,
      out: !!account.out,
      burnAt: (entry, long = own.long) => {
        const stake = Math.min(draft.stake, free),
          mid = midIn(view),
          next = { ...own, long, stake, entry, asset: id, id: '', at: 0, seen: 0 }
        return burnOf({ cash: account.cash - stake, open: [next, ...account.open] }, next, (other) =>
          other.id === id && aim?.asset === id ? aim.price : mid(other),
        )
      },
      // Kroczący stop loss trzyma odstęp taki, jak wybrana strata.
      change: (part) =>
        setDraft((old) => {
          const next = { ...old, ...part }
          return next.trail ? { ...next, trail: next.sl! < 0 ? -next.sl! : undefined } : next
        }),
      aim: aim?.asset === id ? aim.price : null,
      target: (price) => setAim(price === null ? null : { asset: id, price }),
      open: (long) => desk.open({ ...own, long, asset: id, stake: Math.min(draft.stake, free) }),
      place: () => {
        if (!aim) return
        desk.place({ ...own, asset: id, stake: Math.min(draft.stake, free) }, aim.price)
        setAim(null)
        placed()
      },
    }
  }
  return { dealOf, drop: () => setAim(null) }
}
