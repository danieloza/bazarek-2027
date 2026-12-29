import { load, store } from '../model'
import { amount } from './format'
import type { Asset, Candle } from './market'
import { clamp } from './math'
import { point, tr, words } from '../lang'

// Rysunki na wykresie. Każdy punkt to chwila i cena, więc rysunek zostaje na miejscu przy innej świecy,
// innej skali i po powrocie na stronę.
export type Dot = { t: number; p: number }
export const drawings = words({
  trend: { name: 'Linia trendu', dots: 2 },
  ray: { name: 'Promień', dots: 2 },
  level: { name: 'Linia pozioma', dots: 1 },
  upright: { name: 'Linia pionowa', dots: 1 },
  channel: { name: 'Kanał równoległy', dots: 3 },
  fib: { name: 'Zniesienie Fibonacciego', dots: 2 },
  xabcd: { name: 'Formacja XABCD', dots: 5 },
  abcd: { name: 'Formacja ABCD', dots: 4 },
  long: { name: 'Prognoza wzrostu', dots: 1 },
  short: { name: 'Prognoza spadku', dots: 1 },
  brush: { name: 'Pędzel', dots: 0 },
  arrow: { name: 'Strzałka', dots: 2 },
  box: { name: 'Prostokąt', dots: 2 },
  text: { name: 'Tekst', dots: 1 },
  emoji: { name: 'Emoji', dots: 1 },
} as const)
export type Drawing = keyof typeof drawings
// Linijka i lupa znikają po użyciu, więc nie trafiają na listę rysunków.
export type Tool = Drawing | 'cross' | 'ruler' | 'zoom'
export type Shape = {
  id: string
  kind: Drawing | 'ruler' | 'zoom'
  dots: Dot[]
  color: string
  text?: string
}
export const inksOf = ['#7cc7ff', '#ffd166', '#c9a7ff', '#7fe3c4', '#ff9f68', '#ffffff']
export const bubbles = words([
  'Kupuję tu',
  'Sprzedaję tu',
  'Wsparcie',
  'Opór',
  'Cel',
  'Uwaga',
  'Wybicie',
  'Luka',
])
export const faces = ['🚀', '🐂', '🐻', '🔥', '💎', '🎯', '⚠️', '😱', '🤑', '👀', '💀', '🍀']

const keyOf = (asset: string) => 'cfd-rysunki.' + asset
export function readShapes(asset: string): Shape[] {
  const kept = load<Shape[]>(keyOf(asset), [])
  return Array.isArray(kept)
    ? kept.filter(
        (s) =>
          s &&
          s.kind in drawings &&
          Array.isArray(s.dots) &&
          s.dots.length &&
          s.dots.every((d) => Number.isFinite(d?.t) && d.p > 0),
      )
    : []
}
export const saveShapes = (asset: string, shapes: Shape[]) => store(keyOf(asset), shapes.slice(-80))
let serial = 0
export const shapeId = () => Date.now().toString(36) + '-' + ++serial

export type Point = { x: number; y: number }
// Przeliczniki jednej klatki wykresu. Rysowanie, chwytanie i przyciski korzystają z tych samych.
export type Frame = {
  u: number
  // Prawy brzeg świec, dół pola ceny i dół wszystkich pól.
  right: number
  bottom: number
  floor: number
  slot: number
  x: (i: number) => number
  at: (x: number) => number
  y: (price: number) => number
  value: (y: number) => number
  across: (t: number) => number
  // free: dowolna chwila, a nie początek świecy. Potrzebuje jej pędzel.
  time: (x: number, free?: boolean) => number
  lo: number
  hi: number
}
export const spot = (f: Frame, d: Dot): Point => ({ x: f.across(d.t), y: f.y(d.p) })
export const dotAt = (f: Frame, p: Point, free = false): Dot => ({
  t: f.time(p.x, free),
  p: Math.max(1e-9, f.value(p.y)),
})

