import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { List, Pause, Play } from 'lucide-react'
import { TapeOpening, tapePlan, useOpening } from './tape-opening'
import { language, tr, tradingView, words } from '../../lang'

const compactViewport = '(max-width: 500px) and (min-height: 561px)'
const scriptUrl = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js'

const markets = words([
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
    reel: ['CDR', 'KGH', 'PKO'],
    seed: 2027,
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
    reel: ['BTC', 'AAPL', 'NVDA'],
    seed: 90210,
  },
] as const)

function MarketTape({
  market,
  compact,
  paused,
  again,
  toggle,
}: {
  market: (typeof markets)[number]
  compact: boolean
  paused: boolean
  again: boolean
  toggle?: () => void
}) {
  const container = useRef<HTMLDivElement>(null),
    lang = language.view()
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [drawn, setDrawn] = useState(false)
  const opening = useOpening(drawn || paused || status === 'failed', () => tapePlan(again))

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
      locale: lang,
    })

    const onFrameLoad = (event: Event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return
      event.target.lang = lang
      event.target.title = `TradingView · ${market.label} · ${market.timing}`
      window.clearTimeout(timeout)
      setStatus('ready')
      // Gdyby wiadomość o narysowaniu nie przyszła, notowania i tak się odsłonią.
      show(1200)
    }
    let reveal = 0
    const show = (delay: number) => {
      window.clearTimeout(reveal)
      reveal = window.setTimeout(() => setDrawn(true), delay)
    }
    // Ramka podaje swoją wysokość, gdy ma już narysowany pasek. Kursy wchodzą chwilę po niej.
    const onMessage = (event: MessageEvent) => {
      if (event.source && event.source === node.querySelector('iframe')?.contentWindow) show(150)
    }
    window.addEventListener('message', onMessage)
    const fail = () => setStatus('failed')
    const timeout = window.setTimeout(fail, 15000)
    script.addEventListener('error', fail)
    node.addEventListener('load', onFrameLoad, true)
    const start = window.setTimeout(() => node.appendChild(script), 0)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(timeout)
      window.clearTimeout(reveal)
      window.removeEventListener('message', onMessage)
      node.removeEventListener('load', onFrameLoad, true)
      script.removeEventListener('error', fail)
      // Przy zejściu z rankingu skrypt może się jeszcze wykonać w odłączonym kontenerze.
      if (node.isConnected) script.remove()
      node.querySelectorAll('iframe').forEach((frame) => frame.remove())
    }
  }, [compact, market, lang])

  const showLinks = paused || status === 'failed'
  return (
    <section
      className={`market-tape market-tape--${market.id}${opening.phase === 'done' ? '' : ' opening'}${opening.phase === 'reveal' ? ' revealing' : ''}`}
      style={{ '--pace': opening.pace, '--wait': opening.wait + 'ms' } as CSSProperties}
      aria-label={tr`Notowania ${market.label}, ${market.timing.toLowerCase()}`}
    >
      <span className="market-tag" title={market.timing}>
        {opening.phase === 'done' ? (
          market.label
        ) : (
          <span className="tape-reel" style={{ '--turns': market.reel.length } as CSSProperties}>
            {market.label}
            {market.reel.map((name, i) => (
              <i key={name} aria-hidden="true" style={{ '--i': i + 1 } as CSSProperties}>
                {name}
              </i>
            ))}
          </span>
        )}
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
            <span>{paused ? tr('Pasek wstrzymany') : tr('Notowania niedostępne')}</span>
            {market.symbols.map((symbol) => {
              const [exchange, ticker] = symbol.split(':')
              return (
                <a
                  key={symbol}
                  href={`${tradingView()}/symbols/${exchange}-${ticker}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={tr`${ticker} w TradingView`}
                >
                  {ticker}
                </a>
              )
            })}
          </div>
        ) : status === 'loading' ? (
          <span className={opening.phase === 'done' ? 'market-loading' : 'sr-only'} role="status">
            {tr('Ładowanie notowań TradingView…')}
          </span>
        ) : null}
        {opening.phase !== 'done' && (
          <TapeOpening
            seed={market.seed}
            back={market.id === 'world'}
            phase={opening.phase}
            pace={opening.pace}
            wait={opening.wait}
          />
        )}
      </div>
      {toggle && (
        <button
          type="button"
          aria-label={paused ? tr('Wznów paski notowań') : tr('Wstrzymaj paski notowań')}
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
  const opened = useRef(false)
  useEffect(() => {
    const viewport = matchMedia(compactViewport)
    const update = () => setCompact(viewport.matches)
    viewport.addEventListener('change', update)
    return () => viewport.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (shown) opened.current = true
  }, [shown])

  return (
    <div className={`market-tapes${shown ? ' shown' : ''}`} inert={!shown || covered}>
      {shown &&
        markets.map((market) => (
          <MarketTape
            key={`${market.id}-${compact}`}
            market={market}
            compact={compact}
            paused={paused}
            again={opened.current}
            toggle={market.id === 'world' ? () => setPaused((value) => !value) : undefined}
          />
        ))}
    </div>
  )
}
