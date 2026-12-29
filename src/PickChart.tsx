import { useEffect, useRef } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { MarketChart } from './components/ui/MarketChart'
import { countryName, Flag } from './countries'
import { Mark } from './Mark'
import type { Stock } from './model'
import { listingPath } from './simulation'
import { quoteFor } from './tradingview'
import './components/ui/portfolio.css'
import './pickchart.css'
import { tr } from './lang'

// Wykres spółki w trakcie wybierania. Zasłania globus i listę, a pod spodem czeka to samo miejsce na liście.
export function PickChart({
  stock,
  state,
  choose,
  close,
}: {
  stock: Stock
  state: 'free' | 'chosen' | 'taken'
  choose: () => void
  close: () => void
}) {
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus({ preventScroll: true }), [])
  const quote = quoteFor(stock)
  return (
    <div
      className="pick-chart"
      role="group"
      aria-label={tr`Wykres ${stock.name}`}
      onKeyDown={(e) => {
        // Escape wraca do listy, a nie zamyka całego kreatora.
        if (e.key !== 'Escape') return
        e.preventDefault()
        close()
      }}
    >
      <div className="pick-chart-top">
        <button
          type="button"
          className="pick-chart-back"
          ref={back}
          aria-label={tr('Wróć do listy')}
          onClick={close}
        >
          <ArrowLeft size={19} />
        </button>
        <Mark name={stock.symbol} country={stock.country} />
        <div>
          <b>{stock.name}</b>
          <small>
            <Flag code={stock.country} /> {quote.code} <span>· {countryName(stock.country)}</span>
          </small>
        </div>
        {state === 'free' ? (
          <button type="button" className="pill lime" onClick={choose}>
            {tr('Wybierz')}
          </button>
        ) : (
          <p>
            <Check size={17} /> {state === 'chosen' ? tr('Wybrana') : tr('Już w składzie')}
          </p>
        )}
      </div>
      <MarketChart
        quote={quote}
        series={listingPath(stock)}
        name={quote.code}
        market={stock.market}
        note={tr('Prawdziwe notowania, mogą być opóźnione.')}
      />
    </div>
  )
}
