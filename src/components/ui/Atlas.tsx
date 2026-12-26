import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Earth,
  Layers3,
  LayoutGrid,
  Pause,
  Play,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { atlasCountries, atlasRows, type AtlasRow } from '../../atlas'
import { countriesFor, countryName, Flag } from '../../countries'
import { INDEX, kinds } from '../../kinds'
import { Mark, useCatalog } from '../../Mark'
import { fold, percent, stockId, type Stock } from '../../model'
import { checkpoints, type Player } from '../../simulation'
import { sample, useSeason } from '../../stage'
import { AssetChart, companyAsset } from './Holdings'
import { AtlasMap } from './AtlasMap'
import { AtlasHeat } from './AtlasHeat'
import './atlas.css'

const digits = (n: number) => n.toLocaleString('pl-PL')
type Markets = ReturnType<typeof atlasCountries>
function Browser({
  markets,
  rows,
  early,
  results,
  month,
  country,
  select,
  open,
  expanded,
  expand,
}: {
  markets: Markets
  rows: AtlasRow[]
  early: boolean
  results: boolean
  month: number
  country: string
  select: (code: string) => void
  open: (s: Stock) => void
  expanded: boolean
  expand: (show: boolean) => void
}) {
  const [query, search] = useState('')
  const [limit, more] = useState(40)
  const list = useRef<HTMLDivElement>(null)
  const start = useRef(0)
  const swiped = useRef(false)
  const word = fold(query)
  const places = countriesFor(word)
  const matched = markets.filter(
    (m) => !word || places.has(m.code) || fold(countryName(m.code)).includes(word) || fold(m.code) === word,
  )
  const stocks = useMemo(() => {
    if (!word) return rows.slice(0, limit)
    const matching = rows.filter(
      ({ stock: s }) =>
        fold(s.symbol).includes(word) || fold(s.name).includes(word) || fold(s.alias || '').includes(word),
    )
    return matching
      .sort((a, b) => Number(fold(b.stock.symbol) === word) - Number(fold(a.stock.symbol) === word))
      .slice(0, limit)
  }, [rows, word, limit])
  const showStocks = !!country || !!word
  const best = Math.max(1, ...markets.map((m) => m.count))
  const chosen = markets.find((m) => m.code === country)
  return (
    <aside
      onFocus={(e) => {
        if (!e.target.closest('.atlas-grip')) expand(true)
      }}
      className={'atlas-side' + (expanded ? ' expanded' : '')}
    >
      <button
        className="atlas-grip"
        aria-expanded={expanded}
        onClick={() => {
          if (!swiped.current) expand(!expanded)
          swiped.current = false
        }}
        onTouchStart={(e) => {
          swiped.current = false
          start.current = e.touches[0].clientY
        }}
        onTouchEnd={(e) => {
          const dy = e.changedTouches[0].clientY - start.current
          if (Math.abs(dy) > 18) {
            swiped.current = true
            expand(dy < 0)
          }
        }}
      >
        <i />
        {country ? (
          <>
            <Flag code={country} />
            {countryName(country)} · {digits(rows.length)}
          </>
        ) : (
          <>Rynki · {markets.length}</>
        )}
        {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
      </button>
      <div className="atlas-side-top">
        {country ? (
          <button onClick={() => select('')}>
            <ArrowLeft size={17} />
            Wszystkie rynki
          </button>
        ) : (
          <h4>
            Rynki <small>{markets.length}</small>
          </h4>
        )}
        <span>{early ? 'Spółki do wyboru' : results ? 'Wynik od startu' : 'Liczba typów'}</span>
      </div>
      {chosen && (
        <div className="atlas-chosen">
          <Flag code={country} />
          <strong>{countryName(country)}</strong>
          <span>
            {results ? (chosen.result === null ? '—' : percent(chosen.result)) : digits(chosen.count)}
          </span>
        </div>
      )}
      <label className="atlas-search">
        <Search size={16} />
        <input
          placeholder={country ? 'Spółka lub ticker' : 'Kraj, spółka lub ticker'}
          aria-label="Szukaj w Atlasie"
          value={query}
          maxLength={70}
          onChange={(e) => {
            search(e.target.value)
            more(40)
            if (list.current) list.current.scrollTop = 0
          }}
        />
        {query && (
          <button aria-label="Wyczyść wyszukiwanie" onClick={() => search('')}>
            <X size={15} />
          </button>
        )}
      </label>
      <div
        ref={list}
        className="atlas-rows"
        onScroll={(e) => {
          const el = e.currentTarget
          if (showStocks && stocks.length === limit && el.scrollHeight - el.scrollTop - el.clientHeight < 140)
            more((n) => n + 40)
        }}
      >
        {!country &&
          matched.map((m) => (
            <button key={m.code} onClick={() => select(m.code)}>
              <Flag code={m.code} />
              <span>
                <strong>{countryName(m.code)}</strong>
                {!early && (
                  <small>
                    {digits(m.size)}{' '}
                    {m.size === 1 ? 'spółka' : /(^|[^1])[2-4]$/.test(String(m.size)) ? 'spółki' : 'spółek'}
                  </small>
                )}
              </span>
              {!results && (
                <i>
                  <b style={{ width: (100 * m.count) / best + '%' }} />
                </i>
              )}
              <output className={m.result === null ? '' : results && m.result < 0 ? 'negative' : 'positive'}>
                {results ? (m.result === null ? '—' : percent(m.result)) : digits(m.count)}
              </output>
            </button>
          ))}
        {showStocks &&
          stocks.map(({ stock: s, count, series }) => (
            <button key={stockId(s)} onClick={() => open(s)}>
              <Mark name={s.symbol} country={s.country} />
              <span>
                <strong>{s.name}</strong>
                <small>
                  {s.symbol} · {s.market}
                </small>
              </span>
              {!early && (
                <output className={!count ? '' : results && series[month] < 0 ? 'negative' : 'positive'}>
                  {results ? (series[month] === undefined ? '—' : percent(series[month])) : digits(count)}
                </output>
              )}
              <ArrowUpRight size={14} />
            </button>
          ))}
        {showStocks && !stocks.length && (country || !matched.length) && (
          <p>Brak wyników. Spróbuj innej nazwy.</p>
        )}
      </div>
    </aside>
  )
}

export default function Atlas({
  players,
  startHeat,
  close,
}: {
  players: Player[]
  startHeat: boolean
  close: () => void
}) {
  const catalog = useCatalog()
  const modal = useRef<HTMLDialogElement>(null)
  const { month: now } = useSeason()
  const [heat, setHeat] = useState(startHeat)
  const [country, choose] = useState('')
  const [team, setTeam] = useState('')
  const [kind, setKind] = useState(0)
  const [mine, setMine] = useState(false)
  const [results, setResults] = useState(false)
  const [month, seek] = useState(now)
  const [playing, play] = useState(false)
  const [expanded, expand] = useState(false)
  const [stock, show] = useState<Stock | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const teams = useMemo(() => Array.from(new Set(players.map((p) => p.team))), [players])
  const rows = useMemo(
    () => atlasRows(catalog?.stocks ?? [], players, { team, kind, mine }),
    [catalog, players, team, kind, mine],
  )
  // Przed startem nie ma jeszcze typów, więc mapa pokazuje, ile spółek czeka na każdym rynku.
  const early = !now
  const markets = useMemo(() => {
    const list = atlasCountries(rows, month)
    return early ? list.map((m) => ({ ...m, count: m.size })).sort((a, b) => b.count - a.count) : list
  }, [rows, month, early])
  const subset = useMemo(
    () => (country ? rows.filter((r) => r.stock.country === country) : rows),
    [country, rows],
  )
  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    dialog.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (!playing) return
    if (month >= now) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek((m) => m + 1), 1100)
    return () => clearTimeout(timer)
  }, [playing, month, now])
  useLayoutEffect(() => {
    if (stock) back.current?.focus({ preventScroll: true })
    else trigger.current?.focus({ preventScroll: true })
  }, [stock])
  function open(s: Stock) {
    trigger.current = document.activeElement as HTMLElement
    play(false)
    show(s)
  }
  function select(code: string) {
    choose(code)
    expand(!!code)
  }
  function reset() {
    select('')
    setTeam('')
    setMine(false)
    setKind(0)
  }
  function switchView(toHeat: boolean) {
    setHeat(toHeat)
    expand(false)
    if (toHeat) {
      play(false)
      setResults(false)
    }
    history.replaceState(null, '', toHeat ? '#heatmapa' : '#atlas')
  }
  return (
    <dialog
      className="atlas"
      ref={modal}
      aria-label="Bazarek Atlas"
      onCancel={(e) => {
        e.preventDefault()
        if (stock) show(null)
        else if (expanded && matchMedia('(max-width: 900px)').matches) expand(false)
        else close()
      }}
    >
      <div className="atlas-shell" inert={!!stock}>
        <div className="atlas-header">
          <div className="atlas-brand">
            <h3>
              <Earth strokeWidth={1.5} /> Bazarek <em>Atlas</em>
            </h3>
            <span>{sample ? 'Symulacja 2027' : 'Giełdy świata'}</span>
          </div>
          <div className="atlas-switch">
            <button aria-pressed={!heat} onClick={() => switchView(false)}>
              <Earth size={16} />
              Mapa
            </button>
            <button aria-pressed={heat} onClick={() => switchView(true)}>
              <LayoutGrid size={16} />
              Heatmapa
            </button>
          </div>
          <button className="atlas-close" aria-label="Zamknij Atlas" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="atlas-tools">
          {!heat && !early && (
            <div className="atlas-mode">
              <button
                aria-pressed={!results}
                onClick={() => {
                  setResults(false)
                  play(false)
                }}
              >
                Popularność
              </button>
              <button
                aria-pressed={results}
                onClick={() => {
                  setResults(true)
                  expand(false)
                }}
              >
                Wyniki sezonu
              </button>
            </div>
          )}
          {!early && (
            <label className={team ? 'on' : ''}>
              <Users size={15} />
              <span>
                {team || (
                  <>
                    <span className="atlas-long">Społeczności</span>
                    <span className="atlas-short">Ekipy</span>
                  </>
                )}
              </span>
              <ChevronDown size={14} />
              <select
                value={team}
                aria-label="Społeczność"
                onChange={(e) => {
                  setMine(false)
                  setTeam(e.target.value)
                  select('')
                }}
              >
                <option value="">Wszystkie społeczności</option>
                {teams.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          )}
          <label className={kind ? 'on' : ''}>
            <Layers3 size={15} />
            <span>{kinds.find((k) => k.id === kind)?.name || 'Branże'}</span>
            <ChevronDown size={14} />
            <select
              value={kind}
              aria-label="Branża"
              onChange={(e) => {
                select('')
                setKind(Number(e.target.value))
              }}
            >
              <option value={0}>Wszystkie branże</option>
              {kinds
                .filter((k) => k.id !== INDEX)
                .map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            aria-label="Mój portfel"
            aria-pressed={mine}
            onClick={() => {
              reset()
              setMine(!mine)
            }}
          >
            <Wallet size={15} />
            <span className="atlas-long">Mój portfel</span>
            <span className="atlas-short">Portfel</span>
          </button>
          {(mine || kind > 0 || team || country) && (
            <button aria-label="Wyczyść filtry" onClick={reset}>
              <X size={16} />
            </button>
          )}
        </div>
        <div className="atlas-content">
          <div className="atlas-scene">
            {!catalog ? (
              <p className="atlas-empty">
                {catalog === null ? 'Nie udało się wczytać spółek. Odśwież stronę.' : 'Wczytuję rynki…'}
              </p>
            ) : !rows.length ? (
              <div className="atlas-empty">
                <Wallet size={32} />
                <strong>{mine && !kind ? 'Brak spółek w portfelu' : 'Brak spółek dla tych filtrów'}</strong>
                {mine && !kind && <p>Po zatwierdzeniu składu zobaczysz tu swoje spółki.</p>}
                <button onClick={reset}>Wszystkie rynki</button>
              </div>
            ) : heat ? (
              <AtlasHeat rows={subset} early={early} onPick={open} />
            ) : (
              <>
                <AtlasMap markets={markets} selected={country} pick={select} results={results} />
                {!results && (
                  <div className="atlas-number">
                    <strong>{digits(markets.reduce((total, m) => total + m.count, 0))}</strong>
                    <span>{early ? 'Spółki do wyboru' : 'Liczba typów'}</span>
                  </div>
                )}
                <div className="atlas-caption">
                  {early ? (
                    <span>Typy graczy pojawią się na mapie razem ze składami</span>
                  ) : results ? (
                    <>
                      <span>Średnia od startu ważona liczbą typów</span>
                      <b>Wzrost</b>
                      <b>Spadek</b>
                    </>
                  ) : (
                    <>
                      <b>Typy graczy</b>
                      <b>Bez typów</b>
                      <button
                        onClick={() => {
                          setResults(true)
                          seek(0)
                          play(true)
                        }}
                      >
                        <Play size={14} fill="currentColor" /> Odtwórz sezon
                      </button>
                    </>
                  )}
                </div>
                {results && (
                  <div className="atlas-clock">
                    <button
                      onClick={() => {
                        if (month >= now) seek(0)
                        play(!playing)
                      }}
                      aria-label={playing ? 'Pauza' : 'Odtwórz sezon'}
                    >
                      {playing ? (
                        <Pause size={17} fill="currentColor" />
                      ) : (
                        <Play size={17} fill="currentColor" />
                      )}
                    </button>
                    <strong>{checkpoints[month]}</strong>
                    <input
                      aria-label="Miesiąc sezonu"
                      aria-valuetext={checkpoints[month]}
                      type="range"
                      min={0}
                      max={now}
                      step={1}
                      value={month}
                      onChange={(e) => {
                        play(false)
                        seek(+e.target.value)
                      }}
                    />
                  </div>
                )}
              </>
            )}
          </div>
          {rows.length > 0 && (
            <Browser
              key={[country, mine, kind, team].join(':')}
              rows={subset}
              markets={markets}
              early={early}
              results={results}
              month={month}
              country={country}
              select={select}
              open={open}
              expanded={expanded}
              expand={expand}
            />
          )}
        </div>
      </div>
      {stock && (
        <div className="atlas-chart">
          <button ref={back} onClick={() => show(null)}>
            <ArrowLeft size={18} />
            Wróć do Atlasu
          </button>
          <AssetChart asset={companyAsset(stock, now)} preferQuote startChart />
        </div>
      )}
    </dialog>
  )
}
