import type { View } from './engine'
import { orderName } from './engine'
import { offline } from './feed'
import { dollars, quote, when } from './format'
import { lagOf, markets, nextOpen } from './hours'
import { entryFor, levelFor, type Order } from './ledger'
import type { Asset } from './market'

// Zlecenie w przygotowaniu. Formularz, przyciski na wykresie i przeciągane linie zmieniają to samo.
export type Draft = Omit<Order, 'asset'>
export type Deal = {
  asset: Asset
  price?: number
  // Czy na tym instrumencie da się teraz handlować, a jeśli nie, to dlaczego. asleep: rynek jest zamknięty.
  live: boolean
  closed: string
  asleep: boolean
  cash: number
  out: boolean
  draft: Draft
  change: (part: Partial<Draft>) => void
  // Cena zlecenia stop albo limit. null: zwykłe zlecenie po bieżącym kursie.
  aim: number | null
  target: (price: number | null) => void
  open: (long: boolean) => void
  place: () => void
}
export const part = (n?: number) =>
  n === undefined ? 'Brak' : (n > 0 ? '+' : '') + String(Math.round(n * 1000) / 10).replace('.', ',') + '%'
// Kwota wkładu bez groszy, gdy jest okrągła.
export const whole = (n: number) => dollars(n, n % 1 ? 2 : 0)

const opening = ({ market }: Asset, { now }: View) => when(nextOpen(market!, now), now)
// Co jest nie tak ze źródłem kursu. Krypto idzie z innego miejsca niż reszta.
const trouble = ({ pair }: Asset, off: boolean) =>
  offline
    ? 'Kopia bez internetu nie zna kursów'
    : pair
      ? off
        ? 'Giełda Kraken nie odpowiada'
        : 'Łączę się z giełdą Kraken'
      : off
        ? 'Yahoo Finance nie odpowiada'
        : 'Czekam na świeży kurs z giełdy'
// Jednym zdaniem, dlaczego nie da się teraz kupić ani sprzedać.
export function whyClosed(asset: Asset, view: View) {
  const { open, feed } = view.quotes.get(asset.id)!
  if (!open && !offline) return `${markets[asset.market!].shut}. Otwarcie ${opening(asset, view)}.`
  return feed === 'on' ? '' : trouble(asset, feed === 'off') + '.'
}
export const sourceOf = ({ pair }: { pair?: string }) => (pair ? 'giełdy Kraken' : 'Yahoo Finance')
// Skąd jest kurs, który gracz widzi nad wykresem.
export function originOf(asset: Asset, view: View) {
  const { price, open, feed } = view.quotes.get(asset.id)!,
    lag = lagOf(asset) / 60_000
  if (feed === 'off' || (open && feed === 'wait')) return trouble(asset, feed === 'off')
  if (!price) return `Czekam na pierwszy kurs z ${sourceOf(asset)}`
  if (!open) return `Prawdziwy kurs, rynek ruszy ${opening(asset, view)}`
  if (lag) return `Prawdziwy kurs, opóźniony o ${lag} min`
  return `Prawdziwy kurs z ${sourceOf(asset)}`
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
