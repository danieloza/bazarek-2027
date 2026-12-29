import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Brush,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Magnet,
  MoveUpRight,
  Pencil,
  Ruler,
  Smile,
  Square,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
} from 'lucide-react'
import { layers, type Layer, type Look } from './look'
import { Item, Menu } from './Pop'
import { boardOf, drawings, faces, bubbles, type Drawing, type Tool } from './shapes'
import { tr, words } from '../lang'

// Narzędzie w ręku. Tekst i emoji niosą ze sobą treść.
export type Hand = { tool: Tool; text?: string }

const dot = (x: number, y: number) => <circle cx={x} cy={y} r="2.1" />
const glyphs: Partial<Record<Tool, ReactNode>> = {
  trend: (
    <>
      <path d="M6.5 17.5l11-11" />
      {dot(5, 19)}
      {dot(19, 5)}
    </>
  ),
  ray: (
    <>
      <path d="M6.4 17.6L21 3M10 14" />
      {dot(5, 19)}
      {dot(13, 11)}
    </>
  ),
  level: (
    <>
      <path d="M2 12h7.5M14.5 12H22" />
      {dot(12, 12)}
    </>
  ),
  upright: (
    <>
      <path d="M12 2v7.5M12 14.5V22" />
      {dot(12, 12)}
    </>
  ),
  channel: (
    <>
      <path d="M3 14L15 4M9 20l12-10M5.5 16.5" />
      {dot(9, 9)}
      {dot(15, 15)}
    </>
  ),
  fib: (
    <>
      <path d="M3 5h15M3 10.5h18M3 15h18M6 20h15" />
      {dot(20, 5)}
      {dot(4, 20)}
    </>
  ),
  xabcd: (
    <>
      <path d="M4 18L8 6l4 8 4-6 4 11" />
      {dot(4, 18)}
      {dot(8, 6)}
      {dot(16, 8)}
      {dot(20, 19)}
    </>
  ),
  abcd: (
    <>
      <path d="M4 18L9 6l5 8 6-10" />
      {dot(4, 18)}
      {dot(20, 4)}
    </>
  ),
  long: (
    <>
      <path d="M3 13h18M3 4h18v14H3z" />
      <path d="M12 6.5v4M10 8.5h4" />
    </>
  ),
  short: (
    <>
      <path d="M3 10h18M3 5h18v14H3z" />
      <path d="M10 14.5h4" />
    </>
  ),
}
const Glyph = ({ tool }: { tool: Tool }) => {
  const own = glyphs[tool]
  if (own)
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {own}
      </svg>
    )
  const Known =
    { brush: Brush, arrow: MoveUpRight, box: Square, text: Type, emoji: Smile }[tool as 'brush'] ?? Crosshair
  return <Known />
}

const families: { name: string; list: Drawing[] }[] = words(
  [
    { name: 'Linie', list: ['trend', 'ray', 'level', 'upright', 'channel'] },
    { name: 'Fibonacci', list: ['fib'] },
    { name: 'Formacje', list: ['xabcd', 'abcd'] },
    { name: 'Prognoza ceny', list: ['long', 'short'] },
    { name: 'Pędzel i kształty', list: ['brush', 'arrow', 'box'] },
  ],
  'name',
)
const guides: Partial<Record<Tool, string>> = words({
  trend: 'Kliknij początek i koniec linii.',
  ray: 'Kliknij dwa punkty. Linia pobiegnie dalej sama.',
  level: 'Kliknij cenę, przy której ma stanąć linia.',
  upright: 'Kliknij świecę, przy której ma stanąć linia.',
  channel: 'Kliknij początek i koniec linii, a potem szerokość kanału.',
  fib: 'Kliknij początek i koniec ruchu ceny.',
  xabcd: 'Kliknij po kolei punkty X, A, B, C i D.',
  abcd: 'Kliknij po kolei punkty A, B, C i D.',
  long: 'Kliknij miejsce wejścia. Cel i stratę przeciągniesz potem.',
  short: 'Kliknij miejsce wejścia. Cel i stratę przeciągniesz potem.',
  brush: 'Rysuj, trzymając wciśnięty przycisk albo palec.',
  arrow: 'Kliknij początek i koniec strzałki.',
  box: 'Kliknij dwa przeciwne rogi.',
  text: 'Kliknij miejsce na podpis.',
  emoji: 'Kliknij miejsce na emoji.',
  ruler: 'Kliknij dwa punkty, a zobaczysz różnicę ceny i czasu.',
  zoom: 'Zaznacz fragment, który chcesz powiększyć.',
})
export const guideOf = (tool: Tool) => guides[tool]

