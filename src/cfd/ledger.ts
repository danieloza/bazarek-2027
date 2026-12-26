import { midnight } from '../stage'
import { assetOf, entryPrice, exitPrice, type Asset, type Span } from './market'

// Zasady rachunku. Każda pozycja ma osobny wkład, więc strata nigdy nie przekracza wkładu.
export const START = 10_000
// Najmniejszy wkład. Kto ma mniej i nie ma otwartej pozycji, ten wyzerował rachunek.
export const LEAST = 10
export const LEVERS = [1, 2, 5, 10, 20, 50, 100]
// Następna i poprzednia okrągła kwota wkładu, dla przycisków plus i minus. Krok rośnie razem z kwotą: od tysiąca
// po 500, od pięciu tysięcy po 1000, od dziesięciu tysięcy po 5000 i tak dalej.
const pace = (n: number) => {
  if (n < 1000) return n < 100 ? 10 : 100
  const size = 10 ** Math.floor(Math.log10(n))
  return n < 5 * size ? size / 2 : size
}
export const stakeUp = (n: number, cash: number) => Math.min(cash, (Math.floor(n / pace(n)) + 1) * pace(n))
export const stakeDown = (n: number) => {
  const by = pace(n - 0.01)
  return Math.max(LEAST, (Math.ceil(n / by) - 1) * by)
}
// Kwoty pod ręką. Od 50 000 $ wolnych środków rosną razem z rachunkiem.
export const handy = (cash: number) => {
  const unit = 100 * 10 ** Math.max(0, Math.floor(Math.log10(cash / 5000)))
  return [1, 5, 10, 25].map((n) => n * unit).filter((n) => n < cash)
}

export type Position = {
  id: string
  asset: string
  long: boolean
  stake: number
  lever: number
  entry: number
  at: number
  // Automatyczne zamknięcie jako część wkładu: sl -0.5 to strata połowy, tp 1 to podwojenie.
  sl?: number
  tp?: number
  // Do kiedy sprawdziliśmy, czy cena nie zamknęła tej pozycji.
  seen: number
  // O czym gracz już wie: że jest blisko margin call i jaki próg zysku przeszła pozycja.
  warned?: boolean
  peak?: number
}
// Zlecenie, które czeka, aż cena dojdzie do price. To kurs wejścia, razem ze spreadem. above mówi, czy leży
// nad ceną z chwili złożenia. Wkładu nie blokuje: jeśli zabraknie na niego środków, zlecenie przepada.
export type Pending = Omit<Position, 'entry'> & { price: number; above: boolean }
// Alarm odzywa się raz, gdy kurs dojdzie do price.
export type Alert = Pick<Pending, 'id' | 'asset' | 'price' | 'above' | 'at' | 'seen'>
// hand: zamknięcie przez gracza, burn: margin call, round: koniec miesiąca.
export type Reason = 'hand' | 'sl' | 'tp' | 'burn' | 'round'
export type Closed = Position & { exit: number; end: number; pnl: number; why: Reason }
export type Account = {
  round: string
  since: number
  cash: number
  open: Position[]
  orders: Pending[]
  // Najnowsze na początku.
  closed: Closed[]
  // Chwila wyzerowania rachunku.
  out?: number
}

// Runda trwa od pierwszego do ostatniego dnia miesiąca, według czasu w Polsce.
export type Round = { id: string; from: number; to: number }
const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
})
export function roundAt(time: number): Round {
  const { year, month } = Object.fromEntries(calendar.formatToParts(time).map((p) => [p.type, +p.value]))
  return {
    id: `${year}-${String(month).padStart(2, '0')}`,
    from: midnight(year, month),
    to: month === 12 ? midnight(year + 1, 1) : midnight(year, month + 1),
  }
}
export const fresh = (round: Round, now: number): Account => ({
  round: round.id,
  since: now,
  cash: START,
  open: [],
  orders: [],
  closed: [],
})

