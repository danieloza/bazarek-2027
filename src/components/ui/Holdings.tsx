import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChartCandlestick, ChartSpline, Earth, PanelsTopLeft, Users, X } from 'lucide-react'
import { countryName, Flag } from '../../countries'
import { benchmark, homeIndex, type IndexName } from '../../indices'
import { Mark, useCatalog } from '../../Mark'
import { stockId, type Stock } from '../../model'
import { listingPath, type Player } from '../../simulation'
import { sample, useSeason } from '../../stage'
import { cryptoQuote, quoteFor, type Quote } from '../../tradingview'
import { CompanyChart } from './CompanyChart'
import { CryptoMarketQuote } from './CryptoMarketQuote'
import { MarketChart, TradingViewMark } from './MarketChart'
import { MarketQuote } from './MarketQuote'
import { useReducedMotion } from './motion'
import { StockSearch } from './StockSearch'
import './portfolio.css'
import { locale, tr } from '../../lang'

const Atlas = lazy(() => import('./Atlas'))

export type Spot = { stock: Stock } | { index: IndexName } | { crypto: Stock }
export type Asset = {
  id: string
  code: string
  name: string
  country: string
  market: string
  series: number[]
  quote: Quote
  mark: ReactNode
  reference?: IndexName
  note?: string
}

export function companyAsset(stock: Stock, month: number, series = listingPath(stock, month)): Asset {
  return {
    id: stockId(stock),
    code: stock.symbol,
    name: stock.name,
    country: stock.country,
    market: stock.market,
    series,
    quote: quoteFor(stock),
    mark: <Mark name={stock.symbol} country={stock.country} />,
    reference: homeIndex(stock.country),
  }
}
function indexAsset(name: IndexName, month: number): Asset {
  const { country, series, tv, proxy } = benchmark(name)
  return {
    id: name,
    code: name,
    name,
    country,
    market: 'Indeks',
    series: series.slice(0, month + 1),
    quote: { code: tv, embed: tv },
    mark: <Flag code={country} />,
    reference: name === 'MSCI World' ? undefined : 'MSCI World',
    note:
      proxy &&
      tr`Samego indeksu TradingView nie pozwala tu pokazać, więc widzisz ${proxy === 'CFD' ? tr('kontrakt CFD na ten indeks') : tr('fundusz ETF na ten rynek')}.`,
  }
}

// Rozwinięty wykres: notowania z TradingView, a w trybie pokazowym też symulacja sezonu. Ten sam w rankingu
// i w kokpicie.
export function AssetChart({
  asset,
  at,
  count = 0,
  holders,
  close,
  heading: Heading = 'h4',
  preferQuote = false,
  startChart = false,
}: {
  asset: Asset
  at?: number
  count?: number
  holders?: () => void
  close?: () => void
  heading?: 'h3' | 'h4'
  preferQuote?: boolean
  startChart?: boolean
}) {
  const [view, setView] = useState<'simulation' | 'quote' | 'chart'>(
    startChart ? 'chart' : preferQuote ? 'quote' : sample ? 'simulation' : 'chart',
  )
  return (
    <div className={'hold-expanded' + (view !== 'simulation' ? ' live' : '')}>
      <div className="hold-controls">
        <span className="hold-logo">{asset.mark}</span>
        <div className="hold-name">
          <Heading>{asset.name}</Heading>
          <p>
            {asset.market === 'Indeks' ? null : <Flag code={asset.country} />}
            {asset.quote.code} · {countryName(asset.country)}
          </p>
        </div>
        {!!count && holders && (
          <button type="button" className="hold-holders" onClick={holders}>
            <Users size={16} /> {count === 1 ? tr('1 gracz ma tę spółkę') : tr`${count} graczy ma tę spółkę`}
          </button>
        )}
        <div className={preferQuote ? 'tabs quote-tabs' : 'tabs'}>
          {preferQuote && (
            <button type="button" aria-pressed={view === 'quote'} onClick={() => setView('quote')}>
              <ChartCandlestick size={17} /> {tr('Notowania')}
            </button>
          )}
          {sample && (
            <button type="button" aria-pressed={view === 'simulation'} onClick={() => setView('simulation')}>
              <ChartSpline size={17} /> {tr('Symulacja')}
            </button>
          )}
          <button
            type="button"
            aria-label={tr('TradingView')}
            aria-pressed={view === 'chart'}
            onClick={() => setView('chart')}
          >
            <TradingViewMark /> {preferQuote ? tr('Wykres') : 'TradingView'}
          </button>
        </div>
        {close && (
          <button type="button" className="hold-close" aria-label={tr('Zamknij wykres')} onClick={close}>
            <X size={18} />
          </button>
        )}
      </div>
      {view === 'quote' ? (
        <>
          {asset.note && <p className="hold-quote-note">{asset.note}</p>}
          <MarketQuote quote={asset.quote} name={asset.name} />
        </>
      ) : view === 'chart' || !sample ? (
        <MarketChart
          key={asset.id}
          quote={asset.quote}
          series={asset.series}
          name={asset.quote.code}
          market={asset.market}
          note={asset.note ?? asset.quote.note}
        />
      ) : (
        <CompanyChart
          key={asset.id}
          series={asset.series}
          code={asset.code}
          reference={asset.reference}
          at={at}
        />
      )}
    </div>
  )
}

