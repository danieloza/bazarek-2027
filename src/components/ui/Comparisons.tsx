import { useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { Flag, countryName } from '../../countries'
import { benchmarks, regions, type Region } from '../../indices'
import { delta, fold, percent } from '../../model'
import { profileLink } from '../../profile'
import { rankPlayers, type Standing } from '../../rank'
import { checkpoints, indices, last, mean, type IndexName, type Player } from '../../simulation'
import { useSeason } from '../../stage'
import { Sample } from '../../Stages'
import { fold as folded, FoldButton } from '../../Fold'
import { IndexPicker } from './IndexPicker'
import { Mark } from '../../Mark'
import { Crowd } from './Crowd'
import { players as playerCount } from './StockSearch'
import { WildMark } from '../../WildMark'
import { curve } from './plot'
import './comparisons.css'
import { tr } from '../../lang'
import { wildLabel } from '../../wild'

const palette = [
  '#d0ff63',
  '#c4aeff',
  '#ffa1d6',
  '#68defe',
  '#ffb674',
  '#66ffb5',
  '#ff7676',
  '#909eff',
  '#ffec85',
  '#66dfce',
]
const end = checkpoints.length - 1
const idFor = (p: Player) => (p.self ? '@self' : p.nick)
const labelFor = (p: Player) => p.nick + (p.self ? tr(' (Ty)') : '')
type Choice = { id: string; color: string }
type Row = Choice & Standing & { wildRank?: number }

function PlayerPicker({
  standings,
  chosen,
  add,
}: {
  standings: Standing[]
  chosen: Choice[]
  add: (p: Player) => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [open, show] = useState(false)
  const [position, move] = useState(0)
  const full = chosen.length === palette.length
  const term = fold(query.trim())
  const results = standings.filter(
    ({ player }) => fold(player.nick).includes(term) && !chosen.some((c) => c.id === idFor(player)),
  )
  if (term)
    results.sort((a, b) => Number(fold(b.player.nick) === term) - Number(fold(a.player.nick) === term))
  const current = Math.min(position, results.length - 1)
  function pick(p: Player) {
    add(p)
    search('')
    show(false)
    move(0)
    input.current?.blur()
  }
  return (
    <div
      className="cmp-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
    >
      <Search size={17} />
      <input
        ref={input}
        role="combobox"
        aria-label={tr('Dodaj gracza po nicku')}
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={open && current >= 0 ? id + '-' + current : undefined}
        placeholder={full ? tr('Wybrano 10 graczy') : tr('Dodaj gracza po nicku')}
        autoComplete="off"
        disabled={full}
        value={query}
        onFocus={() => {
          show(true)
          move(0)
        }}
        onClick={() => show(true)}
        onChange={(e) => {
          search(e.target.value)
          move(0)
          show(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') show(false)
          if (e.key === 'Enter' && open && current >= 0) pick(results[current].player)
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
            e.preventDefault()
            show(true)
            const next = open
              ? (current + results.length + (e.key === 'ArrowDown' ? 1 : -1)) % results.length
              : 0
            move(next)
            document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' })
          }
        }}
      />
      <span>
        {chosen.length}/{palette.length}
      </span>
      {open && !full && (
        <div id={id} className="cmp-results" role="listbox" aria-label={tr('Dostępni gracze')}>
          {results.map(({ player, rank }, i) => (
            <button
              key={idFor(player)}
              type="button"
              role="option"
              id={id + '-' + i}
              aria-selected={current === i}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(player)}
            >
              <span>#{rank}</span>
              <b>{labelFor(player)}</b>
              <Plus size={16} />
            </button>
          ))}
          {!results.length && (
            <p role="status">
              {standings.length
                ? tr('Brak nowych graczy z takim nickiem.')
                : tr('Nikt nie zatwierdził składu.')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function Trend({
  rows,
  some,
  index,
  change,
  remove,
}: {
  rows: Row[]
  // Czy jest już kogo porównywać.
  some: boolean
  index: IndexName
  change: (index: IndexName) => void
  remove: (id: string) => void
}) {
  // Oś obejmuje cały rok, a linie kończą się na ostatnim miesiącu z wynikami.
  const { month: now } = useSeason()
  const [month, seek] = useState(now)
  const [hover, highlight] = useState('')
  const lines = [
    ...rows.map((row) => ({ ...row, series: row.player.series })),
    { id: '@index', color: '#faf9ff', series: indices[index].slice(0, now + 1) },
  ]
  // Na starcie wszystkie linie są jednym punktem, więc zero stoi pośrodku z miejscem w obie strony.
  const values = now ? lines.flatMap((line) => line.series) : [-10, 10]
  const lo = Math.floor(Math.min(...values) / 5) * 5
  const hi = Math.ceil(Math.max(...values) / 5) * 5
  const tick = hi - lo <= 25 ? 5 : hi - lo <= 50 ? 10 : 20
  const max = lo + Math.ceil((hi - lo) / tick) * tick
  const y = (v: number) => ((max - v) / (max - lo)) * 100
  return (
    <div className="cmp-trend">
      <div className="cmp-plot">
        <div className="cmp-heading">
          <h3>{tr('Wyniki w czasie')}</h3>
          <span>{checkpoints[month]} 2027</span>
        </div>
        <div className="cmp-axis">
          {Array.from({ length: 1 + (max - lo) / tick }, (_, i) => {
            const v = max - i * tick
            return (
              <div key={v} className="cmp-gridline" style={{ top: y(v) + '%' }}>
                <span>{v}%</span>
              </div>
            )
          })}
          <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
            {lines.map((l) => (
              <path
                key={l.id}
                d={curve(l.series.map((v, i) => [(i * 600) / end, y(v) * 2]))}
                vectorEffect="non-scaling-stroke"
                fill="none"
                stroke={l.color}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={l.id === '@index' ? '2 7' : undefined}
                strokeWidth={l.id === '@index' ? 2 : hover === l.id ? 4 : 2.6}
                opacity={hover && l.id !== hover && l.id !== '@index' ? 0.18 : 1}
              />
            ))}
          </svg>
          <div className="cmp-marker" style={{ left: (month / end) * 100 + '%' }}>
            {lines.map((l) => (
              <i key={l.id} style={{ top: y(l.series[month]) + '%', background: l.color }} />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={end}
            value={month}
            aria-label={tr('Miesiąc porównania')}
            aria-valuetext={checkpoints[month]}
            onChange={(e) => seek(Math.min(now, +e.target.value))}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return
              const rect = e.currentTarget.getBoundingClientRect()
              seek(Math.max(0, Math.min(now, Math.round(((e.clientX - rect.left) / rect.width) * end))))
            }}
          />
          <div className="cmp-months">
            {[tr('Start'), tr('Mar'), tr('Cze'), tr('Wrz'), tr('Gru')].map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="cmp-legend">
        <div className="cmp-reference">
          <IndexPicker label={tr('Indeks w porównaniach')} value={index} choose={change} />
          <strong>{percent(indices[index][month])}</strong>
        </div>
        {rows.map(({ player: p, id, color }) => (
          <div
            className="cmp-player"
            key={id}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') highlight(id)
            }}
            onPointerLeave={() => highlight('')}
          >
            <i style={{ background: color }} />
            <b>
              <a className="person-link" href={profileLink(p.nick)}>
                {labelFor(p)}
              </a>
            </b>
            <strong style={{ color }}>{percent(p.series[month])}</strong>
            <button
              type="button"
              aria-label={tr`Usuń z porównania ${p.nick}`}
              onClick={() => {
                highlight('')
                remove(id)
              }}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        {!rows.length && (
          <p>
            {some
              ? tr('Wpisz nick lub wybierz liderów, żeby zestawić wyniki z indeksem.')
              : tr('Zatwierdzony skład pojawi się tutaj obok indeksu.')}
          </p>
        )}
      </div>
    </div>
  )
}

function Picks({ rows, index }: { rows: Row[]; index: IndexName }) {
  const { stage, month } = useSeason()
  const [open, toggle] = useState(false)
  return (
    <div className={'cmp-picks ' + folded(open)}>
      <div className="cmp-heading">
        <h3>
          {!month
            ? tr('Składy na start')
            : stage === 'during'
              ? tr('Składy na dziś')
              : tr('Składy na koniec roku')}
        </h3>
        <span>4 × 25%</span>
        <FoldButton {...{ open, toggle }}>{tr('Pokaż')}</FoldButton>
      </div>
      <table aria-label={tr('Wyniki wybranych graczy i spółek')}>
        <thead>
          <tr>
            {[
              tr('Miejsce / Gracz'),
              tr('GPW 1'),
              tr('GPW 2'),
              tr('Świat 1'),
              tr('Świat 2'),
              tr('Dzika karta'),
              tr('Wynik'),
              'vs ' + index,
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player: p, rank, wildRank, color, id }) => {
            const result = last(p.series),
              diff = result - indices[index][month]
            return (
              <tr key={id} className={p.self ? 'cmp-you' : ''}>
                <th scope="row">
                  <i style={{ background: color }} /> <small>#{rank}</small> {labelFor(p)}
                </th>
                {p.stocks.map((stock, i) => (
                  <td key={i} data-label={i < 2 ? tr('GPW') : tr('Świat')}>
                    <div>
                      <Mark name={stock.t} country={stock.country} />
                      <b>{stock.label}</b>
                      <span>{percent(last(stock.series))}</span>
                    </div>
                  </td>
                ))}
                <td className="cmp-wild" data-label="Dzika karta">
                  {p.wild ? (
                    <div>
                      <WildMark id={p.wildId} />
                      {wildLabel(p.wild)}{' '}
                      <span>
                        #{wildRank} · {percent(last(p.bonus))}
                      </span>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td data-label="Wynik">{percent(result)}</td>
                <td data-label={'vs ' + index} style={{ color: diff < 0 ? 'var(--pink)' : 'var(--acid)' }}>
                  {delta(diff)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="cmp-note">
        {tr(
          'Wynik to średnia czterech pozycji. Puste pole daje 0%. Numer przy dzikiej karcie oznacza miejsce w jej osobnym rankingu. Gracze z takim samym wynikiem do dwóch miejsc po przecinku dzielą miejsce.',
        )}
      </p>
    </div>
  )
}

function Distribution({ players }: { players: Player[] }) {
  const [bonus, setBonus] = useState(false)
  const [open, toggle] = useState(false)
  const [index, choose] = useState<IndexName>('S&P 500')
  const [region, filter] = useState<Region | ''>('')
  const { month } = useSeason()
  const values = useMemo(
    () =>
      players
        .filter((p) => !bonus || p.wild)
        .map((p) => last(bonus ? p.bonus : p.series))
        .sort((a, b) => a - b),
    [players, bonus],
  )
  const n = values.length
  const self = players.find((p) => p.self)
  const mine = self && (!bonus || self.wild) ? last(bonus ? self.bonus : self.series) : undefined
  return (
    <div className={'cmp-distribution ' + folded(open)}>
      <div className="cmp-heading">
        <h3>{tr('Gracze kontra giełda')}</h3>
        <div className="cmp-switch">
          {[tr('Składy'), tr('Dzika karta')].map((text, i) => (
            <button type="button" key={text} aria-pressed={bonus === !!i} onClick={() => setBonus(!!i)}>
              {text}
            </button>
          ))}
        </div>
        <FoldButton {...{ open, toggle }}>{tr('Pokaż')}</FoldButton>
      </div>
      <div className="cmp-dist-grid">
        {!n && month ? (
          <p>{tr('Brak wyników w tej kategorii.')}</p>
        ) : (
          <>
            <div className="cmp-stats">
              <div>
                <small>{tr`Średni wynik · ${month ? tr`${n} graczy` : n ? playerCount(n) : tr('bez wyników')}`}</small>
                <strong>{percent(mean(values))}</strong>
              </div>
              <div className="cmp-regions" role="group" aria-label={tr('Region indeksów')}>
                {(['', ...regions] as const).map((r) => (
                  <button type="button" key={r} aria-pressed={region === r} onClick={() => filter(r)}>
                    {r || tr('Wszystkie')}
                  </button>
                ))}
              </div>
              <div className="cmp-counts">
                <div>
                  <span>{tr('Indeks')}</span>
                  <span>{tr('Powyżej')}</span>
                  <span>{tr('Poniżej')}</span>
                </div>
                <div className="cmp-scroll" tabIndex={-1}>
                  {benchmarks
                    .filter((b) => !region || b.region === region)
                    .map((b) => {
                      const value = b.series[month]
                      const above = values.filter((v) => v > value).length,
                        below = values.filter((v) => v < value).length
                      return (
                        <button
                          type="button"
                          key={b.name}
                          aria-pressed={index === b.name}
                          aria-label={tr`${b.name}, ${countryName(b.country)}: powyżej ${above}, poniżej ${below}`}
                          onClick={() => choose(b.name)}
                        >
                          <Flag code={b.country} />
                          <b>
                            {b.name} <small>{percent(value)}</small>
                          </b>
                          <span>{above}</span>
                          <span>{below}</span>
                          <i style={{ '--part': n ? above / n : 0 } as CSSProperties} />
                        </button>
                      )
                    })}
                </div>
              </div>
            </div>
            <Crowd values={values} index={index} reference={indices[index][month]} mine={mine} />
          </>
        )}
      </div>
    </div>
  )
}

export function useComparison(players: Player[]) {
  const [manual, setManual] = useState<Choice[] | null>(null)
  const standings = useMemo(() => rankPlayers(players), [players])
  const wildStandings = useMemo(() => rankPlayers(players, true), [players])
  const self = players.find((p) => p.self)
  const defaults = [
    ...new Set([
      self,
      players[0],
      players[Math.floor(players.length / 3)],
      players[Math.floor(players.length * 0.8)],
    ]),
  ]
    .filter((p): p is Player => !!p)
    .map((p, i) => ({ id: idFor(p), color: palette[i] }))
  const chosen = manual?.filter((c) => players.some((p) => idFor(p) === c.id)) ?? defaults
  const rows = chosen.map((c) => {
    const row = standings.find(({ player }) => idFor(player) === c.id)!
    const wildRank = wildStandings.find(({ player }) => player === row.player)?.rank
    return { ...c, ...row, wildRank }
  })
  function add(p: Player) {
    if (chosen.some((c) => c.id === idFor(p))) return
    const color = palette.find((color) => !chosen.some((c) => c.color === color))
    if (color) setManual([...chosen, { id: idFor(p), color }])
  }
  return {
    standings,
    wildStandings,
    chosen,
    rows,
    add,
    pair(other: Player) {
      if (!self) return
      const both = [self, other].map(idFor)
      const rest = chosen.filter((c) => !both.includes(c.id)).slice(0, palette.length - 2)
      for (const id of both) {
        const color = palette.find((color) => !rest.some((c) => c.color === color))!
        rest.push({ id, color })
      }
      setManual(rest)
    },
    setManual,
    self,
    canAdd: (p: Player) => chosen.length < palette.length || chosen.some((c) => c.id === idFor(p)),
  }
}

export function Comparisons({
  players,
  comparison,
}: {
  players: Player[]
  comparison: ReturnType<typeof useComparison>
}) {
  const [index, change] = useState<IndexName>('S&P 500')
  const { chosen, rows, add, setManual, self, standings } = comparison
  const { month } = useSeason()
  return (
    <section id="porownania" className="comparisons">
      <div className="wrap">
        <div className="section-title">
          <div>
            <h2>{tr('Porównania')}</h2>
            <Sample />
          </div>
          <p>
            {tr(
              'Porównaj do 10 graczy. Przesuń palcem lub kursorem po wykresie, żeby sprawdzić wyniki miesiąc po miesiącu.',
            )}
          </p>
        </div>
        <div className="cmp-toolbar">
          <PlayerPicker standings={standings} chosen={chosen} add={add} />
          {self && !chosen.some((c) => c.id === idFor(self)) && (
            <button type="button" disabled={chosen.length >= palette.length} onClick={() => add(self)}>
              {tr('Dodaj mnie')}
            </button>
          )}
          {!!month && (
            <button
              type="button"
              onClick={() =>
                setManual(
                  standings
                    .filter(({ rank }) => rank <= 3)
                    .slice(0, palette.length)
                    .map(({ player }, i) => ({ id: idFor(player), color: palette[i] })),
                )
              }
            >
              {tr('Top 3')}
            </button>
          )}
          {!!standings.length && (
            <button type="button" disabled={!rows.length} onClick={() => setManual([])}>
              {tr('Wyczyść')}
            </button>
          )}
        </div>
        <Trend
          rows={rows}
          some={!!standings.length}
          index={index}
          change={change}
          remove={(id) => setManual(chosen.filter((c) => c.id !== id))}
        />
        {!!rows.length && <Picks rows={rows} index={index} />}
        <Distribution players={players} />
      </div>
    </section>
  )
}
