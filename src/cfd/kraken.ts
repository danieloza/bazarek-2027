import { load, store } from '../model'
import { assets, played, type Candle } from './market'
import { insist, offline, wait, type Hours, type Stats, type Status } from './net'

// Prawdziwe kursy kryptowalut: publiczne dane giełdy Kraken, bez kluczy i bez kosztów.
// Historia przychodzi zwykłym zapytaniem, a bieżący kurs z każdą transakcją przez WebSocket.
const API = 'https://api.kraken.com/0/public/OHLC'
const LIVE = 'wss://ws.kraken.com/v2'
const HOUR = 36e5
const pairs = assets.flatMap((a) => a.pair ?? [])
// Kursy godzin są potrzebne tylko tam, gdzie grają rywale.
const known = played.flatMap((a) => a.pair ?? [])

let status: Status = offline ? 'off' : 'wait'
export const krakenStatus = () => status

// high i low obejmują wszystko od ostatniego sprawdzenia pozycji, żeby nie zgubić krótkiego skoku ceny.
type Tick = { price: number; high: number; low: number }
const ticks = new Map<string, Tick>()
export const pairPrice = (pair: string) => ticks.get(pair)?.price
export function takeRanges() {
  const ranges = new Map<string, { high: number; low: number }>()
  for (const [pair, tick] of ticks) {
    ranges.set(pair, { high: tick.high, low: tick.low })
    tick.high = tick.low = tick.price
  }
  return ranges
}
function put(pair: string, price: number) {
  if (!(price > 0)) return
  const tick = ticks.get(pair)
  if (!tick) ticks.set(pair, { price, high: price, low: price })
  else {
    tick.price = price
    tick.high = Math.max(tick.high, price)
    tick.low = Math.min(tick.low, price)
  }
}

const stats = new Map<string, Stats>()
export const pairStats = (pair: string) => stats.get(pair)
// Ile milisekund wraca odpowiedź giełdy.
let delay: number | undefined
export const krakenDelay = () => (status === 'on' ? delay : undefined)

// Seria zapytań naraz wygląda dla giełdy jak atak, więc idą najwyżej po dwa.
let busy = 0
const line: (() => void)[] = []
async function inTurn<T>(job: () => Promise<T>) {
  if (busy > 1) await new Promise<void>((go) => line.push(go))
  busy++
  try {
    return await job()
  } finally {
    busy--
    line.shift()?.()
  }
}

// Sekundy, otwarcie, najwyżej, najniżej i zamknięcie.
type Raw = [number, string, string, string, string]
// Świece od chwili from do teraz. step w sekundach, taki jak w stepFor albo doba.
// Giełda oddaje najwyżej 720 ostatnich, więc lista może zacząć się później niż from.
export async function pairHistory(pair: string, step: number, from: number): Promise<Candle[]> {
  if (offline) throw Error('Bez internetu nie ma kursów z giełdy.')
  // W historii bitcoin i dogecoin mają na tej giełdzie starsze skróty.
  const name = pair.replace('BTC', 'XBT').replace('DOGE', 'XDG').replace('/', ''),
    since = Math.floor(from / 1000 / step) * step - 1
  return inTurn(async () => {
    const answer = await fetch(`${API}?pair=${name}&interval=${step / 60}&since=${since}`, {
      signal: AbortSignal.timeout(9000),
    })
    const { result = {} } = (await answer.json()) as { result?: Record<string, Raw[] | number> }
    const list = Object.values(result).find((part) => typeof part === 'object')
    if (!list?.length) throw Error('Giełda nie podała kursów.')
    return list.map(([t, o, h, l, c]) => ({ t: t * 1000, o: +o, h: +h, l: +l, c: +c }))
  })
}
const listeners = new Set<() => void>()
const tell = (next: Status) => {
  if (next === status) return
  status = next
  listeners.forEach((notify) => notify())
}
type Trade = { symbol: string; price: number }
type Ticker = { symbol: string; last: number; low: number; high: number; change_pct: number }
type Message =
  | { method: string; channel?: undefined }
  | { method?: undefined; channel: 'trade'; data: Trade[] }
  | { method?: undefined; channel: 'ticker'; type: string; data: Ticker[] }
  | { method?: undefined; channel: 'heartbeat' | 'status' }
let socket: WebSocket | undefined,
  retry: ReturnType<typeof setTimeout> | undefined,
  silence: ReturnType<typeof setTimeout> | undefined,
  probe: ReturnType<typeof setInterval> | undefined,
  asked = 0,
  failures = 0