const way = (p: Pick<Position, 'long'>) => (p.long ? 1 : -1)
const cents = (n: number) => Math.round(n * 100) / 100
// Wynik pozycji przy danym kursie środkowym.
export const profit = (p: Position, mid: number) =>
  cents(
    Math.max(-p.stake, p.stake * p.lever * way(p) * (exitPrice(assetOf(p.asset), mid, p.long) / p.entry - 1)),
  )
// Kurs środkowy, przy którym wynik wynosi podaną część wkładu. Dla -1 to poziom margin call.
export function levelFor(p: Pick<Position, 'asset' | 'long' | 'lever' | 'entry'>, share: number) {
  const exit = p.entry * (1 + (way(p) * share) / p.lever)
  return exit / (1 - (way(p) * assetOf(p.asset).spread) / 2)
}
// Wynik jako część wkładu, bez dolnej granicy: -1 to margin call.
export const shareAt = (p: Pick<Position, 'asset' | 'long' | 'lever' | 'entry'>, mid: number) =>
  p.lever * way(p) * (exitPrice(assetOf(p.asset), mid, p.long) / p.entry - 1)
export type Order = Pick<Position, 'asset' | 'long' | 'stake' | 'lever' | 'sl' | 'tp'>
export const entryFor = (order: Pick<Order, 'asset' | 'long'>, mid: number) =>
  entryPrice(assetOf(order.asset), mid, order.long)

// seen: z jakiej chwili jest kurs mid. Kursy opóźnione są trochę starsze niż now.
export function openPosition(account: Account, order: Order, mid: number, now: number, seen = now): Account {
  const stake = cents(order.stake)
  if (!(mid > 0) || stake < LEAST || stake > account.cash) return account
  const position: Position = {
    ...order,
    stake,
    id: named(account, now),
    entry: entryFor(order, mid),
    at: now,
    seen,
  }
  return { ...account, cash: cents(account.cash - stake), open: [position, ...account.open] }
}

export function closePosition(account: Account, id: string, mid: number, end: number, why: Reason): Account {
  const position = account.open.find((p) => p.id === id)
  // Druga karta mogła już zamknąć tę samą pozycję.
  if (!position) return account
  const pnl = why === 'burn' ? -position.stake : profit(position, mid)
  const open = account.open.filter((p) => p !== position)
  const cash = cents(account.cash + position.stake + pnl)
  const exit = exitPrice(assetOf(position.asset), mid, position.long)
  return {
    ...account,
    cash,
    open,
    closed: [{ ...position, exit, end, pnl, why }, ...account.closed],
    out: !open.length && cash < LEAST ? end : undefined,
  }
}

const named = (account: Account, now: number) =>
  now.toString(36) + '-' + (account.open.length + account.orders.length + account.closed.length)
// Kurs środkowy, przy którym zlecenie wchodzi po swojej cenie.
const midFor = (order: Pick<Pending, 'asset' | 'long' | 'price'>) =>
  order.price / (1 + (way(order) * assetOf(order.asset).spread) / 2)
// Limit czeka na lepszą cenę niż teraz, a stop na wybicie w stronę, w którą gra gracz.
export const isStop = (order: Pick<Pending, 'long' | 'above'>) => order.long === order.above
export function placeOrder(
  account: Account,
  order: Order,
  price: number,
  mid: number,
  now: number,
  seen = now,
): Account {
  const stake = cents(order.stake)
  if (!(price > 0) || !(mid > 0) || stake < LEAST || stake > account.cash) return account
  const above = price > entryFor(order, mid)
  const pending: Pending = { ...order, stake, price, above, id: named(account, now), at: now, seen }
  return { ...account, orders: [pending, ...account.orders] }
}

