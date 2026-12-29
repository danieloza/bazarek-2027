import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Quote } from '../../tradingview'
import { QuoteOpening, quotePlan, useOpening } from './tape-opening'
import { language, tr, tradingView } from '../../lang'

export function MarketQuote({
  quote,
  name,
  crypto = false,
  compact = false,
  bare = false,
  short = false,
}: {
  quote: Quote
  name: string
  crypto?: boolean
  // Sama cena i zmiana dnia, np. w podglądzie dzikiej karty.
  compact?: boolean
  // Bez linku pod kursem. W dymku nie ma jak go kliknąć.
  bare?: boolean
  // Krótsze komunikaty tam, gdzie kurs ma tylko jeden wiersz, np. pod globusem.
  short?: boolean
}) {
  const box = useRef<HTMLDivElement>(null),
    lang = language.view()
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  // Ramka wczytuje się wcześniej, niż pokazuje kurs.
  const [drawn, setDrawn] = useState(false)
  const { code, embed } = quote
  const opening = useOpening(drawn, () => quotePlan(compact && !!embed))
  const busy = opening.phase !== 'done' && status !== 'failed'
  const chartLink = code
    ? tradingView() + '/chart/?symbol=' + encodeURIComponent(code)
    : tradingView() + '/markets/cryptocurrencies/prices-all/'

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
      locale: lang,
    })
    const ready = (event: Event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return
      event.target.lang = language.view()
      event.target.title = tr`Notowania ${name} · TradingView`
      window.clearTimeout(timeout)
      setStatus('ready')
      // Gdyby wiadomość o gotowym kursie nie przyszła, i tak się odsłoni.
      window.clearTimeout(reveal)
      reveal = window.setTimeout(() => setDrawn(true), 1200)
    }
    let reveal = 0
    const onMessage = (event: MessageEvent) => {
      if (event.data?.name !== 'tv-widget-ready') return
      if (event.source && event.source === node.querySelector('iframe')?.contentWindow) setDrawn(true)
    }
    window.addEventListener('message', onMessage)
    const fail = () => setStatus('failed')
    node.addEventListener('load', ready, true)
    script.addEventListener('error', fail)
    const timeout = window.setTimeout(fail, 15000)
    // Mysz często tylko przelatuje nad listą. Dymek pyta o kurs, gdy na chwilę się zatrzyma.
    const start = window.setTimeout(() => node.appendChild(script), bare ? 150 : 0)
    return () => {
      window.clearTimeout(timeout)
      window.clearTimeout(start)
      window.clearTimeout(reveal)
      window.removeEventListener('message', onMessage)
      node.removeEventListener('load', ready, true)
      script.removeEventListener('error', fail)
      // Skrypt TradingView może się jeszcze wykonać po zamknięciu widoku i odczytać rodzica.
      if (node.isConnected) script.remove()
      node.querySelectorAll('iframe').forEach((frame) => frame.remove())
    }
  }, [embed, name, compact, bare, lang])

  return (
    <div
      className={
        'asset-quote' +
        (compact ? ' compact' : '') +
        (busy ? ' quote-opening' : '') +
        (opening.phase === 'reveal' ? ' revealing' : '')
      }
    >
      {embed ? (
        <>
          <div
            className="tradingview-widget-container asset-quote-frame"
            ref={box}
            hidden={status === 'failed'}
          >
            <div className="tradingview-widget-container__widget" />
          </div>
          {status === 'loading' && (
            <p role="status" className={busy ? 'sr-only' : undefined}>
              {short ? tr('Wczytuję kurs…') : tr('Ładowanie notowań TradingView…')}
            </p>
          )}
          {status === 'failed' && (
            <p role="status">
              {short ? tr('Kurs niedostępny') : tr('Nie udało się wczytać notowań TradingView.')}
            </p>
          )}
          {busy && <QuoteOpening id={embed} opening={opening} />}
        </>
      ) : (
        <p role="status">
          {crypto
            ? tr('Brak potwierdzonej pary dla tej kryptowaluty w widżecie.')
            : tr('Dane z tej giełdy sprawdzisz bezpośrednio w TradingView.')}
        </p>
      )}
      {!bare && (
        <div className="asset-quote-foot">
          <a href={chartLink} target="_blank" rel="noopener noreferrer">
            {code ? tr('Otwórz w TradingView') : tr('Rynki krypto w TradingView')} <ArrowUpRight size={15} />
          </a>
          {embed && !compact && status === 'ready' && (
            <span>
              {crypto
                ? tr('Kurs z giełdy wskazanej w widżecie')
                : tr('Kurs i zmiana z ostatniego kwotowania · możliwe opóźnienie')}
            </span>
          )}
        </div>
      )}
      {quote.note && !bare && <p className="market-source">{quote.note}</p>}
    </div>
  )
}