function open() {
  if (offline) return
  clearTimeout(retry)
  const own = (socket = new WebSocket(LIVE))
  const lose = () => {
    if (socket !== own) return
    socket = undefined
    clearTimeout(silence)
    clearInterval(probe)
    own.close()
    tell('off')
    // Kolejne próby coraz rzadziej, najwyżej co pół minuty.
    retry = setTimeout(open, Math.min(30_000, 1000 * 2 ** failures++))
  }
  // Giełda odzywa się co sekundę. Cisza znaczy, że połączenie padło, choć przeglądarka jeszcze o tym nie wie.
  const listening = () => {
    clearTimeout(silence)
    silence = setTimeout(lose, 8000)
  }
  listening()
  own.onclose = lose
  own.onopen = () => {
    const say = (message: object) => own.send(JSON.stringify(message))
    const ping = () => {
      asked = performance.now()
      say({ method: 'ping' })
    }
    // Kurs na wejściu przychodzi z podsumowaniem doby. Bez tego giełda przysłałaby po 50 starych transakcji
    // z każdej pary, razem prawie megabajt.
    for (const channel of ['trade', 'ticker'])
      say({ method: 'subscribe', params: { channel, symbol: pairs, snapshot: channel === 'ticker' } })
    ping()
    clearInterval(probe)
    probe = setInterval(ping, 5000)
  }
  own.onmessage = ({ data }) => {
    if (socket !== own) return
    listening()
    const message = JSON.parse(data) as Message
    if (message.method === 'pong') delay = Math.round(performance.now() - asked)
    if (message.channel === 'ticker')
      for (const { symbol, last, low, high, change_pct } of message.data) {
        stats.set(symbol, { low, high, change: change_pct })
        if (message.type === 'snapshot') put(symbol, last)
      }
    else if (message.channel === 'trade') for (const { symbol, price } of message.data) put(symbol, price)
    else return
    failures = 0
    tell('on')
  }
}
// Połączenie działa, dopóki ktoś z niego korzysta.
export function joinKraken(notify: () => void) {
  if (!listeners.size) open()
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (listeners.size || offline) return
    clearTimeout(retry)
    clearTimeout(silence)
    clearInterval(probe)
    const old = socket
    socket = undefined
    old?.close()
    status = 'wait'
  }
}

// Giełda pamięta godziny tylko z 30 dni. Raz poznane zostają więc w przeglądarce, żeby wynik zakończonej
// rundy już się nie zmieniał.
const KEPT = 'cfd-kursy'
type Kept = Record<string, Record<string, number>>
export function keptHours() {
  const hours: Hours = new Map()
  for (const [pair, list] of Object.entries(load<Kept>(KEPT, {}))) {
    const opens = new Map(
      Object.entries(list).map(([hour, price]): [number, number] => [+hour * HOUR, price]),
    )
    if (opens.size) hours.set(pair, { last: Math.max(...opens.keys()), opens })
  }
  return hours
}
function keep(hours: Hours) {
  const since = Date.now() - 63 * 24 * HOUR,
    list: Kept = {}
  for (const pair of known)
    if (hours.has(pair))
      list[pair] = Object.fromEntries(
        [...hours.get(pair)!.opens].filter(([t]) => t > since).map(([t, price]) => [t / HOUR, price]),
      )
  store(KEPT, list)
}
// Dociąga brakujące godziny od from do teraz. Nie czeka dłużej niż kilka sekund, bo reszta gry działa bez nich.
// Odpowiada, czy zna już wszystkie pary rywali co do ostatniej godziny.
export async function learnPairs(hours: Hours, from: number) {
  const now = Math.floor(Date.now() / HOUR) * HOUR
  const reaches = (pair: string) => Math.min(...(hours.get(pair)?.opens.keys() ?? [])) <= from
  const ready = (pair: string) => reaches(pair) && hours.get(pair)!.last >= now
  const learn = async (pair: string) => {
    const since = reaches(pair) ? hours.get(pair)!.last : from
    const list = await pairHistory(pair, 3600, since)
    // Dalej niż 30 dni wstecz sięgają dopiero świece czterogodzinne.
    const older = list[0].t > since ? await pairHistory(pair, 14400, since) : []
    const own = hours.get(pair) ?? { last: 0, opens: new Map<number, number>() }
    for (const { t, o } of [...list, ...older]) if (!own.opens.has(t)) own.opens.set(t, o)
    own.last = Math.max(own.last, list[list.length - 1].t)
    hours.set(pair, own)
  }
  await Promise.race([
    wait(8000),
    Promise.allSettled(known.filter((pair) => !ready(pair)).map((pair) => insist(() => learn(pair)))),
  ])
  keep(hours)
  return known.every(ready)
}
