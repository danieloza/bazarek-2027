import { isOpen, lagOf, markets, nextOpen, stretch, type Market } from './hours'
import { assetOf, assets, type Asset, type Candle } from './market'
import { clamp, lastUpTo } from './math'
import { insist, offline, wait, type Hours, type Status } from './net'

// Prawdziwe kursy akcji, indeksów, surowców i walut z Yahoo Finance. Źródło nie wpuszcza przeglądarek, więc
// pośredniczy nasz serwer (api/market-prices.cjs). Jedno pytanie przynosi bieżące kursy wszystkiego naraz.
const API = './api/market-prices'
const MINUTE = 60_000
const kinds = Object.keys(markets) as Market[]
const own = assets.filter((asset) => asset.market)

async function ask<T>(query: string): Promise<T> {
  if (offline) throw Error('Bez internetu nie ma kursów.')
  const answer = await fetch(API + query, { signal: AbortSignal.timeout(12_000) })
  if (!answer.ok) throw Error('Serwer nie podał kursów.')
  return (await answer.json()) as T
}

// t to chwila ostatniej transakcji na giełdzie.
type Tick = { price: number; t: number; low: number; high: number; day: number }
const ticks = new Map<string, Tick>()
export const lastTick = (id: string) => ticks.get(id)
// O ile kurs jest w grze późniejszy niż na giełdzie. Gdyby źródło okazało się szybsze, niż samo podaje, liczy się
// to, co widać. Inaczej ruch sprzed otwarcia pozycji wyglądałby na późniejszy i mógłby ją zamknąć.
const lags = new Map<string, number>()
export const lagSeen = (asset: Asset) => lags.get(asset.id) ?? lagOf(asset)
// Do jakiej chwili gry znamy kurs.
export const seenAt = (asset: Asset, now: number) => {
  const tick = ticks.get(asset.id)
  return tick && Math.min(now, tick.t + lagSeen(asset))
}

let status: Status = offline ? 'off' : 'wait',
  answered = 0,
  misses = 0,
  serial = 0,
  eager = false,
  // Czy ktoś poza grą czeka na te kursy.
  needed = () => true,
  timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
export const quotesStatus = () => status
// Czy po tym kursie można teraz handlować. W czasie sesji musi być z niej i świeży. Inaczej gracz kupiłby
// po cenie, o której wiadomo już, że się zmieniła. Poza sesją cena i tak stoi.
export function tickStatus(asset: Asset, now: number): Status {
  const seen = seenAt(asset, now)
  if (status !== 'on' || seen === undefined) return status === 'on' ? 'wait' : status
  if (!isOpen(asset, now)) return 'on'
  const fresh = now - answered < 1.5 * MINUTE && now - seen < 20 * MINUTE
  return fresh && seen >= stretch(asset.market!, now).from ? 'on' : 'wait'
}

// Koniec ostatniej sesji ze wszystkich rynków. Gdy któryś jeszcze gra, wypada w przyszłości.
const lastShut = (now: number) => Math.max(...kinds.map((market) => stretch(market, now).to))
// Ile czekać z następnym pytaniem. W grze kurs ma być świeży, a na innych stronach pilnuje tylko pozycji.
function pause(now: number) {
  if (misses) return Math.min(MINUTE, 2000 * 2 ** misses)
  if (now > lastShut(now) + 20 * MINUTE)
    return clamp(Math.min(...kinds.map((market) => nextOpen(market, now))) - now + 2000, 2000, 5 * MINUTE)
  if (!eager && !needed()) return 5 * MINUTE
  if (document.hidden) return MINUTE
  return eager ? 10_000 : 30_000
}
async function poll() {
  clearTimeout(timer)
  const turn = ++serial
  let quotes: Record<string, Tick> | undefined
  try {
    quotes = (await ask<{ quotes: Record<string, Tick> }>('')).quotes
  } catch {
    // Spróbujemy znowu za chwilę.
  }
  if (turn !== serial) return
  const now = Date.now()
  if (!quotes) {
    // Jedna zgubiona odpowiedź nic nie znaczy, bo kurs ma dopiero kilka sekund.
    if (++misses > 1) status = 'off'
  } else {
    for (const [id, tick] of Object.entries(quotes)) {
      ticks.set(id, tick)
      if (now - tick.t < lagSeen(assetOf(id)) - MINUTE) lags.set(id, Math.max(0, now - tick.t))
    }
    answered = now
    misses = 0
    status = 'on'
  }
  timer = setTimeout(poll, pause(now))
  listeners.forEach((notify) => notify())
}
const wake = () => {
  if (listeners.size && !document.hidden && Date.now() - answered > 5000) void poll()
}
// Pytamy, dopóki ktoś z tego korzysta.
export function joinQuotes(notify: () => void, wanted: () => boolean) {
  needed = wanted
  if (!listeners.size && !offline) {
    document.addEventListener('visibilitychange', wake)
    void poll()
  }
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (listeners.size || offline) return
    document.removeEventListener('visibilitychange', wake)
    clearTimeout(timer)
    serial++
    misses = 0
    status = 'wait'
  }
}
// W otwartej grze kursy przychodzą częściej niż na innych stronach.
export function hurry(on: boolean) {
  eager = on
  if (on) wake()
}

// Świece w czasie giełdy, od najstarszej, najwyżej 720. step w sekundach.
export async function shareHistory(id: string, step: number): Promise<Candle[]> {
  const { candles } = await ask<{ candles: [number, number, number, number, number][] }>(
    `?id=${id}&step=${step}`,
  )
  return candles.map(([t, o, h, l, c]) => ({ t, o, h, l, c }))
}

// Otwarcia godzin, wspólne dla wszystkich kont. Trzy miesiące przychodzą raz, a potem tylko ostatnie dni.
const past: Hours = new Map()
let learned = 0
export async function learnShares(hours: Hours) {
  const now = Date.now(),
    shut = lastShut(now)
  // Od ostatniego razu nikt nie handlował, więc nie ma o co pytać.
  const still = now > shut && learned > shut + 20 * MINUTE
  const learn = async () => {
    const range = now - learned < 4 * 24 * 60 * MINUTE ? '5d' : '3mo',
      { hours: found } = await ask<{ hours: Record<string, [number, number][]> }>(`?hours=${range}`)
    for (const [id, list] of Object.entries(found)) {
      // Rywale trzymają tę samą listę, więc nowe godziny trzeba dopisać do niej, a nie zrobić drugą.
      const known = past.get(id) ?? { last: 0, opens: new Map<number, number>() },
        { opens } = known
      for (const [t, open] of list)
        if (!opens.has(t + lagOf(assetOf(id)))) opens.set(t + lagOf(assetOf(id)), open)
      const times = [...opens.keys()].sort((a, b) => a - b)
      past.set(id, Object.assign(known, { times, last: times[times.length - 1] }))
    }
    learned = now
  }
  if (!still) await Promise.race([wait(8000), insist(learn).catch(() => {})])
  for (const [id, list] of past) hours.set(id, list)
  return own.every((asset) => past.has(asset.id)) && (still || learned >= now)
}
// Kurs otwarcia godziny, w której wypada chwila t.
export function openAt(id: string, t: number) {
  const list = past.get(id)
  return list && list.opens.get(list.times![lastUpTo(list.times!, t)])
}
