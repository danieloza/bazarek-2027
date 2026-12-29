import { useEffect, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { countryName, Flag } from '../../countries'
import { benchmark, benchmarks, type IndexName } from '../../indices'
import { indices, last, type Player } from '../../simulation'
import { useSeason } from '../../stage'
import { IndexList } from './IndexPicker'
import { useCountUp, useReducedMotion } from './motion'
import { tr } from '../../lang'

// Kliknięcie odwraca kafelek. Z tyłu jest lista indeksów z udziałem graczy, którzy je pobijają.
export function Gauge({ players }: { players: Player[] }) {
  const [index, choose] = useState<IndexName>('S&P 500')
  const [open, turn] = useState(false)
  const { month } = useSeason()
  // Lista powstaje dopiero przy pierwszym odwróceniu i zostaje, żeby powrót też był płynny.
  const [used, use] = useState(false)
  const front = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const above = (name: IndexName) => players.filter((p) => last(p.series) > indices[name][month]).length
  const count = above(index)
  const share = (part: number) => part / (players.length || 1)
  const t = useCountUp(share(count), !useReducedMotion())
  const back = () => {
    turn(false)
    requestAnimationFrame(() => front.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    // Na ekranie dotykowym pole szukania czeka na dotknięcie, więc klawiatura zaczyna od powrotu.
    if (open && !close.current?.parentElement?.contains(document.activeElement))
      close.current?.focus({ preventScroll: true })
  }, [open])
  return (
    <section className={'tile gauge' + (open ? ' open' : '')} aria-label={tr`Powyżej ${index}`}>
      <div className="gauge-turn">
        <button
          type="button"
          ref={front}
          className="gauge-side gauge-front"
          inert={open}
          aria-expanded={open}
          aria-label={tr`${Math.round(100 * share(count))}% graczy powyżej ${index}. Zmień indeks`}
          onClick={() => {
            use(true)
            turn(true)
          }}
        >
          <span className="gauge-name">
            <Flag code={benchmark(index).country} />
            <span>{tr`Powyżej ${index}`}</span>
          </span>
          <svg className="gauge-dial" viewBox="0 0 150 86" fill="none" aria-hidden="true">
            <path d="M13 78 A62 62 0 0 1 137 78" stroke="#33323d" strokeWidth="10" strokeLinecap="round" />
            <path
              d="M13 78 A62 62 0 0 1 137 78"
              stroke="var(--pink)"
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1 1.2"
              strokeDashoffset={1 - t}
            />
            <g style={{ transform: `rotate(${-90 + 180 * t}deg)`, transformOrigin: '75px 78px' }}>
              <line x1="75" x2="75" y1="78" y2="31" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" />
            </g>
            <circle cx="75" cy="78" r="5" fill="#fff" />
          </svg>
          <strong>{Math.round(t * 100)}%</strong>
          <span className="gauge-count">
            {month ? tr`${count} z ${players.length} graczy` : tr('Bez wyników')} ·{' '}
            {countryName(benchmark(index).country)}
          </span>
          <span className="gauge-more">
            <RefreshCw size={15} /> {tr`${benchmarks.length} indeksów`}
          </span>
        </button>
        <div
          className="gauge-side gauge-back"
          inert={!open}
          onKeyDown={(e) => {
            if (e.key === 'Escape') back()
          }}
        >
          <button
            type="button"
            ref={close}
            className="gauge-close"
            aria-label={tr('Wróć do wyniku')}
            onClick={back}
          >
            <X size={17} />
          </button>
          {used && (
            <IndexList
              focused={open}
              value={index}
              escape={back}
              choose={(name) => {
                choose(name)
                back()
              }}
              detail={(b) => <strong>{Math.round(100 * share(above(b.name)))}%</strong>}
            />
          )}
        </div>
      </div>
    </section>
  )
}
