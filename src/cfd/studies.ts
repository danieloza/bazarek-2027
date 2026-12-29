import type { Candle } from './market'
import { point, tr, words } from '../lang'

// Wskaźniki, strategie i szablony. Wszystko liczy się z tych samych świec, które widać na wykresie.
export type Values = (number | undefined)[]
type Line = {
  values: Values
  // up i down biorą kolor wzrostu i spadku z ustawień wyglądu.
  color: 'up' | 'down' | `#${string}`
  look?: 'dots' | 'bars'
}
export type Drawn = {
  id: string
  title: string
  // Osobne pole pod ceną.
  under: boolean
  lines: Line[]
  // Tło między pierwszą i ostatnią linią.
  fill?: boolean
  guides?: number[]
  range?: [number, number]
}

const GOLD = '#ffd166',
  SKY = '#7cc7ff',
  IRIS = '#c9a7ff',
  PEACH = '#ff9f68',
  MINT = '#7fe3c4'
const start = (values: Values) => values.findIndex((v) => v !== undefined)
export function sma(values: Values, n: number): Values {
  const first = start(values)
  let sum = 0
  return values.map((v, i) => {
    if (v === undefined) return undefined
    sum += v - (i - first >= n ? values[i - n]! : 0)
    return i - first >= n - 1 ? sum / n : undefined
  })
}
// Średnia, w której każda nowa cena waży k.
export function ema(values: Values, n: number, k = 2 / (n + 1)): Values {
  const first = start(values)
  let sum = 0,
    last = 0
  return values.map((v, i) => {
    if (v === undefined) return undefined
    const seen = i - first + 1
    if (seen < n) {
      sum += v
      return undefined
    }
    return (last = seen === n ? (sum + v) / n : last + (v - last) * k)
  })
}
const closes = (list: Candle[]) => list.map((c) => c.c)
const minus = (a: Values, b: Values): Values =>
  a.map((v, i) => (v === undefined || b[i] === undefined ? undefined : v - b[i]!))
const extreme = (list: Candle[], n: number, pick: (c: Candle) => number, top: boolean): Values =>
  list.map((_, i) => {
    if (i < n - 1) return undefined
    let best = pick(list[i])
    for (let k = i - n + 1; k < i; k++) {
      const v = pick(list[k])
      if (top ? v > best : v < best) best = v
    }
    return best
  })
export function rsi(list: Candle[], n: number): Values {
  const moves: Values = list.map((c, i) => (i ? c.c - list[i - 1].c : undefined))
  const gains = ema(
      moves.map((v) => v && Math.max(v, 0)),
      n,
      1 / n,
    ),
    losses = ema(
      moves.map((v) => v && Math.max(-v, 0)),
      n,
      1 / n,
    )
  return gains.map((gain, i) =>
    gain === undefined ? undefined : losses[i] ? 100 - 100 / (1 + gain / losses[i]!) : gain ? 100 : 50,
  )
}
const macd = (list: Candle[], fast: number, slow: number, smooth: number) => {
  const line = minus(ema(closes(list), fast), ema(closes(list), slow)),
    signal = ema(line, smooth)
  return { line, signal, bars: minus(line, signal) }
}
const atr = (list: Candle[], n: number) =>
  ema(
    list.map((c, i) => {
      const before = i ? list[i - 1].c : c.o
      return Math.max(c.h, before) - Math.min(c.l, before)
    }),
    n,
    1 / n,
  )
