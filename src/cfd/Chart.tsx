import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as Press,
  type ReactNode,
} from 'react'
import { ChevronsRight, Minus, Plus, Trash2, X } from 'lucide-react'
import { chartMinutes } from './chartMinutes'
import { calm } from '../glide'
import { Signature } from '../Powered'
import { startOf, WEEK } from './calendar'
import { history, livePrice, stampOf } from './feed'
import { quote, zoneAt } from './format'
import { isOpen } from './hours'
import { fitSlot, type Look } from './look'
import type { Asset, Candle } from './market'
import { clamp } from './math'
import { paint, type Line, type Painted } from './paint'
import { Floating } from './Pop'
import {
  boardOf,
  DRILL,
  dotAt,
  drawings,
  forecast,
  hitShape,
  inksOf,
  shapeId,
  snap,
  type Dot,
  type Drawing,
  type Point,
  type Shape,
} from './shapes'
import type { Drawn, Signal } from './studies'
import type { Hand } from './Tools'
import { tr } from '../lang'

const COUNT = 720
const keyOf = (asset: Asset, step: number) => asset.id + '/' + step
const recent = (asset: Asset, step: number) =>
  history(asset, step / 1000, Date.now() - COUNT * step).then((rows) => chartMinutes(asset.id, step, rows))

// Świece wczytane, zanim wykres się pokaże. Dzięki nim po wejściu do gry stoi od razu gotowy.
const primed = new Map<string, Candle[]>()
export const primeCandles = (asset: Asset, step: number) =>
  recent(asset, step).then(
    (list) => void primed.set(keyOf(asset, step), list),
    () => {},
  )

