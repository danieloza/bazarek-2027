import { bill, closePosition, fresh, openPosition, returnOf, worth, type Account, type Round } from './ledger'
import type { Asset, Candle } from './market'
import { ema } from './studies'
import { later, words } from '../lang'

// Rywale z rynku. To punkty odniesienia, a nie ludzie: każdy zaczyna rundę z tym samym rachunkiem co gracze i płaci
// ten sam spread i te same noce, a jego wynik liczy się z prawdziwych kursów.
export type MarkId = 'BTC' | 'W20' | 'XAU' | 'robot'
type Rival = { id: MarkId; asset: string; name: string; note: string; short: string }
const hold = later('Cały rachunek od początku rundy, bez dźwigni')
export const marks: Rival[] = words(
  [
    { id: 'BTC', asset: 'BTC', name: 'Kup i trzymaj Bitcoina', note: hold, short: 'trzymanie Bitcoina' },
    { id: 'W20', asset: 'W20', name: 'Kup i trzymaj WIG20', note: hold, short: 'trzymanie WIG20' },
    { id: 'XAU', asset: 'HLGOLD', name: 'Kup i trzymaj złoto', note: hold, short: 'trzymanie złota' },
    {
      ...{ id: 'robot', asset: 'BTC', name: 'Robot od średnich', short: 'robot od średnich' },
      note: 'Gra na Bitcoinie przecięcie średnich z 9 i 21 świec po 4 godziny, bez dźwigni',
    },
  ],
  'name',
  'note',
  'short',
)
export type Mark = Rival & { value: number; result: number }

const all = (account: Account, asset: string, long: boolean, price: number, t: number) =>
  openPosition(account, { asset, long, stake: account.cash, lever: 1 }, price, t)

// Kupuje za wszystko, gdy rynek pierwszy raz otworzy się w tej rundzie, i trzyma do końca.
export function holdOf(asset: Asset, list: Candle[], round: Round): Account | undefined {
  const first = list.find(({ t }) => t >= round.from && t < round.to)
  return first && all(fresh(round, round.from), asset.id, true, first.o, first.t)
}

export const ROBOT_STEP = 14_400
// Zawsze ma pozycję: na wzrost, gdy średnia z 9 świec jest nad średnią z 21, a na spadek, gdy jest pod nią.
// Decyduje po zamknięciu świecy, a kupuje i sprzedaje po otwarciu następnej.
export function robotOf(list: Candle[], round: Round): Account | undefined {
  const closes = list.map(({ c }) => c),
    fast = ema(closes, 9),
    slow = ema(closes, 21)
  let account = fresh(round, round.from)
  for (let i = 1; i < list.length; i++) {
    const { t, o } = list[i],
      [a, b] = [fast[i - 1], slow[i - 1]]
    if (t < round.from || t >= round.to) continue
    if (a === undefined || b === undefined) return undefined
    const [own] = account.open,
      long = a > b
    if (own?.long === long) continue
    if (own) account = closePosition(account, own.id, o, t, 'hand')
    account = all(account, 'BTC', long, o, t)
  }
  return account.open.length || account.closed.length ? account : undefined
}

// Wartość punktu odniesienia teraz, razem z nocami, które minęły od ostatniego ruchu.
export function markValue(account: Account, mid: (asset: Asset) => number | undefined, now: number) {
  const value = worth({ ...account, open: account.open.map((p) => bill(p, now)) }, mid)
  return { value, result: returnOf(value) }
}
