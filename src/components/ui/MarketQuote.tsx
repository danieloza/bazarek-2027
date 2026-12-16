import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Quote } from '../../tradingview'

export function MarketQuote({
  quote,
  name,
  crypto = false,
  compact = false,
}: {
  quote: Quote
  name: string
  crypto?: boolean
  // Sama cena i zmiana dnia, np. w podglądzie dzikiej karty.
  compact?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const { code, embed } = quote
  const chartLink = code
    ? 'https://pl.tradingview.com/chart/?symbol=' + encodeURIComponent(code)
    : 'https://pl.tradingview.com/markets/cryptocurrencies/prices-all/'

  useEffect(() => {
    const node = box.current
    if (!node || !embed) return
    const script = document.createElement('script')
    script.async = true
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${compact ? 'single-quote' : 'symbol-info'}.js`
    script.textContent = JSON.stringify({
      symbol: embed,
      width: '100%',
      colorTheme: 'dark',
      isTransparent: true,
      locale: 'pl',
    })
    const ready = (event: Event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return
      event.target.lang = 'pl'
      event.target.title = `Notowania ${name} · TradingView`
      window.clearTimeout(timeout)
      setStatus('ready')
    }
    const fail = () => setStatus('failed')
    node.addEventListener('load', ready, true)
    script.addEventListener('error', fail)
    const timeout = window.setTimeout(fail, 15000)
    const start = window.setTimeout(() => node.appendChild(script), 0)
    return () => {
      window.clearTimeout(timeout)
      window.clearTimeout(start)
      node.removeEventListener('load', ready, true)
      script.removeEventListener('error', fail)
      // Skrypt TradingView może się jeszcze wykonać po zamknięciu widoku i odczytać rodzica.
      if (node.isConnected) script.remove()
      node.querySelectorAll('iframe').forEach((frame) => frame.remove())
    }
  }, [embed, name, compact])

  return (
    <div className={compact ? 'asset-quote compact' : 'asset-quote'}>
      {embed ? (
        <>
          <div
            className="tradingview-widget-container asset-quote-frame"
            ref={box}
            hidden={status === 'failed'}
          >
            <div className="tradingview-widget-container__widget" />
          </div>
          {status === 'loading' && <p role="status">Ładowanie notowań TradingView…</p>}
          {status === 'failed' && <p role="status">Nie udało się wczytać notowań TradingView.</p>}
        </>
      ) : (
        <p role="status">
          {crypto
            ? 'Brak potwierdzonej pary dla tej kryptowaluty w widżecie.'
            : 'Dane z tej giełdy sprawdzisz bezpośrednio w TradingView.'}
        </p>
      )}
      <div className="asset-quote-foot">
        <a href={chartLink} target="_blank" rel="noopener noreferrer">
          {code ? 'Otwórz w TradingView' : 'Rynki krypto w TradingView'} <ArrowUpRight size={15} />
        </a>
        {embed && !compact && status === 'ready' && (
          <span>
            {crypto
              ? 'Kurs z giełdy wskazanej w widżecie'
              : 'Kurs i zmiana z ostatniego kwotowania · możliwe opóźnienie'}
          </span>
        )}
      </div>
      {quote.note && <p className="market-source">{quote.note}</p>}
    </div>
  )
}
