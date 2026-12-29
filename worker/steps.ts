import {
  closePosition,
  freeOf,
  guardPosition,
  leversOf,
  openPosition,
  placeOrder,
  shiftOrder,
  type Account,
  type Guard,
  type Mid,
  type Order,
} from '../src/cfd/ledger'
import { assetOf } from '../src/cfd/market'
import type { Command, Refusal, Step } from '../src/cfd/wire'

// Serwer nie ufa niczemu, co przyszło z przeglądarki. Z polecenia zostają tylko znane pola w dozwolonych granicach,
// a wszystko inne odpada.
type Raw = Record<string, unknown>
const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const number = (value: unknown, from: number, to: number) =>
  typeof value === 'number' && value >= from && value <= to ? value : undefined
const name = (value: unknown) =>
  typeof value === 'string' && /^[\w/-]{1,40}$/.test(value) ? value : undefined
const PRICE = [1e-9, 1e9] as const

// Pole, którego nie ma, jest w porządku. Pole z niedozwoloną wartością psuje całe polecenie.
function optional(raw: Raw, key: string, from: number, to: number, bad: () => void) {
  if (raw[key] === undefined) return undefined
  const value = number(raw[key], from, to)
  if (value === undefined) bad()
  return value
}
function orderOf(raw: unknown): Order | undefined {
  const asset = isRaw(raw) && typeof raw.asset === 'string' && assetOf(raw.asset)
  if (!isRaw(raw) || !asset || asset.old || typeof raw.long !== 'boolean') return
  const stake = number(raw.stake, 0, 1e12),
    lever = leversOf(asset).find((n) => n === raw.lever)
  let wrong = false
  const bad = () => void (wrong = true)
  const sl = optional(raw, 'sl', -0.99, -0.001, bad),
    tp = optional(raw, 'tp', 0.001, 1000, bad),
    trail = optional(raw, 'trail', 0.01, 1, bad)
  if (stake === undefined || !lever || wrong) return
  return { asset: asset.id, long: raw.long, stake, lever, sl, tp, trail }
}
export function stepOf(raw: unknown): Step | undefined {
  if (!isRaw(raw)) return
  const { kind } = raw
  if (kind === 'open' || kind === 'place') {
    const order = orderOf(raw.order)
    if (!order) return
    if (kind === 'open') return { kind, order }
    const price = number(raw.price, ...PRICE)
    return price === undefined ? undefined : { kind, order, price }
  }
  const id = name(raw.id)
  if (!id) return
  if (kind === 'cancel') return { kind, id }
  if (kind === 'shift') {
    const price = number(raw.price, ...PRICE)
    return price === undefined ? undefined : { kind, id, price }
  }
  if (kind === 'close') {
    if (raw.part === undefined) return { kind, id }
    const part = number(raw.part, 0.01, 1)
    return part === undefined ? undefined : { kind, id, part }
  }
  if (kind === 'guard' && isRaw(raw.change)) {
    const change: { sl?: number | null; tp?: number | null; trail?: number | null } = {}
    const limits = { sl: [-0.99, 1000], tp: [-1, 1000], trail: [0.01, 1000] } as const
    for (const key of ['sl', 'tp', 'trail'] as const) {
      const value = raw.change[key],
        [from, to] = limits[key]
      if (value === undefined) continue
      const found = value === null ? null : number(value, from, to)
      if (found === undefined) return
      change[key] = found
    }
    return { kind, id, change }
  }
}
export function commandOf(raw: unknown): Command | undefined {
  if (isRaw(raw) && raw.kind === 'again') return { kind: raw.kind }
  const id = isRaw(raw) && raw.kind === 'check' && name(raw.id)
  return id ? { kind: 'check', id } : stepOf(raw)
}

// Instrument, którego dotyczy polecenie.
export function assetIn(
  step: Exclude<Command, { kind: 'again' }>,
  { open, orders }: Pick<Account, 'open' | 'orders'>,
) {
  if ('order' in step) return step.order.asset
  return (open.find(({ id }) => id === step.id) ?? orders.find(({ id }) => id === step.id))?.asset
}

// Kurs, po którym gracz kupuje albo sprzedaje kryptowalutę: gorszy dla niego z dwóch, ostatniej transakcji i środka ofert.
// Rzadko handlowana moneta potrafi stać kilka minut, gdy rynek już odjechał, a bez tego dałoby się na tym zarobić.
export function fairPrice(
  step: Extract<Step, { kind: 'open' | 'close' }>,
  { open }: Pick<Account, 'open'>,
  last: number,
  middle: number,
) {
  const buys = step.kind === 'open' ? step.order.long : !open.find(({ id }) => id === step.id)?.long
  return buys ? Math.max(last, middle) : Math.min(last, middle)
}

// Wolne środki rosną i maleją razem z zyskiem otwartych pozycji, a kurs mógł się ruszyć już po kliknięciu.
// Kto prosił o odrobinę za dużo, ten dostaje tyle, ile jest.
export function fitted(account: Account, order: Order, mids: Mid): Order {
  const free = freeOf(account, mids)
  return free > account.cash && order.stake > free && order.stake <= free * 1.05
    ? { ...order, stake: free }
    : order
}

// Wykonuje polecenie po podanym kursie. mids to ostatnie kursy wszystkich instrumentów. Zwraca nowy rachunek albo
// powód odmowy.
export function act(account: Account, step: Step, mid: number, now: number, mids: Mid): Account | Refusal {
  switch (step.kind) {
    case 'open': {
      const next = openPosition(account, fitted(account, step.order, mids), mid, now, now, mids)
      return next === account ? 'srodki' : next
    }
    case 'place': {
      const next = placeOrder(account, fitted(account, step.order, mids), step.price, mid, now, now, mids)
      return next === account ? 'srodki' : next
    }
    case 'close': {
      const next = closePosition(account, step.id, mid, now, 'hand', step.part)
      return next === account ? 'brak' : next
    }
    case 'guard': {
      if (!account.open.some(({ id }) => id === step.id)) return 'brak'
      const change = Object.fromEntries(
        Object.entries(step.change).map(([key, value]) => [key, value ?? undefined]),
      ) as Guard
      return guardPosition(account, step.id, change, mid)
    }
    case 'shift':
      if (!account.orders.some(({ id }) => id === step.id)) return 'brak'
      return shiftOrder(account, step.id, step.price, mid, now)
    case 'cancel':
      if (!account.orders.some(({ id }) => id === step.id)) return 'brak'
      return { ...account, orders: account.orders.filter(({ id }) => id !== step.id) }
  }
}
