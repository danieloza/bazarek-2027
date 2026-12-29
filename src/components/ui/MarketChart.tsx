import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Quote } from '../../tradingview'
import { candleShow } from './candles'
import { useReducedMotion } from './motion'
import { language, tr, tradingView } from '../../lang'

export const TradingViewMark = () => (
  <svg viewBox="0 0 36 28" width="20" height="16" fill="currentColor" aria-hidden="true">
    <path d="M14 22H7V11H0V4h14v18ZM28 22h-8l7.500-18h8L28 22Z" />
    <circle cx="20" cy="8" r="4" />
  </svg>
)

export function MarketChart({
  quote: { code, embed },
  series,
  name,
  market,
  note,
}: {
  quote: Quote
  series: number[]
  name: string
  market: string
  note?: string
}) {
  const shell = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const calm = useReducedMotion()
  const [state, set] = useState<'loading' | 'opening' | 'ready' | 'failed' | 'closed'>(
    embed ? 'loading' : 'closed',
  )
  const url = tradingView() + '/chart/?symbol=' + encodeURIComponent(code)
  useEffect(() => {
    const node = shell.current!
    const show = calm ? null : candleShow(canvas.current!, series, !embed)
    if (!embed) return () => show?.stop()
    let gone = false
    const open = (part: number) => {
      node.style.clipPath = `inset(0 ${(1 - part) * 100}% 0 0)`
      if (part) set('opening')
    }
    const ready = async () => {
      await show?.reveal(open)
      if (gone) return
      node.style.clipPath = ''
      set('ready')
    }
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.textContent = JSON.stringify({
      autosize: true,
      symbol: embed,
      interval: 'D',
      range: '12M',
      timezone: 'Europe/Warsaw',
      theme: 'dark',
      backgroundColor: '#14141a',
      gridColor: 'rgba(255, 255, 255, 0.06)',
      locale: language.view(),
      style: '1',
      hide_top_toolbar: true,
      hide_side_toolbar: true,
      allow_symbol_change: false,
      hide_volume: true,
      withdateranges: true,
      save_image: false,
      calendar: false,
    })
    const fail = () => {
      show?.stop()
      set('failed')
    }
    script.onerror = fail
    const timer = window.setTimeout(fail, 12000)
    const watch = new MutationObserver(() => {
      const frame = node.querySelector('iframe')
      if (!frame) return
      watch.disconnect()
      window.clearTimeout(timer)
      // Ramka zgłasza gotowość chwilę przed narysowaniem świec.
      frame.addEventListener('load', () => setTimeout(() => !gone && ready(), 450), { once: true })
    })
    watch.observe(node, { childList: true, subtree: true })
    if (show) open(0)
    node.appendChild(script)
    return () => {
      gone = true
      show?.stop()
      watch.disconnect()
      window.clearTimeout(timer)
      script.onerror = null
      script.remove()
    }
    // Panel dostaje klucz z symbolem, więc każda spółka zaczyna od nowa.
  }, [])
  const link = (
    <a href={url} rel="noopener nofollow" target="_blank">
      <TradingViewMark /> {tr`${name} w TradingView`} <ArrowUpRight size={15} />
    </a>
  )
  return (
    <div className={'market-chart ' + state}>
      <div className="market-stage">
        {state !== 'ready' && (
          <span className="market-ghost" aria-hidden="true">
            {code.split(':').at(-1)}
          </span>
        )}
        <div className="tradingview-widget-container" ref={shell}>
          <div className="tradingview-widget-container__widget" />
        </div>
        {!calm && state !== 'ready' && <canvas ref={canvas} aria-hidden="true" />}
        {state === 'loading' && (
          <p className="market-wait">
            <TradingViewMark /> {tr('Łączę z giełdą')}
            <i />
          </p>
        )}
        {(state === 'failed' || state === 'closed') && (
          <div className="market-message">
            <p role="status">
              {state === 'failed'
                ? tr('Nie udało się wczytać wykresu. Otwórz ten symbol w TradingView.')
                : tr`TradingView pokazuje notowania z tej giełdy (${market}) tylko w swoim serwisie.`}
            </p>
            {link}
          </div>
        )}
      </div>
      <div className="market-foot">
        {state !== 'failed' && state !== 'closed' && link}
        <p>{note || tr('Prawdziwe notowania, poza wynikiem gry. Opóźnienie zależy od giełdy.')}</p>
      </div>
    </div>
  )
}
