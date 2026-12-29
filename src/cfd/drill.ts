import { load, store } from '../model'
import type { Quote } from './engine'
import { history } from './feed'
import { gain, quote } from './format'
import {
  advance,
  closePosition,
  fresh,
  guardPosition,
  openPosition,
  placeOrder,
  returnOf,
  shiftOrder,
  worth,
  type Account,
  type Event,
  type Guard,
  type Order,
} from './ledger'
import { assetOf, entryPrice, exitPrice, type Asset, type Candle, type Span } from './market'
import { tr, words } from '../lang'

// Trening na historii: prawdziwe świece odsłaniane po kolei i osobny rachunek, który nie dotyka rundy.
// Zasady są te same co w grze, bo liczy je ten sam ledger.ts.

// Tyle świec widać na początku, tyle trwa trening i tyle musi go zostać co najmniej.
export const LEAD = 120
export const LENGTH = 150
export const LEAST_LEFT = 40
export const tempos: [number, string][] = words([
  [9e5, '15 min'],
  [36e5, '1 godz.'],
  [144e5, '4 godz.'],
  [864e5, '1 dzień'],
])
// Historia instrumentu bez świecy, która jeszcze trwa.
export const tapeOf = async (asset: Asset, step: number, now = Date.now()) =>
  (await history(asset, step / 1000, now - 720 * step)).filter(({ t }) => t + step <= now)

// Od której do której świecy można zacząć. Bez wartości historia jest za krótka.
export const spanOf = (tape: Candle[]) =>
  tape.length >= LEAD + LEAST_LEFT ? { first: LEAD, last: tape.length - LEAST_LEFT } : undefined
export function anyStart(tape: Candle[], random = Math.random) {
  const span = spanOf(tape)
  return span && span.first + Math.floor(random() * (span.last - span.first + 1))
}
const dayName = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' })
// Dzień w Polsce, na przykład 2026-03-09.
export const dayId = (t: number) => dayName.format(t)
// Pierwsza świeca wybranego dnia, a w dzień bez handlu następna po nim.
export function startOn(tape: Candle[], day: string) {
  const span = spanOf(tape)
  if (!span) return
  const i = tape.findIndex(({ t }) => dayId(t) >= day)
  return Math.max(span.first, Math.min(span.last, i < 0 ? span.last : i))
}

export type Said = { id: number; tone: 'plus' | 'minus' | 'plain'; text: string }
export type Result = { asset: string; step: number; from: number; to: number; result: number; hold: number }
const KEY = 'cfd.trening'
export const results = () => load<Result[]>(KEY, [])

const spoken = (event: Event, asset: Asset): Omit<Said, 'id'> => {
  if (event.kind === 'reject')
    return { tone: 'minus', text: tr('Zlecenie przepadło, bo zabrakło wolnych środków.') }
  if (event.kind === 'fill')
    return { tone: 'plain', text: tr`Zlecenie weszło po ${quote(event.trade.entry, asset)}.` }
  const { why, pnl } = event.trade
  const what = {
    sl: tr('Stop loss'),
    tp: tr('Take profit'),
    burn: tr('Margin call'),
    sunk: tr('Margin call rachunku'),
    hand: '',
    round: '',
  }[why]
  return { tone: pnl > 0 ? 'plus' : 'minus', text: `${what}: ${gain(pnl, 2)}.` }
}

export function createDrill(asset: Asset, step: number, tape: Candle[], start: number) {
  const end = Math.min(tape.length, start + LENGTH),
    key = asset.id
  let shown = start,
    over = false,
    said: Said | undefined,
    serial = 0
  // Chwila, w której skończyła się ostatnia odsłonięta świeca. Następna mogła zacząć się dopiero po weekendzie.
  const now = () => tape[shown - 1].t + step,
    price = () => tape[shown - 1].c,
    // Data w podsumowaniu to pierwsza odsłonięta świeca, a nie koniec tej sprzed weekendu.
    began = tape[start].t,
    first = price()
  let account: Account = fresh({ id: 'trening', from: began, to: tape[end - 1].t + step }, now())
  const tell = (event: Omit<Said, 'id'>) => (said = { id: ++serial, ...event })
  const listeners = new Set<() => void>()

  const look = () => {
    const value = worth(account, price),
      mid = price()
    return {
      asset,
      step,
      list: tape.slice(0, shown),
      now: now(),
      began,
      account,
      value,
      result: returnOf(value),
      // Ile dałoby kupno na początku treningu za cały rachunek, bez dźwigni.
      hold: (exitPrice(asset, mid, true) / entryPrice(asset, first, true) - 1) * 100,
      done: shown - start,
      total: end - start,
      over,
      said,
      alerts: [],
      waiting: new Set<string>(),
      quotes: new Map<string, Quote>([
        [key, { price: mid, day: (mid / first - 1) * 100, open: true, feed: 'on' }],
      ]),
    }
  }
  let view = look()
  const publish = () => {
    view = look()
    listeners.forEach((notify) => notify())
  }
  // Każdy ruch gracza dzieje się po cenie zamknięcia ostatniej odsłoniętej świecy.
  const act = (change: () => Account) => {
    if (over) return
    const next = change()
    if (next === account) return
    account = next
    publish()
  }
  const finish = () => {
    if (over) return
    for (const { id } of account.open) account = closePosition(account, id, price(), now(), 'round')
    account = { ...account, orders: [] }
    over = true
    publish()
    const { result, hold } = view
    // Bez odsłoniętej świecy nie było treningu.
    if (shown > start)
      store(KEY, [{ asset: key, step, from: began, to: now(), result, hold }, ...results()].slice(0, 8))
  }
  return {
    asset,
    step,
    start,
    tape,
    view: () => view,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => void listeners.delete(notify)
    },
    // Odsłania następną świecę i przeprowadza przez nią rachunek.
    next() {
      if (over) return
      const last = price(),
        { t, o, h, l, c } = tape[shown++]
      const path: Span[] = [{ t, high: h, low: l, open: o, close: c }]
      account = advance(
        account,
        new Map([[key, path]]),
        (event) => tell(spoken(event, asset)),
        () => last,
      )
      if (shown >= end || account.out) finish()
      else publish()
    },
    finish,
    open: (order: Order) => act(() => openPosition(account, order, price(), now(), now(), price)),
    place: (order: Order, at: number) =>
      act(() => placeOrder(account, order, at, price(), now(), now(), price)),
    shift: (id: string, at: number) => act(() => shiftOrder(account, id, at, price(), now())),
    cancel: (id: string) =>
      act(() => ({ ...account, orders: account.orders.filter((order) => order.id !== id) })),
    guard: (id: string, change: Guard) => act(() => guardPosition(account, id, change, price())),
    close: (id: string, part?: number) => act(() => closePosition(account, id, price(), now(), 'hand', part)),
  }
}
export type Drill = ReturnType<typeof createDrill>
export type DrillView = ReturnType<Drill['view']>