// Linia pod ceną w czasie wzrostu i nad ceną w czasie spadku.
function supertrend(list: Candle[], n: number, k: number) {
  const range = atr(list, n),
    under: Values = [],
    over: Values = []
  let high = Infinity,
    low = -Infinity,
    up = true
  list.forEach((c, i) => {
    const r = range[i]
    if (r === undefined) return void (under.push(undefined), over.push(undefined))
    const middle = (c.h + c.l) / 2,
      before = list[i - 1]?.c ?? c.o
    low = before > low ? Math.max(middle - k * r, low) : middle - k * r
    high = before < high ? Math.min(middle + k * r, high) : middle + k * r
    up = up ? c.c >= low : c.c > high
    under.push(up ? low : undefined)
    over.push(up ? undefined : high)
  })
  return { under, over }
}
function sar(list: Candle[], step: number, most: number): Values {
  let up = true,
    pace = step,
    best = list[0]?.h ?? 0,
    at = list[0]?.l ?? 0
  return list.map((c, i) => {
    if (!i) return undefined
    at += pace * (best - at)
    // Kropka nie wchodzi w dwie ostatnie świece.
    const near = list.slice(Math.max(0, i - 2), i)
    at = up ? Math.min(at, ...near.map((b) => b.l)) : Math.max(at, ...near.map((b) => b.h))
    if (up ? c.l < at : c.h > at) {
      up = !up
      at = best
      best = up ? c.h : c.l
      pace = step
    } else if (up ? c.h > best : c.l < best) {
      best = up ? c.h : c.l
      pace = Math.min(most, pace + step)
    }
    return at
  })
}