// Świece wybranego instrumentu. Przychodzą z giełdy i od tej chwili rosną z każdym nowym kursem. Na osi stoi
// czas giełdy, także tam, gdzie kurs dociera później.
export function useCandles(asset: Asset, step: number, now: number, tape?: Candle[]) {
  const key = keyOf(asset, step)
  const [real, setReal] = useState(() => {
    const list = primed.get(key)
    return list && { key, list }
  })
  const [failed, setFailed] = useState(''),
    taped = !!tape
  useEffect(() => {
    if (taped) return
    let gone = false,
      misses = 0,
      timer: ReturnType<typeof setTimeout>
    // Po odmowie giełdy pytamy po 4 sekundach, a potem coraz rzadziej, najwyżej raz na minutę.
    // Po sesji nowych świec już nie będzie, więc wystarczy zajrzeć co kilka minut.
    const later = () => {
      const usual = isOpen(asset, Date.now()) ? 60_000 : 300_000
      timer = setTimeout(get, misses ? Math.min(60_000, 2000 * 2 ** misses) : usual)
    }
    const get = async () => {
      try {
        const list = await recent(asset, step)
        if (gone) return
        misses = 0
        setReal({ key, list })
        setFailed('')
      } catch {
        if (gone) return
        misses++
        setFailed(key)
      }
      later()
    }
    if (primed.delete(key)) later()
    else void get()
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [asset, step, key, taped])
  return useMemo(() => {
    if (tape) return { list: tape, failed: false }
    if (real?.key !== key) return { list: undefined, failed: failed === key }
    const { list } = real,
      last = list[list.length - 1],
      price = livePrice(asset) ?? last.c,
      stamp = stampOf(asset, now) ?? last.t,
      long = step >= WEEK,
      t = long ? startOf(stamp, step) : last.t + Math.floor((stamp - last.t) / step) * step
    if (t > last.t) {
      // Po przerwie w handlu świeca zaczyna się od pierwszej ceny, a nie od ostatniej sprzed przerwy. Między
      // tygodniami taką przerwę ma wszystko poza krypto.
      const o = (long ? !asset.pair : t - last.t > step) ? price : last.c
      list.push({ t, o, h: Math.max(o, price), l: Math.min(o, price), c: price })
    } else if (t === last.t) {
      last.h = Math.max(last.h, price)
      last.l = Math.min(last.l, price)
      last.c = price
    }
    return { list, failed: false }
  }, [asset, step, now, real, key, failed, tape])
}

// Etykieta linii: opis zmienia się razem z ceną, gdy gracz ją przeciąga.
export type Pin = {
  text: (price: number) => ReactNode
  move?: (price: number) => void
  acts?: { text: string; name: string; run: () => void }[]
  shut?: { name: string; run: () => void; off?: boolean }
}
export type Level = Omit<Line, 'pin'> & { side?: 'left' | 'right'; pin?: Pin }
type Range = { lo: number; hi: number }
// To, co właśnie robi palec albo kursor.
type Grip =
  | { kind: 'pan'; from: Point; pan: number; range: Range; moved: boolean }
  | { kind: 'axis'; from: Point; range: Range }
  | { kind: 'time'; from: Point; slot: number }
  | { kind: 'pinch'; gap: number; slot: number }
  // by: o ile linia leży wyżej albo niżej niż miejsce, za które gracz ją złapał.
  | { kind: 'level'; id: string; by: number }
  | { kind: 'shape'; shape: Shape; dot?: number; from: Point; moved: boolean }
  | { kind: 'draw'; from: Point; fresh: boolean }

export function Chart({
  asset,
  step,
  list,
  open,
  look,
  change,
  levels,
  studies,
  signals,
  hand,
  take,
  small = false,
  drill = false,
  active = true,
  fresh = 0,
  offer,
  children,
}: {
  asset: Asset
  step: number
  list: Candle[]
  // Czy rynek jest otwarty.
  open: boolean
  look: Look
  change: (part: Partial<Look>) => void
  levels: Level[]
  studies: Drawn[]
  signals: Signal[]
  hand: Hand
  take: (hand: Hand) => void
  small?: boolean
  // Trening na historii: własna tablica rysunków, a zamiast dat numery dni.
  drill?: boolean
  active?: boolean
  // Ile razy gracz zresetował ten wykres.
  fresh?: number
  // Co można dodać przy wskazanej cenie.
  offer: (price: number, close: () => void) => ReactNode
  // Przyciski kupna i sprzedaży.
  children?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const adder = useRef<HTMLButtonElement>(null)
  const pointer = useRef<Point>(null)
  const eased = useRef({ key: '', price: 0 })
  const sight = useRef<{ slot: number; pan: number; range: Range | null }>({
    slot: look.slot,
    pan: 0,
    range: null,
  })
  const shot = useRef<Painted>(undefined)
  const grip = useRef<Grip>(null)
  const fingers = useRef(new Map<number, Point>())
  // Rysunek w trakcie albo linijka, która znika przy następnym kliknięciu.
  const sketch = useRef<{ shape: Shape; done: boolean }>(null)
  const moving = useRef<Shape>(null)
  const ink = useRef(inksOf[0])
  const [held, setHeld] = useState<{ id: string; price: number } | null>(null)
  const [auto, setAuto] = useState(true)
  const [away, setAway] = useState(false)
  const [chosen, setChosen] = useState('')
  const [asked, setAsked] = useState<number | null>(null)
  const board = boardOf(drill ? DRILL : asset.id)
  const shapes = useSyncExternalStore(board.subscribe, board.view)
  const price = list[list.length - 1].c
  const lines = levels.map(({ side, pin, ...line }): Line => ({
    ...line,
    price: held?.id === line.id ? held.price : line.price,
    pin: pin && (side ?? 'left'),
  }))
  const drawing = hand.tool !== 'cross'
  const picked = look.hide.includes('shapes') ? undefined : shapes.find((shape) => shape.id === chosen)

  const draw = useRef(() => {})
  draw.current = () => {
    if (!canvas.current || !box.current) return
    const find = (name: string) => box.current!.querySelector<HTMLElement>(name),
      quick = find('.desk-quick'),
      card = find('.desk-aim')
    // Na wąskim ekranie przyciski stoją pod wykresem, więc niczego nie zasłaniają.
    const shade =
      quick && getComputedStyle(quick).position === 'absolute'
        ? { w: quick.offsetLeft + quick.offsetWidth, h: quick.offsetTop + quick.offsetHeight }
        : { w: 0, h: 0 }
    const visible = look.hide.includes('shapes')
      ? []
      : shapes.map((shape) => (shape.id === moving.current?.id ? moving.current : shape))
    const { slot, pan, range } = sight.current
    shot.current = paint(
      canvas.current,
      {
        ...{ asset, step, list, open, look, slot, pan, range, lines, studies, signals, chosen, shade, small },
        origin: drill && open ? list[0].t : undefined,
        price: eased.current.price,
        shapes: sketch.current ? [...visible, sketch.current.shape] : visible,
        held: held?.id ?? '',
        foot: find('.desk-axis')?.offsetWidth ?? 0,
        deck: card && getComputedStyle(card).position === 'absolute' ? card.offsetTop : 0,
      },
      pointer.current,
    )
    if (!shot.current) return
    const { frame, spots } = shot.current
    box.current.querySelectorAll<HTMLElement>('.desk-pin').forEach((pin) => {
      const spot = spots.get(pin.dataset.id!)
      pin.hidden = !spot
      if (spot) pin.style.translate = `${spot.x}px ${spot.y}px`
    })
    const at = pointer.current,
      plus = adder.current!
    plus.hidden = !at || drawing || !!grip.current || at.x > frame.right || at.y > frame.bottom
    if (!plus.hidden) plus.style.translate = `${frame.right}px ${at!.y}px`
    const palette = find('.desk-ink')
    const own = moving.current ?? picked
    if (palette && own) {
      const xs = own.dots.map((d) => frame.across(d.t)),
        ys = own.dots.map((d) => frame.y(d.p)),
        // Nad prognozą stoi jeszcze podpis celu.
        label = own.kind === 'long' || own.kind === 'short' ? 22 : 0,
        top = Math.min(...ys) - palette.offsetHeight - (14 + label) * frame.u
      palette.style.translate = `${clamp(Math.min(...xs), 4, Math.max(4, frame.right - palette.offsetWidth - 4))}px ${clamp(
        top > 0 ? top : Math.max(...ys) + 14 * frame.u,
        2,
        Math.max(2, frame.bottom - palette.offsetHeight - 2),
      )}px`
    }
  }

  const { slot } = look
  // Klatka płynnego powrotu po „Zresetuj wykres”. Ruch gracza kończy go od razu.
  const way = useRef(0)
  const land = () => {
    if (!way.current) return
    cancelAnimationFrame(way.current)
    way.current = 0
    sight.current = { slot, pan: 0, range: null }
    draw.current()
  }
  useEffect(() => {
    land()
    sight.current.slot = slot
  }, [slot])
  const key = asset.id + '/' + step
  // Nowy instrument, inna świeca i reset zaczynają od najnowszych cen i automatycznej skali.
  const restart = () => {
    land()
    sight.current.pan = 0
    sight.current.range = null
    sketch.current = moving.current = grip.current = null
    setAuto(true)
    setAway(false)
    setChosen('')
    setAsked(null)
    setHeld(null)
  }
  useEffect(restart, [key])
  // Ręczny zakres cen z jednej skali na drugiej nic nie znaczy, a zera logarytmiczna w ogóle nie zna.
  useEffect(() => {
    sight.current.range = null
    setAuto(true)
  }, [look.scale])
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    if (!fresh) return
    const { pan } = sight.current,
      old = shot.current?.frame
    // Powiększenie z ostatniej chwili nie zdążyło się zapisać i już nie powinno.
    clearTimeout(settle.current)
    restart()
    sight.current.slot = slot
    pointer.current = null
    draw.current()
    const end = shot.current?.frame
    if (!old || !end || calm()) return
    const { lo, hi } = end,
      began = performance.now()
    const run = (now: number) => {
      const k = clamp((now - began) / 520),
        mix = (from: number, to: number) => from + (to - from) * (1 - (1 - k) ** 3)
      sight.current = {
        slot: mix(old.slot / old.u, slot),
        pan: mix(pan, 0),
        range: k < 1 ? { lo: mix(old.lo, lo), hi: mix(old.hi, hi) } : null,
      }
      way.current = k < 1 ? requestAnimationFrame(run) : 0
      draw.current()
    }
    run(began)
    return land
  }, [fresh])
  // Skończony pomiar zostaje na wykresie, mimo że kursor wraca do zwykłego krzyżyka.
  useEffect(() => {
    if (!sketch.current?.done) sketch.current = null
    // Paleta zaznaczonego rysunku zasłaniałaby miejsce na nowy.
    if (hand.tool !== 'cross') setChosen('')
  }, [hand])
  // Cofnięty wykres stoi w miejscu, gdy na końcu dochodzą nowe świece.
  const newest = useRef({ key, t: 0 })
  useEffect(() => {
    const { t } = newest.current,
      end = list[list.length - 1].t
    if (newest.current.key === key && t && end > t && sight.current.pan > 0.5) {
      let added = 0
      for (let i = list.length - 1; i > 0 && list[i].t > t; i--) added++
      sight.current.pan += added
    }
    newest.current = { key, t: end }
  })
  useEffect(() => {
    // Kurs dojeżdża do nowej wartości w ułamku sekundy, zamiast skakać.
    const from = eased.current.key === key && !calm() ? eased.current.price : price,
      began = performance.now()
    eased.current.key = key
    let frame = 0
    const run = (now: number) => {
      const k = from === price ? 1 : clamp((now - began) / 320)
      eased.current.price = from + (price - from) * (1 - (1 - k) ** 3)
      draw.current()
      if (k < 1) frame = requestAnimationFrame(run)
    }
    run(began)
    return () => cancelAnimationFrame(frame)
  })

  const F = look.scale === 'log' ? Math.log : (v: number) => v,
    G = look.scale === 'log' ? Math.exp : (v: number) => v
  const limit = (pan: number) => {
    const f = shot.current?.frame
    return clamp(pan, f ? -Math.floor((f.right / f.slot) * 0.7) : 0, Math.max(0, list.length - 8))
  }
  const slide = (pan: number) => {
    sight.current.pan = limit(pan)
    setAway(sight.current.pan > 1.5)
  }
  const fixRange = (range: Range | null) => {
    sight.current.range = range
    setAuto(!range)
  }
  const resize = (next: number, about?: number) => {
    const f = shot.current?.frame,
      { pan, slot } = sight.current
    const size = fitSlot(next)
    // Przy najnowszych świecach prawy brzeg stoi, a w historii stoi miejsce pod kursorem.
    if (f && about !== undefined && pan > 1.5) {
      const from = (f.right - 10 * f.u - about) / f.u
      slide(pan + from / slot - from / size)
    }
    sight.current.slot = size
  }
  const keep = () => {
    clearTimeout(settle.current)
    settle.current = setTimeout(() => changed.current({ slot: sight.current.slot }), 250)
  }
  const changed = useRef(change)
  changed.current = change
  const wheel = useRef((_: WheelEvent) => {})
  wheel.current = (e) => {
    // Na wąskim ekranie kółko przewija stronę, więc wykres go nie zabiera.
    if (!e.ctrlKey && !matchMedia('(min-width: 1140px)').matches) return
    e.preventDefault()
    land()
    const across = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX,
      f = shot.current?.frame
    if (Math.abs(across) > Math.abs(e.deltaY) || e.shiftKey)
      slide(sight.current.pan - across / (f?.slot ?? 8))
    else {
      resize(
        sight.current.slot * Math.exp(-e.deltaY * 0.0014),
        e.clientX - canvas.current!.getBoundingClientRect().x,
      )
      keep()
    }
    draw.current()
  }
  useEffect(() => {
    const node = canvas.current!,
      watcher = new ResizeObserver(() => draw.current()),
      roll = (e: WheelEvent) => wheel.current(e)
    watcher.observe(node)
    node.addEventListener('wheel', roll, { passive: false })
    return () => {
      watcher.disconnect()
      clearTimeout(settle.current)
      node.removeEventListener('wheel', roll)
    }
  }, [])

  const local = (e: { clientX: number; clientY: number }): Point => {
    const area = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - area.x, y: e.clientY - area.y }
  }
  const round = (value: number) => Number(Math.max(0, value).toFixed(asset.digits))
  const dotOf = (p: Point, free = false): Dot => {
    const { frame } = shot.current!,
      inside = { x: Math.min(p.x, frame.right), y: clamp(p.y, 0, frame.bottom) }
    return look.magnet && !free ? snap(frame, list, inside) : dotAt(frame, inside, free)
  }
  const near = (p: Point) => {
    const { frame } = shot.current!
    return levels.find((level) => level.pin?.move && Math.abs(frame.y(level.price) - p.y) < 5 * frame.u)
  }
  const finish = (shape: Shape) => {
    sketch.current = null
    if (shape.kind === 'zoom') {
      const { frame } = shot.current!,
        [a, b] = shape.dots,
        xs = [frame.at(frame.across(a.t)), frame.at(frame.across(b.t))].sort((m, n) => m - n)
      if (xs[1] - xs[0] >= 2 && a.p !== b.p) {
        sight.current.slot = fitSlot((frame.right - 12 * frame.u) / (xs[1] - xs[0] + 1) / frame.u)
        slide(list.length - 1 - xs[1])
        fixRange({ lo: Math.min(a.p, b.p), hi: Math.max(a.p, b.p) })
        keep()
      }
    } else if (shape.kind === 'ruler') sketch.current = { shape, done: true }
    else {
      board.set([...shapes, shape])
      if (!look.keep) setChosen(shape.id)
      if (look.keep) return
    }
    take({ tool: 'cross' })
  }

  const press = (e: Press<HTMLElement>) => {
    if (e.target !== canvas.current || e.button || !shot.current) return
    const p = local(e),
      { frame } = shot.current,
      touch = e.pointerType !== 'mouse'
    canvas.current!.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, p)
    if (sketch.current?.done) sketch.current = null
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()]
      grip.current = { kind: 'pinch', gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, slot: sight.current.slot }
      return
    }
    const range = { lo: frame.lo, hi: frame.hi }
    if (p.x > frame.right) grip.current = { kind: 'axis', from: p, range }
    else if (p.y > frame.floor) grip.current = { kind: 'time', from: p, slot: sight.current.slot }
    else if (drawing) {
      const { tool, text } = hand,
        kind = tool as Shape['kind']
      const make = (dots: Dot[]): Shape => ({
        ...{ id: shapeId(), kind, dots, text },
        color: tool === 'text' ? '#ffd166' : ink.current,
      })
      if (sketch.current) {
        const { dots } = sketch.current.shape
        dots[dots.length - 1] = dotOf(p)
        grip.current = { kind: 'draw', from: p, fresh: false }
      } else if (tool === 'long' || tool === 'short') finish(make(forecast(frame, tool === 'long', dotOf(p))))
      else if (
        tool === 'brush' ||
        kind === 'ruler' ||
        kind === 'zoom' ||
        drawings[tool as Drawing].dots > 1
      ) {
        const first = dotOf(p, tool === 'brush')
        sketch.current = { shape: make(tool === 'brush' ? [first] : [first, first]), done: false }
        grip.current = { kind: 'draw', from: p, fresh: true }
      } else finish(make([dotOf(p)]))
    } else {
      const hit = look.hide.includes('shapes')
          ? undefined
          : hitShape(frame, shapes, chosen, p, touch ? 13 : 6),
        line = !touch && near(p)
      if (hit) {
        setChosen(hit.shape.id)
        grip.current = look.lock
          ? { kind: 'pan', from: p, pan: sight.current.pan, range, moved: false }
          : { kind: 'shape', ...hit, from: p, moved: false }
      } else if (line) {
        sight.current.range ??= range
        grip.current = { kind: 'level', id: line.id, by: frame.y(line.price) - p.y }
      } else grip.current = { kind: 'pan', from: p, pan: sight.current.pan, range, moved: false }
    }
    draw.current()
  }

  const move = (e: Press<HTMLElement>) => {
    if (!shot.current || asked !== null) return
    const p = local(e),
      { frame } = shot.current,
      grab = grip.current,
      touch = e.pointerType !== 'mouse'
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, p)
    if (!grab) {
      if (touch) return
      const target = e.target as Element
      if (target === canvas.current) pointer.current = p
      else if (!target.closest('.desk-plus')) pointer.current = null
      if (sketch.current && !sketch.current.done) {
        const { dots } = sketch.current.shape
        dots[dots.length - 1] = dotOf(p)
      }
      const hit =
        !drawing &&
        !look.hide.includes('shapes') &&
        p.x < frame.right &&
        hitShape(frame, shapes, chosen, p, 6)
      canvas.current!.style.cursor =
        p.x > frame.right
          ? 'ns-resize'
          : p.y > frame.floor
            ? 'ew-resize'
            : hit
              ? 'pointer'
              : !drawing && near(p)
                ? 'ns-resize'
                : ''
    } else if (grab.kind === 'pinch') {
      const [a, b] = [...fingers.current.values()]
      if (b) resize((grab.slot * Math.hypot(a.x - b.x, a.y - b.y)) / grab.gap)
    } else if (grab.kind === 'pan') {
      const dx = p.x - grab.from.x,
        dy = p.y - grab.from.y
      if (!grab.moved && Math.hypot(dx, dy) < 5) return
      grab.moved = true
      pointer.current = null
      slide(grab.pan + dx / frame.slot)
      // Ze skalą ustawioną ręcznie wykres przesuwa się też w pionie.
      if (sight.current.range) {
        const lo = F(grab.range.lo),
          hi = F(grab.range.hi),
          by = (dy / frame.bottom) * (hi - lo)
        sight.current.range = { lo: G(lo + by), hi: G(hi + by) }
      }
    } else if (grab.kind === 'axis') {
      const lo = F(grab.range.lo),
        hi = F(grab.range.hi),
        half = ((hi - lo) / 2) * Math.exp((p.y - grab.from.y) / (130 * frame.u)),
        middle = (hi + lo) / 2
      fixRange({ lo: G(middle - half), hi: G(middle + half) })
    } else if (grab.kind === 'time') {
      const reach = frame.right + 30 * frame.u
      sight.current.slot = fitSlot(grab.slot * clamp((reach - p.x) / (reach - grab.from.x), 0.1, 10))
      keep()
    } else if (grab.kind === 'level') {
      const range = sight.current.range,
        y = p.y + grab.by
      // Przy brzegu skala rozciąga się dalej, żeby dało się dojechać poza widoczne ceny.
      if (range && (y < 12 * frame.u || y > frame.bottom - 12 * frame.u)) {
        const by = (F(range.hi) - F(range.lo)) * 0.03
        if (y < 12 * frame.u) range.hi = G(F(range.hi) + by)
        else range.lo = Math.max(range.lo * 0.2, G(F(range.lo) - by))
      }
      setHeld({ id: grab.id, price: round(frame.value(clamp(y, 1, frame.bottom - 1))) })
    } else if (grab.kind === 'shape') {
      if (!grab.moved && Math.hypot(p.x - grab.from.x, p.y - grab.from.y) < 4) return
      grab.moved = true
      const { shape, dot } = grab
      const dots =
        dot === undefined
          ? shape.dots.map((d) =>
              dotAt(
                frame,
                {
                  x: frame.across(d.t) + p.x - grab.from.x,
                  y: frame.y(d.p) + p.y - grab.from.y,
                },
                shape.kind === 'brush',
              ),
            )
          : shape.dots.map((d, i) => (i === dot ? dotOf(p) : d))
      // Cel i strata prognozy kończą się w tej samej chwili.
      if ((shape.kind === 'long' || shape.kind === 'short') && dot) {
        const t = Math.max(dots[dot].t, dots[0].t + step)
        dots[1] = { ...dots[1], t }
        dots[2] = { ...dots[2], t }
      }
      moving.current = { ...shape, dots }
    } else if (sketch.current) {
      const { shape } = sketch.current
      if (shape.kind === 'brush') {
        const last = shape.dots[shape.dots.length - 1]
        if (Math.hypot(frame.across(last.t) - p.x, frame.y(last.p) - p.y) > 3 && shape.dots.length < 600)
          shape.dots.push(dotOf(p, true))
      } else shape.dots[shape.dots.length - 1] = dotOf(p)
      pointer.current = touch ? null : p
    }
    draw.current()
  }

  const release = (e: Press<HTMLElement>, undone = false) => {
    fingers.current.delete(e.pointerId)
    const grab = grip.current
    if (!grab || !shot.current) return
    grip.current = null
    const p = local(e)
    if (grab.kind === 'level') {
      const level = levels.find((level) => level.id === grab.id)
      if (held && !undone) level?.pin?.move?.(held.price)
      setHeld(null)
      if (auto) sight.current.range = null
    } else if (grab.kind === 'shape') {
      const next = moving.current
      moving.current = null
      if (next && !undone) board.set(shapes.map((shape) => (shape.id === next.id ? next : shape)))
    } else if (grab.kind === 'pan' && !grab.moved && !undone) {
      setChosen((old) => (look.lock ? old : ''))
      // Na telefonie dotknięcie stawia krzyżyk, a drugie go zdejmuje.
      if (e.pointerType !== 'mouse') pointer.current = pointer.current ? null : p
    } else if (grab.kind === 'pinch') {
      keep()
      fingers.current.clear()
    } else if (grab.kind === 'draw' && sketch.current) {
      const { shape } = sketch.current,
        still = Math.hypot(p.x - grab.from.x, p.y - grab.from.y) < 8
      if (undone) sketch.current = null
      else if (shape.kind === 'brush') {
        if (shape.dots.length > 2) finish(shape)
        else sketch.current = null
      } else if (!grab.fresh || !still) {
        const { kind } = shape
        const whole = kind === 'ruler' || kind === 'zoom' ? 2 : drawings[kind].dots
        if (shape.dots.length >= whole) finish(shape)
        else shape.dots.push(shape.dots[shape.dots.length - 1])
      }
    }
    draw.current()
  }

  const keys = useRef((_: KeyboardEvent) => {})
  keys.current = (e) => {
    if ((e.target as Element).closest?.('input, textarea, select, .desk-pop, dialog')) return
    const eat = () => {
      e.preventDefault()
      e.stopPropagation()
      draw.current()
    }
    if (e.key === 'Escape' && (sketch.current || drawing || chosen)) {
      if (sketch.current) sketch.current = null
      else if (drawing) take({ tool: 'cross' })
      else setChosen('')
      eat()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && picked && !look.lock) {
      board.set(shapes.filter((shape) => shape !== picked))
      eat()
    } else if (active && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      board.undo()
      eat()
    }
  }
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e)
    document.addEventListener('keydown', listen, true)
    return () => document.removeEventListener('keydown', listen, true)
  }, [])

  const close = () => {
    setAsked(null)
    pointer.current = null
  }
  const ask = (at: number) => shot.current && setAsked(round(shot.current.frame.value(at)))
  return (
    <div
      className={'desk-view' + (drawing ? ' busy' : '')}
      ref={box}
      onPointerDownCapture={land}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={(e) => release(e)}
      onPointerCancel={(e) => release(e, true)}
      onPointerLeave={(e) => {
        if (grip.current || asked !== null || e.pointerType !== 'mouse') return
        pointer.current = null
        draw.current()
      }}
    >
      <div className="desk-sign" aria-hidden="true">
        <span>
          <Signature />
        </span>
      </div>
      <canvas
        ref={canvas}
        className="desk-canvas"
        role="img"
        aria-label={tr`Wykres: ${asset.name}, teraz ${quote(price, asset)}`}
        onDoubleClick={(e) => {
          const { frame } = shot.current!
          if (local(e).x > frame.right) fixRange(null)
          else if (local(e).y > frame.floor) slide(0)
          draw.current()
        }}
        onContextMenu={(e) => {
          const p = local(e),
            { frame } = shot.current!
          if (p.x > frame.right || p.y > frame.bottom || drawing) return
          e.preventDefault()
          grip.current = null
          pointer.current = p
          draw.current()
          ask(p.y)
        }}
      />
      {levels.map(({ id, tone, price, soft, side = 'left', pin }) => {
        if (!pin) return
        const { text, move, acts, shut } = pin
        return (
          <div
            key={id}
            hidden
            data-id={id}
            className={`desk-pin ${tone} ${side}${soft ? ' faint' : ''}${move ? ' loose' : ''}`}
            onPointerDown={(e) => {
              if (!move || e.button || (e.target as Element).closest('button') || !shot.current) return
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              const { lo, hi, y } = shot.current.frame,
                line = y(price)
              sight.current.range ??= { lo, hi }
              // Podpis bywa odsunięty od linii, a linia spoza ekranu wchodzi od razu pod palec.
              const seen = line > 0 && line < shot.current.frame.bottom
              grip.current = { kind: 'level', id, by: seen ? line - local(e).y : 0 }
            }}
          >
            <span>{text(held?.id === id ? held.price : price)}</span>
            {acts?.map(({ text, name, run }) => (
              <button
                type="button"
                className="desk-act"
                key={text}
                aria-label={name}
                title={name}
                onClick={run}
              >
                {text}
              </button>
            ))}
            {shut && (
              <button
                type="button"
                aria-label={shut.name}
                title={shut.name}
                disabled={shut.off}
                onClick={shut.run}
              >
                <X />
              </button>
            )}
          </div>
        )
      })}
      <button
        type="button"
        ref={adder}
        hidden
        className="desk-plus"
        aria-label={tr('Dodaj przy tej cenie')}
        title={tr('Alarm, zlecenie albo linia przy tej cenie')}
        aria-expanded={asked !== null}
        onClick={() => pointer.current && ask(pointer.current.y)}
      >
        <Plus />
      </button>
      {asked !== null && (
        <Floating label={tr('Dodaj przy tej cenie')} anchor={adder} close={close}>
          {offer(asked, close)}
        </Floating>
      )}
      {picked && (
        <div className="desk-ink" role="group" aria-label={tr('Wybrany rysunek')}>
          {picked.kind !== 'emoji' &&
            picked.kind !== 'long' &&
            picked.kind !== 'short' &&
            picked.kind !== 'fib' &&
            inksOf.map((color, i) => (
              <button
                type="button"
                key={color}
                aria-label={tr`Kolor ${i + 1} z ${inksOf.length}`}
                aria-pressed={picked.color === color}
                style={{ background: color }}
                onClick={() => {
                  ink.current = color
                  board.set(shapes.map((shape) => (shape === picked ? { ...shape, color } : shape)))
                }}
              />
            ))}
          <button
            type="button"
            className="bin"
            aria-label={tr('Usuń ten rysunek')}
            title={tr('Usuń ten rysunek')}
            onClick={() => board.set(shapes.filter((shape) => shape !== picked))}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {away && (
        <button
          type="button"
          className="desk-newest"
          aria-label={tr('Do najnowszych świec')}
          title={tr('Do najnowszych świec')}
          onClick={() => {
            slide(0)
            draw.current()
          }}
        >
          <ChevronsRight />
        </button>
      )}
      {active && (
        <div className="desk-axis" role="group" aria-label={tr('Skala wykresu')}>
          {zoneAt(Date.now()) && (
            <span title={tr('Godziny na wykresie są w czasie warszawskim')}>{zoneAt(Date.now())}</span>
          )}
          <button
            type="button"
            aria-label={tr('Węższe świece')}
            title={tr('Węższe świece')}
            onClick={() => change({ slot: fitSlot(look.slot / 1.3) })}
          >
            <Minus />
          </button>
          <button
            type="button"
            aria-label={tr('Szersze świece')}
            title={tr('Szersze świece')}
            onClick={() => change({ slot: fitSlot(look.slot * 1.3) })}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label={tr('Skala procentowa')}
            title={tr('Skala procentowa')}
            aria-pressed={look.scale === 'percent'}
            onClick={() => change({ scale: look.scale === 'percent' ? 'linear' : 'percent' })}
          >
            %
          </button>
          <button
            type="button"
            aria-label={tr('Skala logarytmiczna')}
            title={tr('Skala logarytmiczna')}
            aria-pressed={look.scale === 'log'}
            onClick={() => change({ scale: look.scale === 'log' ? 'linear' : 'log' })}
          >
            {tr('log')}
          </button>
          <button
            type="button"
            aria-label={tr('Skala automatyczna')}
            title={tr('Skala automatyczna: ceny zawsze wypełniają wykres')}
            aria-pressed={auto}
            onClick={() => {
              const f = shot.current?.frame
              fixRange(auto && f ? { lo: f.lo, hi: f.hi } : null)
            }}
          >
            {tr('auto')}
          </button>
        </div>
      )}
      {children}
    </div>
  )
}
