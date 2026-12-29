import { startTransition, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChartCandlestick, Check, Plus, Search, X } from 'lucide-react'
import { Flag } from './countries'
import { fold, isCash, stockId, type Stock } from './model'
import { GlobeTraffic } from './components/ui/globe-traffic'
import { MatrixRain } from './components/ui/matrix-code-rain'
import { PickChart } from './PickChart'
import { searchStocks } from './search'
import { WildMark } from './WildMark'
import { MarketFilters, noFilters } from './MarketFilters'
import { season } from './stage'
import { priceSource, wears, WildQuote } from './WildQuote'
import { hasCardReference } from './card-price'
import { openTabs, shortName, unnamed, wildLists, wildName, wildTabs, type WildTab } from './wild'
import { money, type Catalog, type Price } from './catalog'
import { locale, tr, words } from './lang'

function useFinder(items: Stock[], current?: Stock, { country, kind } = noFilters) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => {
    if (q.trim() || country || kind) return searchStocks(items, { query: q, country, kind })
    return current ? [current, ...items.filter((s) => stockId(s) !== stockId(current))] : items
  }, [q, country, kind, items, current])
  return { q, setQ, hits }
}

function Finder({
  label,
  placeholder,
  find: { q, setQ, hits },
  current,
  duplicate,
  choose,
  clear,
  aside,
  view,
  own,
  prices,
  source,
  covered = false,
}: {
  label: string
  placeholder: string
  find: ReturnType<typeof useFinder>
  current?: Stock
  duplicate?: (s: Stock) => boolean
  choose: (s: Stock) => void
  clear: () => void
  aside: ReactNode
  // Zmiana widoku (kraj, branża, kategoria) wraca na początek listy.
  view: string
  own?: (text: string) => void
  // Ceny z katalogu. Pozycja bez ceny mówi to wprost.
  prices?: Map<string, Price>
  source?: string
  // Wykres leży na liście, więc lista nie przyjmuje wtedy kliknięć ani fokusu.
  covered?: boolean
}) {
  const [limit, setLimit] = useState(40)
  const list = useRef<HTMLDivElement>(null)
  const chosen = current && stockId(current)
  useEffect(() => {
    setLimit(40)
    list.current?.scrollTo(0, 0)
  }, [q, view, chosen])
  const text = q.trim()
  return (
    <div className="pick-list" inert={covered}>
      <label className="searchbox">
        <Search size={17} />
        <input
          aria-label={label}
          value={q}
          placeholder={placeholder}
          maxLength={60}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button aria-label={tr('Wyczyść')} onClick={() => setQ('')}>
            <X size={16} />
          </button>
        )}
      </label>
      <div className="stock-heading">
        <span>{tr`${hits.length.toLocaleString(locale())} pozycji`}</span>
        {aside}
      </div>
      {source && <p className="price-source">{source}</p>}
      <div
        className="stock-list"
        ref={list}
        tabIndex={-1}
        onScroll={(e) => {
          const el = e.currentTarget
          if (el.scrollTop + el.clientHeight > el.scrollHeight - 200 && limit < hits.length)
            setLimit(limit + 60)
        }}
      >
        {hits.slice(0, limit).map((s) => {
          const id = stockId(s)
          const active = chosen === id
          const taken = !active && !!duplicate?.(s)
          const plain = unnamed(s)
          const price = prices?.get(id)
          return (
            <button
              key={id}
              className={plain ? 'plain' : undefined}
              aria-pressed={active}
              disabled={taken}
              title={
                active
                  ? tr('Odznacz')
                  : taken
                    ? tr('Ta spółka jest już w składzie')
                    : tr(s.market) + ' · ' + shortName(s.name)
              }
              onClick={(e) => {
                // Po wyborze lista się przestawia, więc drugie z szybkich kliknięć trafiłoby w inną pozycję.
                if (e.detail > 1) return
                if (!active) return choose(s)
                clear()
                // Odznaczona pozycja wraca na swoje miejsce w katalogu, często poza ekran.
                list.current?.focus({ preventScroll: true })
              }}
            >
              <span>
                <WildMark id={id} />
              </span>
              {!plain && <b>{s.symbol}</b>}
              <span>{shortName(s.name)}</span>
              {plain && prices && (
                <small className={price ? 'price' : 'price none'}>
                  {price?.note && <abbr title={wears[price.note]}>{price.note}</abbr>}
                  {price
                    ? money(price)
                    : s.country === 'card' && hasCardReference(s.name)
                      ? tr('wycena po wyborze')
                      : tr('brak ceny')}
                </small>
              )}
              {!plain && (
                <small>
                  {s.country.length === 2 && (
                    <>
                      <Flag code={s.country} /> {s.country}
                    </>
                  )}
                </small>
              )}
              {active || taken ? <Check /> : <Plus />}
              {active && <X className="drop" />}
            </button>
          )
        })}
        {hits.length > limit && (
          <button className="more-stocks" onClick={() => setLimit(limit + 60)}>
            {tr('Pokaż więcej')}
          </button>
        )}
        {own && text.length > 1 && !hits.some((s) => fold(s.name) === fold(text)) && (
          <button className="plain own" onClick={() => own(text)}>
            <span>
              <Plus />
            </span>
            <span>{tr`Dodaj „${text}”`}</span>
          </button>
        )}
        {!hits.length && !own && <p>{tr('Brak wyników. Zmień filtr albo wpisz inną nazwę.')}</p>}
      </div>
    </div>
  )
}

