import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { fold } from './model'
import { locale, tr } from './lang'

export type Option = { id: string; name: string; count: number; mark: ReactNode }

// Filtr w kreatorze (kraj albo branża): ciemny przycisk i rozwijana lista z liczbą spółek i szukaniem.
export function FilterMenu({
  name,
  list,
  all,
  icon,
  hint,
  none,
  value,
  total,
  options,
  match,
  choose,
}: {
  // Nazwa filtra, np. „Kraj”, oraz nazwa listy i pozycji bez filtra.
  name: string
  list: string
  all: string
  icon: ReactNode
  hint: string
  none: string
  value: string
  total: number
  options: Option[]
  // Dodatkowe słowa, np. „Niemcy” po niemiecku albo „leki” dla zdrowia. Sama nazwa pasuje zawsze.
  match: (word: string) => (id: string) => boolean
  choose: (id: string) => void
}) {
  const id = useId()
  const [open, show] = useState(false)
  const [query, search] = useState('')
  const [at, move] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const words = fold(query).split(/\s+/).filter(Boolean)
  const tests = words.map(match)
  const rows: Option[] = [
    ...(words.length ? [] : [{ id: '', name: all, count: total, mark: icon }]),
    ...options.filter((o) => words.every((word, i) => tests[i](o.id) || fold(o.name).includes(word))),
  ]
  const chosen = options.find((o) => o.id === value)
  const current = Math.min(at, rows.length - 1)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) show(false)
    }
    document.addEventListener('pointerdown', outside)
    const start = Math.max(
      0,
      rows.findIndex((o) => o.id === value),
    )
    move(start)
    requestAnimationFrame(() => {
      rowsRef.current?.querySelector(`[data-at="${start}"]`)?.scrollIntoView({ block: 'nearest' })
      if (matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
    })
    return () => document.removeEventListener('pointerdown', outside)
    // Lista ustawia się na wybranej pozycji tylko przy otwarciu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  // Lista kończy się nad stopką kreatora, więc ostatnie pozycje nie chowają się pod przyciskami.
  useLayoutEffect(() => {
    const el = pop.current
    const body = el?.closest('.builder-body')
    if (!open || !el || !body) return
    const room = body.getBoundingClientRect().bottom - button.current!.getBoundingClientRect().bottom - 20
    el.style.maxHeight = Math.max(190, Math.min(380, room)) + 'px'
  }, [open])
  const close = () => {
    show(false)
    search('')
    button.current?.focus({ preventScroll: true })
  }
  const pick = (next: string) => {
    choose(next)
    close()
  }
  const reveal = (i: number) => {
    move(i)
    rowsRef.current?.querySelector(`[data-at="${i}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div
      className={'filter-menu' + (value ? ' set' : '') + (open ? ' open' : '')}
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          show(false)
          search('')
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        type="button"
        ref={button}
        aria-label={name + ': ' + (chosen?.name ?? all)}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show(true))}
      >
        {chosen?.mark ?? icon}
        <span>{chosen?.name ?? name}</span>
        <i>
          <ChevronDown size={13} strokeWidth={2.6} />
        </i>
      </button>
      {open && (
        <div className="filter-pop" ref={pop}>
          <label>
            <Search size={15} />
            <input
              ref={input}
              role="combobox"
              aria-label={tr`Szukaj: ${list.toLowerCase()}`}
              aria-expanded="true"
              aria-controls={id}
              aria-autocomplete="list"
              aria-activedescendant={rows[current] ? id + '-' + current : undefined}
              placeholder={hint}
              autoComplete="off"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                move(0)
                rowsRef.current?.scrollTo(0, 0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && rows[current]) {
                  e.preventDefault()
                  pick(rows[current].id)
                }
                if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) {
                  e.preventDefault()
                  reveal((current + rows.length + (e.key === 'ArrowDown' ? 1 : -1)) % rows.length)
                }
              }}
            />
          </label>
          <div className="filter-rows" role="listbox" aria-label={list} id={id} ref={rowsRef}>
            {rows.map((o, i) => (
              <button
                key={o.id || 'all'}
                type="button"
                role="option"
                id={id + '-' + i}
                data-at={i}
                tabIndex={-1}
                aria-selected={o.id === value}
                className={i === current ? 'at' : undefined}
                onPointerMove={() => i !== current && move(i)}
                onClick={() => pick(o.id)}
              >
                <span className="filter-mark">{o.mark}</span>
                <b>{o.name}</b>
                <small>{o.count.toLocaleString(locale())}</small>
                {o.id === value && <Check size={15} strokeWidth={2.8} />}
              </button>
            ))}
            {!rows.length && <p role="status">{none}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