// Cała baza spółek i indeksów z wyszukiwarką. Własne spółki gracz ogląda w swoim kokpicie.
export function Holdings({
  players,
  popular,
  showHolders,
}: {
  players: Player[]
  popular: Map<string, number>
  showHolders: (stock: Stock) => void
}) {
  const catalog = useCatalog()
  const { month } = useSeason()
  const reduced = useReducedMotion()
  const [view, setView] = useState(() => location.hash)
  useEffect(() => {
    const follow = () => setView(location.hash)
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  const atlas = view === '#atlas' || view === '#heatmapa'
  function closeAtlas() {
    history.replaceState(null, '', '#wykresy')
    setView('#wykresy')
  }
  const [spot, look] = useState<Spot | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  // Zanim gracz coś wybierze, widać spółkę, którą wybiera najwięcej osób.
  const first = useMemo(() => {
    if (!catalog) return null
    const top = [...popular].sort((a, b) => b[1] - a[1])[0]?.[0]
    return catalog.stocks.find((s) => stockId(s) === top) ?? catalog.stocks[0] ?? null
  }, [catalog, popular])
  const shown: Spot | null = spot ?? (first && { stock: first })
  const stock = shown && 'stock' in shown ? shown.stock : null
  const crypto = shown && 'crypto' in shown ? shown.crypto : null
  const asset = stock
    ? companyAsset(stock, month)
    : shown && 'index' in shown
      ? indexAsset(shown.index, month)
      : null
  return (
    <section className="holdings" id="wykresy" aria-label={tr('Wykresy i notowania')}>
      <div className="hold-title">
        <h3>
          <ChartCandlestick size={19} /> {tr('Wykresy i notowania')}
        </h3>
        {catalog && (
          <span>{tr`${catalog.stocks.length.toLocaleString(locale())} spółek · ${catalog.crypto.length} krypto`}</span>
        )}
      </div>
      <div className="atlas-entry" id="atlas">
        <span id="heatmapa">
          <ChartCandlestick size={16} /> {tr('Notowania')}
        </span>
        <a href="#atlas">
          <Earth size={17} /> {tr('Bazarek Atlas')}
        </a>
        <a href="#heatmapa">
          <PanelsTopLeft size={16} /> {tr('Heatmapa')}
        </a>
      </div>
      {atlas && (
        <Suspense fallback={<p role="status">{tr('Otwieram Atlas…')}</p>}>
          <Atlas players={players} startHeat={view === '#heatmapa'} close={closeAtlas} />
        </Suspense>
      )}
      <div className="hold-browse">
        <StockSearch
          popular={popular}
          spot={shown}
          look={(next) => {
            look(next)
            // Na wąskim ekranie wykres leży pod listą, więc strona sama do niego zjeżdża.
            if (matchMedia('(max-width: 900px)').matches)
              requestAnimationFrame(() =>
                stage.current?.scrollIntoView({
                  behavior: reduced ? 'instant' : 'smooth',
                  block: 'start',
                }),
              )
          }}
        />
        <div className="hold-stage" ref={stage}>
          {crypto ? (
            <div className="hold-expanded live">
              <div className="hold-controls">
                <span className="hold-logo">
                  <Mark name={crypto.symbol} country="crypto" />
                </span>
                <div className="hold-name">
                  <h4>{crypto.name}</h4>
                  <p>{tr`${crypto.symbol} · Krypto`}</p>
                </div>
              </div>
              <CryptoMarketQuote
                key={stockId(crypto)}
                symbol={crypto.symbol}
                quote={cryptoQuote(crypto.symbol)}
                name={crypto.name}
              />
            </div>
          ) : asset ? (
            <AssetChart
              key={asset.id}
              asset={asset}
              preferQuote={location.protocol !== 'file:'}
              count={stock ? (popular.get(stockId(stock)) ?? 0) : 0}
              holders={stock ? () => showHolders(stock) : undefined}
            />
          ) : (
            <p className="hold-wait">
              {catalog === null
                ? tr('Nie udało się wczytać spółek. Odśwież stronę.')
                : tr('Wczytuję spółki…')}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