// Magnes przyciąga do najbliższej z czterech cen świecy pod kursorem.
export function snap(f: Frame, list: Candle[], p: Point): Dot {
  const c = list[Math.round(f.at(p.x))],
    free = dotAt(f, p)
  if (!c) return free
  const near = [c.o, c.h, c.l, c.c].reduce((a, b) =>
    Math.abs(f.y(a) - p.y) < Math.abs(f.y(b) - p.y) ? a : b,
  )
  return { t: c.t, p: Math.abs(f.y(near) - p.y) < 22 * f.u ? near : free.p }
}

const fibs: [number, string][] = [
  [0, '#b9b6c7'],
  [0.236, '#ff9f68'],
  [0.382, '#ffd166'],
  [0.5, '#7fe3c4'],
  [0.618, '#7cc7ff'],
  [0.786, '#c9a7ff'],
  [1, '#b9b6c7'],
]
// Prognoza z jednego kliknięcia: cel dwa razy dalej niż strata, w rozmiarze, który widać na ekranie.
export function forecast(f: Frame, long: boolean, from: Dot): Dot[] {
  const top = f.y(from.p),
    risk = Math.max(18 * f.u, f.bottom * 0.13),
    way = long ? 1 : -1,
    until = f.time(f.across(from.t) + clamp(f.right * 0.24, 70 * f.u, 190 * f.u))
  return [
    from,
    { t: until, p: f.value(top - way * risk * 2) },
    { t: until, p: f.value(top + way * risk) },
  ].map((d) => ({ ...d, p: Math.max(1e-9, d.p) }))
}

const between = (a: Point, b: Point, x: number) => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1e-6)
// Prosta przedłużona do prawego brzegu.
const beyond = (f: Frame, a: Point, b: Point): Point =>
  b.x === a.x
    ? { x: a.x, y: b.y > a.y ? f.bottom : 0 }
    : b.x > a.x
      ? { x: f.right, y: between(a, b, f.right) }
      : { x: 0, y: between(a, b, 0) }
// Odcinki, z których składa się rysunek. Służą i do rysowania, i do trafiania kursorem.
function edges(f: Frame, { kind }: Shape, dots: Point[]): [Point, Point][] {
  const [a, b = a, c] = dots,
    chain = dots.slice(1).map((d, i): [Point, Point] => [dots[i], d])
  if (kind === 'level')
    return [
      [
        { x: 0, y: a.y },
        { x: f.right, y: a.y },
      ],
    ]
  if (kind === 'upright')
    return [
      [
        { x: a.x, y: 0 },
        { x: a.x, y: f.bottom },
      ],
    ]
  if (kind === 'ray') return [[a, beyond(f, a, b)]]
  if (kind === 'channel' && c) {
    const by = c.y - between(a, b, c.x)
    return [
      [a, b],
      [
        { x: a.x, y: a.y + by },
        { x: b.x, y: b.y + by },
      ],
    ]
  }
  if (kind === 'fib') {
    const to = Math.max(a.x, b.x, Math.min(f.right, Math.min(a.x, b.x) + 60 * f.u))
    return [
      [a, b],
      ...fibs.map(([k]): [Point, Point] => {
        const y = b.y + (a.y - b.y) * k
        return [
          { x: Math.min(a.x, b.x), y },
          { x: to, y },
        ]
      }),
    ]
  }
  if (kind === 'box' || kind === 'zoom')
    return [
      [a, { x: b.x, y: a.y }],
      [{ x: b.x, y: a.y }, b],
      [b, { x: a.x, y: b.y }],
      [{ x: a.x, y: b.y }, a],
    ]
  return chain
}

