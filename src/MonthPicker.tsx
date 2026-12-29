import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { months, teams, type Player } from './simulation'
import { TeamBust, teamTone } from './Teams'
import { tr } from './lang'

// Lista miesięcy. Przy każdym od razu widać, który team go wygrał albo na razie prowadzi.
export function MonthPicker({
  players,
  month,
  change,
}: {
  players: Player[]
  month: number
  change: (month: number) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  // W trakcie sezonu na liście są tylko miesiące, które już się zaczęły.
  const played = months.slice(0, players[0].series.length - 1)
  const best = useMemo(
    () => (open ? players[0].series.slice(1).map((_, i) => teams(players, i + 1)[0].team) : []),
    [open, players],
  )
  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true })
    list.current?.scrollIntoView({ block: 'nearest' })
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const close = () => {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return close()
    const options = [...list.current!.children] as HTMLElement[]
    const at = options.indexOf(document.activeElement as HTMLElement)
    const row = getComputedStyle(list.current!).gridTemplateColumns.split(' ').length
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + row, ArrowUp: at - row }[e.key]
    const target = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : next
    if (target === undefined) return
    e.preventDefault()
    options[target]?.focus()
  }
  return (
    <div className="month-picker" ref={root}>
      <button
        ref={button}
        className="month-now"
        aria-label={tr`Miesiąc rywalizacji: ${months[month - 1]} 2027`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {months[month - 1]} 2027
        <ChevronDown size={18} />
      </button>
      {open && (
        <div className="month-list" role="listbox" aria-label={tr('Miesiące')} ref={list} onKeyDown={keys}>
          {played.map((name, i) => (
            <button
              key={name}
              role="option"
              aria-selected={month === i + 1}
              tabIndex={month === i + 1 ? 0 : -1}
              style={{ '--tone': teamTone(best[i]), '--i': i } as CSSProperties}
              onClick={() => {
                change(i + 1)
                close()
              }}
            >
              <TeamBust team={best[i]} />
              <span>
                <b>{name}</b>
                <small>{best[i]}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