export function Market({
  market,
  items,
  current: held,
  other,
  choose,
  leave,
}: {
  market: 'GPW' | 'Świat'
  items: Stock[]
  // Wybrana spółka albo puste pole. Brak oznacza, że gracz jeszcze tu nie decydował.
  current?: Stock
  other?: Stock
  choose: (stock: Stock) => void
  leave: () => void
}) {
  const local = market === 'GPW'
  const current = held && !isCash(held) ? held : undefined
  const [filters, filter] = useState(noFilters)
  const { country, kind } = filters
  const find = useFinder(items, current, filters)
  const preview = find.q.trim() || country || kind ? find.hits[0] : current
  const [chart, show] = useState<Stock | null>(null)
  const look = useRef<HTMLButtonElement>(null)
  const duplicate = (s: Stock) => !!other && (stockId(other) === stockId(s) || other.name === s.name)
  const take = (s: Stock) => {
    choose(s)
    find.setQ('')
    filter(noFilters)
  }
  const hide = () => {
    show(null)
    requestAnimationFrame(() => look.current?.focus({ preventScroll: true }))
  }
  return (
    <section className="market" aria-label={tr(market)}>
      <div className="pick-map" inert={!!chart}>
        <GlobeTraffic
          country={preview?.country || (local ? 'PL' : country)}
          market={preview?.market || (local ? 'GPW' : '')}
          label={preview?.symbol || ''}
          stock={preview ? (preview === current ? current : undefined) : held}
        />
        {preview && (
          <button
            type="button"
            className="pick-look"
            ref={look}
            aria-label={tr`Wykres ${preview.symbol}`}
            onClick={() => show(preview)}
          >
            <ChartCandlestick size={18} /> {tr('Wykres')}
          </button>
        )}
      </div>
      <Finder
        label={tr`${tr(market)} – ticker lub nazwa`}
        placeholder={
          local ? tr('Nazwa, ticker albo branża, np. gry') : tr('Nazwa, ticker albo kraj, np. Japonia')
        }
        find={find}
        view={country + kind}
        current={current}
        covered={!!chart}
        duplicate={duplicate}
        choose={take}
        clear={leave}
        aside={<MarketFilters items={items} local={local} value={filters} change={filter} />}
      />
      {chart && (
        <PickChart
          stock={chart}
          state={
            current && stockId(current) === stockId(chart) ? 'chosen' : duplicate(chart) ? 'taken' : 'free'
          }
          choose={() => {
            take(chart)
            hide()
          }}
          close={hide}
        />
      )}
    </section>
  )
}

export type Wild = { wild: string; category: string; wildId?: string }
const hints: Record<WildTab, string> = words({
  Krypto: 'Nazwa lub symbol, np. BTC',
  Kruszce: 'Nazwa kruszcu',
  'Penny stocks': 'Ticker lub nazwa spółki',
  Mieszkania: 'Miasto',
  'Karty TCG': 'Nazwa lub numer karty',
  'Skórki CS2': 'Nazwa skórki',
})
const none: Stock[] = []
type SkinPrices = { at: number; prices: Record<string, number> }