type Param = { name: string; value: number; least: number; most: number; step: number }
const period = (value: number, name = tr('Okres')): Param => ({ name, value, least: 2, most: 300, step: 1 })
type Study = {
  name: string
  short: string
  // Jedno zdanie po ludzku.
  hint: string
  under?: boolean
  params: Param[]
  draw: (list: Candle[], params: number[]) => Omit<Drawn, 'id' | 'title' | 'under'>
}
const line = (values: Values, color: Line['color'], look?: Line['look']): Line => ({ values, color, look })
export const studies = words({
  ema: {
    name: 'Średnia wykładnicza',
    short: 'EMA',
    hint: 'Świeże ceny liczą się w niej mocniej, więc szybko skręca za kursem.',
    params: [period(20)],
    draw: (list, [n]) => ({ lines: [line(ema(closes(list), n), GOLD)] }),
  },
  sma: {
    name: 'Średnia zwykła',
    short: 'SMA',
    hint: 'Średnia cena z ostatnich świec. Kurs nad linią znaczy, że ostatnio rośnie.',
    params: [period(50)],
    draw: (list, [n]) => ({ lines: [line(sma(closes(list), n), SKY)] }),
  },
  bands: {
    name: 'Wstęgi Bollingera',
    short: 'Wstęgi',
    hint: 'Pasmo, w którym cena spędza większość czasu. Im szersze, tym nerwowiej.',
    params: [period(20), { name: 'Szerokość', value: 2, least: 0.5, most: 5, step: 0.5 }],
    draw: (list, [n, k]) => {
      const middle = sma(closes(list), n),
        square = sma(
          list.map((c) => c.c * c.c),
          n,
        )
      const edge = (way: number) =>
        middle.map((m, i) => m && m + way * k * Math.sqrt(Math.max(0, square[i]! - m * m)))
      return { lines: [line(edge(1), IRIS), line(middle, '#8f7bb8'), line(edge(-1), IRIS)], fill: true }
    },
  },
  channel: {
    name: 'Kanał Donchiana',
    short: 'Kanał',
    hint: 'Najwyższa i najniższa cena z ostatnich świec. Wyjście poza kanał to nowy rekord.',
    params: [period(20)],
    draw: (list, [n]) => ({
      lines: [
        line(
          extreme(list, n, (c) => c.h, true),
          MINT,
        ),
        line(
          extreme(list, n, (c) => c.l, false),
          MINT,
        ),
      ],
      fill: true,
    }),
  },
  trend: {
    name: 'SuperTrend',
    short: 'SuperTrend',
    hint: 'Linia pod ceną znaczy wzrost, a nad ceną spadek. Zmienia stronę, gdy trend pęka.',
    params: [period(10), { name: 'Odstęp', value: 3, least: 1, most: 8, step: 0.5 }],
    draw: (list, [n, k]) => {
      const { under, over } = supertrend(list, n, k)
      return { lines: [line(under, 'up'), line(over, 'down')] }
    },
  },
  sar: {
    name: 'Parabolic SAR',
    short: 'SAR',
    hint: 'Kropki gonią cenę. Gdy przeskoczą na drugą stronę, ruch mógł się skończyć.',
    params: [{ name: 'Tempo', value: 0.02, least: 0.01, most: 0.1, step: 0.01 }],
    draw: (list, [step]) => ({ lines: [line(sar(list, step, step * 10), PEACH, 'dots')] }),
  },
  rsi: {
    name: 'RSI',
    short: 'RSI',
    hint: 'Czy cena nie biegnie za szybko. Powyżej 70 jest rozgrzana, poniżej 30 wyprzedana.',
    under: true,
    params: [period(14)],
    draw: (list, [n]) => ({ lines: [line(rsi(list, n), IRIS)], guides: [30, 70], range: [0, 100] }),
  },
  macd: {
    name: 'MACD',
    short: 'MACD',
    hint: 'Różnica między szybką i wolną średnią. Słupki nad zerem znaczą, że wzrost przyspiesza.',
    under: true,
    params: [period(12, 'Szybka'), period(26, 'Wolna'), period(9, 'Sygnał')],
    draw: (list, [fast, slow, smooth]) => {
      const { line: main, signal, bars } = macd(list, fast, slow, smooth)
      return { lines: [line(bars, 'up', 'bars'), line(main, SKY), line(signal, PEACH)], guides: [0] }
    },
  },
  stoch: {
    name: 'Stochastyk',
    short: 'Stoch',
    hint: 'Gdzie cena stoi między dołkiem i szczytem z ostatnich świec. Powyżej 80 jest blisko szczytu.',
    under: true,
    params: [period(14), { ...period(3, 'Wygładzenie'), least: 1, most: 20 }],
    draw: (list, [n, k]) => {
      const high = extreme(list, n, (c) => c.h, true),
        low = extreme(list, n, (c) => c.l, false)
      const raw: Values = list.map((c, i) =>
        high[i] === undefined ? undefined : ((c.c - low[i]!) / (high[i]! - low[i]! || 1)) * 100,
      )
      const main = sma(raw, k)
      return { lines: [line(main, SKY), line(sma(main, 3), PEACH)], guides: [20, 80], range: [0, 100] }
    },
  },
  atr: {
    name: 'ATR',
    short: 'ATR',
    hint: 'O ile cena rusza się zwykle w jednej świecy. Pomaga ustawić stop loss.',
    under: true,
    params: [period(14)],
    draw: (list, [n]) => ({ lines: [line(atr(list, n), MINT)] }),
  },
} satisfies Record<string, Study>)
export type StudyKind = keyof typeof studies
export type Chosen = { kind: StudyKind; params: number[] }
export const studyOf = (kind: StudyKind): Study => studies[kind]
export const usualStudy = (kind: StudyKind): Chosen => ({
  kind,
  params: studyOf(kind).params.map((p) => p.value),
})
export const label = ({ kind, params }: Chosen) => `${studies[kind].short} ${params.map(point).join(' ')}`
// Kilka średnich naraz dostaje różne kolory.
const inks = [GOLD, SKY, IRIS, PEACH, MINT] as const
export function compute(chosen: Chosen[], list: Candle[]): Drawn[] {
  let averages = 0
  return chosen.map(({ kind, params }, i) => {
    const drawn = studyOf(kind).draw(list, params)
    if (kind === 'ema' || kind === 'sma') drawn.lines[0].color = inks[averages++ % inks.length]
    return { ...drawn, id: kind + i, title: label({ kind, params }), under: !!studyOf(kind).under }
  })
}

