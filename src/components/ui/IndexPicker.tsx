import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { countriesFor, countryName, Flag } from '../../countries'
import { benchmark, benchmarks, regions, type Benchmark, type IndexName } from '../../indices'
import { fold, percent } from '../../model'
import { useSeason } from '../../stage'
import { Spark } from './plot'
import './indices.css'

export function findIndices(query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const places = words.map(countriesFor)
  return benchmarks.filter((b) =>
    words.every(
      (word, i) =>
        places[i].has(b.country) ||
        fold(
          [b.name, b.name.replace(/[^a-z0-9]/gi, ''), countryName(b.country), b.region].join(' '),
        ).includes(word),
    ),
  )
}

// Lista indeksów pogrupowana regionami. Prawa kolumna zależy od miejsca: wynik albo liczba graczy.
export function IndexList({
  value,
  choose,
  detail,
  focused = false,
  escape,
}: {
  value: IndexName
  choose: (name: IndexName) => void
  detail: (item: Benchmark) => ReactNode
  focused?: boolean
  escape?: () => void
}) {
  const id = useId()
  const [query, search] = useState('')
  const [at, move] = useState<number | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const found = findIndices(query)
  const items = regions.flatMap((region) => found.filter((b) => b.region === region))
  const current = at === null ? items.findIndex((b) => b.name === value) : Math.min(at, items.length - 1)
  const reveal = (i: number) =>
    list.current?.querySelector(`[data-at="${i}"]`)?.scrollIntoView({ block: 'nearest' })
  useEffect(() => {
    if (!focused) return
    // Przewijamy samą listę, a nie stronę pod nią.
    const row = list.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (row) list.current!.scrollTop = row.offsetTop - list.current!.clientHeight / 2
    // Na telefonie klawiatura zasłoniłaby listę, więc tam pole czeka na dotknięcie.
    if (matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
  }, [focused])
  return (
    <div className="index-list">
      <label className="index-search">
        <Search size={16} />
        <input
          ref={input}
          role="combobox"
          aria-label="Szukaj indeksu lub kraju"
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={current >= 0 ? id + '-' + current : undefined}
          placeholder="Indeks lub kraj"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            search(e.target.value)
            move(e.target.value ? 0 : null)
            list.current?.scrollTo(0, 0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && escape) {
              e.stopPropagation()
              escape()
            }
            if (e.key === 'Enter' && items[current]) {
              e.preventDefault()
              choose(items[current].name)
            }
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
              e.preventDefault()
              const next = (current + items.length + (e.key === 'ArrowDown' ? 1 : -1)) % items.length
              move(next)
              reveal(next)
            }
          }}
        />
      </label>
      <div className="index-rows" role="listbox" aria-label="Indeksy" id={id} ref={list}>
        {regions.map((region) => {
          const group = items.filter((b) => b.region === region)
          if (!group.length) return null
          return (
            <div key={region} role="group" aria-label={region}>
              <small>{region}</small>
              {group.map((b) => {
                const i = items.indexOf(b)
                return (
                  <button
                    key={b.name}
                    type="button"
                    role="option"
                    id={id + '-' + i}
                    data-at={i}
                    tabIndex={-1}
                    aria-selected={b.name === value}
                    className={i === current ? 'at' : undefined}
                    onClick={() => choose(b.name)}
                  >
                    <Flag code={b.country} />
                    <span>
                      <b>{b.name}</b>
                      <small>{countryName(b.country)}</small>
                    </span>
                    {detail(b)}
                  </button>
                )
              })}
            </div>
          )
        })}
        {!items.length && <p role="status">Nie mamy takiego indeksu.</p>}
      </div>
    </div>
  )
}

export function IndexPicker({
  label,
  value,
  choose,
}: {
  label: string
  value: IndexName
  choose: (name: IndexName) => void
}) {
  const [open, show] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const { month } = useSeason()
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) show(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const close = () => {
    show(false)
    button.current?.focus({ preventScroll: true })
  }
  return (
    <div
      className="index-picker"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
    >
      <button
        type="button"
        ref={button}
        aria-label={label + ': ' + value}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Flag code={benchmark(value).country} />
        {value}
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="index-pop">
          <IndexList
            focused
            value={value}
            escape={close}
            choose={(name) => {
              choose(name)
              close()
            }}
            detail={(b) => (
              <>
                <Spark series={b.series.slice(0, month + 1)} />
                <strong className={b.series[month] < 0 ? 'loss' : ''}>{percent(b.series[month])}</strong>
              </>
            )}
          />
        </div>
      )}
    </div>
  )
}
