import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Bitcoin, ChevronDown, Globe2, Layers, Search, X } from 'lucide-react'
import { countryName, Flag } from '../../countries'
import { INDEX, kindOf, kinds, kindsFor } from '../../kinds'
import { Mark, useCatalog } from '../../Mark'
import { percent, stockId } from '../../model'
import { searchStocks } from '../../search'
import { last, listingPath } from '../../simulation'
import { useSeason } from '../../stage'
import { findIndices } from './IndexPicker'
import type { Spot } from './Holdings'
import './stock-search.css'

const CRYPTO = INDEX + 1

export const players = (n: number) =>
  n === 1 ? '1 gracz' : n + (/(^|[^1])[2-4]$/.test(String(n)) ? ' gracze' : ' graczy')

export function StockSearch({
  popular,
  spot,
  look,
}: {
  popular: Map<string, number>
  spot: Spot | null
  look: (spot: Spot) => void
}) {
  const catalog = useCatalog()
  const { month } = useSeason()
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const [kind, setKind] = useState(0)
  const [menu, open] = useState<'' | 'country' | 'kind'>('')
  const [limit, setLimit] = useState(40)
  const list = useRef<HTMLDivElement>(null)
  const search = useDeferredValue(query)
  const includeCrypto = !country && !kind && !!search.trim()
  const searchable = useMemo(() => {
    if (!catalog) return null
    if (kind === CRYPTO) return catalog.crypto
    return includeCrypto ? [...catalog.stocks, ...catalog.crypto] : catalog.stocks
  }, [catalog, includeCrypto, kind])
  const stocks = useMemo(
    () =>
      searchable && kind !== INDEX
        ? searchStocks(searchable, { query: search, country, kind: kind === CRYPTO ? 0 : kind }, popular)
        : [],
    [searchable, search, country, kind, popular],
  )
  const searching = !!(search.trim() || country || kind)
  // Samo słowo „indeks” opisuje typ, więc „indeks Niemcy” szuka już tylko po kraju.
  const about = search
    .split(/\s+/)
    .filter((word) => !kindsFor(word).has(INDEX))
    .join(' ')
  const indices =
    searching && (!kind || kind === INDEX)
      ? findIndices(about).filter((b) => !country || b.country === country)
      : []
  const countries = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of catalog?.stocks ?? []) counts.set(s.country, 1 + (counts.get(s.country) ?? 0))
    return [...counts].sort((a, b) => +(b[0] === 'PL') - +(a[0] === 'PL') || b[1] - a[1])
  }, [catalog])
  const perKind = useMemo(() => {
    const counts = Array(INDEX + 1).fill(0)
    for (const s of catalog?.stocks ?? []) counts[s.kind ?? 0]++
    return counts
  }, [catalog])
  useEffect(() => {
    setLimit(40)
    list.current?.scrollTo(0, 0)
  }, [search, country, kind, menu])
  const total = indices.length + stocks.length
  const chosen = kind === CRYPTO ? { name: 'Krypto', icon: Bitcoin } : kind ? kindOf(kind) : null
  const KindIcon = chosen?.icon ?? Layers
  const pick = (next: () => void) => {
    next()
    open('')
  }
  return (
    <section className="tile stock-search" aria-labelledby="stock-search-title">
      <h3 id="stock-search-title">Znajdź spółkę, indeks lub krypto</h3>
      <label className="index-search">
        <Search size={16} />
        <input
          aria-label="Szukaj spółki, indeksu lub krypto"
          placeholder="Nazwa lub symbol, np. PKO, BTC"
          autoComplete="off"
          maxLength={60}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            open('')
          }}
        />
        {query && (
          <button type="button" aria-label="Wyczyść szukanie" onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
      </label>
      <div className="stock-filters">
        <button
          type="button"
          aria-expanded={menu === 'country'}
          disabled={kind === CRYPTO}
          aria-label={'Kraj: ' + (country ? countryName(country) : 'wszystkie')}
          className={country ? 'set' : ''}
          onClick={() => open(menu === 'country' ? '' : 'country')}
        >
          {country ? <Flag code={country} /> : <Globe2 size={16} />}
          <span>{country ? countryName(country) : 'Kraj'}</span>
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          aria-expanded={menu === 'kind'}
          aria-label={'Branża: ' + (chosen?.name ?? 'wszystkie')}
          className={kind ? 'set' : ''}
          onClick={() => open(menu === 'kind' ? '' : 'kind')}
        >
          <KindIcon size={16} />
          <span>{chosen?.name ?? 'Branża / typ'}</span>
          <ChevronDown size={14} />
        </button>
      </div>
      <p className="stock-count" role="status">
        {menu === 'country'
          ? 'Wybierz kraj'
          : menu === 'kind'
            ? 'Wybierz branżę lub typ'
            : !searching
              ? 'Najczęściej w składach graczy'
              : `Wyniki: ${total.toLocaleString('pl-PL')}`}
      </p>
      <div
        className="stock-results"
        ref={list}
        key={menu}
        onScroll={(e) => {
          const el = e.currentTarget
          if (!menu && el.scrollTop + el.clientHeight > el.scrollHeight - 240 && limit < stocks.length)
            setLimit(limit + 60)
        }}
      >
        {menu === 'country' && (
          <div className="stock-options">
            <button type="button" aria-pressed={!country} onClick={() => pick(() => setCountry(''))}>
              <span className="flag">
                <Globe2 />
              </span>
              <b>Wszystkie</b>
            </button>
            {countries.map(([code, n]) => (
              <button
                type="button"
                key={code}
                aria-pressed={country === code}
                onClick={() => pick(() => setCountry(code))}
              >
                <Flag code={code} />
                <b>{countryName(code)}</b>
                <small>{n}</small>
              </button>
            ))}
          </div>
        )}
        {menu === 'kind' && (
          <div className="stock-options">
            <button type="button" aria-pressed={!kind} onClick={() => pick(() => setKind(0))}>
              <Layers size={18} />
              <b>Wszystkie</b>
            </button>
            <button
              type="button"
              aria-pressed={kind === CRYPTO}
              onClick={() =>
                pick(() => {
                  setCountry('')
                  setKind(CRYPTO)
                })
              }
            >
              <Bitcoin size={18} /> <b>Krypto</b> <small>{catalog?.crypto.length ?? 0}</small>
            </button>
            {kinds.map(({ id, name, icon: Icon }) => (
              <button
                type="button"
                key={id}
                aria-pressed={kind === id}
                onClick={() => pick(() => setKind(id))}
              >
                <Icon size={18} />
                <b>{name}</b>
                {id !== INDEX && <small>{perKind[id]}</small>}
              </button>
            ))}
          </div>
        )}
        {!menu && (
          <>
            {indices.map((b) => (
              <button
                type="button"
                key={b.name}
                aria-pressed={!!spot && 'index' in spot && spot.index === b.name}
                onClick={() => look({ index: b.name })}
              >
                <Flag code={b.country} />
                <span>
                  <b>{b.name}</b>
                  <small>Indeks · {countryName(b.country)}</small>
                </span>
                <Result value={b.series[month]} />
              </button>
            ))}
            {stocks.slice(0, limit).map((s) => {
              const id = stockId(s)
              const n = popular.get(id)
              const isCrypto = s.country === 'crypto'
              const selected = spot && ('stock' in spot ? spot.stock : 'crypto' in spot ? spot.crypto : null)
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={!!selected && stockId(selected) === id}
                  onClick={() => look(isCrypto ? { crypto: s } : { stock: s })}
                >
                  <Mark name={s.symbol} country={s.country} />
                  <span>
                    <b>{s.name}</b>
                    <small>
                      {!isCrypto && <Flag code={s.country} />} {s.symbol}
                      {n ? ' · ' + players(n) : s.kind ? ' · ' + kindOf(s.kind).name : ' · ' + s.market}
                    </small>
                  </span>
                  {!isCrypto && <Result value={last(listingPath(s, month))} />}
                </button>
              )
            })}
            {catalog === undefined && kind !== INDEX && <p>Wczytuję spółki…</p>}
            {catalog === null && kind !== INDEX && <p>Nie udało się wczytać spółek. Odśwież stronę.</p>}
            {catalog && !total && <p>Brak wyników. Zmień kraj, branżę albo nazwę.</p>}
          </>
        )}
      </div>
    </section>
  )
}

const Result = ({ value }: { value: number }) => (
  <strong className={value < 0 ? 'loss' : ''}>{percent(value)}</strong>
)