export type Signal = { t: number; buy: boolean }
type Strategy = {
  name: string
  hint: string
  // Czy po zamknięciu świecy i strategia chce mieć pozycję. undefined znaczy, że nic się nie zmienia.
  wants: (list: Candle[]) => (i: number) => boolean | undefined
}
const crossed = (a: Values, b: Values) => (i: number) => {
  if (a[i - 1] === undefined || b[i - 1] === undefined) return undefined
  const was = a[i - 1]! > b[i - 1]!,
    is = a[i]! > b[i]!
  return was === is ? undefined : is
}
export const strategies = words({
  cross: {
    name: 'Przecięcie średnich',
    hint: 'Kupuje, gdy szybka średnia z 9 świec przebije od dołu wolną z 21, a sprzedaje, gdy spadnie pod nią.',
    wants: (list) => crossed(ema(closes(list), 9), ema(closes(list), 21)),
  },
  bounce: {
    name: 'Odbicie RSI',
    hint: 'Kupuje, gdy RSI wraca powyżej 30, czyli po mocnym spadku. Sprzedaje, gdy spada poniżej 70.',
    wants: (list) => {
      const values = rsi(list, 14)
      return (i) => {
        const was = values[i - 1],
          is = values[i]
        if (was === undefined || is === undefined) return undefined
        return was < 30 && is >= 30 ? true : was > 70 && is <= 70 ? false : undefined
      }
    },
  },
  escape: {
    name: 'Wybicie z kanału',
    hint: 'Kupuje po wyjściu ponad szczyt z 20 świec, a sprzedaje po zejściu pod dołek z 10 świec.',
    wants: (list) => {
      const high = extreme(list, 20, (c) => c.h, true),
        low = extreme(list, 10, (c) => c.l, false)
      return (i) =>
        high[i - 1] !== undefined && list[i].c > high[i - 1]!
          ? true
          : low[i - 1] !== undefined && list[i].c < low[i - 1]!
            ? false
            : undefined
    },
  },
  momentum: {
    name: 'Pęd MACD',
    hint: 'Kupuje, gdy linia MACD przebije sygnał od dołu, a sprzedaje, gdy przebije go z góry.',
    wants: (list) => {
      const { line, signal } = macd(list, 12, 26, 9)
      return crossed(line, signal)
    },
  },
} satisfies Record<string, Strategy>)
export type StrategyKind = keyof typeof strategies
export type Trial = { signals: Signal[]; deals: number; wins: number; result: number; hold: number }
// Sprawdza strategię na świecach z wykresu. Decyzja zapada po zamknięciu świecy, a transakcja na otwarciu
// następnej. Każde kupno i sprzedaż kosztuje spread, a dźwigni nie ma.
export function tryOut(kind: StrategyKind, list: Candle[], spread: number): Trial {
  const wants = strategies[kind].wants(list),
    signals: Signal[] = []
  let entry = 0,
    result = 1,
    deals = 0,
    wins = 0
  const sell = (price: number) => {
    const gain = (price / entry) * (1 - spread)
    result *= gain
    deals++
    if (gain > 1) wins++
    entry = 0
  }
  for (let i = 1; i < list.length - 1; i++) {
    const want = wants(i)
    if (want === undefined || want === !!entry) continue
    const next = list[i + 1]
    signals.push({ t: next.t, buy: want })
    if (want) entry = next.o
    else sell(next.o)
  }
  if (entry) sell(list[list.length - 1].c)
  const hold = list.length ? list[list.length - 1].c / list[0].o - 1 : 0
  return { signals, deals, wins, result: (result - 1) * 100, hold: hold * 100 }
}

export type Template = { name: string; studies: Chosen[] }
const set = (name: string, ...list: [StudyKind, ...number[]][]): Template => ({
  name,
  studies: list.map(([kind, ...params]) => ({ kind, params })),
})
export const templates: Template[] = words(
  [
    set('Trend', ['ema', 20], ['ema', 50], ['ema', 200]),
    set('Szybka gra', ['ema', 9], ['ema', 21], ['stoch', 14, 3]),
    set('Pęd', ['rsi', 14], ['macd', 12, 26, 9]),
    set('Zmienność', ['bands', 20, 2], ['atr', 14]),
    set('Podążanie', ['trend', 10, 3], ['sar', 0.02]),
  ],
  'name',
)