export type Hit = { shape: Shape; dot?: number }
// Co leży pod kursorem: punkt zaznaczonego rysunku albo cały rysunek.
export function hitShape(f: Frame, shapes: Shape[], chosen: string, p: Point, reach = 7): Hit | undefined {
  const near = reach * Math.max(1, f.u)
  const own = shapes.find((s) => s.id === chosen)
  if (own && own.kind !== 'brush') {
    const dot = own.dots.findIndex((d) => Math.hypot(f.across(d.t) - p.x, f.y(d.p) - p.y) < near + 4 * f.u)
    if (dot >= 0) return { shape: own, dot }
  }
  for (const shape of [...shapes].reverse()) {
    const dots = shape.dots.map((d) => spot(f, d)),
      [a, b, c] = dots
    if (shape.kind === 'text' || shape.kind === 'emoji') {
      const wide = shape.kind === 'emoji' ? 15 * f.u : (shape.text?.length ?? 4) * 3.7 * f.u + 9 * f.u
      if (Math.abs(p.x - a.x) < wide && Math.abs(p.y - a.y) < 13 * f.u) return { shape }
      continue
    }
    if (shape.kind === 'long' || shape.kind === 'short') {
      if (b && c && p.x > a.x && p.x < b.x && p.y > Math.min(b.y, c.y) && p.y < Math.max(b.y, c.y))
        return { shape }
      continue
    }
    const hit = edges(f, shape, dots).some(([m, n]) => {
      const dx = n.x - m.x,
        dy = n.y - m.y,
        k = clamp(((p.x - m.x) * dx + (p.y - m.y) * dy) / (dx * dx + dy * dy || 1))
      return Math.hypot(m.x + dx * k - p.x, m.y + dy * k - p.y) < near
    })
    if (hit) return { shape }
  }
}

const spell = (ms: number) => {
  const minutes = Math.round(Math.abs(ms) / 60_000)
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return tr`${amount(minutes / 60, minutes % 60 ? 1 : 0)} godz.`
  return tr`${amount(minutes / 1440, minutes % 1440 ? 1 : 0)} d.`
}

