import { burnOf, freeOf, profit, running, worth, type Account, type Mid, type Position } from './ledger'
import { assetOf, type Asset } from './market'

// Jedna otwarta pozycja po bieżącym kursie.
export type Spot = {
  p: Position
  asset: Asset
  price?: number
  pnl: number
  // Poziom margin call. shared: zamknie się cały rachunek, a nie tylko ta pozycja.
  level: number
  shared: boolean
  // Ile procent ceny brakuje do margin call. Bez kursu i bez takiego poziomu nie wiadomo.
  far?: number
}

// W jakiej sytuacji jest czyjś rachunek: ile jest wolne, ile stoi w pozycjach, jaką kwotą obraca i co jest najbliżej
// margin call. Liczy to przeglądarka z pozycji, które widzi każdy, i z tych samych kursów co resztę gry.
export function situationOf(account: Pick<Account, 'cash' | 'open'>, mid: Mid) {
  const spots = account.open.map((p): Spot => {
    const asset = assetOf(p.asset),
      price = mid(asset),
      { level, shared } = burnOf(account, p, mid)
    return {
      ...{ p, asset, price, level, shared, pnl: price ? profit(p, price) : 0 },
      far: price && level > 0 ? Math.abs(level / price - 1) * 100 : undefined,
    }
  })
  // Bez kursu kwota w grze liczy się po cenie otwarcia.
  const sizes = spots.map(({ p, price = p.entry }) => (p.stake * p.lever * price) / p.entry),
    gross = sizes.reduce((sum, n) => sum + n, 0),
    long = spots.reduce((sum, { p }, i) => sum + (p.long ? sizes[i] : 0), 0),
    value = worth(account, mid)
  return {
    spots,
    value,
    free: freeOf(account, mid),
    staked: account.open.reduce((sum, p) => sum + p.stake, 0),
    pnl: running(account, mid),
    gross,
    // Ile razy kwota w grze jest większa od rachunku.
    leverage: value > 0 ? gross / value : undefined,
    // Jaka część kwoty w grze zarabia na wzroście.
    long: gross ? long / gross : undefined,
    nearest: spots.reduce<Spot | undefined>(
      (best, spot) => (spot.far !== undefined && !(best && best.far! <= spot.far) ? spot : best),
      undefined,
    ),
  }
}
// Z czego składa się rachunek: każda pozycja warta tyle, ile zostałoby po zamknięciu, i pieniądze poza pozycjami.
export function partsOf({ cash }: Pick<Account, 'cash'>, spots: Spot[]) {
  const parts = spots.map(({ p, pnl }) => ({
      id: p.id,
      asset: p.asset,
      pnl,
      size: Math.max(0, p.stake + pnl),
    })),
    own = Math.max(0, cash),
    all = parts.reduce((sum, { size }) => sum + size, own)
  return all
    ? { free: own / all, parts: parts.map((part) => ({ ...part, size: part.size / all })) }
    : { free: 1, parts: [] }
}