export function WildPicker({
  value,
  catalog,
  change,
}: {
  value: Wild
  catalog: Catalog | null
  change: (wild: Wild) => void
}) {
  const [tab, setTab] = useState<WildTab>(
    () => wildTabs.find((t) => value.wild && t === value.category) || 'Krypto',
  )
  const [liveSkins, setLiveSkins] = useState<SkinPrices>()
  const monitorSkins = tab === 'Skórki CS2' || value.category === 'Skórki CS2'
  useEffect(() => {
    if (!monitorSkins || location.protocol === 'file:') return
    let active = true
    const refresh = async () => {
      try {
        const response = await fetch('./api/skin-prices', { signal: AbortSignal.timeout(9000) })
        if (!response.ok) return
        const next = (await response.json()) as SkinPrices
        // Jak w CompanyMarks: ceny nie mogą wyprzedzić litery wpisywanej w wyszukiwarkę.
        if (active && Number.isFinite(next.at)) startTransition(() => setLiveSkins(next))
      } catch {
        // Podgląd lokalny i wersja offline mogą korzystać z ostatniego zapisu cen.
      }
    }
    void refresh()
    const interval = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 600_000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [monitorSkins])
  const prices = useMemo(() => {
    if (!catalog || !liveSkins) return catalog?.prices
    const updated = new Map(catalog.prices)
    for (const skin of catalog.skins) {
      const id = stockId(skin)
      const value = liveSkins.prices[skin.name]
      if (Number.isFinite(value) && value > 0)
        updated.set(id, { value, unit: 'zł', note: updated.get(id)?.note })
      else updated.delete(id)
    }
    return updated
  }, [catalog, liveSkins])
  const fromCatalog = {
    Krypto: catalog?.crypto,
    'Penny stocks': catalog?.penny,
    'Karty TCG': catalog?.cards,
    'Skórki CS2': catalog?.skins,
  }
  const items = wildLists[tab] ?? fromCatalog[tab as keyof typeof fromCatalog] ?? none
  const current = useMemo(
    () => (value.wild && value.category === tab ? items.find((s) => wildName(s) === value.wild) : undefined),
    [items, tab, value.wild, value.category],
  )
  const find = useFinder(items, current)
  // Wybrana pozycja zostaje w podglądzie także po przejściu do innej kategorii.
  const at = value.wildId?.indexOf(':') ?? -1
  const chosen: Stock | undefined =
    current ??
    (value.wild && value.wildId && at > 0
      ? ([catalog?.crypto, catalog?.penny, catalog?.cards, catalog?.skins]
          .flatMap((list) => list ?? [])
          .find((s) => stockId(s) === value.wildId) ?? {
          country: value.wildId.slice(0, at),
          symbol: value.wildId.slice(at + 1),
          name: value.wild,
          market: value.category,
        })
      : undefined)
  const clear = () => change({ wild: '', category: '', wildId: '' })
  return (
    <section className="market wild-market" aria-label={tr('Dzika karta')}>
      <div className="preview-wild">
        <MatrixRain density={0.7} />
        <small>{value.wild ? tr(value.category) : tr('Dzika karta')}</small>
        <div aria-live="polite">
          {value.wild && <WildMark id={value.wildId} />}
          <b>{shortName(value.wild) || '?'}</b>
        </div>
        {chosen && (
          <div className="wild-quote">
            <WildQuote stock={chosen} catalog={catalog} prices={prices} />
          </div>
        )}
        <p>
          {season
            ? tr('Osobny ranking. Nie zmienia wyniku czterech spółek.')
            : tr('Piąty typ obok czterech spółek.')}
        </p>
      </div>
      <div className="wild-choice">
        <div className="options" role="group" aria-label={tr('Kategoria')}>
          {wildTabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t)
                find.setQ('')
              }}
            >
              {' '}
              {tr(t)}
            </button>
          ))}
        </div>
        <Finder
          label={tr`${tr(tab)} – szukaj`}
          placeholder={hints[tab]}
          find={find}
          view={tab}
          current={current}
          prices={['Mieszkania', 'Karty TCG', 'Skórki CS2'].includes(tab) ? prices : undefined}
          source={
            catalog === undefined
              ? undefined
              : priceSource(tab, catalog, catalog?.wild ? liveSkins?.at : undefined)
          }
          choose={(s) => {
            change({ wild: wildName(s), category: tab, wildId: stockId(s) })
            find.setQ('')
          }}
          clear={clear}
          own={
            openTabs.includes(tab)
              ? (text) => {
                  change({
                    wild: text,
                    category: tab,
                    wildId: (tab === 'Karty TCG' ? 'card:' : 'skin:') + text,
                  })
                  find.setQ('')
                }
              : undefined
          }
          aside={
            value.wild ? (
              <button className="clear-wild" onClick={clear}>
                {tr('Usuń dziką kartę')}
              </button>
            ) : (
              <span>{tr('Możesz pominąć')}</span>
            )
          }
        />
      </div>
    </section>
  )
}