export function drawShape(
  g: CanvasRenderingContext2D,
  f: Frame,
  asset: Asset,
  shape: Shape,
  chosen: boolean,
  back: string,
) {
  const { u } = f,
    { kind, color, text } = shape,
    dots = shape.dots.map((d) => spot(f, d)),
    [a, b, c] = dots,
    rate = (p: number) => amount(p, asset.digits)
  const stroke = (from: Point, to: Point, ink: string = color, width = 1.6, dash: number[] = []) => {
    g.strokeStyle = ink
    g.lineWidth = width * u
    g.setLineDash(dash)
    g.beginPath()
    g.moveTo(from.x, from.y)
    g.lineTo(to.x, to.y)
    g.stroke()
    g.setLineDash([])
  }
  const note = (
    words: string,
    x: number,
    y: number,
    ink: string = color,
    align: CanvasTextAlign = 'left',
  ) => {
    g.font = `650 ${11.5 * u}px "Manrope Variable", sans-serif`
    g.textAlign = align
    g.fillStyle = ink
    g.fillText(words, x, y)
  }
  // Podpis na ciemnym tle, mieszczący się w polu ceny.
  const plate = (lines: string[], x: number, y: number, ink: string) => {
    g.font = `650 ${11.5 * u}px "Manrope Variable", sans-serif`
    const w = Math.max(...lines.map((words) => g.measureText(words).width)) + 14 * u,
      h = lines.length * 16 * u + 6 * u,
      left = clamp(x - w / 2, 2 * u, Math.max(2 * u, f.right - w - 2 * u)),
      top = clamp(y, 2 * u, Math.max(2 * u, f.bottom - h - 2 * u))
    g.fillStyle = back + 'e6'
    g.beginPath()
    g.roundRect(left, top, w, h, 6 * u)
    g.fill()
    lines.forEach((words, i) => note(words, left + 7 * u, top + (11 + 16 * i) * u, i ? '#d3d1dd' : ink))
  }
  if (kind === 'text') {
    g.font = `700 ${13 * u}px "Manrope Variable", sans-serif`
    const w = g.measureText(text ?? '').width + 16 * u
    g.fillStyle = color
    g.beginPath()
    g.roundRect(a.x - w / 2, a.y - 11 * u, w, 22 * u, 6 * u)
    g.fill()
    g.fillStyle = '#101015'
    g.textAlign = 'center'
    g.fillText(text ?? '', a.x, a.y + 0.5)
  } else if (kind === 'emoji') {
    g.font = `${25 * u}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
    g.textAlign = 'center'
    g.fillStyle = 'white'
    g.fillText(text ?? '', a.x, a.y + 1)
  } else if (kind === 'brush') {
    g.strokeStyle = color
    g.lineWidth = 2.4 * u
    g.lineJoin = g.lineCap = 'round'
    g.beginPath()
    dots.forEach((d) => g.lineTo(d.x, d.y))
    g.stroke()
    g.lineCap = 'butt'
  } else if (kind === 'long' || kind === 'short') {
    if (!b || !c) return
    const [entry, goal, stop] = shape.dots,
      zone = (from: Point, ink: string) => {
        g.fillStyle = ink + '2e'
        g.fillRect(a.x, Math.min(a.y, from.y), b.x - a.x, Math.abs(from.y - a.y))
      }
    zone(b, '#2fd07f')
    zone(c, '#ff5d67')
    stroke(a, { x: b.x, y: a.y }, '#ffffff', 1.2)
    const move = (to: Dot) => `${rate(to.p)} (${amount((to.p / entry.p - 1) * 100, 2)}%)`,
      ratio = Math.abs(goal.p - entry.p) / (Math.abs(stop.p - entry.p) || 1),
      middle = (a.x + b.x) / 2,
      up = b.y < a.y,
      // Podpis znika razem ze swoją ceną, zamiast zatrzymać się na brzegu wykresu.
      seen = ({ y }: Point) => y > 0 && y < f.bottom && middle > 0 && a.x < f.right
    if (seen(b)) plate([tr`Cel ${move(goal)}`], middle, up ? b.y - 25 * u : b.y + 3 * u, '#7fe3a9')
    if (seen(c)) plate([tr`Strata ${move(stop)}`], middle, up ? c.y + 3 * u : c.y - 25 * u, '#ff9aa1')
    if (seen(a)) plate([tr`Zysk do ryzyka ${amount(ratio, 1)}`], middle, a.y - 11 * u, '#ffffff')
  } else if (kind === 'fib') {
    if (!b) return
    const lines = edges(f, shape, dots).slice(1)
    lines.forEach(([m, n], i) => {
      const [k, ink] = fibs[i],
        next = lines[i + 1]
      if (next) {
        g.fillStyle = fibs[i + 1][1] + '14'
        g.fillRect(m.x, Math.min(m.y, next[0].y), n.x - m.x, Math.abs(next[0].y - m.y))
      }
      stroke(m, n, ink, 1.2)
      const price = shape.dots[1].p + (shape.dots[0].p - shape.dots[1].p) * k
      note(`${point(k)} (${rate(price)})`, m.x + 4 * u, m.y - 7 * u, ink)
    })
    stroke(a, b, '#ffffff66', 1, [4, 4])
  } else if (kind === 'xabcd' || kind === 'abcd') {
    const names = kind === 'xabcd' ? 'XABCD' : 'ABCD'
    if (kind === 'xabcd' && dots.length > 2) {
      g.fillStyle = color + '2b'
      for (const from of [0, 2]) {
        const part = dots.slice(from, from + 3)
        if (part.length < 3) continue
        g.beginPath()
        part.forEach((d) => g.lineTo(d.x, d.y))
        g.fill()
      }
    }
    edges(f, shape, dots).forEach(([m, n]) => stroke(m, n, color, 1.8))
    // Stosunek każdego odcinka do poprzedniego, bo po nim rozpoznaje się formację.
    shape.dots.forEach((d, i) => {
      const [before, last] = [shape.dots[i - 2], shape.dots[i - 1]]
      const high = !last || d.p > last.p
      note(names[i], dots[i].x, dots[i].y + (high ? -11 : 12) * u, '#ffffff', 'center')
      if (before && last && last.p !== before.p)
        note(
          amount(Math.abs((d.p - last.p) / (last.p - before.p)), 3),
          (dots[i].x + dots[i - 1].x) / 2 + 5 * u,
          (dots[i].y + dots[i - 1].y) / 2,
          color,
        )
    })
  } else if (kind === 'ruler') {
    if (!b) return
    const [from, to] = shape.dots,
      rise = to.p >= from.p,
      ink = rise ? '#7cc7ff' : '#ff9aa1'
    g.fillStyle = ink + '2b'
    g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    stroke({ x: middle.x, y: a.y }, { x: middle.x, y: b.y }, ink, 1.4)
    stroke({ x: a.x, y: middle.y }, { x: b.x, y: middle.y }, ink, 1.4)
    const bars = Math.round(Math.abs(f.at(b.x) - f.at(a.x))),
      sign = rise ? '+' : ''
    plate(
      [
        `${sign}${rate(to.p - from.p)} (${sign}${amount((to.p / from.p - 1) * 100, 2)}%)`,
        tr`Świece: ${bars}, czas: ${spell(to.t - from.t)}`,
      ],
      middle.x,
      rise ? Math.min(a.y, b.y) - 44 * u : Math.max(a.y, b.y) + 6 * u,
      ink,
    )
  } else {
    const parts = edges(f, shape, dots)
    if ((kind === 'box' || kind === 'zoom') && b) {
      g.fillStyle = color + '1f'
      g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
    }
    if (kind === 'channel' && parts.length > 1) {
      const [[m, n], [o, p]] = parts
      g.fillStyle = color + '1f'
      g.beginPath()
      for (const d of [m, n, p, o]) g.lineTo(d.x, d.y)
      g.fill()
    }
    parts.forEach(([m, n]) => stroke(m, n, color, 1.8, kind === 'zoom' ? [4, 4] : []))
    if (kind === 'arrow' && b) {
      const way = Math.atan2(b.y - a.y, b.x - a.x)
      g.fillStyle = color
      g.beginPath()
      g.moveTo(b.x + 2 * u * Math.cos(way), b.y + 2 * u * Math.sin(way))
      for (const turn of [2.6, -2.6])
        g.lineTo(b.x + 12 * u * Math.cos(way + turn), b.y + 12 * u * Math.sin(way + turn))
      g.fill()
    }
    if (kind === 'level') note(rate(shape.dots[0].p), f.right - 6 * u, a.y - 8 * u, color, 'right')
  }
  if (!chosen || kind === 'brush') return
  for (const d of dots) {
    g.fillStyle = back
    g.strokeStyle = 'white'
    g.lineWidth = 1.6 * u
    g.beginPath()
    g.arc(d.x, d.y, 4.5 * u, 0, 7)
    g.fill()
    g.stroke()
  }
}

// Rysunki jednego instrumentu, wspólne dla wszystkich wykresów, na których go widać.
function createBoard(asset: string) {
  let list = readShapes(asset),
    past: Shape[][] = []
  const listeners = new Set<() => void>()
  const put = (next: Shape[]) => {
    list = next
    saveShapes(asset, list)
    listeners.forEach((notify) => notify())
  }
  return {
    view: () => list,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => void listeners.delete(notify)
    },
    set(next: Shape[]) {
      past = [...past.slice(-40), list]
      put(next)
    },
    undo() {
      const before = past.pop()
      if (before) put(before)
    },
  }
}
const boards = new Map<string, ReturnType<typeof createBoard>>()
// Rysunki z treningu mają własną tablicę, bo na dzisiejszym wykresie nic by nie znaczyły.
export const DRILL = 'trening'
export function boardOf(asset: string) {
  let board = boards.get(asset)
  if (!board) boards.set(asset, (board = createBoard(asset)))
  return board
}
