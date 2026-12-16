import { useEffect, useRef, useState } from 'react'
import { List, Pause, Play } from 'lucide-react'

const compactViewport = '(max-width: 500px) and (min-height: 561px)'
const scriptUrl = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js'

const markets = [
  {
    id: 'gpw',
    label: 'GPW',
    symbols: [
      'GPW:PKO',
      'GPW:11B',
      'GPW:PKN',
      'GPW:PEO',
      'GPW:PZU',
      'GPW:KGH',
      'GPW:CDR',
      'GPW:DNP',
      'GPW:XTB',
    ],
    timing: 'Dane na koniec sesji',
  },
  {
    id: 'world',
    label: 'Świat',
    symbols: [
      'NASDAQ:NVDA',
      'COINBASE:BTCUSD',
      'COINBASE:ETHUSD',
      'NASDAQ:AAPL',
      'NASDAQ:MSFT',
      'NASDAQ:GOOGL',
      'NASDAQ:AMZN',
      'NASDAQ:TSLA',
      'EURONEXT:ASML',
      'XETR:RHM',
      'NYSE:TSM',
    ],
    timing: 'Akcje i krypto, dostępność zależy od giełdy',
  },
] as const

function MarketTape({
  market,
  compact,
  paused,
  toggle,
}: {
  market: (typeof markets)[number]
  compact: boolean
  paused: boolean
  toggle?: () => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    const node = container.current!
    const script = document.createElement('script')
    script.async = true
    script.src = scriptUrl
    script.textContent = JSON.stringify({
      symbols: market.symbols.map((proName) => ({ proName })),
      showSymbolLogo: true,
      colorTheme: 'dark',
      isTransparent: true,
      displayMode: compact ? 'compact' : 'regular',
      locale: 'pl',
    })

    const onFrameLoad = (event: Event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return
      event.target.lang = 'pl'
      event.target.title = `TradingView · ${market.label} · ${market.timing}`
      window.clearTimeout(timeout)
      setStatus('ready')
    }
    const fail = () => setStatus('failed')
    const timeout = window.setTimeout(fail, 15000)
    script.addEventListener('error', fail)
    node.addEventListener('load', onFrameLoad, true)
    const start = window.setTimeout(() => node.appendChild(script), 0)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(timeout)
      node.removeEventListener('load', onFrameLoad, true)
      script.removeEventListener('error', fail)
      // Przy zejściu z rankingu skrypt może się jeszcze wykonać w odłączonym kontenerze.
      if (node.isConnected) script.remove()
      node.querySelectorAll('iframe').forEach((frame) => frame.remove())
    }
  }, [compact, market])

  const showLinks = paused || status === 'failed'
  return (
    <section
      className={`market-tape market-tape--${market.id}`}
      aria-label={`Notowania ${market.label}, ${market.timing.toLowerCase()}`}
    >
      <span className="market-tag" title={market.timing}>
        {market.label}
      </span>
      <div className="market-window">
        <div
          className="tradingview-widget-container market-embed"
          ref={container}
          hidden={paused || status === 'failed'}
        >
          <div className="tradingview-widget-container__widget" />
        </div>
        {showLinks ? (
          <div className="market-message-inline">
            <span>{paused ? 'Pasek wstrzymany' : 'Notowania niedostępne'}</span>
            {market.symbols.map((symbol) => {
              const [exchange, ticker] = symbol.split(':')
              return (
                <a
                  key={symbol}
                  href={`https://pl.tradingview.com/symbols/${exchange}-${ticker}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${ticker} w TradingView`}
                >
                  {ticker}
                </a>
              )
            })}
          </div>
        ) : status === 'loading' ? (
          <span className="market-loading" role="status">
            Ładowanie notowań TradingView…
          </span>
        ) : null}
      </div>
      {toggle && (
        <button
          type="button"
          aria-label={paused ? 'Wznów paski notowań' : 'Wstrzymaj paski notowań'}
          onClick={toggle}
        >
          {paused ? (
            <Play size={14} />
          ) : (
            <>
              <Pause className="tape-pause-icon" size={14} />
              <List className="tape-list-icon" size={16} />
            </>
          )}
        </button>
      )}
    </section>
  )
}

export function MarketTapes({ shown, covered }: { shown: boolean; covered: boolean }) {
  const [paused, setPaused] = useState(false)
  const [compact, setCompact] = useState(() => matchMedia(compactViewport).matches)
  useEffect(() => {
    const viewport = matchMedia(compactViewport)
    const update = () => setCompact(viewport.matches)
    viewport.addEventListener('change', update)
    return () => viewport.removeEventListener('change', update)
  }, [])

  return (
    <div className={`market-tapes${shown ? ' shown' : ''}`} inert={!shown || covered}>
      {shown &&
        markets.map((market) => (
          <MarketTape
            key={`${market.id}-${compact}`}
            market={market}
            compact={compact}
            paused={paused}
            toggle={market.id === 'world' ? () => setPaused((value) => !value) : undefined}
          />
        ))}
    </div>
  )
}