// Cena wykonania poziomu, do którego kurs idzie w górę albo w dół. Gdy po przerwie cena otworzyła się
// już za nim, liczy się cena otwarcia, a nie sam poziom.
function reach({ high, low, open }: Span, level: number, up: boolean) {
  if (open !== undefined && (up ? open >= level : open <= level)) return open
  return (up ? high >= level : low <= level) ? level : undefined
}
// Pierwsze zdarzenie, które samo zamyka pozycję. Gdy w jednym odcinku mieści się i strata, i zysk,
// liczy się strata, bo nie wiemy, co było wcześniej.
export function firstHit(p: Position, path: Iterable<Span>) {
  const burn = levelFor(p, -1),
    sl = p.sl === undefined ? undefined : levelFor(p, p.sl),
    tp = p.tp === undefined ? undefined : levelFor(p, p.tp)
  for (const span of path) {
    const { t } = span
    if (t < p.at) continue
    const stop = sl === undefined ? undefined : reach(span, sl, !p.long),
      dead = reach(span, burn, !p.long),
      goal = tp === undefined ? undefined : reach(span, tp, p.long)
    // Stop loss leży bliżej niż margin call, więc zadziałał pierwszy, chyba że cena przeskoczyła oba naraz.
    if (stop !== undefined && stop !== dead) return { t, mid: stop, why: 'sl' as const }
    if (dead !== undefined) return { t, mid: dead, why: 'burn' as const }
    if (goal !== undefined) return { t, mid: goal, why: 'tp' as const }
  }
  return null
}
// Kiedy kurs pierwszy raz dojdzie do ceny zlecenia albo alarmu.
export function firstTouch(item: Pending | Alert, path: Iterable<Span>) {
  const level = 'stake' in item ? midFor(item) : item.price
  for (const span of path) {
    if (span.t < item.at) continue
    const mid = reach(span, level, item.above)
    if (mid !== undefined) return { t: span.t, mid }
  }
  return null
}

export type Event =
  | { kind: 'close'; trade: Closed }
  | { kind: 'fill'; order: Pending; trade: Position }
  | { kind: 'reject'; order: Pending; t: number }
// Przeprowadza rachunek przez drogę cen, od najwcześniejszego zdarzenia. Pozycja zamknięta wcześniej
// zwalnia środki na zlecenie, które wykona się później.
export function advance(account: Account, paths: Map<string, Span[]>, tell: (event: Event) => void): Account {
  const closings = new Map<string, ReturnType<typeof firstHit>>()
  const fills = new Map<string, ReturnType<typeof firstTouch>>()
  const once = <T extends Position | Pending, Hit>(
    known: Map<string, Hit>,
    item: T,
    look: (item: T, path: Span[]) => Hit,
  ) => {
    let hit = known.get(item.id)
    if (hit === undefined) known.set(item.id, (hit = look(item, paths.get(item.asset) ?? [])))
    return hit
  }
  for (;;) {
    let first: { t: number; run: () => void } | undefined
    const offer = (t: number, run: () => void) => {
      if (!first || t < first.t) first = { t, run }
    }
    for (const p of account.open) {
      const hit = once(closings, p, firstHit)
      if (hit)
        offer(hit.t, () => {
          account = closePosition(account, p.id, hit.mid, hit.t, hit.why)
          tell({ kind: 'close', trade: account.closed[0] })
        })
    }
    for (const order of account.orders) {
      const hit = once(fills, order, firstTouch)
      if (!hit) continue
      offer(hit.t, () => {
        const waiting = { ...account, orders: account.orders.filter((other) => other !== order) }
        const { asset, long, stake, lever, sl, tp } = order
        // Reszta tego samego odcinka mogła być przed wykonaniem, więc pozycja liczy się od następnego.
        account = openPosition(waiting, { asset, long, stake, lever, sl, tp }, hit.mid, hit.t + 1)
        if (account === waiting) tell({ kind: 'reject', order, t: hit.t })
        else tell({ kind: 'fill', order, trade: account.open[0] })
      })
    }
    if (!first) return account
    first.run()
  }
}

// Cały majątek: wolne środki, wkłady i bieżący wynik. Bez kursu pozycja liczy się po cenie otwarcia.
export const worth = (account: Pick<Account, 'cash' | 'open'>, mid: (asset: Asset) => number | undefined) =>
  account.open.reduce((sum, p) => {
    const price = mid(assetOf(p.asset))
    return sum + p.stake + (price ? profit(p, price) : 0)
  }, account.cash)
export const returnOf = (value: number) => (value / START - 1) * 100
