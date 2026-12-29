import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  ChartCandlestick,
  Check,
  EyeOff,
  List,
  Plus,
  ReceiptText,
  RotateCcw,
  Trophy,
} from 'lucide-react'
import { panels, type Look } from './look'
import {
  beside,
  inRow,
  nextTo,
  seatBeside,
  seatIn,
  stepSeat,
  tiles,
  usualPile,
  usualSeats,
  zoneOf,
  zones,
  type Block,
  type Tile,
  type Zone,
} from './tiles'
import { tr, words } from '../lang'

const icons = {
  assets: List,
  chart: ChartCandlestick,
  ticket: ReceiptText,
  mine: Briefcase,
  rank: Trophy,
  moves: Activity,
}
const nameOf = (block: Block) => (block === 'chart' ? tr('Wykres') : panels[block])
const places: Record<Zone, string> = words({
  left: 'lewa kolumna',
  low: 'pod wykresem',
  right: 'prawa kolumna',
})
type Rect = { x: number; y: number; w: number; h: number }
const styleOf = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h }) as CSSProperties
export const plainTiles = (): Partial<Look> => ({ seats: usualSeats, pile: usualPile, off: [], pin: false })

// Układanie kafelków. Każdy zamienia się w kolorowy klocek z nazwą, który można przeciągnąć, przestawić strzałkami
// albo schować. Schowane czekają na liście obok przycisku „Gotowe”.
export function Arrange({
  look,
  change,
  narrow,
  close,
}: {
  look: Look
  change: (part: Partial<Look>) => void
  // Kafelki stoją jeden pod drugim.
  narrow: boolean
  close: () => void
}) {
  const box = useRef<HTMLDivElement>(null),
    ready = useRef<HTMLButtonElement>(null)
  const [rects, setRects] = useState<Partial<Record<Block | Zone, Rect>>>({})
  // x i y to przesunięcie, a origin to miejsce chwycenia: klocek kurczy się do niego, więc nie ucieka spod kursora.
  const [drag, setDrag] = useState<{ tile: Block; x: number; y: number; origin: string }>()
  const [goal, setGoal] = useState<{ rect: Rect; part: Partial<Look> }>()
  const [told, setTold] = useState('')
  const held = useRef<{ x: number; y: number }>(null)
  const { seats, pile, off, plan } = look
  const flat = !narrow && plan === 'flat',
    // Jedna kolejka zamiast trzech miejsc wokół wykresu.
    line = narrow || flat
  const seen = (block: Block) => block === 'chart' || !off.includes(block)
  const movable = (block: Block) => narrow || (block !== 'chart' && !(flat && block === 'assets'))

  const now = useRef(close)
  now.current = close
  const slim = useRef(narrow).current
  useEffect(() => {
    ready.current!.focus({ preventScroll: true })
    // Na telefonie klocki muszą zmieścić się nad panelem z przyciskami.
    if (slim)
      box.current!.closest('.desk')!.querySelector('.desk-floor')!.scrollIntoView({ behavior: 'instant' })
    const leave = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      now.current()
    }
    document.addEventListener('keydown', leave)
    return () => document.removeEventListener('keydown', leave)
  }, [slim])
  // Klocki leżą dokładnie na kafelkach, więc po każdej zmianie mierzą je od nowa.
  useLayoutEffect(() => {
    const desk = box.current!.closest<HTMLElement>('.desk')!
    const measure = () => {
      const from = desk.getBoundingClientRect(),
        next: typeof rects = {}
      const put = (key: Block | Zone, node: Element | null) => {
        if (!node) return
        const { x, y, width: w, height: h } = node.getBoundingClientRect()
        next[key] = { x: x - from.x, y: y - from.y, w, h }
      }
      for (const block of [...tiles, 'chart'] as const)
        put(block, desk.querySelector(block === 'ticket' ? '.desk-order' : '.desk-' + block))
      for (const zone of zones) put(zone, desk.querySelector(`.desk-void[data-zone="${zone}"]`))
      setRects((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(desk)
    for (const node of desk.querySelectorAll('.desk-floor *:is(.desk-void, .desk-chart, .desk-order)'))
      watcher.observe(node)
    return () => watcher.disconnect()
  }, [seats, pile, off, plan, narrow])

  const same = (part: Partial<Look>) =>
    JSON.stringify({ seats, pile, ...part }) === JSON.stringify({ seats, pile })
  const place = (block: Block, other: Block, after: boolean): Partial<Look> =>
    line
      ? { pile: beside(pile, block, other, after) }
      : { seats: seatBeside(seats, block as Tile, other as Tile, after) }
  // Kafelek, nad którym jest palec albo kursor, i jego połowa, w której wyląduje przeciągany.
  function aim(block: Block, x: number, y: number) {
    const inside = ({ x: left, y: top, w, h }: Rect) => x >= left && x <= left + w && y >= top && y <= top + h
    for (const other of [...tiles, 'chart'] as const) {
      const rect = rects[other]
      if (!rect || other === block || !movable(other) || !inside(rect)) continue
      const column = narrow || (!flat && (zoneOf(seats, other as Tile) !== 'low' || plan === 'tall')),
        after = column ? y > rect.y + rect.h / 2 : x > rect.x + rect.w / 2,
        part = place(block, other, after)
      if (same(part)) return
      const half = column ? { ...rect, h: rect.h / 2 } : { ...rect, w: rect.w / 2 }
      if (after) Object.assign(half, column ? { y: rect.y + rect.h / 2 } : { x: rect.x + rect.w / 2 })
      return { rect: half, part }
    }
    for (const zone of zones) {
      const rect = rects[zone]
      if (rect && inside(rect)) return { rect, part: { seats: seatIn(seats, block as Tile, zone, 'last') } }
    }
  }
  const say = (block: Block, part: Partial<Look>) => {
    const next = { seats, pile, ...part }
    const zone = !line && zoneOf(next.seats, block as Tile),
      list: Block[] = zone ? next.seats[zone] : flat ? inRow(next.pile) : next.pile,
      shown = list.filter(seen)
    setTold(
      tr`${nameOf(block)}: ${zone ? places[zone] + ', ' : ''}miejsce ${shown.indexOf(block) + 1} z ${shown.length}`,
    )
  }
  const move = (block: Block, part?: Partial<Look>) => {
    if (!part) return
    change(part)
    say(block, part)
  }
  const step = (block: Block, by: 1 | -1): Partial<Look> | undefined => {
    if (!line) {
      const next = stepSeat(seats, block as Tile, by, seen)
      return next && { seats: next }
    }
    const other = nextTo<Block>(flat ? inRow(pile) : pile, block, by, seen)
    return other && { pile: beside(pile, block, other, by > 0) }
  }
  const at = (e: PointerEvent) => {
    const { x, y } = box.current!.closest('.desk')!.getBoundingClientRect()
    return [e.clientX - x, e.clientY - y] as const
  }
  const stop = () => {
    held.current = null
    setDrag(undefined)
    setGoal(undefined)
  }
  const cover = (block: Block) => {
    const rect = rects[block]
    if (!rect) return null
    const Icon = icons[block],
      name = nameOf(block),
      free = movable(block),
      own = drag?.tile === block
    const [Back, On] = narrow ? [ArrowUp, ArrowDown] : [ArrowLeft, ArrowRight]
    return (
      <div
        key={block}
        role="group"
        aria-label={name}
        className={'desk-cover' + (free ? ' free' : '') + (own ? ' held' : '')}
        data-block={block}
        style={{
          ...styleOf(rect),
          ...(own && { translate: `${drag.x}px ${drag.y}px`, transformOrigin: drag.origin }),
        }}
        onPointerDown={(e) => {
          if (!free || e.button || (e.target as Element).closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          held.current = { x: e.clientX, y: e.clientY }
          const [x, y] = at(e)
          setDrag({ tile: block, x: 0, y: 0, origin: `${x - rect.x}px ${y - rect.y}px` })
        }}
        onPointerMove={(e) => {
          const from = held.current
          if (!from || !own) return
          setDrag({ ...drag, x: e.clientX - from.x, y: e.clientY - from.y })
          setGoal(aim(block, ...at(e)))
        }}
        onPointerUp={(e) => {
          if (!own) return
          move(block, aim(block, ...at(e))?.part)
          stop()
        }}
        onLostPointerCapture={stop}
      >
        <Icon />
        <b>{name}</b>
        {block === 'chart' && !free && <small>{tr('stoi zawsze w środku')}</small>}
        {(free || block === 'assets') && block !== 'chart' && (
          <button
            type="button"
            className="hide"
            aria-label={tr('Ukryj')}
            title={tr`Ukryj: ${name}`}
            onClick={() => {
              change({ off: [...off, block] })
              setTold(tr`${name}: ukryte`)
              ready.current!.focus({ preventScroll: true })
            }}
          >
            <EyeOff />
          </button>
        )}
        {free && (
          <span>
            {([-1, 1] as const).map((by) => (
              <button
                type="button"
                key={by}
                aria-label={by < 0 ? tr('Wcześniej') : tr('Dalej')}
                title={by < 0 ? tr('Wcześniej') : tr('Dalej')}
                aria-disabled={!step(block, by)}
                onClick={() => move(block, step(block, by))}
              >
                {by < 0 ? <Back /> : <On />}
              </button>
            ))}
          </span>
        )}
      </div>
    )
  }
  const gone = tiles.filter((tile) => off.includes(tile))
  return (
    <div
      ref={box}
      role="group"
      aria-label={tr('Układanie kafelków')}
      className={'desk-arrange' + (narrow ? ' narrow' : '') + (drag ? ' busy' : '')}
    >
      {zones.map(
        (zone) =>
          rects[zone] && (
            <p key={zone} className="desk-hole" data-void={zone} style={styleOf(rects[zone])}>
              {tr('Upuść tutaj')}
            </p>
          ),
      )}
      {usualPile.map(cover)}
      {goal && <i className="desk-goal" style={styleOf(goal.rect)} />}
      <div className="desk-setter" style={narrow || !rects.chart ? undefined : styleOf(rects.chart)}>
        <div>
          <h2>{tr('Ułóż po swojemu')}</h2>
          <p>
            {narrow
              ? tr('Przeciągaj klocki w górę i w dół. Oko chowa kafelek.')
              : tr('Przeciągnij klocek w nowe miejsce albo przestaw go strzałkami. Oko chowa kafelek.')}
          </p>
          {gone.length > 0 && (
            <ul>
              {gone.map((tile) => (
                <li key={tile}>
                  <button
                    type="button"
                    data-block={tile}
                    aria-label={tr`Przywróć: ${nameOf(tile)}`}
                    onClick={() => {
                      change({ off: off.filter((one) => one !== tile) })
                      setTold(tr`${nameOf(tile)}: przywrócone`)
                      ready.current!.focus({ preventScroll: true })
                    }}
                  >
                    <Plus /> {nameOf(tile)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="desk-setter-end">
            <button type="button" onClick={() => change(plainTiles())}>
              <RotateCcw /> {tr('Przywróć domyślne')}
            </button>
            <button type="button" ref={ready} className="go" onClick={close}>
              <Check /> {tr('Gotowe')}
            </button>
          </p>
        </div>
      </div>
      <p className="sr-only" role="status">
        {told}
      </p>
    </div>
  )
}