// Pasek z narzędziami do rysowania obok wykresu, a na telefonie nad nim.
export function Tools({
  hand,
  take,
  look,
  change,
  asset,
}: {
  hand: Hand
  take: (hand: Hand) => void
  look: Look
  change: (part: Partial<Look>) => void
  // Instrument z wybranego wykresu. Cofanie i usuwanie dotyczą jego rysunków.
  asset: string
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ up: false, down: false })
  const [own, setOwn] = useState('')
  const measure = () => {
    const box = strip.current!
    setEnds((old) => {
      const up = box.scrollTop > 3,
        down = box.scrollTop + box.clientHeight < box.scrollHeight - 3
      return old.up === up && old.down === down ? old : { up, down }
    })
  }
  useEffect(() => {
    const watcher = new ResizeObserver(measure)
    watcher.observe(strip.current!)
    return () => watcher.disconnect()
  }, [])
  const roll = (way: number) =>
    strip.current!.scrollBy({ top: way * strip.current!.clientHeight * 0.7, behavior: 'smooth' })
  const button = (tool: Tool, name: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={hand.tool === tool}
      onClick={() => take({ tool: hand.tool === tool ? 'cross' : tool })}
    >
      {icon}
    </button>
  )
  const flip = (key: 'magnet' | 'keep' | 'lock', name: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={look[key]}
      onClick={() => change({ [key]: !look[key] })}
    >
      {icon}
    </button>
  )
  const hidden = look.hide.length > 0
  const veil = (layer: Layer) =>
    change({ hide: look.hide.includes(layer) ? look.hide.filter((l) => l !== layer) : [...look.hide, layer] })
  return (
    <div
      className="desk-kit"
      role="toolbar"
      aria-label={tr('Narzędzia do rysowania')}
      aria-orientation="vertical"
    >
      {ends.up && (
        <button type="button" className="desk-roll" tabIndex={-1} aria-hidden="true" onClick={() => roll(-1)}>
          <ChevronUp />
        </button>
      )}
      <div ref={strip} onScroll={measure}>
        <button
          type="button"
          aria-label={tr('Krzyżyk')}
          title={tr('Krzyżyk')}
          aria-pressed={hand.tool === 'cross'}
          onClick={() => take({ tool: 'cross' })}
        >
          <Crosshair />
        </button>
        {families.map(({ name, list }) => {
          const held = list.find((tool) => tool === hand.tool)
          if (list.length === 1)
            return <span key={name}>{button(list[0], drawings[list[0]].name, <Glyph tool={list[0]} />)}</span>
          return (
            <Menu
              key={name}
              name={name}
              side="right"
              className="more"
              pressed={!!held}
              icon={<Glyph tool={held ?? list[0]} />}
            >
              {(close) =>
                list.map((tool) => (
                  <Item
                    key={tool}
                    icon={<Glyph tool={tool} />}
                    text={drawings[tool].name}
                    pressed={hand.tool === tool}
                    run={() => {
                      take({ tool })
                      close()
                    }}
                  />
                ))
              }
            </Menu>
          )
        })}
        <Menu
          name={tr('Tekst')}
          side="right"
          className="more"
          pressed={hand.tool === 'text'}
          icon={<Type />}
          pop="words"
        >
          {(close) => {
            const put = (text: string) => {
              if (!text.trim()) return
              take({ tool: 'text', text: text.trim() })
              close()
            }
            return (
              <>
                {bubbles.map((text) => (
                  <Item key={text} text={text} run={() => put(text)} />
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    put(own)
                  }}
                >
                  <input
                    value={own}
                    maxLength={32}
                    placeholder={tr('Własny podpis')}
                    aria-label={tr('Własny podpis')}
                    onChange={(e) => setOwn(e.target.value)}
                  />
                  <button aria-label={tr('Użyj własnego podpisu')} disabled={!own.trim()}>
                    <Check />
                  </button>
                </form>
              </>
            )
          }}
        </Menu>
        <Menu
          name={tr('Emoji')}
          side="right"
          className="more"
          pressed={hand.tool === 'emoji'}
          icon={<Smile />}
          pop="faces"
        >
          {(close) =>
            faces.map((text) => (
              <button
                type="button"
                key={text}
                onClick={() => {
                  take({ tool: 'emoji', text })
                  close()
                }}
              >
                {text}
              </button>
            ))
          }
        </Menu>
        <hr />
        {button('ruler', tr('Linijka'), <Ruler />)}
        {button('zoom', tr('Powiększ zaznaczony fragment'), <ZoomIn />)}
        <hr />
        {flip('magnet', tr('Magnes: przyciągaj do cen świec'), <Magnet />)}
        {flip(
          'keep',
          tr('Zostań przy narzędziu po narysowaniu'),
          <span className="desk-both">
            <Pencil />
            <Lock />
          </span>,
        )}
        {flip('lock', tr('Zablokuj rysunki'), look.lock ? <Lock /> : <LockOpen />)}
        <Menu
          name={tr('Ukryj na wykresie')}
          side="right"
          className="more"
          pressed={hidden}
          icon={hidden ? <EyeOff /> : <Eye />}
        >
          {() => (
            <>
              {(Object.entries(layers) as [Layer, string][]).map(([layer, name]) => (
                <Item
                  key={layer}
                  icon={look.hide.includes(layer) ? <EyeOff /> : <Eye />}
                  text={name}
                  note={look.hide.includes(layer) ? tr('ukryte') : tr('widać')}
                  pressed={look.hide.includes(layer)}
                  run={() => veil(layer)}
                />
              ))}
              <Item
                text={hidden ? tr('Pokaż wszystko') : tr('Ukryj wszystko')}
                run={() => change({ hide: hidden ? [] : (Object.keys(layers) as Layer[]) })}
              />
            </>
          )}
        </Menu>
        <hr />
        <button
          type="button"
          aria-label={tr('Cofnij zmianę w rysunkach')}
          title={tr('Cofnij zmianę w rysunkach (Ctrl+Z)')}
          onClick={() => boardOf(asset).undo()}
        >
          <Undo2 />
        </button>
        <Menu name={tr('Usuń')} side="right" className="more" icon={<Trash2 />}>
          {(close) => (
            <>
              <Item
                icon={<Pencil />}
                text={tr('Usuń rysunki')}
                run={() => {
                  boardOf(asset).set([])
                  close()
                }}
              />
              <Item
                icon={<Trash2 />}
                text={tr('Usuń wskaźniki i strategię')}
                disabled={!look.studies.length && !look.strategy}
                run={() => {
                  change({ studies: [], strategy: '' })
                  close()
                }}
              />
            </>
          )}
        </Menu>
      </div>
      {ends.down && (
        <button type="button" className="desk-roll" tabIndex={-1} aria-hidden="true" onClick={() => roll(1)}>
          <ChevronDown />
        </button>
      )}
    </div>
  )
}
