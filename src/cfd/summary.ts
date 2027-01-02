import { START, triesOf, type Account, type Closed } from './ledger'
import { assetOf } from './market'

export type Point = { t: number; value: number }
export type Share = { asset: string; count: number; wins: number; pnl: number }
export type Summary = {
  count: number
  wins: number
  // Jaki procent zamkniętych pozycji przyniósł zysk.
  rate?: number
  // Średni zysk i średnia strata jednej pozycji.
  win?: number
  loss?: number
  best?: Closed
  worst?: Closed
  // Największy spadek od szczytu w procentach, w każdym podejściu osobno.
  drop: number
  // Ile zabrały spready i noce, także na otwartych pozycjach.
  spread: number
  nights: number
  // Jak długo średnio trwała pozycja.
  held?: number
  assets: Share[]
  // Stan rachunku po każdym zamknięciu, a na końcu teraz.
  curve: Point[]
  tries: number
}
const sum = (list: number[]) => list.reduce((all, n) => all + n, 0)
const mean = (list: number[]) => (list.length ? sum(list) / list.length : undefined)

// Rachunek po każdym zamknięciu, a na końcu teraz, i największy spadek od szczytu. Zamknięcia mogą być w dowolnej
// kolejności.
export function curveOf(
  closed: Pick<Closed, 'end' | 'pnl'>[],
  { since, again = [] }: Pick<Account, 'since' | 'again'>,
  value: number,
  now: number,
) {
  const curve: Point[] = [{ t: since, value: START }]
  let cash = START,
    peak = START,
    drop = 0
  // Kto grał zyskiem, u tego suma zamkniętych pozycji bywa przez chwilę poniżej zera. Na wykresie to zero.
  const mark = (t: number, to: number) => {
    cash = to
    const shown = Math.max(0, cash)
    peak = Math.max(peak, shown)
    drop = Math.max(drop, (1 - shown / peak) * 100)
    curve.push({ t, value: shown })
  }
  const events = [
    ...closed.map(({ end, pnl }) => ({ t: end, run: () => mark(end, cash + pnl) })),
    ...again.map((t) => ({
      t,
      run: () => {
        peak = START
        mark(t, START)
      },
    })),
  ].sort((a, b) => a.t - b.t)
  for (const { run } of events) run()
  mark(now, value)
  return { curve, drop }
}
// Ile zamknięć przyniosło zysk, a ile stratę, i po ile.
export function formOf(closed: Pick<Closed, 'pnl'>[]) {
  const won = closed.filter(({ pnl }) => pnl > 0),
    lost = closed.filter(({ pnl }) => pnl <= 0)
  return {
    count: closed.length,
    wins: won.length,
    rate: closed.length ? (won.length / closed.length) * 100 : undefined,
    win: mean(won.map(({ pnl }) => pnl)),
    loss: mean(lost.map(({ pnl }) => pnl)),
  }
}

// Podsumowanie rundy. Wszystko wynika z historii rachunku, więc nie trzeba niczego dodatkowo zapisywać.
export function summaryOf(account: Account, value: number, now: number): Summary {
  const { open, closed } = account,
    { curve, drop } = curveOf(closed, account, value, now)
  const shares = new Map<string, Share>()
  for (const { asset, pnl } of closed) {
    const own = shares.get(asset) ?? { asset, count: 0, wins: 0, pnl: 0 }
    shares.set(asset, {
      asset,
      count: own.count + 1,
      wins: own.wins + (pnl > 0 ? 1 : 0),
      pnl: own.pnl + pnl,
    })
  }
  const spreadOf = ({ asset, stake, lever }: { asset: string; stake: number; lever: number }) =>
    stake * lever * assetOf(asset).spread
  const ranked = [...closed].sort((a, b) => b.pnl - a.pnl)
  return {
    ...formOf(closed),
    best: ranked[0],
    worst: ranked[ranked.length - 1],
    drop,
    // Otwarta pozycja zapłaciła dopiero połowę spreadu, przy wejściu.
    spread: sum(closed.map(spreadOf)) + sum(open.map(spreadOf)) / 2,
    nights: sum([...closed, ...open].map(({ paid = 0, stake }) => paid * stake)),
    held: mean(closed.map(({ at, end }) => end - at)),
    assets: [...shares.values()].sort((a, b) => b.pnl - a.pnl),
    curve,
    tries: triesOf(account),
  }
}
